<script lang="ts" module>
export type MenuItem = {
    label: string;
    /** For one of a set: puts a tick on the current one. */
    checked?: boolean;
    tone?: "" | "accent";
    onclick: () => void;
};
</script>

<script lang="ts">
import { getCovered } from "../patterns/covered";
import Icon from "./Icon.svelte";

let {
    id,
    open = $bindable(false),
    items,
    label,
    align = "start",
    anchor,
    maxHeight,
}: {
    /** The trigger's `aria-controls`: that is how the two are joined. */
    id: string;
    open?: boolean;
    items: MenuItem[];
    label: string;
    /** The trigger's edge it lines up with. */
    align?: "start" | "end";
    /** Opens right under this instead of 6px from the trigger. */
    anchor?: HTMLElement;
    /** Scrolls past this. Without it, only past the screen. */
    maxHeight?: string;
} = $props();

const GAP = 6; // live
const covered = getCovered();

$effect(() => {
    if (covered()) open = false;
});

const trigger = () =>
    document.querySelector<HTMLElement>(`[aria-controls="${id}"]`);

function close() {
    // By hand: Safari does not focus a button that is tapped.
    trigger()?.focus({ preventScroll: true });
    open = false;
}

function show(menu: HTMLElement) {
    // Fixed, because a card clips what is in it.
    function place() {
        const box = (anchor ?? trigger())?.getBoundingClientRect();
        if (!box) return;
        const gap = anchor ? 0 : GAP;
        const { offsetWidth: width, offsetHeight: height } = menu;
        const right = document.documentElement.clientWidth - width - GAP;
        const bottom = innerHeight - height - GAP;
        const left = align === "end" ? box.right - width : box.left;
        const above = box.top - gap - height;
        const below = box.bottom + gap;
        const top = below + height > innerHeight && above > 0 ? above : below;
        // Scrolled away with its trigger, it may leave the screen.
        const fits = box.bottom > 0 && box.top < innerHeight;
        menu.style.left = `${Math.max(GAP, Math.min(left, right))}px`;
        menu.style.top = `${fits && top === below ? Math.max(GAP, Math.min(top, bottom)) : top}px`;
    }

    place();
    const first =
        menu.querySelector<HTMLElement>('[aria-checked="true"]') ??
        (menu.firstElementChild as HTMLElement | null);
    first?.focus();
    addEventListener("scroll", place, true);
    addEventListener("resize", place);
    return () => {
        removeEventListener("scroll", place, true);
        removeEventListener("resize", place);
        // Closed by a tap on the trigger, where that does not focus it.
        const at = document.activeElement;
        if (!at || at === document.body || menu.contains(at))
            trigger()?.focus({ preventScroll: true });
    };
}

function key(event: KeyboardEvent & { currentTarget: HTMLElement }) {
    // Closes, and lets the focus go on from the trigger.
    if (event.key === "Tab") return close();

    const all = [...event.currentTarget.children] as HTMLElement[];
    const at = all.indexOf(document.activeElement as HTMLElement);
    let to = {
        ArrowDown: (at + 1) % all.length,
        ArrowUp: (at - 1 + all.length) % all.length,
        Home: 0,
        End: all.length - 1,
    }[event.key];

    // A letter goes to the next item that starts with it.
    if (/^\S$/u.test(event.key) && !event.ctrlKey && !event.metaKey) {
        const starts = (i: number) =>
            items[i].label.toLowerCase().startsWith(event.key.toLowerCase());
        to = all.map((_, i) => (at + 1 + i) % all.length).find(starts);
    } else if (event.key === "Escape") close();
    else if (to === undefined) return;
    if (to !== undefined) all[to].focus();
    event.preventDefault();
    event.stopPropagation();
}

function openByArrow(event: KeyboardEvent) {
    if (open || !["ArrowDown", "ArrowUp"].includes(event.key)) return;
    if (event.target !== trigger()) return;
    event.preventDefault();
    open = true;
}
</script>

<svelte:window onkeydown={openByArrow} />

{#if open}
    <div class="scrim" role="presentation" onclick={close}></div>
    <div
        {id}
        class="ui-menu"
        role="menu"
        tabindex="-1"
        aria-label={label}
        style:--max={maxHeight}
        onkeydown={key}
        {@attach show}
    >
        {#each items as item}
            <button
                type="button"
                class={item.tone}
                role={item.checked === undefined ? "menuitem" : "menuitemradio"}
                aria-checked={item.checked}
                tabindex="-1"
                onclick={() => {
                    close();
                    item.onclick();
                }}
            >
                <span>{item.label}</span>
                {#if item.checked}
                    <span class="tick"><Icon name="tick" size={18} /></span>
                {/if}
            </button>
        {/each}
    </div>
{/if}

<style>
/* Takes the tap that closes the menu. It dims the page under a finger only;
   the trigger stays above it. live */
.scrim {
    position: fixed;
    inset: 0;
    z-index: var(--ui-z-dialog);
}
@media (hover: none) {
    .scrim {
        background: var(--ui-menu-scrim);
    }
}
.ui-menu {
    position: fixed;
    z-index: var(--ui-z-dialog);
    min-width: 160px;
    max-width: calc(100vw - 2 * var(--ui-gutter));
    max-height: min(var(--max, 100dvh), 100dvh - 12px);
    overflow-y: auto;
    overscroll-behavior: contain;
    border-radius: var(--ui-r-card);
    background: var(--ui-quiet);
    box-shadow: 0 0 12px -4px var(--ui-page);
    color: var(--ui-text);
    font-size: var(--ui-body);
    font-weight: 400;
    line-height: 20px;
}
button {
    position: relative;
    display: block;
    width: 100%;
    padding: 8px 60px 8px var(--ui-row-pad);
    text-align: left;
}
button > span:first-child {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}
button:focus-visible {
    outline-offset: -2px;
}
@media (hover: hover) and (pointer: fine) {
    button:hover {
        background: var(--ui-hover);
    }
}
button:focus-visible {
    background: var(--ui-hover);
}
button:active {
    background: var(--ui-hover);
    transition: background-color 0s var(--ui-press-delay);
}
.accent {
    color: var(--ui-accent);
}
/* An action, apart from the values under it. live */
.accent:not(:last-child) {
    border-bottom: 1px solid var(--ui-card);
}
/* As wide as the tick's ink; the glyph overflows it evenly. */
.tick {
    position: absolute;
    inset: 0 var(--ui-row-pad) 0 auto;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 14px;
    color: var(--ui-accent);
}
</style>

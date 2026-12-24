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
    open = $bindable(),
    items,
    label,
    align = "start",
    maxHeight,
}: {
    /** The trigger's `aria-controls`: that is how the two are joined. */
    id: string;
    open?: boolean;
    items: MenuItem[];
    label: string;
    /** The trigger's edge it lines up with; the start where the end has no
     * room. */
    align?: "start" | "end";
    /** Scrolls past this, or past the room beside the trigger. */
    maxHeight?: string;
} = $props();

const GAP = 6;
const ITEM = 36;
const covered = getCovered();

$effect(() => {
    if (open && (covered() || !items.length)) open = false;
});

const trigger = () =>
    document.querySelector<HTMLElement>(`[aria-controls="${id}"]`);

function close() {
    // By hand: Safari does not focus a button that is tapped.
    trigger()?.focus({ preventScroll: true });
    open = false;
}

function show(menu: HTMLElement) {
    // In the top layer a card cannot clip it, nor a transform around it move
    // it. Without popovers, position: fixed does for all but the transform.
    menu.showPopover?.();

    function place() {
        const box = trigger()?.getBoundingClientRect();
        if (!box) return;
        // What the keyboard and a pinch leave of the window.
        const start = visualViewport?.offsetTop ?? 0;
        const end = start + (visualViewport?.height ?? innerHeight);
        const above = box.top - GAP - (start + GAP);
        const below = end - GAP - (box.bottom + GAP);
        // Scrolls inside the larger side rather than cover its trigger. One
        // item at least, for a trigger that fills the screen.
        const room = Math.floor(Math.max(above, below, ITEM));
        menu.style.setProperty("--room", `${room}px`);
        const { offsetWidth: width, offsetHeight: height } = menu;
        const right = document.documentElement.clientWidth - width - GAP;
        const bottom = end - height - GAP;
        const byEnd = box.right - width;
        const left = align === "end" && byEnd >= GAP ? byEnd : box.left;
        const top =
            height <= below ? box.bottom + GAP : box.top - GAP - height;
        // Scrolled away with its trigger, it may leave the screen.
        const fits = box.bottom > start && box.top < end;
        menu.style.left = `${Math.max(GAP, Math.min(left, right))}px`;
        menu.style.top = `${fits ? Math.max(start + GAP, Math.min(top, bottom)) : top}px`;
    }

    place();
    const first =
        menu.querySelector<HTMLElement>('[aria-checked="true"]') ??
        (menu.firstElementChild as HTMLElement | null);
    first?.focus();
    // animationend: a Sheet scales in, and its trigger with it.
    const events = ["scroll", "resize", "animationend"];
    for (const type of events) {
        addEventListener(type, place, true);
        visualViewport?.addEventListener(type, place);
    }
    return () => {
        for (const type of events) {
            removeEventListener(type, place, true);
            visualViewport?.removeEventListener(type, place);
        }
        // Closed by a tap on the trigger: Safari focuses what holds it, the
        // body or a layer. Anywhere else, the user has moved on.
        const at = document.activeElement;
        const to = trigger();
        if (!at || menu.contains(at) || at.contains(to))
            to?.focus({ preventScroll: true });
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
    <!-- biome-ignore lint/a11y/noStaticElementInteractions: a tap outside closes it; Escape does by key -->
    <div class="scrim" role="presentation" onclick={close}></div>
    <div
        {id}
        class="ui-menu"
        popover="manual"
        role="menu"
        tabindex="-1"
        aria-label={label}
        style:--max={maxHeight}
        onkeydown={key}
        {@attach show}
    >
        {#each items as item}
            <!-- biome-ignore lint/a11y/useAriaPropsSupportedByRole: set only when the role is menuitemradio -->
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
   the trigger stays above it. */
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
    inset: auto;
    z-index: var(--ui-z-dialog);
    margin: 0;
    padding: 0;
    border: 0;
    min-width: 160px;
    max-width: calc(100vw - 2 * var(--ui-gutter));
    max-height: min(var(--max, 100dvh), var(--room));
    overflow-y: auto;
    overscroll-behavior: contain;
    border-radius: var(--ui-r-card);
    background: var(--ui-menu);
    box-shadow: var(--ui-menu-shadow);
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
        background: var(--ui-menu-hover);
    }
}
button:focus-visible {
    background: var(--ui-menu-hover);
}
button:active {
    background: var(--ui-menu-hover);
    transition: background-color 0s var(--ui-press-delay);
}
.accent {
    color: var(--ui-accent);
}
/* An action, apart from the values under it. */
.accent:not(:last-child) {
    border-bottom: 1px solid var(--ui-separator);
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

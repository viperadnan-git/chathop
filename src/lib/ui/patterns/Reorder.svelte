<script lang="ts" generics="T">
import { type Snippet, tick } from "svelte";
import Icon from "../primitives/Icon.svelte";
import { selection } from "../telegram/haptics";

let {
    items = $bindable(),
    key,
    name,
    row,
    onchange,
}: {
    items: T[];
    key: (item: T) => string | number;
    /** What its handle is called: "Move {name}". */
    name: (item: T) => string;
    /** One line. Put `handle` in its Row's `trailing`. */
    row: Snippet<[T, Snippet]>;
    /** Once, when a drag ends or a key moved one. */
    onchange?: (items: T[]) => void;
} = $props();

let held: string | number | null = $state(null);
let said = $state("");
let line: HTMLElement;
let grab = 0;
let shift = 0;
let moved = false;

const lineOf = (el: EventTarget | null) =>
    (el as HTMLElement).closest<HTMLElement>(".ui-reorder") as HTMLElement;

async function step(by: number) {
    const from = items.findIndex((item) => key(item) === held);
    const to = from + by;
    if (from < 0 || to < 0 || to >= items.length) return -1;
    const next = [...items];
    [next[from], next[to]] = [next[to], next[from]];
    items = next;
    moved = true;
    selection();
    await tick();
    return to;
}

// Under the finger, wherever the list has put it.
function place(y: number) {
    shift += y - grab - line.getBoundingClientRect().top;
    line.style.transform = `translateY(${shift}px)`;
}

function middle(el: Element | null) {
    if (!el?.classList.contains("ui-reorder")) return null;
    const { top, height } = el.getBoundingClientRect();
    return top + height / 2;
}

async function drag(event: PointerEvent) {
    place(event.clientY);
    const { top, bottom } = line.getBoundingClientRect();
    const before = middle(line.previousElementSibling);
    const after = middle(line.nextElementSibling);
    const by =
        before !== null && top < before
            ? -1
            : after !== null && bottom > after
              ? 1
              : 0;
    if (by && (await step(by)) >= 0) place(event.clientY);
}

function drop() {
    removeEventListener("pointermove", drag);
    removeEventListener("pointerup", drop);
    removeEventListener("pointercancel", drop);
    line.style.transform = "";
    held = null;
    if (moved) onchange?.(items);
}

// On the window: a line the list moves loses the pointer's capture.
function down(event: PointerEvent, item: T) {
    if (held !== null) return;
    event.preventDefault();
    line = lineOf(event.currentTarget);
    grab = event.clientY - line.getBoundingClientRect().top;
    shift = 0;
    moved = false;
    held = key(item);
    addEventListener("pointermove", drag);
    addEventListener("pointerup", drop);
    addEventListener("pointercancel", drop);
}

async function keydown(event: KeyboardEvent, item: T) {
    const by = { ArrowUp: -1, ArrowDown: 1 }[event.key];
    if (!by || held !== null) return;
    event.preventDefault();
    const handle = event.currentTarget as HTMLElement;
    held = key(item);
    const to = await step(by);
    held = null;
    handle.focus();
    if (to < 0) return;
    said = `${name(item)}, ${to + 1} of ${items.length}`;
    onchange?.(items);
}
</script>

<span class="said" aria-live="polite">{said}</span>
{#each items as item (key(item))}
    {#snippet handle()}
        <button
            type="button"
            class="handle"
            aria-label="Move {name(item)}"
            aria-keyshortcuts="ArrowUp ArrowDown"
            onpointerdown={(event) => down(event, item)}
            onkeydown={(event) => keydown(event, item)}
        >
            <Icon name="grip" size={20} />
        </button>
    {/snippet}
    <!-- ui-item: a card counts it as one. -->
    <div class={["ui-item ui-reorder", { held: held === key(item) }]}>
        {@render row(item, handle)}
    </div>
{/each}

<style>
.said {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
}
.ui-reorder {
    position: relative;
}
.ui-reorder:not(:last-child) {
    margin-bottom: 1px;
    box-shadow: 0 1px 0 var(--ui-separator);
}
.ui-reorder.held {
    z-index: var(--ui-z-raised);
    border-radius: var(--ui-r-button);
    background: var(--ui-open);
    box-shadow: var(--ui-menu-shadow);
}
.handle {
    position: relative;
    flex: none;
    display: grid;
    place-items: center;
    width: var(--ui-icon-button);
    height: var(--ui-icon-button);
    /* Its glyph stands on the row's edge, not its empty disc. */
    margin-right: calc((20px - var(--ui-icon-button)) / 2);
    border-radius: 50%;
    color: var(--ui-caret);
    cursor: grab;
    /* A drag from it moves the line, not the page. */
    touch-action: none;
}
/* Its row renders it: the line is not its parent here. */
:global(.ui-reorder.held) .handle {
    cursor: grabbing;
}
/* The tap area. */
.handle::before {
    content: "";
    position: absolute;
    inset: calc((var(--ui-icon-button) - var(--ui-tap)) / 2);
}
</style>

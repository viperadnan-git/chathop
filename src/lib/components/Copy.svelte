<script lang="ts">
import Icon from "$ui/primitives/Icon.svelte";
import { notify } from "$ui/telegram/haptics";
import { copyText } from "../telegram";

// A small glyph after a line of text that copies `text`.
let { text, label }: { text: string; label: string } = $props();

let copied = $state(false);
let timer: ReturnType<typeof setTimeout>;

async function copy(event: MouseEvent) {
    // The row behind opens on tap; copying must not also navigate.
    event.stopPropagation();
    if (!(await copyText(text))) return;
    copied = true;
    notify();
    clearTimeout(timer);
    timer = setTimeout(() => (copied = false), 1600);
}
</script>

<button
    type="button"
    class={["copy", { done: copied }]}
    aria-label={copied ? "Copied" : label}
    onclick={copy}
>
    <Icon name={copied ? "tick" : "copy"} size={11} />
</button>

<style>
/* An 11px glyph draws about the height of the text. The tap area starts at the
   text's end, so the text is not covered. */
.copy {
    position: relative;
    display: flex;
    align-items: center;
    align-self: stretch;
    min-width: var(--ui-tap);
    padding-left: 5px;
    border: 0;
    border-radius: 6px;
    background: none;
    color: var(--ui-muted);
    cursor: pointer;
    pointer-events: auto;
    transition: color var(--ui-quick) var(--ui-ease);
}
/* As tall as its row: over the line above and through the row's padding. */
.copy::before {
    content: "";
    position: absolute;
    --block: var(--row-block, var(--ui-row-block));
    inset: calc(-1lh - var(--block)) 0 calc(-1 * var(--block));
}

.copy.done {
    color: var(--ui-accent);
}
.copy:active {
    color: var(--ui-text);
    transition-duration: 0s;
    transition-delay: var(--ui-press-delay);
}

@media (hover: hover) and (pointer: fine) {
    .copy:hover {
        color: var(--ui-text);
    }
}

@media (prefers-reduced-motion: reduce) {
    .copy {
        transition: none;
    }
}
</style>

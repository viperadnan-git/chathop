<script lang="ts">
import { impact } from "../haptics";
import { copyText } from "../telegram";
import Icon from "../ui/Icon.svelte";
import ChatId from "./ChatId.svelte";

let { id }: { id: number } = $props();

let copied = $state(false);
let timer: ReturnType<typeof setTimeout>;

async function copy(event: MouseEvent) {
    // The row behind opens on tap; copying must not also navigate.
    event.stopPropagation();
    if (!(await copyText(String(id)))) return;
    copied = true;
    impact();
    clearTimeout(timer);
    timer = setTimeout(() => (copied = false), 1600);
}
</script>

<span class="cid">
    <ChatId {id} />
    <button
        type="button"
        class="copy"
        class:done={copied}
        aria-label={copied ? "Copied" : `Copy chat id ${id}`}
        onclick={copy}
    >
        <Icon name={copied ? "tick" : "copy"} size={11} stroke={2} />
    </button>
</span>

<style>
.cid {
    display: inline-flex;
    align-items: center;
    margin-top: 3px;
}

/* An 11px glyph draws about the height of the digits. The padding is the
   tap area; the margins take it back, so the line stays the text's height
   and the glyph sits 5px after the last digit. */
.copy {
    display: flex;
    padding: 6px;
    margin: -6px -6px -6px -1px;
    border: 0;
    border-radius: 6px;
    background: none;
    color: var(--ui-muted);
    cursor: pointer;
    pointer-events: auto;
    transition: color var(--ui-quick) var(--ui-ease);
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

<script lang="ts">
import { selection } from "../telegram/haptics";
import Icon from "./Icon.svelte";

let { checked = $bindable(), label }: { checked?: boolean; label: string } =
    $props();
</script>

<label class="ui-check">
    <input type="checkbox" bind:checked onchange={() => selection()} />
    <span class="box"><Icon name="tick" size={14} /></span>
    <span>{label}</span>
</label>

<style>
/* On the page, not in a card: its box starts on a note's edge. */
.ui-check {
    position: relative;
    display: inline-flex;
    align-items: flex-start;
    gap: var(--ui-inline-gap);
    padding: 12px var(--ui-row-pad);
    font-size: var(--ui-note);
    line-height: 20px;
    color: var(--ui-muted);
    cursor: pointer;
}
input {
    position: absolute;
    width: 0;
    height: 0;
    margin: 0;
    opacity: 0;
}
/* One line tall, so it stays on the first. */
.box {
    flex: none;
    display: grid;
    place-items: center;
    width: 20px;
    height: 20px;
    border: 1.5px solid color-mix(in srgb, var(--ui-muted) 55%, transparent);
    border-radius: var(--ui-r-button);
    background: var(--ui-card);
    color: var(--ui-on-accent);
    transition:
        background-color var(--ui-quick) var(--ui-ease),
        border-color var(--ui-quick) var(--ui-ease);
}
.box > :global(.ui-icon) {
    opacity: 0;
    transform: scale(0.5);
    transition:
        opacity var(--ui-quick) var(--ui-ease),
        transform var(--ui-quick) var(--ui-ease);
}
input:checked + .box {
    border-color: var(--ui-button-bg);
    background: var(--ui-button-bg);
}
input:checked + .box > :global(.ui-icon) {
    opacity: 1;
    transform: none;
}
input:focus-visible + .box {
    outline: 2px solid var(--ui-accent);
    outline-offset: 2px;
}
</style>

<script lang="ts">
import type { Snippet } from "svelte";

let {
    id,
    open,
    children,
}: {
    /** For the Row that opens it: its `aria-controls`. */
    id?: string;
    open: boolean;
    children: Snippet;
} = $props();
</script>

<div {id} class={["ui-expand", { open }]} inert={!open}>
    <div>{@render children()}</div>
</div>

<style>
/* A grid's row can go from nothing to its content's height; height cannot. */
.ui-expand {
    display: grid;
    grid-template-rows: 0fr;
    visibility: hidden;
    opacity: 0.3;
    transition: var(--ui-slow) var(--ui-ease);
    transition-property: grid-template-rows, visibility, opacity;
}
.open {
    grid-template-rows: 1fr;
    visibility: visible;
    opacity: 1;
}
/* No line between its last row and the next one: BotFather draws none. live */
.ui-expand > div {
    min-height: 0;
    overflow: hidden;
}
</style>

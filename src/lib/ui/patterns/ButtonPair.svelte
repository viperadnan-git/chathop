<script lang="ts">
import type { Snippet } from "svelte";

let { children }: { children: Snippet } = $props();
</script>

<div class="ui-button-pair">{@render children()}</div>

<style>
.ui-button-pair {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--ui-gap);
    padding: var(--ui-row-pad);
}
/* The field brings the room between them. */
:global(.ui-secret-field) + .ui-button-pair {
    padding-top: 0;
}
</style>

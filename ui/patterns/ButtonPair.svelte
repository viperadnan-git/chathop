<script lang="ts">
import type { Snippet } from "svelte";

let { children }: { children: Snippet } = $props();
</script>

<div class="ui-button-pair">{@render children()}</div>

<style>
.ui-button-pair {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: var(--ui-gap);
    padding: 8px var(--ui-row-pad) var(--ui-row-pad);
}
.ui-button-pair:first-child {
    padding-top: var(--ui-row-pad);
}
</style>

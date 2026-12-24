<script lang="ts">
import type { Snippet } from "svelte";

let { children }: { children: Snippet } = $props();
</script>

<div class="ui-empty-state">{@render children()}</div>

<style>
/* Fills what the Screen has left. */
.ui-empty-state {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
}
/* In the middle of the page, not of its uneven padding. s16 */
.ui-empty-state:last-child {
    margin-bottom: calc(var(--ui-section-gap) - var(--ui-screen-end));
}
</style>

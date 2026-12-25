<script lang="ts">
import type { Snippet } from "svelte";

let { children }: { children: Snippet } = $props();
</script>

<div class="ui-empty-state">{@render children()}</div>

<style>
.ui-empty-state {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
}
.ui-empty-state:last-child {
    margin-bottom: calc(-1 * var(--ui-screen-end));
}
</style>

<script lang="ts">
import Shimmer from "$ui/patterns/Shimmer.svelte";

// The shape a RouteLink will be: same paddings and sizes, so nothing moves
// when the real list replaces this.
let { destinations = 1 }: { destinations?: number } = $props();
</script>

{#snippet line(width: string)}
    <Shimmer width="var(--ui-avatar)" height="var(--ui-avatar)" radius="50%" />
    <span class="text">
        <Shimmer {width} height="var(--ui-body)" />
        <Shimmer width="30%" height="var(--ui-caption)" />
    </span>
{/snippet}

<div class="tree">
    <div class="line">{@render line("52%")}</div>
    {#each { length: destinations } as _}
        <div class="line indent">{@render line("46%")}</div>
    {/each}
</div>

<style>
.tree:not(:last-child) {
    border-bottom: 1px solid var(--ui-separator);
}
.line {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: var(--ui-row-tall);
    padding: 7px var(--ui-row-pad);
}
/* An arm past the middle of the source's avatar. */
.indent {
    padding-left: calc(
        var(--ui-row-pad) + var(--ui-avatar) / 2 + var(--ui-rail-arm)
    );
}
.text {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 5px;
}
</style>

<script lang="ts">
import Card from "../ui/Card.svelte";
import Shimmer from "../ui/Shimmer.svelte";

// The shape a RouteLink will be: a source and its destinations, each an
// avatar with a name and a caption, the destinations indented under the
// rail. Same paddings and sizes, so nothing moves when the real list
// replaces this.
let { destinations = 1 }: { destinations?: number } = $props();
</script>

<Card>
    <div class="line">
        <Shimmer width="var(--ui-avatar)" height="var(--ui-avatar)" radius="50%" />
        <span class="text">
            <Shimmer width="52%" height="15px" />
            <Shimmer width="30%" height="12px" />
        </span>
    </div>
    {#each { length: destinations } as _}
        <div class="line indent">
            <Shimmer width="var(--ui-avatar)" height="var(--ui-avatar)" radius="50%" />
            <span class="text">
                <Shimmer width="46%" height="15px" />
                <Shimmer width="30%" height="12px" />
            </span>
        </div>
    {/each}
</Card>

<style>
/* RouteLink's geometry: the rail's inset, and a destination starting an arm
   past the middle of the source's avatar. */
.line {
    display: flex;
    align-items: center;
    gap: var(--ui-gap);
    padding: 9px var(--ui-gutter) 9px var(--ui-rail-pad);
}
.indent {
    padding-left: calc(
        var(--ui-rail-pad) + var(--ui-avatar) / 2 + var(--ui-rail-arm)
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

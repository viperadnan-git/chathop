<script lang="ts">
import Item from "$ui/patterns/Item.svelte";
import RowSkeleton from "$ui/patterns/RowSkeleton.svelte";

// Same indent and height as RouteLink, so nothing moves when the list arrives.
let { destinations = 1 }: { destinations?: number } = $props();
</script>

<Item>
    <div><RowSkeleton /></div>
    {#each { length: destinations } as _}
        <div class="indent"><RowSkeleton /></div>
    {/each}
</Item>

<style>
.indent {
    padding-left: calc(var(--ui-avatar) / 2 + var(--rail-arm));
}
</style>

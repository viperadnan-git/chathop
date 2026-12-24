<script lang="ts">
import SearchField from "../../primitives/SearchField.svelte";

let value = $state("reddit");
</script>

<section>
    <h2>SearchField</h2>
    <div class="stack">
        <SearchField />
        <SearchField bind:value />
    </div>
</section>

<style>
.stack {
    display: grid;
    gap: var(--ui-gap);
}
</style>

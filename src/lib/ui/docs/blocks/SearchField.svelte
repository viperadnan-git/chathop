<script lang="ts">
import Avatar from "../../primitives/Avatar.svelte";
import SearchField from "../../primitives/SearchField.svelte";

let value = $state("reddit");
let person = $state("Example User");
</script>

{#snippet avatar()}<Avatar name={person} size="28px" />{/snippet}

<section>
    <h2>SearchField</h2>
    <div class="stack">
        <SearchField />
        <SearchField bind:value />
        <SearchField label="Recipient" value="example" status="error" />
        <SearchField label="Recipient" value="example" status="busy" />
        <SearchField
            label="Recipient"
            placeholder="Enter a username"
            bind:value={person}
            found={person ? avatar : undefined}
        />
    </div>
</section>

<style>
.stack {
    display: grid;
    gap: var(--ui-gap);
}
</style>

<script lang="ts">
import Toggle from "../../primitives/Toggle.svelte";

let checked = $state(true);
</script>

<section>
    <h2>Toggle</h2>
    <div class="line card">
        <Toggle label="On" bind:checked />
        <Toggle label="Off" />
        <Toggle label="Disabled, on" checked disabled />
        <Toggle label="Disabled, off" disabled />
    </div>
</section>

<style>
.card {
    min-height: var(--ui-row);
    padding: 0 var(--ui-gutter);
    border-radius: var(--ui-r-card);
    background: var(--ui-card);
}
</style>

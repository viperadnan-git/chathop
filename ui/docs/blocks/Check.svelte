<script lang="ts">
import Check from "../../primitives/Check.svelte";

let checked = $state(true);
</script>

<section>
    <h2>Check</h2>
    <div class="line">
        <Check label="Checked" bind:checked />
        <Check label="Unchecked" />
    </div>
</section>

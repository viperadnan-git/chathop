<script lang="ts">
import Segmented from "../../primitives/Segmented.svelte";

const options = [
    { value: "day", label: "Day" },
    { value: "week", label: "Week" },
    { value: "month", label: "Month" },
];
let value = $state("day");
</script>

<section>
    <h2>Segmented</h2>
    <div class="line"><Segmented {options} label="Period" bind:value /></div>
    <Segmented {options} label="Period" bind:value stretch />
</section>

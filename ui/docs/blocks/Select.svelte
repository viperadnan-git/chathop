<script lang="ts">
import Select from "../../primitives/Select.svelte";

const options = [
    { value: "", label: "Default" },
    { value: "en", label: "English" },
    { value: "pt-br", label: "Portuguese (Brazil)" },
];
let value = $state("");
let picked = $state("nothing");
</script>

<section>
    <h2>Select</h2>
    <div class="line">
        <Select
            label="Language"
            icon="globe"
            {options}
            bind:value
            onchange={(next) => (picked = JSON.stringify(next))}
        />
        <Select label="Language" {options} value="en" />
        <span>Picked: {picked}</span>
    </div>
</section>

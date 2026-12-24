<script lang="ts">
import Section from "../../patterns/Section.svelte";
import Check from "../../primitives/Check.svelte";

let checked = $state(true);
</script>

<section>
    <h2>Check</h2>
    <div class="line">
        <Check label="Checked" bind:checked />
        <Check label="Unchecked" />
    </div>
    <Section>
        <Check row label="Pin Messages" checked />
        <Check row label="Manage Topics" />
    </Section>
</section>

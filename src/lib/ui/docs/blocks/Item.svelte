<script lang="ts">
import Item from "../../patterns/Item.svelte";
import Row from "../../patterns/Row.svelte";
import Section from "../../patterns/Section.svelte";
import Segmented from "../../primitives/Segmented.svelte";

const options = [
    { value: "7d", label: "7 d" },
    { value: "30d", label: "30 d" },
];
let period = $state("7d");
</script>

<section>
    <h2>Item</h2>
    <Section>
        <Item>
            <div class="content">
                <Segmented bind:value={period} {options} label="Period" stretch />
            </div>
        </Item>
        <Row label="After it" value="Off" />
    </Section>
</section>

<style>
.content {
    padding: var(--ui-row-pad);
}
</style>

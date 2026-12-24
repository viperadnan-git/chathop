<script lang="ts">
import Footnote from "../../patterns/Footnote.svelte";
import Row from "../../patterns/Row.svelte";
import Section from "../../patterns/Section.svelte";
import Input from "../../primitives/Input.svelte";
import Select from "../../primitives/Select.svelte";
import TextButton from "../../primitives/TextButton.svelte";

const options = [
    { value: "", label: "Default" },
    { value: "pt", label: "Portuguese" },
];
let language = $state("");
</script>

<section>
    <h2>Section</h2>
    <div class="group">
        <Section title="List">
            {#snippet trailing(heading)}
                <Select
                    bind:value={language}
                    {options}
                    label="Language"
                    icon="globe"
                    anchor={heading}
                />
                <TextButton label="Edit" onclick={() => {}} />
            {/snippet}
            <Row label="Add a Command" tone="accent" onclick={() => {}} />
            <Row label="/start" chevron onclick={() => {}} />
            {#snippet note()}
                <Footnote>What a user sees in the menu.</Footnote>
            {/snippet}
        </Section>
        <Section tight>
            <Row label="Menu" value="Off" chevron onclick={() => {}} />
            {#snippet note()}
                <Footnote>Belongs with the section above.</Footnote>
            {/snippet}
        </Section>
        <Section compact>
            <Input label="Name" value="Reddit Bot" />
            <Input label="About" placeholder="About" />
        </Section>
    </div>
</section>

<style>
.group {
    display: grid;
    gap: var(--ui-section-gap);
}
</style>

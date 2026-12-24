<script lang="ts">
import BottomBar from "../../patterns/BottomBar.svelte";
import Row from "../../patterns/Row.svelte";
import Section from "../../patterns/Section.svelte";
import Sheet from "../../patterns/Sheet.svelte";
import Button from "../../primitives/Button.svelte";
import Select from "../../primitives/Select.svelte";

let depth = $state(0);
</script>

<section>
    <h2>Sheet</h2>
    <Button
        label="Open"
        variant="inline"
        tone="quiet"
        onclick={() => (depth = 1)}
    />
    {#if depth > 0}
        <Sheet covered={depth > 1}>
            <Section title="Sheet">
                <Row label="Open another" chevron onclick={() => (depth = 2)} />
                <Select
                    row
                    label="A menu in a sheet"
                    options={[
                        { value: "off", label: "Off" },
                        { value: "on", label: "On" },
                    ]}
                />
            </Section>
            <BottomBar label="Close" onclick={() => (depth = 0)} />
        </Sheet>
    {/if}
    {#if depth > 1}
        <Sheet>
            <Section title="On top"><Row label="The one below is covered" /></Section>
            <BottomBar label="Done" onclick={() => (depth = 1)} />
        </Sheet>
    {/if}
</section>

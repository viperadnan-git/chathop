<script lang="ts">
import BottomBar from "../../patterns/BottomBar.svelte";
import Screen from "../../patterns/Screen.svelte";
import Section from "../../patterns/Section.svelte";
import Input from "../../primitives/Input.svelte";

const states = [
    { label: "Save" },
    { label: "Disabled", disabled: true },
    { label: "Busy", busy: true },
];
const fields = ["Name", "About", "Website", "Email", "City", "Country"];
</script>

<section>
    <h2>BottomBar</h2>
    {#each states as state (state.label)}
        <div class="phone short">
            <Screen>
                <Section title="Edit">
                    {#each fields as field (field)}
                        <Input label={field} placeholder={field} />
                    {/each}
                </Section>
                <BottomBar {...state} onclick={() => {}} />
            </Screen>
        </div>
    {/each}
</section>

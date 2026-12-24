<script lang="ts">
import Expand from "../../patterns/Expand.svelte";
import Row from "../../patterns/Row.svelte";
import Section from "../../patterns/Section.svelte";
import Check from "../../primitives/Check.svelte";
import Icon from "../../primitives/Icon.svelte";
import Toggle from "../../primitives/Toggle.svelte";

const names = ["Change Group Info", "Delete Messages", "Pin Messages"];
let rights = $state<boolean[]>(names.map(() => false));
let open = $state(false);
const id = $props.id();
const count = $derived(rights.filter(Boolean).length);

function all(on: boolean) {
    rights = names.map(() => on);
    open = on;
}
</script>

<section>
    <h2>Expand</h2>
    <Section>
        <Row
            label="Group Admin Rights"
            aria-expanded={open}
            aria-controls={id}
            onclick={() => (open = !open)}
        >
            {#snippet aside()}
                {count}/{names.length}<Icon name="arrow" size={14} />
            {/snippet}
            {#snippet trailing()}
                <Toggle
                    label="Group Admin Rights"
                    checked={count > 0}
                    onchange={all}
                />
            {/snippet}
        </Row>
        <Expand {id} {open}>
            {#each names as label, i (label)}
                <Check row {label} bind:checked={rights[i]} />
            {/each}
        </Expand>
        <Row label="After it" value="Off" />
    </Section>
</section>

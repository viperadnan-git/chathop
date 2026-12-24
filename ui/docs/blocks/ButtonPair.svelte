<script lang="ts">
import ButtonPair from "../../patterns/ButtonPair.svelte";
import Section from "../../patterns/Section.svelte";
import Button from "../../primitives/Button.svelte";
import SecretField from "../../primitives/SecretField.svelte";

const onclick = () => {};
</script>

<section>
    <h2>ButtonPair</h2>
    <Section>
        <SecretField value={"x".repeat(46)} />
        <ButtonPair>
            <Button label="Copy" {onclick} />
            <Button label="Revoke" tone="danger" {onclick} />
        </ButtonPair>
    </Section>
</section>

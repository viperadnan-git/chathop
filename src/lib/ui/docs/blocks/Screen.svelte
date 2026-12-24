<script lang="ts">
import Row from "../../patterns/Row.svelte";
import Screen from "../../patterns/Screen.svelte";
import Section from "../../patterns/Section.svelte";
</script>

<section>
    <h2>Screen</h2>
    <div class="phone short">
        <Screen>
            <Section title="First"><Row label="A section" /></Section>
            <Section><Row label="Another, with no heading" /></Section>
        </Screen>
    </div>
</section>

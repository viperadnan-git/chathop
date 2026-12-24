<script lang="ts">
import Section from "../../patterns/Section.svelte";
import Chevron from "../../primitives/Chevron.svelte";
</script>

<section>
    <h2>Chevron</h2>
    <Section>
        <div class="content">A row of its own <Chevron /></div>
    </Section>
</section>

<style>
.content {
    position: relative;
    padding: var(--ui-row-block) var(--ui-row-text-end) var(--ui-row-block)
        var(--ui-row-pad);
}
</style>

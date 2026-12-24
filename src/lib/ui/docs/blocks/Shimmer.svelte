<script lang="ts">
import Row from "../../patterns/Row.svelte";
import Section from "../../patterns/Section.svelte";
import Shimmer from "../../patterns/Shimmer.svelte";
</script>

<section>
    <h2>Shimmer</h2>
    <Section>
        <Row label="">
            {#snippet leading()}
                <Shimmer
                    width="var(--ui-avatar)"
                    height="var(--ui-avatar)"
                    radius="50%"
                />
            {/snippet}
            {#snippet detail()}<Shimmer width="60%" />{/snippet}
        </Row>
    </Section>
</section>

<script lang="ts">
import { type Period, reasons as reasonsOf, type Sum } from "$stats";
import { FAILURES } from "$status";
import Footnote from "$ui/patterns/Footnote.svelte";
import Hero from "$ui/patterns/Hero.svelte";
import Row from "$ui/patterns/Row.svelte";
import Section from "$ui/patterns/Section.svelte";
import Sheet from "$ui/patterns/Sheet.svelte";
import Icon from "$ui/primitives/Icon.svelte";
import { PERIOD_NAME } from "./Activity.svelte";

let { sum, period }: { sum: Sum | null; period: Period } = $props();

const reasons = $derived(reasonsOf(sum));
</script>

<Sheet>
    <Hero title="Not delivered">
        {#snippet media()}<Icon name="alert" size={48} />{/snippet}
    </Hero>
    <Section title="In the last {PERIOD_NAME[period]}">
        {#each reasons as [code, n] (code)}
            {const [label, fix] = $derived(FAILURES[code] ?? FAILURES.other)}
            <Row {label} description={fix} value={n.toLocaleString()} />
        {:else}
            <Row label="Nothing was lost." />
        {/each}
        {#snippet note()}
            {#if sum?.skipped}
                <Footnote>
                    {sum.skipped.toLocaleString()} more
                    {sum.skipped === 1 ? "was" : "were"} skipped by this
                    forward's own rules. That is not a failure.
                </Footnote>
            {/if}
        {/snippet}
    </Section>
</Sheet>

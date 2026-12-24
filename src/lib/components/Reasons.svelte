<script lang="ts">
import { type Period, reasons as reasonsOf, type Sum } from "$stats";
import { FAILURES } from "$status";
import Footnote from "$ui/patterns/Footnote.svelte";
import Row from "$ui/patterns/Row.svelte";
import Section from "$ui/patterns/Section.svelte";
import { PERIOD_NAME } from "./Activity.svelte";

// Why posts did not arrive in a period, under the chart that counted them.
let { sum, period }: { sum: Sum; period: Period } = $props();

const reasons = $derived(reasonsOf(sum));
</script>

<Section title="Not delivered">
    {#each reasons as [code, n] (code)}
        {const [label, fix] = $derived(FAILURES[code] ?? FAILURES.other)}
        <Row {label} description={fix} value={n.toLocaleString()} tabular />
    {/each}
    {#snippet note()}
        <Footnote>
            In the last {PERIOD_NAME[period]}.
            {#if sum.skipped}
                {sum.skipped.toLocaleString()} more
                {sum.skipped === 1 ? "was" : "were"} skipped by this
                forward's own rules, which is not a failure.
            {/if}
        </Footnote>
    {/snippet}
</Section>

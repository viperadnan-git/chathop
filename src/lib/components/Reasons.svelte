<script lang="ts">
import { type Period, reasons as reasonsOf, type Sum } from "$stats";
import { FAILURES } from "$status";
import Card from "../ui/Card.svelte";
import Heading from "../ui/Heading.svelte";
import Note from "../ui/Note.svelte";
import Row from "../ui/Row.svelte";
import Sheet from "../ui/Sheet.svelte";
import { PERIOD_NAME } from "./Activity.svelte";

let {
    sum,
    period,
    onclose,
}: { sum: Sum | null; period: Period; onclose: () => void } = $props();

const reasons = $derived(reasonsOf(sum));
</script>

<Sheet title="Not delivered" onback={onclose}>
    <Heading title="In the last {PERIOD_NAME[period]}" />
    {#if reasons.length}
        <Card>
            {#each reasons as [code, n] (code)}
                {@const [label, fix] = FAILURES[code] ?? FAILURES.other}
                <Row {label} description={fix} value={n.toLocaleString()} />
            {/each}
        </Card>
    {:else}
        <Note>Nothing was lost.</Note>
    {/if}
    {#if sum?.skipped}
        <Note>
            {sum.skipped.toLocaleString()} more
            {sum.skipped === 1 ? "was" : "were"} skipped by this forward's own
            rules. That is not a failure.
        </Note>
    {/if}
</Sheet>

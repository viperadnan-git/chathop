<script lang="ts">
import { bars, type Period, reasons as reasonsOf, total } from "$stats";
import { FAILURES } from "$status";
import * as api from "../api";
import Activity, { PERIOD_NAME } from "../components/Activity.svelte";
import Said from "../components/Said.svelte";
import Alert from "../ui/Alert.svelte";
import Card from "../ui/Card.svelte";
import Heading from "../ui/Heading.svelte";
import Note from "../ui/Note.svelte";
import Row from "../ui/Row.svelte";
import Sheet from "../ui/Sheet.svelte";
import Shimmer from "../ui/Shimmer.svelte";

let { onclose }: { onclose: () => void } = $props();

let stats = $state<api.BotStats | null>(null);
let error = $state("");
let period = $state<Period>("7d");

api.botStats().then(
    (answer) => {
        stats = answer;
    },
    (e) => {
        error = api.message(e);
    },
);

const n = (count?: number) => count?.toLocaleString() ?? "";

const sum = $derived(
    stats ? total(bars(stats.stats, period, stats.hour)) : null,
);
const reasons = $derived(reasonsOf(sum));
const unknown = $derived(
    Object.entries(stats?.stats?.e ?? {}).sort(([, a], [, b]) => b - a),
);
</script>

{#snippet blank()}<Shimmer width="28px" />{/snippet}

<Sheet title="Stats" onback={onclose}>
    {#if error}
        <Alert>{error}</Alert>
    {:else}
        <!-- Drawn at once, each number a blank until the answer is here. -->
        <Heading title="Every forward" />
        <Card>
            <Activity doc={stats?.stats} hour={stats?.hour} bind:period />
            <Row label="Posts waiting to be sent" value={n(stats?.waiting)} trailing={stats ? undefined : blank} />
        </Card>
        <Note>Forwards that were deleted are no longer counted here.</Note>

        {#if reasons.length}
            <Heading title="Not delivered" />
            <Card>
                {#each reasons as [code, n] (code)}
                    <Row
                        label={(FAILURES[code] ?? FAILURES.other)[0]}
                        value={n.toLocaleString()}
                    />
                {/each}
            </Card>
            <Note>In the last {PERIOD_NAME[period]}.</Note>
        {/if}

        {#if unknown.length}
            <Heading title="Errors I do not recognise" />
            <Card>
                {#each unknown as [text, at] (text)}
                    <Said {text} {at} hour={stats?.hour ?? 0} />
                {/each}
            </Card>
            <Note>
                Word for word, the latest first. They are counted under
                "{FAILURES.other[0]}".
            </Note>
        {/if}

        <Heading title="People" />
        <Card>
            <Row label="Everyone" value={n(stats?.users.total)} trailing={stats ? undefined : blank} />
            <Row label="Here in the last 7 days" value={n(stats?.users.recent)} trailing={stats ? undefined : blank} />
            <Row
                label="Cannot be reached"
                description="They blocked me, or their account is gone"
                value={n(stats?.users.unreachable)}
                trailing={stats ? undefined : blank}
            />
        </Card>

        <Heading title="Forwards" />
        <Card>
            <Row label="Active" value={n(stats?.forwards.active)} trailing={stats ? undefined : blank} />
            <Row label="Paused" value={n(stats?.forwards.paused)} trailing={stats ? undefined : blank} />
            <Row
                label="Stopped"
                description="Something broke, and I switched them off"
                value={n(stats?.forwards.stopped)}
                valueTone={stats?.forwards.stopped ? "danger" : ""}
                trailing={stats ? undefined : blank}
            />
        </Card>
    {/if}
</Sheet>

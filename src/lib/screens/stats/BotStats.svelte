<script lang="ts">
import { FAILURES } from "$shared/health.js";
import { bars, type Period, reasons as reasonsOf, total } from "$shared/stats.js";
import Alert from "$ui/patterns/Alert.svelte";
import Footnote from "$ui/patterns/Footnote.svelte";
import Hero from "$ui/patterns/Hero.svelte";
import Row from "$ui/patterns/Row.svelte";
import Section from "$ui/patterns/Section.svelte";
import Sheet from "$ui/patterns/Sheet.svelte";
import Shimmer from "$ui/patterns/Shimmer.svelte";
import Icon from "$ui/primitives/Icon.svelte";
import * as api from "../../api";
import Activity, { PERIOD_NAME } from "../../components/Activity.svelte";
import BotAvatar from "../../components/BotAvatar.svelte";
import { query } from "../../query.svelte";
import Said from "./Said.svelte";

let { username }: { username?: string } = $props();

const asked = query(() => ({
    key: ["stats", "bot"],
    fn: api.botStats,
}));
const stats = $derived(asked.data ?? null);
const refused = $derived(
    asked.error instanceof api.ApiError && asked.error.code === "NOT_ADMIN",
);
const error = $derived(
    asked.error && (refused || !asked.data) ? api.message(asked.error) : "",
);
let period = $state<Period>("7d");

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

{#snippet count(label: string, number?: number, description = "", danger = false)}
    <Row
        {label}
        {description}
        value={n(number)}
        valueTone={danger ? "danger" : ""}
        tabular
        trailing={stats ? undefined : blank}
    />
{/snippet}

<Sheet>
    <Hero title="Stats">
        {#snippet media()}
            {#if username}
                <BotAvatar {username} />
            {:else}
                <Icon name="stats" size={48} />
            {/if}
        {/snippet}
        {#snippet lede()}What was forwarded, and what was not{/snippet}
    </Hero>

    {#if error}
        <Alert>{error}</Alert>
    {:else}
        <Section title="Every forward">
            <Activity doc={stats?.stats} hour={stats?.hour} bind:period />
            {@render count("Posts waiting to be sent", stats?.waiting)}
            {#snippet note()}
                <Footnote>
                    Forwards that were deleted are no longer counted here.
                </Footnote>
            {/snippet}
        </Section>

        {#if reasons.length}
            <Section title="Not delivered">
                {#each reasons as [code, times] (code)}
                    {@render count((FAILURES[code] ?? FAILURES.other)[0], times)}
                {/each}
                {#snippet note()}
                    <Footnote>In the last {PERIOD_NAME[period]}.</Footnote>
                {/snippet}
            </Section>
        {/if}

        {#if unknown.length}
            <Section title="Errors I do not recognise">
                {#each unknown as [text, at] (text)}
                    <Said {text} {at} hour={stats?.hour ?? 0} />
                {/each}
                {#snippet note()}
                    <Footnote>
                        Word for word, the latest first. They are counted under
                        "{FAILURES.other[0]}".
                    </Footnote>
                {/snippet}
            </Section>
        {/if}

        <Section title="People">
            {@render count("Everyone", stats?.users.total)}
            {@render count("Here in the last 7 days", stats?.users.recent)}
            {@render count(
                "Cannot be reached",
                stats?.users.unreachable,
                "They blocked me, or their account is gone",
            )}
        </Section>

        <Section title="Forwards">
            {@render count("Active", stats?.forwards.active)}
            {@render count("Paused", stats?.forwards.paused)}
            {@render count(
                "Stopped",
                stats?.forwards.stopped,
                "Something broke, and I switched them off",
                !!stats?.forwards.stopped,
            )}
        </Section>
    {/if}
</Sheet>

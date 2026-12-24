<script lang="ts" module>
import type { Period } from "$stats";

const PERIOD_OPTIONS: { value: Period; label: string }[] = [
    { value: "24h", label: "24 h" },
    { value: "7d", label: "7 d" },
    { value: "30d", label: "30 d" },
    { value: "90d", label: "90 d" },
];

/** As in "in the last 7 days". */
export const PERIOD_NAME: Record<Period, string> = {
    "24h": "24 hours",
    "7d": "7 days",
    "30d": "30 days",
    "90d": "90 days",
};
</script>

<script lang="ts">
import { type Bar, bars, PERIODS, type StatsDoc, total } from "$stats";
import Item from "$ui/patterns/Item.svelte";
import Shimmer from "$ui/patterns/Shimmer.svelte";
import Segmented from "$ui/primitives/Segmented.svelte";

let {
    doc,
    hour = 0,
    period = $bindable(),
}: {
    /** undefined: not here yet, so the chart and counts are drawn as blanks. */
    doc: StatsDoc | undefined;
    hour?: number;
    period: Period;
} = $props();

// Blank while loading: the real layout, empty, so nothing moves on arrival.
const loading = $derived(doc === undefined);
const list = $derived(bars(doc ?? null, period, hour));
// What is not delivered has a scale of its own: a few stay visible beside
// thousands delivered.
const peak = $derived(Math.max(...list.map((b) => b.sent + b.skipped)));
const worst = $derived(Math.max(...list.map((b) => b.failed)));

// A picked bar belongs to its period: switching periods lets go of it.
let picked = $state<{ period: Period; i: number } | null>(null);
const at = $derived(picked?.period === period ? picked.i : null);
const shown = $derived(at === null ? total(list) : list[at]);

function pick(i: number) {
    picked = at === i ? null : { period, i };
}

const day = (at: number) =>
    new Date(at * 86_400_000).toLocaleDateString([], {
        day: "numeric",
        month: "short",
        timeZone: "UTC",
    });

function name(bar: Bar, i: number): string {
    const last = i === list.length - 1;
    const { by, span } = PERIODS[period];
    if (by === "h")
        return last
            ? "This hour"
            : new Date(bar.at * 3_600_000).toLocaleTimeString([], {
                  hour: "numeric",
                  minute: "2-digit",
              });
    if (span > 1) return last ? "This week" : `Week from ${day(bar.at)}`;
    return last ? "Today" : day(bar.at);
}

const share = (n: number, of: number) => (of ? `${(n / of) * 100}%` : "0");
const said = (bar: Bar, i: number) =>
    `${name(bar, i)}: ${bar.sent} delivered, ${bar.skipped} skipped, ${bar.failed} not delivered`;
</script>

{#snippet blank()}
    {#if loading}<span class="blank"><Shimmer height="100%" /></span>{/if}
{/snippet}

<Item>
    <div class="activity" aria-busy={loading}>
        <Segmented bind:value={period} options={PERIOD_OPTIONS} label="Period" stretch />

        <div class="chart" class:loading>
            {@render blank()}
            <div class="peak">{peak ? `${peak.toLocaleString()} at most` : ""}</div>
            <div class="plot" class:dense={list.length > 14} class:picked={at !== null}>
                {#each list as bar, i (bar.at)}
                    <button
                        type="button"
                        class="column"
                        class:on={at === i}
                        aria-pressed={at === i}
                        aria-label={said(bar, i)}
                        onclick={() => pick(i)}
                    >
                        <span class="up">
                            {#if bar.skipped}
                                <span
                                    class="mark skipped"
                                    style:height={share(bar.skipped, peak)}
                                ></span>
                            {/if}
                            {#if bar.sent}
                                <span
                                    class="mark sent"
                                    style:height={share(bar.sent, peak)}
                                ></span>
                            {/if}
                        </span>
                        {#if worst}
                            <span class="down">
                                {#if bar.failed}
                                    <span
                                        class="mark failed"
                                        style:height={share(bar.failed, worst)}
                                    ></span>
                                {/if}
                            </span>
                        {/if}
                    </button>
                {/each}
            </div>
            <div class="axis">
                {#if at === null}
                    <span>{name(list[0], 0)}</span>
                    <span>{name(list[list.length - 1], list.length - 1)}</span>
                {:else}
                    <span class="which">{name(list[at], at)}</span>
                {/if}
            </div>
        </div>

        <div class="counts" class:loading>
            {@render blank()}
            <span class="measure">
                <span class="value">{shown.sent.toLocaleString()}</span>
                <span class="label"><i class="swatch sent"></i>delivered</span>
            </span>
            <span class="measure">
                <span class="value">{shown.skipped.toLocaleString()}</span>
                <span class="label"><i class="swatch skipped"></i>skipped</span>
            </span>
            <span class="measure">
                <span class="value">{shown.failed.toLocaleString()}</span>
                <span class="label"><i class="swatch failed"></i>not delivered</span>
            </span>
        </div>
    </div>
</Item>

<style>
.activity {
    --up: 84px;
    --down: 22px;
    display: flex;
    flex-direction: column;
    gap: var(--ui-gap);
    padding: var(--ui-row-pad);
}
.loading {
    position: relative;
}
.loading > :not(.blank) {
    visibility: hidden;
}
.blank {
    position: absolute;
    inset: 0;
}
.peak,
.axis,
.label {
    font-size: var(--ui-caption);
    color: var(--ui-muted);
}
.peak {
    min-height: 1.35em;
    text-align: right;
    font-variant-numeric: tabular-nums;
}
.plot {
    position: relative;
    display: flex;
    justify-content: space-between;
    gap: 6px;
    /* The rule the peak reaches. */
    border-top: 1px solid var(--ui-rail);
}
.plot.dense {
    gap: 2px;
}
/* The baseline: what arrived stands on it, what did not hangs from it. */
.plot::after {
    content: "";
    position: absolute;
    inset: var(--up) 0 auto;
    height: 1px;
    background: var(--ui-rail);
    pointer-events: none;
}
.column {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    min-width: 0;
    padding: 0;
    border: 0;
    background: none;
    cursor: pointer;
    transition: opacity var(--ui-swift) var(--ui-ease);
}
.picked .column:not(.on) {
    opacity: var(--ui-disabled);
}
.up,
.down {
    display: flex;
    flex-direction: column;
    gap: 2px;
    width: 100%;
    max-width: 24px;
}
.up {
    height: var(--up);
    justify-content: flex-end;
}
.down {
    height: var(--down);
    /* Clear of the baseline. */
    margin-top: 3px;
}
.mark {
    min-height: 2px;
}
/* Rounded at the data end, square at the baseline. */
.down .mark {
    border-radius: 0 0 4px 4px;
}
.up .mark:first-child {
    border-radius: 4px 4px 0 0;
}
.sent {
    background: var(--ui-accent);
}
.skipped {
    background: color-mix(in srgb, var(--ui-muted) 55%, transparent);
}
.failed {
    background: var(--ui-danger);
}
.axis {
    display: flex;
    justify-content: space-between;
    margin-top: 6px;
}
.which {
    margin-inline: auto;
    color: var(--ui-text);
}
.counts {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: var(--ui-gap);
}
.measure {
    display: flex;
    flex-direction: column;
    gap: 1px;
    min-width: 0;
}
.value {
    font-size: var(--ui-body);
    font-weight: var(--ui-weight-button);
    font-variant-numeric: tabular-nums;
}
.label {
    display: flex;
    align-items: center;
    gap: 5px;
    white-space: nowrap;
}
.swatch {
    flex: none;
    width: 8px;
    height: 8px;
    border-radius: 2px;
}
</style>

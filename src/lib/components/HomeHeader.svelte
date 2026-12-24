<script lang="ts">
import Hero from "$ui/patterns/Hero.svelte";
import Shimmer from "$ui/patterns/Shimmer.svelte";
import { tally } from "../tally";
import type { Route } from "../types";
import BotMark from "./BotMark.svelte";

let { routes, loading }: { routes: Route[]; loading: boolean } = $props();
</script>

<Hero title="Your forwards">
    {#snippet media()}<BotMark />{/snippet}
    {#snippet lede()}
        <!-- Each count's line is how RouteLink draws that state. -->
        <span class="counts">
            {#if loading}
                <Shimmer width="96px" height="var(--ui-note)" />
            {:else}
                {#each tally(routes) as { tone, label } (tone)}
                    <span class={["count", tone]}>
                        <svg width="13" height="2" aria-hidden="true">
                            <path d="M1 1H12" />
                        </svg>
                        {label}
                    </span>
                {/each}
            {/if}
        </span>
    {/snippet}
</Hero>

<style>
.counts {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 0 14px;
    min-height: 1lh;
}
.count {
    display: inline-flex;
    align-items: center;
    gap: 6px;
}
svg {
    overflow: visible;
    stroke: var(--ui-muted);
    stroke-width: var(--rail-w);
    stroke-linecap: round;
}
.on svg {
    stroke: var(--ui-accent);
}
.bad {
    color: var(--ui-danger);
}
.bad svg {
    stroke: var(--ui-danger);
}
.off svg,
.bad svg {
    stroke-dasharray: var(--rail-dash);
}
</style>

<script lang="ts">
import { hasCaptionTransform } from "$config";
import Alert from "$ui/patterns/Alert.svelte";
import EmptyState from "$ui/patterns/EmptyState.svelte";
import Hero from "$ui/patterns/Hero.svelte";
import Row from "$ui/patterns/Row.svelte";
import Screen from "$ui/patterns/Screen.svelte";
import Section from "$ui/patterns/Section.svelte";
import Button from "$ui/primitives/Button.svelte";
import Icon, { type IconName } from "$ui/primitives/Icon.svelte";
import type { Settings } from "../api";
import AppFooter from "../components/AppFooter.svelte";
import FanOut from "../components/FanOut.svelte";
import HomeHeader from "../components/HomeHeader.svelte";
import RouteLink from "../components/RouteLink.svelte";
import RouteSkeleton from "../components/RouteSkeleton.svelte";
import { type Route, withDefaults } from "../types";

let {
    routes,
    loading,
    error,
    onopen,
    onpick,
    onhelp,
    onbot,
    settings,
}: {
    routes: Route[];
    loading: boolean;
    error: string;
    onopen: (route: Route) => void;
    onpick: () => void;
    onhelp: () => void;
    onbot: () => void;
    settings: Settings | null;
} = $props();

const grouped = $derived.by(() => {
    const bySource = new Map<number, Route[]>();
    for (const route of routes) {
        const group = bySource.get(route.sourceChatId);
        if (group) group.push(route);
        else bySource.set(route.sourceChatId, [route]);
    }
    return [...bySource].sort(([a], [b]) => a - b);
});

function marks(route: Route): IconName[] {
    const c = withDefaults(route.config);
    const out: IconName[] = [];
    if (c.mode === "forward") out.push("forward");
    if (c.filters.whitelist.length) out.push("allow");
    if (c.filters.blacklist.length) out.push("block");
    if (hasCaptionTransform(c)) out.push("keyword");
    if (c.protectContent || c.silent || c.removeButtons || c.splitAlbums)
        out.push("gear");
    return out;
}

// A load that failed says nothing about there being none.
const empty = $derived(!loading && !error && !routes.length);
</script>

<Screen>
    {#if empty}
        <EmptyState>
            <Hero title="Set up your first forward">
                {#snippet media()}<FanOut />{/snippet}
                {#snippet lede()}
                    Pick a chat to copy from and a chat to send to. Add as
                    many as you like, each with its own rules.
                {/snippet}
            </Hero>
            <div class="add">
                <Button label="Add forwarding" onclick={onpick} />
            </div>
        </EmptyState>
    {:else}
        <HomeHeader {routes} {loading} />

        {#if error}
            <Alert>{error}</Alert>
        {/if}

        {#if loading}
            <Section><RouteSkeleton destinations={2} /></Section>
            <Section><RouteSkeleton /></Section>
        {:else}
            {#each grouped as [source, dests] (source)}
                <Section>
                    <RouteLink
                        sourceChatId={source}
                        sourceName={dests[0].sourceName}
                        routes={dests}
                        {marks}
                        {onopen}
                    />
                </Section>
            {/each}
        {/if}

        <Section>
            <Row label="Add forwarding" tone="accent" onclick={onpick}>
                {#snippet leading()}<Icon name="plus" size={22} />{/snippet}
            </Row>
        </Section>
    {/if}

    <div class="end">
        <Section>
            <Row icon="help" label="Help" chevron onclick={onhelp} />
            {#if settings?.isAdmin}
                <Row icon="gear" label="Bot settings" chevron onclick={onbot} />
            {/if}
        </Section>
        <AppFooter />
    </div>
</Screen>

<style>
.add {
    display: grid;
    width: 100%;
    max-width: 312px;
    margin: 12px 0 21px;
}
.end {
    display: flex;
    flex-direction: column;
    gap: var(--ui-section-gap);
    margin-top: auto;
}
</style>

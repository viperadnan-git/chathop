<script lang="ts">
import Alert from "$ui/patterns/Alert.svelte";
import Hero from "$ui/patterns/Hero.svelte";
import PageFooter from "$ui/patterns/PageFooter.svelte";
import Row from "$ui/patterns/Row.svelte";
import Screen from "$ui/patterns/Screen.svelte";
import Section from "$ui/patterns/Section.svelte";
import Icon, { type IconName } from "$ui/primitives/Icon.svelte";
import Link from "$ui/primitives/Link.svelte";
import type { Settings } from "../api";
import Brand from "../components/Brand.svelte";
import RouteLink from "../components/RouteLink.svelte";
import RouteSkeleton from "../components/RouteSkeleton.svelte";
import { project } from "../project";
import { openTelegramLink } from "../telegram";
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
    if (
        c.caption.strip ||
        c.caption.removeLinks ||
        c.caption.removeMentions ||
        c.caption.prepend ||
        c.caption.append ||
        c.caption.replace.length
    )
        out.push("keyword");
    if (c.protectContent || c.silent || c.removeButtons || c.splitAlbums)
        out.push("gear");
    return out;
}

const plural = (n: number, one: string, many = `${one}s`) =>
    `${n} ${n === 1 ? one : many}`;
</script>

<Screen>
    <Hero title="chathop">
        {#snippet media()}<Brand name="mark" size={48} />{/snippet}
        {#snippet lede()}
            {#if loading}
                &nbsp;
            {:else if routes.length}
                {plural(grouped.length, "source")} · {plural(routes.length, "destination")}
            {:else}
                {project.tagline}
            {/if}
        {/snippet}
    </Hero>

    {#if error}
        <Alert>{error}</Alert>
    {/if}

    <Section>
        <Row label="Add forwarding" tone="accent" onclick={onpick}>
            {#snippet leading()}<Icon name="plus" size={22} />{/snippet}
        </Row>
        {#if loading}
            <RouteSkeleton destinations={2} />
            <RouteSkeleton />
        {:else}
            {#each grouped as [source, dests] (source)}
                <RouteLink
                    sourceChatId={source}
                    sourceName={dests[0].sourceName}
                    routes={dests}
                    {marks}
                    {onopen}
                />
            {/each}
        {/if}
    </Section>

    <Section title="This bot">
        <Row label="How it works" chevron onclick={onhelp}>
            {#snippet leading()}<Icon name="help" size={19} />{/snippet}
        </Row>
        {#if settings?.isAdmin}
            <Row label="Bot settings" chevron onclick={onbot}>
                {#snippet leading()}<Icon name="gear" size={19} />{/snippet}
            </Row>
        {/if}
    </Section>

    <PageFooter>
        Free and open source ·
        <Link href={project.repo}>Source on GitHub</Link> ·
        <Link onclick={() => openTelegramLink("https://t.me/vipercommunity")}
            >Community</Link
        >
    </PageFooter>
</Screen>

<script module lang="ts">
import type { IconName } from "$ui/primitives/Icon.svelte";
import type { Pane } from "../router";

export const META: Record<Pane, { title: string; icon: IconName; lede: string }> = {
    delivery: {
        title: "Delivery",
        icon: "forward",
        lede: "How I send messages to this destination.",
    },
    filters: {
        title: "Filters",
        icon: "filter",
        lede: "Which messages I send to this destination.",
    },
    caption: {
        title: "Caption",
        icon: "edit",
        lede: "What I change in a caption before I send it.",
    },
    allow: {
        title: "Allow only",
        icon: "allow",
        lede: "Only messages matching one of these rules are forwarded. With no rules, everything is.",
    },
    block: {
        title: "Never forward",
        icon: "block",
        lede: "Messages matching any rule here are dropped, even when an allow rule matched them.",
    },
    replace: {
        title: "Find and replace",
        icon: "replace",
        lede: "Rewrites the caption before it is sent. Formatting is kept and re-aligned around your edits.",
    },
    text: {
        title: "Added text",
        icon: "keyword",
        lede: "Text of your own around the caption. Each part goes on its own line.",
    },
    activity: {
        title: "Activity",
        icon: "stats",
        lede: "What I delivered to this destination, what its rules skipped, and what did not arrive.",
    },
    test: {
        title: "Try your rules",
        icon: "tryout",
        lede: "Run a message past the rules of this destination, including the edits you have not saved yet.",
    },
};
</script>

<script lang="ts">
import type { Snippet } from "svelte";
import Footnote from "$ui/patterns/Footnote.svelte";
import Hero from "$ui/patterns/Hero.svelte";
import MainButton from "$ui/patterns/MainButton.svelte";
import Section from "$ui/patterns/Section.svelte";
import Sheet from "$ui/patterns/Sheet.svelte";
import Icon from "$ui/primitives/Icon.svelte";
import Textarea from "$ui/primitives/Textarea.svelte";
import type { RouteConfig } from "../types";
import ReplaceList from "./ReplaceList.svelte";
import RuleList from "./RuleList.svelte";
import RuleTester from "./RuleTester.svelte";

let {
    pane,
    config = $bindable(),
    from,
    covered = false,
    dirty,
    saving,
    onsave,
    children,
}: {
    pane: Pane;
    config: RouteConfig;
    from: string;
    /** Another pane is on top. */
    covered?: boolean;
    dirty: boolean;
    saving: boolean;
    /** The whole destination, from whichever page the edit was made on. */
    onsave: () => void;
    /** The rows of a page the editor fills itself. */
    children?: Snippet;
} = $props();

const meta = $derived(META[pane]);
</script>

<Sheet {covered}>
    <Hero title={meta.title}>
        {#snippet media()}<Icon name={meta.icon} size={48} />{/snippet}
        {#snippet lede()}{meta.lede}{/snippet}
    </Hero>

    {#if children}
        {@render children()}
    {:else if pane === "test"}
        <RuleTester {config} {from} />
    {:else if pane === "text"}
        <Section title="Around the caption" compact>
            <Textarea
                bind:value={config.caption.prepend}
                label="Line above the caption"
                placeholder="Line above the caption"
            />
            <Textarea
                bind:value={config.caption.append}
                label="Line below the caption"
                placeholder="Line below the caption"
            />
            {#snippet note()}
                <Footnote>
                    Spacing is kept exactly as you type it. Leave a box empty to
                    add nothing there.
                </Footnote>
            {/snippet}
        </Section>
    {:else if pane === "replace"}
        <ReplaceList bind:rules={config.caption.replace} />
    {:else if pane === "allow"}
        <RuleList bind:rules={config.filters.whitelist} />
    {:else}
        <RuleList bind:rules={config.filters.blacklist} />
    {/if}

    {#if dirty}
        <MainButton label="Save" busy={saving} onclick={onsave} />
    {/if}
</Sheet>

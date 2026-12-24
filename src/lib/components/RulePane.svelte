<script lang="ts">
import BottomBar from "$ui/patterns/BottomBar.svelte";
import Footnote from "$ui/patterns/Footnote.svelte";
import Hero from "$ui/patterns/Hero.svelte";
import Section from "$ui/patterns/Section.svelte";
import Sheet from "$ui/patterns/Sheet.svelte";
import Icon, { type IconName } from "$ui/primitives/Icon.svelte";
import Textarea from "$ui/primitives/Textarea.svelte";
import type { RulePane as Pane } from "../router";
import type { RouteConfig } from "../types";
import ReplaceList from "./ReplaceList.svelte";
import RuleList from "./RuleList.svelte";
import RuleTester from "./RuleTester.svelte";

let {
    pane,
    config = $bindable(),
    from,
    onclose,
}: {
    pane: Pane;
    config: RouteConfig;
    from: string;
    onclose: () => void;
} = $props();

const META: Record<Pane, { title: string; icon: IconName; lede: string }> = {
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
    test: {
        title: "Try your rules",
        icon: "tryout",
        lede: "Run a message past the rules on this screen, including the edits you have not saved yet.",
    },
};

const meta = $derived(META[pane]);
</script>

<Sheet>
    <Hero title={meta.title}>
        {#snippet media()}<Icon name={meta.icon} size={48} />{/snippet}
        {#snippet lede()}{meta.lede}{/snippet}
    </Hero>

    {#if pane === "test"}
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

    <BottomBar label="Done" onclick={onclose} />
</Sheet>

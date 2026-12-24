<script lang="ts">
import Expand from "$ui/patterns/Expand.svelte";
import Footnote from "$ui/patterns/Footnote.svelte";
import Hero from "$ui/patterns/Hero.svelte";
import Row from "$ui/patterns/Row.svelte";
import Section from "$ui/patterns/Section.svelte";
import Sheet from "$ui/patterns/Sheet.svelte";
import Avatar from "$ui/primitives/Avatar.svelte";
import Icon from "$ui/primitives/Icon.svelte";
import AppFooter from "../components/AppFooter.svelte";
import Steps, { type Step } from "../components/Steps.svelte";
import SyntaxList from "../components/SyntaxList.svelte";

const steps: Step[] = [
    {
        icon: "channel",
        title: "Add me to both chats",
        text: "In a channel, make me an admin: I need it to see posts, and to send them.",
    },
    {
        icon: "plus",
        title: "Tap Add forwarding",
        text: "Pick the chat to copy from, then the one to send to. You must be an admin of the second.",
    },
    {
        icon: "forward",
        title: "I send every new message across",
        text: "Open the forward to skip some messages, or to change their text on the way.",
    },
];

const chatFormats: [string, string][] = [
    ["-1001234567890", "Chat id of a channel or supergroup"],
    ["-123456789", "Chat id of a small group not yet upgraded"],
    ["123456789", "Your own user id: your private chat with me"],
    ["@mychannel", "Username"],
    ["t.me/mychannel", "Link to a public chat"],
    ["t.me/mychannel/42", "Link to a message — the chat is taken from it"],
    ["t.me/c/1234567890/42", "Message link in a private chat"],
];

const commands: [string, string][] = [
    ["/settings", "Open this app"],
    ["/set", "Pick the two chats from a list"],
    ["/set (source) (destination)", "Add one without the picker"],
    ["/rm (source) (destination)", "Remove one destination"],
    ["/rm (source)", "Remove every destination for a source"],
    ["/get", "List everything"],
    ["/get (source)", "List one source's destinations"],
    ["/reload", "Refresh chat names, and restart anything that works again"],
    ["/cancel", "Stop a half-finished /set"],
    ["/news on|off", "Choose whether I send you news"],
    ["/claim", "Take charge of this bot, or take it back with its token"],
];

const faq = [
    {
        q: "Nothing is being forwarded",
        a: "Check that I am in the source chat. In a channel I have to be an admin to see its posts. Then look at the forward itself: one that has stopped says why on its own page.",
    },
    {
        q: "An album arrived as separate messages",
        a: "Check that Split albums is off for that forward. Otherwise its filters let only some items through, or the items reached me too far apart to be sent as one.",
    },
    {
        q: "Who can see my forwards?",
        a: "Only you. Everyone using this bot has their own, and nobody else's are visible to you.",
    },
    {
        q: "What happens to formatting?",
        a: "Bold, links and the rest are kept, even when I change the caption.",
    },
];

const lists = [
    {
        id: "commands",
        label: "Commands",
        description: "What you can type in our chat",
        items: commands,
    },
    {
        id: "formats",
        label: "Ways to name a chat",
        description: "Any of these will do, wherever I ask for one",
        items: chatFormats,
    },
];

const open = $state<Record<string, boolean>>({});
</script>

{#snippet opener(id: string, label: string, description = "")}
    <Row
        {label}
        {description}
        aria-expanded={!!open[id]}
        aria-controls={id}
        onclick={() => (open[id] = !open[id])}
    >
        {#snippet aside()}<Icon name="arrow" size={14} />{/snippet}
    </Row>
{/snippet}

<Sheet>
    <Hero title="Help">
        {#snippet media()}<Avatar name="?" seed={2} size="var(--ui-media)" />{/snippet}
        {#snippet lede()}Three steps to set up. After that it runs by itself.{/snippet}
    </Hero>

    <Section>
        <Steps {steps} />
    </Section>

    <Section title="Questions">
        {#each faq as item, i (item.q)}
            {const id = $derived(`answer-${i}`)}
            {@render opener(id, item.q)}
            <Expand {id} open={!!open[id]}>
                <Footnote>{item.a}</Footnote>
            </Expand>
        {/each}
    </Section>

    <Section title="Look it up">
        {#each lists as { id, label, description, items } (id)}
            {@render opener(id, label, description)}
            <Expand {id} open={!!open[id]}>
                <SyntaxList {items} />
            </Expand>
        {/each}
    </Section>

    <AppFooter />
</Sheet>

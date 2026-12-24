<script lang="ts">
import Expand from "$ui/patterns/Expand.svelte";
import Footnote from "$ui/patterns/Footnote.svelte";
import Hero from "$ui/patterns/Hero.svelte";
import Row from "$ui/patterns/Row.svelte";
import Section from "$ui/patterns/Section.svelte";
import Sheet from "$ui/patterns/Sheet.svelte";
import Icon from "$ui/primitives/Icon.svelte";
import AppFooter from "../components/AppFooter.svelte";
import SyntaxList from "../components/SyntaxList.svelte";
import { project } from "../project";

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
    ["/claim", "Take charge of this bot, or take it back with its token"],
];

const adminCommands: [string, string][] = [
    [
        "/private on|off",
        "Keep the bot to yourself; everyone else's forwards pause",
    ],
    ["/transfer (user id)", "Hand the bot over, after confirming"],
];

const faq = [
    {
        q: "Nothing is being forwarded",
        a: "I have to be in the source chat, and in a channel I have to be an administrator to see posts at all. Check the destination has not stopped — a stopped forward says why on its own screen, and I message you when it happens if you let me.",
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
        a: "Bold, links and the rest survive every caption edit — offsets are recomputed around each change rather than dropped.",
    },
];

const open = $state(faq.map(() => false));
</script>

<Sheet>
    <Hero title="Help">
        {#snippet media()}<Icon name="help" size={48} />{/snippet}
        {#snippet lede()}{project.tagline}{/snippet}
    </Hero>

    <Section title="How it works">
        <Row
            icon="channel"
            label="Add me to the chat you want to copy from"
            description="In a channel, make me an admin so I can see its posts"
        />
        <Row
            icon="forward"
            label="Tell me where to send its messages"
            description="Tap Add forwarding and pick the two chats"
        />
        <Row
            icon="filter"
            label="I send every new message across"
            description="You can skip some messages or change their text first"
        />
    </Section>

    <Section title="Naming a chat">
        <SyntaxList items={chatFormats} />
        {#snippet note()}
            <Footnote>Anywhere a chat is expected, any of these will do.</Footnote>
        {/snippet}
    </Section>

    <Section title="Commands">
        <SyntaxList items={commands} />
        {#snippet note()}
            <Footnote>
                Everyone has their own forwards. You must be an admin of the
                chat you forward into.
            </Footnote>
        {/snippet}
    </Section>

    <Section title="If you run this bot">
        <SyntaxList items={adminCommands} />
        {#snippet note()}
            <Footnote>Only whoever claimed the bot can use these.</Footnote>
        {/snippet}
    </Section>

    <Section title="Questions">
        {#each faq as item, i (item.q)}
            <Row
                label={item.q}
                aria-expanded={open[i]}
                aria-controls="answer-{i}"
                onclick={() => (open[i] = !open[i])}
            >
                {#snippet aside()}<Icon name="arrow" size={14} />{/snippet}
            </Row>
            <Expand id="answer-{i}" open={open[i]}>
                <Footnote>{item.a}</Footnote>
            </Expand>
        {/each}
    </Section>

    <AppFooter />
</Sheet>

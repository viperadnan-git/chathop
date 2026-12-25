<script lang="ts">
import Footnote from "$ui/patterns/Footnote.svelte";
import Message from "$ui/patterns/Message.svelte";
import Row from "$ui/patterns/Row.svelte";
import Section from "$ui/patterns/Section.svelte";
import Icon from "$ui/primitives/Icon.svelte";
import Input from "$ui/primitives/Input.svelte";
import Segmented from "$ui/primitives/Segmented.svelte";
import Textarea from "$ui/primitives/Textarea.svelte";
import type { MediaKind, RouteConfig } from "../../types";
import { linkParts, preview } from "./preview";

let { config, from }: { config: RouteConfig; from: string } = $props();

const KINDS = [
    { value: "text", label: "Text" },
    { value: "photo", label: "Photo" },
    { value: "document", label: "File" },
];

let body = $state("");
let kind = $state<MediaKind>("text");
let fileName = $state("");
let sender = $state("");

const { text, verdict, forwarded, dropped } = $derived(
    preview(config, { body, kind, fileName, sender }),
);
const parts = $derived(linkParts(text));

const ext = $derived(
    /\.([A-Za-z0-9]{1,8})$/.exec(fileName.trim())?.[1].toUpperCase() ??
        "Document",
);

const named = (rule: NonNullable<typeof verdict.rule>) =>
    rule.type === "keyword"
        ? `the keyword “${rule.value}”`
        : rule.type === "regex"
          ? `the pattern ${rule.pattern}`
          : rule.type === "media"
            ? "the media rule"
            : "the sender rule";
</script>

{#snippet photo()}
    <div class="photo"><Icon name="media" size={26} /></div>
{/snippet}

{#snippet said()}
    {#if kind === "document"}
        <div class="doc">
            <span class="disc"><Icon name="file" size={21} /></span>
            <span class="about">
                <span class="fname">{fileName || "A file"}</span>
                <span class="kind">{ext}</span>
            </span>
        </div>
    {/if}
    {#if text}
        <!-- On one line: it keeps the spaces in it. -->
        <span class="text">{#each parts as part}<span class={{ link: part.link }}>{part.text}</span>{/each}</span>
    {:else if kind === "text"}
        <span class="none">Your message, as it would arrive</span>
    {/if}
{/snippet}

<Section title="A message to try" compact>
    <Textarea
        bind:value={body}
        label="Message"
        placeholder="Paste or type a message"
    />
    <Row label="Sent as">
        {#snippet trailing()}
            <Segmented bind:value={kind} label="Sent as" options={KINDS} />
        {/snippet}
    </Row>
    {#if kind === "document"}
        <Input
            bind:value={fileName}
            label="File name"
            placeholder="File name, e.g. show.mkv"
        />
    {/if}
    <Input
        bind:value={sender}
        label="Sender"
        placeholder="Sender's ID or @username"
    />
    {#snippet note()}
        <Footnote>
            I find links and @usernames the way Telegram does, so this shows what
            would really happen.
        </Footnote>
    {/snippet}
</Section>

<Section title="What happens">
    <Row
        icon={verdict.pass ? "tick" : "block"}
        label={verdict.pass ? "Forwarded" : "Not forwarded"}
        tone={verdict.pass ? "accent" : "danger"}
    >
        {#snippet detail()}
            {#if verdict.slow}
                The patterns take too long on this text, so I skip it
            {:else if verdict.rule}
                {verdict.list === "block" ? "Blocked by" : "Allowed by"}
                {named(verdict.rule)}
            {:else if verdict.list === "allow"}
                No allow rule matches it
            {:else}
                Nothing blocks it, and there are no allow rules
            {/if}
        {/snippet}
    </Row>
</Section>

{#if verdict.pass}
    <Section title="How it arrives">
        {#if dropped}
            <Row icon="block" label="Nothing is sent" tone="danger">
                {#snippet detail()}
                    The rules leave this message empty, and an empty message
                    can't be sent
                {/snippet}
            </Row>
        {:else}
            <div class="chat">
                <Message
                    forwarded={forwarded ? from : undefined}
                    media={kind === "photo" ? photo : undefined}
                    children={kind !== "photo" || text ? said : undefined}
                />
            </div>
        {/if}
    </Section>
{/if}

<style>
.chat {
    padding: var(--ui-row-pad);
}
.text {
    white-space: pre-wrap;
}
.link {
    color: var(--ui-accent);
}
.none {
    color: var(--ui-muted);
}
.photo {
    display: flex;
    align-items: center;
    justify-content: center;
    width: var(--ui-message);
    max-width: 100%;
    aspect-ratio: 3 / 2;
    background: var(--ui-press);
    color: var(--ui-muted);
}
.doc {
    display: flex;
    align-items: center;
    gap: var(--ui-inline-gap);
}
.doc:not(:last-child) {
    margin-bottom: var(--ui-inline-gap);
}
.disc {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 42px;
    height: 42px;
    flex: none;
    border-radius: 50%;
    background: var(--ui-button-bg);
    color: var(--ui-on-accent);
}
.about {
    display: flex;
    flex-direction: column;
    min-width: 0;
}
.fname {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}
.kind {
    font-size: var(--ui-caption);
    color: var(--ui-muted);
}
</style>

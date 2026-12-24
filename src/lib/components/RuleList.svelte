<script lang="ts">
import { isBlankRule, ruleIssue } from "$config";
import Footnote from "$ui/patterns/Footnote.svelte";
import Item from "$ui/patterns/Item.svelte";
import Row from "$ui/patterns/Row.svelte";
import Section from "$ui/patterns/Section.svelte";
import Check from "$ui/primitives/Check.svelte";
import Icon, { type IconName } from "$ui/primitives/Icon.svelte";
import IconButton from "$ui/primitives/IconButton.svelte";
import Input from "$ui/primitives/Input.svelte";
import Segmented from "$ui/primitives/Segmented.svelte";
import Toggle from "$ui/primitives/Toggle.svelte";
import {
    type MatchTarget,
    MEDIA_KINDS,
    type MediaKind,
    type Rule,
} from "../types";

let { rules = $bindable([]) }: { rules: Rule[] } = $props();

const id = $props.id();

const TYPES: {
    type: Rule["type"];
    label: string;
    what: string;
    icon: IconName;
}[] = [
    {
        type: "keyword",
        label: "Keyword",
        what: "A word or phrase in the message",
        icon: "keyword",
    },
    {
        type: "regex",
        label: "Pattern",
        what: "A regular expression, for what a keyword cannot express",
        icon: "replace",
    },
    {
        type: "media",
        label: "Media type",
        what: "Photos, videos, documents and the rest",
        icon: "media",
    },
    {
        type: "sender",
        label: "Sender",
        what: "Who posted it, or who it came from",
        icon: "owner",
    },
];

const LABELS = Object.fromEntries(
    TYPES.map((t) => [t.type, t.label]),
) as Record<Rule["type"], string>;

const KIND_LABELS: Record<MediaKind, string> = {
    text: "Text",
    photo: "Photo",
    video: "Video",
    animation: "GIF",
    audio: "Audio",
    document: "File",
    sticker: "Sticker",
    voice: "Voice message",
    video_note: "Video message",
    poll: "Poll",
    contact: "Contact",
    location: "Location",
    dice: "Dice",
    paid_media: "Paid media",
};

function add(type: Rule["type"]) {
    const blank: Record<Rule["type"], Rule> = {
        keyword: {
            type: "keyword",
            value: "",
            caseSensitive: false,
            target: "text",
        },
        regex: {
            type: "regex",
            pattern: "",
            caseSensitive: false,
            target: "text",
        },
        media: { type: "media", kinds: ["photo"] },
        sender: { type: "sender", ids: [], usernames: [] },
    };
    rules = [...rules, blank[type]];
}

const remove = (i: number) => (rules = rules.filter((_, n) => n !== i));

// What was typed, not what it parsed to: a half-typed "@bo," normalises to
// something shorter, and rewriting the box mid-edit sends the caret to the end.
const typed = new WeakMap<object, string>();

const senderText = (rule: Extract<Rule, { type: "sender" }>) =>
    typed.get(rule) ?? [...rule.ids.map(String), ...rule.usernames].join(", ");

function setSender(rule: Extract<Rule, { type: "sender" }>, raw: string) {
    typed.set(rule, raw);
    const parts = raw
        .split(",")
        .map((p) => p.trim())
        .filter(Boolean);
    rule.ids = parts.filter((p) => /^-?\d+$/.test(p)).map(Number);
    rule.usernames = parts.filter((p) => !/^-?\d+$/.test(p));
}

function toggleKind(rule: Extract<Rule, { type: "media" }>, kind: MediaKind) {
    rule.kinds = rule.kinds.includes(kind)
        ? rule.kinds.filter((k) => k !== kind)
        : [...rule.kinds, kind];
}
</script>

{#snippet textOptions(rule: Extract<Rule, { target: MatchTarget }>)}
    <Row label="Match against">
        {#snippet trailing()}
            <Segmented
                bind:value={rule.target}
                label="Match against"
                options={[
                    { value: "text", label: "Text" },
                    { value: "filename", label: "File name" }
                ]}
            />
        {/snippet}
    </Row>
    <Row label="Match case">
        {#snippet trailing()}
            <Toggle bind:checked={rule.caseSensitive} label="Match case" />
        {/snippet}
    </Row>
{/snippet}

{#each rules as rule, i (i)}
    {const blank = $derived(isBlankRule(rule))}
    {const issue = $derived(blank ? null : ruleIssue(rule))}
    {const field = $derived({
        status: issue ? "error" : "",
        // A keyword that is fine has no note.
        describedby:
            issue || blank || rule.type !== "keyword"
                ? `${id}-${i}`
                : undefined,
    } as const)}

    <Section title={`#${i + 1} ${LABELS[rule.type]}`} compact>
        {#snippet trailing()}
            <IconButton
                name="trash"
                tone="danger"
                label="Remove rule {i + 1}"
                onclick={() => remove(i)}
            />
        {/snippet}

        {#if rule.type === "keyword"}
            <Input
                bind:value={rule.value}
                label="Keyword"
                placeholder={rule.target === "filename"
                    ? "Part of a file name"
                    : "Word or phrase"}
                {...field}
            />
            {@render textOptions(rule)}
        {:else if rule.type === "regex"}
            <Input
                bind:value={rule.pattern}
                label="Pattern"
                mono
                placeholder={rule.target === "filename"
                    ? "\\.(mkv|avi)$"
                    : "t\\.me/\\w+"}
                {...field}
            />
            {@render textOptions(rule)}
        {:else if rule.type === "media"}
            <Item>
                <fieldset
                    aria-label="Media types"
                    aria-describedby={field.describedby}
                >
                    {#each MEDIA_KINDS as kind (kind)}
                        <Check
                            row
                            label={KIND_LABELS[kind as MediaKind]}
                            bind:checked={
                                () => rule.kinds.includes(kind),
                                () => toggleKind(rule, kind)
                            }
                        />
                    {/each}
                </fieldset>
            </Item>
        {:else}
            <Input
                value={senderText(rule)}
                label="Sender"
                mono
                placeholder="Ids or @usernames, comma separated"
                oninput={(v) => setSender(rule, v)}
                {...field}
            />
        {/if}

        {#snippet note()}
            {#if issue}
                <Footnote id={field.describedby} tone="danger">{issue}</Footnote>
            {:else if blank}
                <Footnote id={field.describedby}>
                    Not filled in yet, so it is dropped when you save.
                </Footnote>
            {:else if rule.type === "regex"}
                <Footnote id={field.describedby}>
                    A JavaScript regular expression. I refuse lookarounds,
                    inline flags like (?i:a), references like \1, and
                    repeated groups that can match nothing, like (a*)*.
                </Footnote>
            {:else if rule.type === "media"}
                <Footnote id={field.describedby}>
                    Tap a kind to include or exclude it.
                </Footnote>
            {:else if rule.type === "sender"}
                <Footnote id={field.describedby}>
                    Matches the author, the channel a post was sent as, and — for
                    a forwarded message — who it originally came from.
                </Footnote>
            {/if}
        {/snippet}
    </Section>
{/each}

<Section title={rules.length ? "Add another rule" : "Add a rule"}>
    {#each TYPES as t (t.type)}
        <Row label={t.label} description={t.what} tone="accent" chevron onclick={() => add(t.type)}>
            {#snippet leading()}<Icon name={t.icon} size={19} />{/snippet}
        </Row>
    {/each}
</Section>

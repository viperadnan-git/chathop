<script lang="ts">
import { relativeTime } from "../types";
import Copy from "./Copy.svelte";

// What an error said, word for word, and the hour it last did: one entry of
// a list in a Card.
let { text, at, hour }: { text: string; at: number; hour: number } = $props();

const when = $derived(
    at < hour
        ? // The middle of its hour: the start would read an hour too old.
          relativeTime(new Date((at + 0.5) * 3_600_000).toISOString())
        : "this hour",
);
const context = $derived(
    `Error: ${text}\nLast seen: ${new Date(at * 3_600_000).toISOString().slice(0, 13)}:00 UTC`,
);
</script>

<div class="said">
    <span class="text">{text}</span>
    <span class="when">
        Last seen {when}
        <Copy text={context} label="Copy the error" />
    </span>
</div>

<style>
.said {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: var(--ui-gap) var(--ui-gutter);
}
.said:not(:last-child) {
    box-shadow: inset 0 -1px 0 var(--ui-separator);
}
.text {
    font-size: var(--ui-note);
    line-height: 1.35;
    /* An error can be one long token: an id, a file name. */
    overflow-wrap: anywhere;
}
.when {
    display: flex;
    align-items: center;
    gap: calc(var(--ui-gap) / 2);
    font-size: var(--ui-caption);
    color: var(--ui-muted);
}
</style>

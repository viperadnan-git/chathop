<script lang="ts">
import Row from "$ui/patterns/Row.svelte";
import { relativeTime } from "../types";
import Copy from "./Copy.svelte";

// What an error said, word for word, and the hour it last did: one entry of
// a list in a Section.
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

<Row label={text}>
    {#snippet detail()}
        <span class="when">
            Last seen {when}
            <Copy text={context} label="Copy the error" />
        </span>
    {/snippet}
</Row>

<style>
.when {
    display: flex;
    align-items: center;
    gap: calc(var(--ui-gap) / 2);
}
</style>

<script lang="ts">
import type { Snippet } from "svelte";

let {
    title,
    trailing,
    tight = false,
    compact = false,
    children,
    note,
}: {
    title?: string;
    /** Beside the title: a Select, a TextButton. Gets the heading, for the
     * Select's `anchor`. */
    trailing?: Snippet<[HTMLElement | undefined]>;
    /** Closer to the section above: settings that belong together. */
    tight?: boolean;
    /** Squarer corners: a token, a form of several fields, a list of what
     * was made here. */
    compact?: boolean;
    children: Snippet;
    /** Footnotes, under the card. */
    note?: Snippet;
} = $props();

let heading: HTMLElement | undefined = $state();
</script>

<section class={["ui-section", { headed: title || trailing, tight }]}>
    {#if title || trailing}
        <div class="heading" bind:this={heading}>
            {#if title}<h2>{title}</h2>{/if}
            {#if trailing}<div class="trailing">{@render trailing(heading)}</div>{/if}
        </div>
    {/if}
    <div class={["ui-card", { compact }]}>{@render children()}</div>
    {@render note?.()}
</section>

<style>
/* A column of its own: a card's and a note's margins never collapse. */
.ui-section {
    display: flex;
    flex-direction: column;
}
/* A note's own room is all there is between two tight sections. live */
.tight:not(:first-child) {
    margin-top: calc(var(--ui-note-gap) - var(--ui-section-gap));
}
:global(.ui-section:has(> .ui-footnote)) + .tight {
    margin-top: calc(-1 * var(--ui-section-gap));
}
.heading {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 9px var(--ui-heading-pad);
}
h2 {
    flex: 1;
    min-width: 0;
    margin: 0;
    font-size: var(--ui-heading);
    font-weight: var(--ui-weight-heading);
    line-height: 28px;
    overflow-wrap: anywhere;
}
.trailing {
    display: flex;
    align-items: center;
    gap: 20px;
    min-width: 0;
    max-width: 60%;
    margin-left: auto;
}
.ui-card {
    overflow: hidden;
    border-radius: var(--ui-r-card);
    background: var(--ui-card);
}
.compact {
    border-radius: var(--ui-r-card-compact);
}
/* The last row keeps the room of its separator. live */
.ui-card:has(> :global(:is(.ui-row, .ui-item):last-child)) {
    margin-bottom: 1px;
}
</style>

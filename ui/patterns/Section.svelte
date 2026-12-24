<script lang="ts">
import type { Snippet } from "svelte";

let {
    title,
    trailing,
    tight = false,
    children,
    note,
}: {
    title?: string;
    /** Beside the title: a Select, a TextButton. */
    trailing?: Snippet;
    /** Closer to the section above: settings that belong together. */
    tight?: boolean;
    children: Snippet;
    /** Footnotes, under the card. */
    note?: Snippet;
} = $props();
</script>

<section class={["ui-section", { headed: title || trailing, tight }]}>
    {#if title || trailing}
        <div class="heading">
            {#if title}<h2>{title}</h2>{/if}
            {#if trailing}<div class="trailing">{@render trailing()}</div>{/if}
        </div>
    {/if}
    <div class="ui-card">{@render children()}</div>
    {@render note?.()}
</section>

<style>
.ui-section {
    --closer: 0px;
    display: flex;
    flex-direction: column;
    margin-top: calc(-1 * var(--closer));
}
.tight:not(:first-child) {
    --closer: calc(var(--ui-section-gap) - var(--ui-gap)); /* s09 s11 */
}
.heading {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 28px;
    margin-bottom: 8px;
    padding: 0 12px;
}
h2 {
    flex: 1;
    min-width: 0;
    margin: -1px 0 1px;
    font-size: var(--ui-heading);
    font-weight: var(--ui-weight-heading);
    line-height: 28px;
    overflow-wrap: anywhere;
}
.trailing {
    display: flex;
    align-items: center;
    flex-shrink: 0;
    gap: 8px;
    margin: -1px 0 1px auto; /* with the heading's text */
}
/* Its padding hangs past the edge the text lines up with. */
.trailing > :global(.ui-text-button:last-child) {
    margin-right: -12px;
}
/* Under text a card is closer, and a heading further. s06 s08 */
:global(.ui-section:has(> .ui-footnote)) + .ui-section {
    margin-top: calc(-1px - var(--closer));
}
:global(.ui-hero) + .headed {
    margin-top: 10px;
}
:global(.ui-section:has(> .ui-footnote)) + .headed {
    margin-top: calc(9px - var(--closer));
}
.ui-card {
    overflow: hidden;
    border-radius: var(--ui-r-card);
    background: var(--ui-card);
}
/* The last row keeps the room of its separator. s03 s11 */
.ui-card:has(> :global(.ui-row:last-child)) {
    margin-bottom: 1px;
}
.ui-card + :global(.ui-footnote) {
    margin-top: 7px;
}
/* A field in the card, not a row of it. s02 */
.ui-card > :global(.ui-secret-field) {
    margin: var(--ui-row-pad) var(--ui-row-pad) 0;
}
.ui-card > :global(.ui-secret-field:last-child) {
    margin-bottom: var(--ui-row-pad);
}
</style>

<script lang="ts">
import type { Snippet } from "svelte";

let {
    title,
    trailing,
    children,
    note,
}: {
    title?: string;
    /** Beside the title: a Select, a TextButton. */
    trailing?: Snippet;
    children: Snippet;
    /** Footnotes, under the card. */
    note?: Snippet;
} = $props();
</script>

<section class={["ui-section", { headed: title || trailing }]}>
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
    margin-left: auto;
}
/* Its padding hangs past the edge the text lines up with. */
.trailing > :global(.ui-text-button:last-child) {
    margin-right: -12px;
}
/* A heading keeps further from text than from a card. s02 s06 */
:global(.ui-hero) + .headed,
:global(.ui-section:has(> .ui-footnote)) + .headed {
    margin-top: 8px;
}
.ui-card {
    overflow: hidden;
    border-radius: var(--ui-r-card);
    background: var(--ui-card);
}
/* A field in the card, not a row of it. s02 */
.ui-card > :global(.ui-secret-field) {
    margin: var(--ui-row-pad) var(--ui-row-pad) 0;
}
.ui-card > :global(.ui-secret-field:last-child) {
    margin-bottom: var(--ui-row-pad);
}
</style>

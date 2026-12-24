<script lang="ts">
import type { Snippet } from "svelte";
import Badge from "../primitives/Badge.svelte";
import Icon from "../primitives/Icon.svelte";
import { impact } from "../telegram/haptics";

let {
    label,
    badge,
    aside,
    description = "",
    detail,
    value = "",
    valueTone = "",
    strong = false,
    chevron = false,
    tone = "",
    disabled = false,
    leading,
    trailing,
    onclick,
}: {
    label: string;
    badge?: string;
    /** Muted, straight after the label: a word, a count and a caret. */
    aside?: Snippet;
    description?: string;
    /** In place of description, for text that changes: see StableText. */
    detail?: Snippet;
    value?: string;
    /** Muted by default. plain: like the label. accent: an action
     * rather than a reading. */
    valueTone?: "" | "plain" | "danger" | "accent";
    /** A name, not a setting. */
    strong?: boolean;
    chevron?: boolean;
    tone?: "" | "accent" | "danger";
    disabled?: boolean;
    /** An Icon of 19, or an Avatar. */
    leading?: Snippet;
    trailing?: Snippet;
    onclick?: () => void;
} = $props();
</script>

<svelte:element
    this={onclick ? "button" : "div"}
    type={onclick ? "button" : undefined}
    role={onclick ? "button" : undefined}
    class={["ui-row", tone, { tappable: onclick, disabled }]}
    disabled={onclick ? disabled : undefined}
    onclick={onclick
        ? () => {
              impact();
              onclick();
          }
        : undefined}
>
    {#if leading}<span class="leading">{@render leading()}</span>{/if}

    <span class="text">
        <span class={["label", { strong }]}>
            {label}
            {#if badge}<span class="badge"><Badge label={badge} /></span>{/if}
            {#if aside}<span class="aside">{@render aside()}</span>{/if}
        </span>
        {#if detail}
            <span class="description">{@render detail()}</span>
        {:else if description}
            <span class="description">{description}</span>
        {/if}
    </span>

    {#if trailing}
        <span class="trailing">{@render trailing()}</span>
    {/if}

    {#if value || chevron}
        <span class="end {valueTone}">
            {#if value}<span class="value">{value}</span>{/if}
            {#if chevron}
                <span class="chevron"><Icon name="next" size={18} /></span>
            {/if}
        </span>
    {/if}
</svelte:element>

<style>
/* content-box: the separator adds to the row's height, as in BotFather. */
.ui-row {
    display: flex;
    align-items: center;
    gap: 8px;
    box-sizing: content-box;
    width: calc(100% - 2 * var(--ui-row-pad));
    min-height: calc(var(--ui-row) - 18px);
    padding: 9px var(--ui-row-pad);
    text-align: left;
    transition: background-color var(--ui-swift) var(--ui-ease);
}
.ui-row:not(:last-child) {
    border-bottom: 1px solid var(--ui-separator);
}
@media (hover: hover) and (pointer: fine) {
    .tappable:hover:not(:disabled) {
        background: var(--ui-hover);
    }
}
.tappable:is(:active, :global(.ui-pressed *)):not(:disabled) {
    background: var(--ui-press);
    transition-duration: 0s;
    transition-delay: var(--ui-press-delay);
}
.disabled {
    opacity: var(--ui-disabled);
    cursor: default;
}
.leading {
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
}
/* Glyphs of any size share a centre, and the labels beside them an edge. */
.leading:has(> :global(svg)) {
    width: 26px;
    height: 24px;
    margin-right: 6px;
}
/* An avatar makes the row 52, not 42 and a bit. s01 */
.ui-row:has(> .leading > :global(.ui-avatar)) {
    min-height: calc(var(--ui-row-tall) - 14px);
    padding-block: 7px;
}
.ui-row:has(> .leading > :global(.ui-avatar)) .text {
    margin-block: 0;
}
.ui-row:has(> .leading > :global(.ui-avatar)) .label {
    line-height: 18px;
}
/* BotFather's text sits a pixel above the middle. */
.text {
    flex: 1;
    min-width: 0;
    margin-block: -1px 1px;
    display: flex;
    flex-direction: column;
    overflow-wrap: anywhere;
}
.label {
    font-size: var(--ui-body);
    line-height: 20px;
}
.strong {
    font-weight: var(--ui-weight-button);
}
.badge {
    margin-left: 4px;
}
.aside {
    margin-left: 4px;
    color: var(--ui-muted);
    font-weight: 400;
}
.aside > :global(.ui-icon) {
    margin-left: 2px;
    vertical-align: -2.5px;
}
.description {
    color: var(--ui-muted);
    font-size: var(--ui-caption);
    line-height: 18px;
}
.trailing {
    display: flex;
    align-items: center;
    flex-shrink: 0;
    gap: 8px;
}
/* A toggle sits nearer the edge than text does. s07 */
.trailing:has(> :global(.ui-toggle:last-child)):last-child {
    margin-right: -5px;
}
.end {
    display: flex;
    align-items: center;
    flex-shrink: 0;
    max-width: 50%;
    color: var(--ui-muted);
}
.value {
    min-width: 0;
    margin-block: -1px 1px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
}
/* A value alone ends nearer the edge. s11 */
.end:not(:has(> .chevron)) {
    margin-right: -2px;
}
/* The glyph's box is wider than its ink. */
.chevron {
    display: flex;
    flex-shrink: 0;
    margin: 0 -6.5px 0 -1.5px;
    color: color-mix(in srgb, var(--ui-muted) 72%, var(--ui-card));
}
.end.plain {
    color: var(--ui-text);
}
.end.danger {
    color: var(--ui-danger);
}
.end.accent,
.end.accent .chevron {
    color: var(--ui-accent);
}
.end.accent .value {
    font-weight: var(--ui-weight-button);
}
.accent > .leading,
.accent .label {
    color: var(--ui-accent);
}
.danger > .leading,
.danger .label {
    color: var(--ui-danger);
}
</style>

<script lang="ts">
import Row from "../patterns/Row.svelte";
import { selection } from "../telegram/haptics";
import Icon from "./Icon.svelte";

let {
    checked = $bindable(),
    label,
    row = false,
    onchange,
}: {
    checked?: boolean;
    label: string;
    /** A line in a card, one of a list. */
    row?: boolean;
    onchange?: (checked: boolean) => void;
} = $props();
</script>

{#snippet control()}
    <input
        type="checkbox"
        bind:checked
        aria-label={label}
        onchange={() => {
            selection();
            onchange?.(!!checked);
        }}
    />
    <span class="box"><Icon name="tick" size={row ? 16 : 14} /></span>
{/snippet}

{#if row}
    <Row {label}>
        {#snippet leading()}
            <span class="ui-check row">{@render control()}</span>
        {/snippet}
    </Row>
{:else}
    <!-- biome-ignore lint/a11y/noLabelWithoutControl: the snippet renders its input -->
    <label class="ui-check page">
        {@render control()}
        <span>{label}</span>
    </label>
{/if}

<style>
/* On the page, not in a card: its box starts on a note's edge. */
.page {
    position: relative;
    display: inline-flex;
    align-items: flex-start;
    gap: var(--ui-inline-gap);
    padding: 12px var(--ui-row-pad);
    font-size: var(--ui-note);
    line-height: 20px;
    color: var(--ui-muted);
    cursor: pointer;
}
input {
    position: absolute;
    width: 0;
    height: 0;
    margin: 0;
    opacity: 0;
}
/* All of the row, whose text is not a label. */
.row input {
    inset: 0;
    width: 100%;
    height: 100%;
    cursor: pointer;
}
/* One line tall, so it stays on the first. */
.box {
    flex: none;
    display: grid;
    place-items: center;
    width: 20px;
    height: 20px;
    --ring: color-mix(in srgb, var(--ui-muted) 55%, transparent);
    box-shadow: inset 0 0 0 1.6px var(--ring);
    border-radius: var(--ui-r-button);
    background: var(--ui-card);
    color: var(--ui-on-accent);
    transition:
        background-color var(--ui-swift) var(--ui-ease),
        box-shadow var(--ui-swift) var(--ui-ease);
}
.row .box {
    width: var(--ui-icon-box);
    height: var(--ui-icon-box);
    margin: 0 2px;
    --ring: var(--ui-muted);
    border-radius: 50%;
}
.box > :global(.ui-icon) {
    transform: scale(0);
    transition: transform var(--ui-swift) var(--ui-ease);
}
input:checked + .box {
    box-shadow: inset 0 0 0 0 var(--ring);
    background: var(--ui-button-bg);
}
input:checked + .box > :global(.ui-icon) {
    transform: none;
}
input:focus-visible + .box {
    outline: 2px solid var(--ui-accent);
    outline-offset: 2px;
}
</style>

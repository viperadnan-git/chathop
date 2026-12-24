<script lang="ts">
import { selection } from "../telegram/haptics";
import Icon, { type IconName } from "./Icon.svelte";

let {
    value = $bindable(),
    options,
    label,
    icon,
    onchange,
}: {
    value?: string;
    options: { value: string; label: string }[];
    label: string;
    icon?: IconName;
    onchange?: (value: string) => void;
} = $props();

const current = $derived(options.find((option) => option.value === value));
</script>

<!-- The select lies invisible over the pill: a native one is as wide as its
     longest option, not the chosen one. -->
<div class="ui-select">
    {#if icon}<span class="icon"><Icon name={icon} size={16} /></span>{/if}
    <span class="value" aria-hidden="true">{current?.label ?? ""}</span>
    <span class="caret"><Icon name="arrow" size={16} /></span>
    <select
        bind:value
        aria-label={label}
        onchange={(event) => {
            selection();
            onchange?.(event.currentTarget.value);
        }}
    >
        {#each options as option (option.value)}
            <option value={option.value}>{option.label}</option>
        {/each}
    </select>
</div>

<style>
.ui-select {
    position: relative;
    display: inline-flex;
    align-items: center;
    flex-shrink: 0;
    max-width: 100%;
    gap: 4px;
    min-height: var(--ui-pill);
    padding: 5px 10px 6px 8px;
    border-radius: var(--ui-r-button);
    background: var(--ui-card);
    font-size: var(--ui-caption);
    font-weight: var(--ui-weight-button);
    line-height: calc(10 / 7);
}
.icon {
    color: var(--ui-muted);
}
.value {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}
.caret {
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    /* The arrow's ink; the glyph is wider and overflows it evenly. */
    width: 10px;
    height: 10px;
    color: color-mix(in srgb, var(--ui-muted) 72%, var(--ui-card));
}
/* The tap target: as tall as a row. */
select {
    position: absolute;
    inset: calc((var(--ui-pill) - var(--ui-row)) / 2) 0;
    width: 100%;
    height: var(--ui-row);
    border: 0;
    font: inherit;
    opacity: 0;
    cursor: pointer;
}
.ui-select:has(:focus-visible) {
    outline: 2px solid var(--ui-accent);
    outline-offset: 2px;
}
/* The press tint, over the fill. */
.ui-select::after {
    content: "";
    position: absolute;
    inset: 0;
    border-radius: inherit;
    background: var(--ui-press);
    opacity: 0;
    pointer-events: none;
    transition: opacity var(--ui-quick) var(--ui-ease);
}
@media (hover: hover) and (pointer: fine) {
    .ui-select:hover::after {
        background: var(--ui-hover);
        opacity: 1;
    }
}
.ui-select:active::after {
    background: var(--ui-press);
    opacity: 1;
    transition-delay: var(--ui-press-delay);
}
</style>

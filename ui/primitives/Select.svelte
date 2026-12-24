<script lang="ts">
import Row from "../patterns/Row.svelte";
import { impact, selection } from "../telegram/haptics";
import Icon, { type IconName } from "./Icon.svelte";
import Menu from "./Menu.svelte";

let {
    value = $bindable(),
    options,
    label,
    icon,
    row = false,
    action,
    anchor,
    onchange,
}: {
    value?: string;
    options: { value: string; label: string }[];
    label: string;
    icon?: IconName;
    /** A line in a card, its value at the end, not a pill beside a heading. */
    row?: boolean;
    /** Over the values: a way to add one. */
    action?: { label: string; onclick: () => void };
    /** Opens its menu under this: the heading a Section hands to `trailing`. */
    anchor?: HTMLElement;
    onchange?: (value: string) => void;
} = $props();

const id = $props.id();
let open = $state(false);

// The first value stands until one is given, as in a native select.
$effect(() => {
    if (value === undefined) value = options[0]?.value;
});

const current = $derived(options.find((option) => option.value === value));
const items = $derived([
    ...(action ? [{ ...action, tone: "accent" as const }] : []),
    ...options.map((option) => ({
        label: option.label,
        checked: option.value === value,
        onclick() {
            if (option.value === value) return;
            value = option.value;
            selection();
            onchange?.(option.value);
        },
    })),
]);
</script>

<Menu
    {id}
    bind:open
    {items}
    {label}
    {anchor}
    align={row ? "end" : "start"}
    maxHeight={row ? undefined : "234px" /* live */}
/>
{#if row}
    <Row
        {label}
        value={current?.label}
        valueTone="plain"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={id}
        onclick={() => (open = !open)}
    />
{:else}
    <button
        type="button"
        class="ui-select"
        aria-label="{label}: {current?.label ?? ''}"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={id}
        onclick={() => {
            impact("soft");
            open = !open;
        }}
    >
        {#if icon}<span class="icon"><Icon name={icon} size={16} /></span>{/if}
        <span class="value">{current?.label ?? ""}</span>
        <span class="caret"><Icon name="arrow" size={16} /></span>
    </button>
{/if}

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
.ui-select::before {
    content: "";
    position: absolute;
    inset: calc((var(--ui-pill) - var(--ui-row)) / 2) 0;
}
/* Over its menu's scrim. */
.ui-select[aria-expanded="true"] {
    z-index: var(--ui-z-dialog);
}
@media (hover: hover) and (pointer: fine) {
    .ui-select:hover {
        background: var(--ui-quiet);
    }
}
.ui-select:active {
    background: var(--ui-quiet);
    transition: background-color 0s var(--ui-press-delay);
}
.ui-select[aria-expanded="true"] {
    background: var(--ui-quiet);
}
</style>

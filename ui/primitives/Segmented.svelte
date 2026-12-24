<script lang="ts">
import { selection } from "../telegram/haptics";

let {
    value = $bindable(),
    options,
    label,
    stretch = false,
}: {
    value: string;
    options: { value: string; label: string }[];
    label: string;
    /** As wide as what holds it. */
    stretch?: boolean;
} = $props();

const active = $derived(options.findIndex((o) => o.value === value));

function pick(next: string) {
    if (next === value) return;
    value = next;
    selection();
}
</script>

<div
    class={["ui-segmented", { stretch }]}
    role="group"
    aria-label={label}
    style:--count={options.length}
    style:--at={active}
>
    {#if active >= 0}<span class="thumb"></span>{/if}
    {#each options as option (option.value)}
        <button
            type="button"
            class={{ on: value === option.value }}
            aria-pressed={value === option.value}
            onclick={() => pick(option.value)}
        >
            <span>{option.label}</span>
        </button>
    {/each}
</div>

<style>
/* A grid, so every segment is as wide as the longest: a switch must not
   resize the control under the thumb. */
.ui-segmented {
    position: relative;
    display: inline-grid;
    grid-auto-flow: column;
    grid-auto-columns: minmax(0, 1fr);
    flex-shrink: 0;
    padding: 2px;
    border-radius: var(--ui-r-field);
    /* See-through: it sits on the page or on a card. */
    background: color-mix(in srgb, var(--ui-text) 8%, transparent);
}
.stretch {
    display: grid;
}
.thumb {
    position: absolute;
    top: 2px;
    bottom: 2px;
    left: 2px;
    width: calc((100% - 4px) / var(--count));
    border-radius: var(--ui-r-button);
    background: var(--ui-card);
    box-shadow: var(--ui-thumb-shadow);
    transform: translateX(calc(var(--at) * 100%));
    transition: transform var(--ui-swift) var(--ui-ease);
}
button {
    position: relative;
    padding: 5px 13px;
    border-radius: var(--ui-r-button);
    color: var(--ui-muted);
    font-size: var(--ui-note);
    font-weight: var(--ui-weight-button);
    white-space: nowrap;
    transition: color var(--ui-swift) var(--ui-ease);
}
/* The tap area: over the track's edge, to 44px. */
button::before {
    content: "";
    position: absolute;
    inset: calc((1lh + 10px - var(--ui-tap)) / 2) 0;
}
.stretch button {
    padding-inline: 4px;
}
button > span {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
}
@media (hover: hover) and (pointer: fine) {
    button:hover:not(.on) {
        color: var(--ui-text);
    }
}
button:active:not(.on) {
    color: var(--ui-text);
    transition-duration: 0s;
    transition-delay: var(--ui-press-delay);
}
.on {
    color: var(--ui-accent);
}
</style>

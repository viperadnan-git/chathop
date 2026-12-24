<script lang="ts">
import { impact } from "../telegram/haptics";
import Icon, { type IconName } from "./Icon.svelte";

let {
    label,
    tone = "accent",
    variant = "filled",
    icon,
    disabled = false,
    busy = false,
    onclick,
}: {
    label: string;
    tone?: "accent" | "danger" | "quiet";
    /** filled: its container sets the width. inline: as wide as its label.
     * pill: small and round, for a side action. */
    variant?: "filled" | "pill" | "inline";
    icon?: IconName;
    disabled?: boolean;
    /** Shows a spinner in place of the label and takes no taps. */
    busy?: boolean;
    onclick: () => void;
} = $props();
</script>

<button
    type="button"
    class={["ui-button", tone, variant, { busy }]}
    disabled={disabled || busy}
    aria-busy={busy}
    onclick={() => {
        impact();
        onclick();
    }}
>
    <span class="content">
        {#if icon}<Icon name={icon} size={18} />{/if}
        {label}
    </span>
    {#if busy}<span class="spinner"><Icon name="spinner" size={18} /></span>{/if}
</button>

<style>
.ui-button {
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    min-height: var(--ui-button);
    padding: 12px 20px;
    border-radius: var(--ui-r-button);
    font-size: var(--ui-body);
    font-weight: var(--ui-weight-button);
    line-height: 20px;
}
.inline,
.pill {
    width: fit-content;
}
.pill {
    min-height: var(--ui-pill);
    padding: 5px 10px;
    border-radius: var(--ui-r-pill);
    font-size: var(--ui-caption);
    line-height: calc(10 / 7);
}
/* The tap area. */
.pill::before {
    content: "";
    position: absolute;
    inset: calc((var(--ui-pill) - var(--ui-tap)) / 2) 0;
}
.accent {
    background: var(--ui-button-bg);
    color: var(--ui-on-accent);
}
.danger {
    background: var(--ui-danger-bg);
    color: var(--ui-on-danger);
}
.quiet {
    background: var(--ui-quiet);
    color: var(--ui-text);
}
.content {
    display: inline-flex;
    align-items: center;
    gap: 5px;
}
/* Faded, not removed: it keeps the button's width and its name. */
.busy .content {
    opacity: 0;
}
.spinner {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
}
/* The press tint, over whichever fill the tone has. */
.ui-button::after {
    content: "";
    position: absolute;
    inset: 0;
    border-radius: inherit;
    background: var(--ui-press);
    opacity: 0;
    transition: opacity var(--ui-quick) var(--ui-ease);
}
@media (hover: hover) and (pointer: fine) {
    .ui-button:hover:not(:disabled)::after {
        background: var(--ui-hover);
        opacity: 1;
    }
}
.ui-button:is(:active, :global(.ui-pressed *)):not(:disabled)::after {
    background: var(--ui-press);
    opacity: 1;
    transition-delay: var(--ui-press-delay);
}
.ui-button:disabled {
    cursor: default;
}
.ui-button:disabled:not(.busy) {
    opacity: var(--ui-disabled);
}
</style>

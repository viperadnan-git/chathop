<script lang="ts">
import { impact } from "../telegram/haptics";
import Icon, { type IconName } from "./Icon.svelte";

let {
    name,
    label,
    tone = "accent",
    variant = "ghost",
    disabled = false,
    onclick,
}: {
    name: IconName;
    label: string;
    tone?: "accent" | "danger";
    /** ghost: the glyph alone, for a side action. normal: a tinted disc,
     * for the action the row is waiting on. */
    variant?: "ghost" | "normal";
    disabled?: boolean;
    onclick: () => void;
} = $props();
</script>

<button
    type="button"
    class="ui-icon-button {tone} {variant}"
    aria-label={label}
    {disabled}
    onclick={() => {
        impact();
        onclick();
    }}
>
    <Icon {name} size={20} />
</button>

<style>
.ui-icon-button {
    flex: none;
    display: grid;
    place-items: center;
    width: var(--ui-leading);
    height: var(--ui-leading);
    border-radius: 50%;
    transition: background-color var(--ui-swift) var(--ui-ease);
}
.accent {
    color: var(--ui-accent);
}
.danger {
    color: var(--ui-danger);
}
/* A ghost's glyph lines up with the row's text edge; its empty disc hangs
   past it. A normal button's disc is what shows, so the disc lines up. */
.ghost {
    margin-right: -8px;
}
.normal {
    background: color-mix(in srgb, currentcolor 15%, transparent);
}
.ghost:is(:active, :global(.ui-pressed *)):not(:disabled) {
    background: var(--ui-press);
    transition-duration: 0s;
    transition-delay: var(--ui-press-delay);
}
.normal:is(:active, :global(.ui-pressed *)):not(:disabled) {
    background: color-mix(in srgb, currentcolor 26%, transparent);
    transition-duration: 0s;
    transition-delay: var(--ui-press-delay);
}
@media (hover: hover) and (pointer: fine) {
    .ghost:hover:not(:disabled) {
        background: var(--ui-hover);
    }
    .normal:hover:not(:disabled) {
        background: color-mix(in srgb, currentcolor 21%, transparent);
    }
}
.ui-icon-button:disabled {
    opacity: var(--ui-disabled);
    cursor: default;
}
</style>

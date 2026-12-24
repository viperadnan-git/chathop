<script lang="ts">
import { impact } from "../telegram/haptics";

let {
    label,
    tone = "accent",
    disabled = false,
    onclick,
}: {
    label: string;
    tone?: "accent" | "danger";
    disabled?: boolean;
    onclick: () => void;
} = $props();
</script>

<button
    type="button"
    class="ui-text-button {tone}"
    {disabled}
    onclick={() => {
        impact();
        onclick();
    }}>{label}</button
>

<style>
.ui-text-button {
    flex-shrink: 0;
    min-height: var(--ui-pill);
    /* BotFather's text sits a pixel above the middle. */
    padding: 0 12px 2px;
    font-size: var(--ui-body);
    font-weight: var(--ui-weight-button);
    transition: opacity var(--ui-quick) var(--ui-ease);
}
.accent {
    color: var(--ui-accent);
}
.danger {
    color: var(--ui-danger);
}
@media (hover: hover) and (pointer: fine) {
    .ui-text-button:hover:not(:disabled) {
        opacity: var(--ui-hover-fade);
    }
}
.ui-text-button:is(:active, :global(.ui-pressed *)):not(:disabled) {
    opacity: var(--ui-press-fade);
    transition-delay: var(--ui-press-delay);
}
.ui-text-button:disabled {
    opacity: var(--ui-disabled);
    cursor: default;
}
</style>

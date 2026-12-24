<script lang="ts">
import type { Snippet } from "svelte";
import Icon from "./Icon.svelte";

let {
    label,
    leading,
    onremove,
}: {
    label: string;
    /** Before the label: an Avatar or an Icon of 16. */
    leading?: Snippet;
    /** Adds a button that takes it away. */
    onremove?: () => void;
} = $props();
</script>

<span class="ui-chip">
    {#if leading}{@render leading()}{/if}
    <span class="label">{label}</span>
    {#if onremove}
        <button type="button" aria-label="Remove {label}" onclick={onremove}>
            <Icon name="close" size={16} />
        </button>
    {/if}
</span>

<style>
.ui-chip {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    min-width: 0;
    max-width: 100%;
    padding: 2px 8px;
    border-radius: var(--ui-r-chip);
    background: var(--ui-chip);
    font-size: var(--ui-body);
    line-height: 20px;
}
.label {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}
button {
    position: relative;
    flex: none;
    border-radius: 50%;
}
/* The tap area. */
button::before {
    content: "";
    position: absolute;
    inset: calc((16px - var(--ui-tap)) / 2) -8px;
}
button:active {
    opacity: var(--ui-press-fade);
    transition: opacity 0s var(--ui-press-delay);
}
</style>

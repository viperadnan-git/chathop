<script lang="ts">
import type { Snippet } from "svelte";
import { openLink } from "../telegram";

let {
    href,
    onclick,
    arrow = false,
    children,
}: {
    href?: string;
    onclick?: () => void;
    arrow?: boolean;
    children: Snippet;
} = $props();
</script>

{#snippet content()}
    {@render children()}{#if arrow}<span class="arrow"
            >&nbsp;<svg viewBox="0 0 4 8" aria-hidden="true"
                ><path d="M.65.65 3.4 4 .65 7.35" /></svg
            ></span
        >{/if}
{/snippet}

{#if href}
    <a
        class="ui-link"
        {href}
        target="_blank"
        rel="noreferrer"
        onclick={(event) => {
            event.preventDefault();
            onclick?.();
            openLink(href);
        }}>{@render content()}</a
    >
{:else}
    <button type="button" class="ui-link" {onclick}
        >{@render content()}</button
    >
{/if}

<style>
.ui-link {
    padding: 0;
    color: var(--ui-accent);
    text-align: inherit;
    transition: opacity var(--ui-quick) var(--ui-ease);
}
@media (hover: hover) and (pointer: fine) {
    .ui-link:hover {
        opacity: var(--ui-hover-fade);
    }
}
.ui-link:is(:active, :global(.ui-pressed *)) {
    opacity: var(--ui-press-fade);
    transition-delay: var(--ui-press-delay);
}
/* The arrow never wraps to a line of its own. */
.arrow {
    white-space: nowrap;
}
svg {
    width: 4px;
    height: 8px;
    overflow: visible;
    fill: none;
    stroke: currentcolor;
    stroke-width: 1.3;
    stroke-linecap: round;
    stroke-linejoin: round;
}
</style>

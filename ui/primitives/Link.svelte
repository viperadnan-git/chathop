<script lang="ts">
import type { Snippet } from "svelte";
import { openLink } from "../telegram";
import Icon from "./Icon.svelte";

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
            >&nbsp;<Icon name="next" size={14} /></span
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
/* The glyph's box is wider than its ink. */
.arrow > :global(.ui-icon) {
    margin: 0 -4.5px;
    vertical-align: -3px;
}
</style>

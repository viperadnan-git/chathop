<script lang="ts">
import type { Snippet } from "svelte";
import Icon from "../primitives/Icon.svelte";

let {
    tone = "danger",
    children,
}: { tone?: "danger" | "info"; children: Snippet } = $props();
</script>

<div class="ui-alert {tone}" role={tone === "danger" ? "alert" : undefined}>
    <Icon name="info" />
    <p>{@render children()}</p>
</div>

<style>
.ui-alert {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    padding: 12px var(--ui-row-pad) 12px 11px;
    border-radius: var(--ui-r-card);
    background: color-mix(in srgb, currentcolor 15%, transparent);
    font-size: var(--ui-note);
    line-height: 18px;
    animation: alert-in var(--ui-swift) var(--ui-ease-out);
}
.ui-alert :global(> svg) {
    margin: -3px 0;
}
p {
    flex: 1;
    min-width: 0;
    margin: 0;
    overflow-wrap: anywhere;
}
.danger {
    color: var(--ui-danger);
}
.info {
    color: var(--ui-accent);
}
@keyframes alert-in {
    from {
        transform: translateY(-4px);
        opacity: 0;
    }
}
@media (prefers-reduced-motion: reduce) {
    .ui-alert {
        animation: none;
    }
}
</style>

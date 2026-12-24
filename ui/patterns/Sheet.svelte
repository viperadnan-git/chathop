<script lang="ts">
import type { Snippet } from "svelte";
import Screen from "./Screen.svelte";

let { covered = false, children }: { covered?: boolean; children: Snippet } =
    $props();
</script>

<div class="ui-sheet" inert={covered}>
    <Screen {covered}>{@render children()}</Screen>
</div>

<style>
/* Its own scroller: a drag past its end must not move the page beneath. */
.ui-sheet {
    --ui-screen-min: 100%;
    position: fixed;
    inset: 0;
    z-index: var(--ui-z-sheet);
    overflow-y: auto;
    overscroll-behavior: contain;
    background: var(--ui-page);
    animation: sheet-in var(--ui-slow) var(--ui-ease-sheet);
}
@keyframes sheet-in {
    from {
        transform: translateY(14px);
        opacity: 0;
    }
}
@media (prefers-reduced-motion: reduce) {
    .ui-sheet {
        animation: none;
    }
}
</style>

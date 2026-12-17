<script lang="ts">
import type { Snippet } from "svelte";
import Header from "./Header.svelte";
import Screen from "./Screen.svelte";

let {
    title,
    onback,
    backLabel = "Back",
    action,
    children,
}: {
    title: string;
    onback: () => void;
    backLabel?: string;
    action?: Snippet;
    children: Snippet;
} = $props();
</script>

<div class="ui-layer ui-sheet">
    <Header {onback} {backLabel} {title} {action} />
    <Screen underHeader>{@render children()}</Screen>
</div>

<style>
.ui-sheet {
    display: flex;
    flex-direction: column;
}
/* The screen inside fills what is left rather than demanding a viewport of
   its own — otherwise a sheet with two rows in it still scrolls. */
.ui-sheet {
    --ui-screen-min: 0;
}
.ui-sheet > :global(.ui-screen) {
    flex: 1;
}
</style>

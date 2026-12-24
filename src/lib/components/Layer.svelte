<script lang="ts">
import type { Snippet } from "svelte";
import { setCovered } from "$ui/patterns/covered";

let {
    covered,
    page = false,
    children,
}: {
    /** Another layer is on top. Reaches every BottomBar in this one, so it
     * lets go of Telegram's bottom button. */
    covered: boolean;
    /** A page over another, which needs a box of its own to cover it. */
    page?: boolean;
    children: Snippet;
} = $props();

setCovered(() => covered);
</script>

<div class={["layer", { "ui-layer": page }]} inert={covered}>
    {@render children()}
</div>

<style>
.layer {
    display: contents;
}
/* Its own box once it is a layer: contents alone cannot be one. */
.layer.ui-layer {
    display: block;
}
</style>

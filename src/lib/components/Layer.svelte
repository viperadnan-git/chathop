<script lang="ts">
import type { Snippet } from "svelte";
import { setCovered } from "$ui/patterns/covered";
import { openLayer } from "$ui/patterns/layer";

let {
    covered,
    page = false,
    children,
}: {
    /** Another layer is on top. Reaches every MainButton in this one, so it
     * lets go of Telegram's bottom button. */
    covered: boolean;
    /** A page over another, which needs a box of its own to cover it. */
    page?: boolean;
    children: Snippet;
} = $props();

setCovered(() => covered);
const id = $props.id();
const layer = openLayer(id);
</script>

<div class={["layer", { "page-layer": page }]} inert={covered} {...page ? layer : {}}>
    {@render children()}
</div>

<style>
.layer {
    display: contents;
}
/* Its own box once it is a layer: contents alone cannot be one. */
.layer.page-layer {
    display: block;
}
.layer:focus {
    outline: none;
}
</style>

<script lang="ts">
import type { Snippet } from "svelte";
import { setCovered } from "$ui/patterns/covered";

let {
    covered,
    children,
}: {
    /** Another layer is on top. Reaches every MainButton in this one, so it
     * lets go of Telegram's bottom button. */
    covered: boolean;
    children: Snippet;
} = $props();

setCovered(() => covered);
</script>

<div inert={covered}>
    {@render children()}
</div>

<style>
div {
    display: contents;
}
</style>

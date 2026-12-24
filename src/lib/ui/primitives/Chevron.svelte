<script lang="ts">
import Icon from "./Icon.svelte";

let { accent = false }: { accent?: boolean } = $props();
</script>

<span class={["ui-chevron", { accent }]}><Icon name="next" size={18} /></span>

<style>
/* In the row's end padding, so text stops at one edge beside it. The box is
   the arrow's ink; the glyph is wider and overflows it evenly. */
.ui-chevron {
    position: absolute;
    top: 0;
    bottom: 0;
    right: var(--ui-row-end);
    display: flex;
    align-items: center;
    justify-content: center;
    width: 9px;
    color: color-mix(in srgb, var(--ui-muted) 72%, var(--ui-card));
    pointer-events: none;
}
.accent {
    color: var(--ui-accent);
}
</style>

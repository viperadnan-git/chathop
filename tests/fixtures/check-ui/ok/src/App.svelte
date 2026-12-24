<script lang="ts">
import Good from "$ui/primitives/Good.svelte";
</script>

<p>App <Good /></p>

<style>
p {
    color: var(--ui-text);
}
p :global(.chat) {
    margin: 0;
}
p :global {
    b {
        margin: 0;
    }
}
</style>

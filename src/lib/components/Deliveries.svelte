<script lang="ts">
import Row from "$ui/patterns/Row.svelte";

let {
    forwarded,
    last,
}: {
    forwarded: number;
    last?: string;
} = $props();
</script>

{#if forwarded}
    <Row
        label="{forwarded.toLocaleString()} delivered"
        value="last {last ?? 'a while ago'}"
    />
{:else}
    <Row
        label="Nothing forwarded yet"
        description="Only new messages are copied, not old ones"
    />
{/if}

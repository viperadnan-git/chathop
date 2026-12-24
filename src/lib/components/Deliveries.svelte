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
    <Row label="Last forwarded" value={last ?? "a while ago"} />
    <Row label="Delivered" value={forwarded.toLocaleString()} />
{:else}
    <Row
        label="Nothing forwarded yet"
        description="Only new messages are copied, not old ones"
    />
{/if}

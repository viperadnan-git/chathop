<script lang="ts">
import ChatId from "./ChatId.svelte";
import Copy from "./Copy.svelte";

let { id }: { id: number } = $props();
</script>

<span class="cid">
    <ChatId {id} />
    <Copy text={String(id)} label="Copy chat id {id}" />
</span>

<style>
.cid {
    display: inline-flex;
    align-items: center;
    margin-top: 3px;
}
</style>

<script lang="ts">
import Avatar from "$ui/primitives/Avatar.svelte";
import { photos } from "../photos.svelte";

// The kit's Avatar for a chat: its photo, once there is one.
let {
    chatId,
    name = "",
    size,
    fault = false,
}: {
    chatId: number;
    name?: string;
    size?: string;
    /** Marks the chat a forward broke at. Its ring is --fault-ring, the
     * colour of what the avatar stands on: the page's, unless set. */
    fault?: boolean;
} = $props();

$effect(() => {
    photos.ensure(chatId);
});

// Telegram colours by the bare id; the Bot API puts -100 before a channel's.
const seed = $derived(Number(String(chatId).replace(/^-100/, "")));
</script>

{#snippet avatar()}
    <Avatar {name} src={photos.get(chatId)} {seed} {size} />
{/snippet}

{#if fault}
    <span class="faulty" style:--size={size ?? "var(--ui-avatar)"}>
        {@render avatar()}
        <span class="fault" aria-hidden="true">!</span>
    </span>
{:else}
    {@render avatar()}
{/if}

<style>
.faulty {
    position: relative;
    display: flex;
}
.fault {
    position: absolute;
    right: calc(var(--size) * -0.11);
    bottom: calc(var(--size) * -0.11);
    display: flex;
    align-items: center;
    justify-content: center;
    width: calc(var(--size) * 0.44);
    height: calc(var(--size) * 0.44);
    border: calc(var(--size) * 0.047) solid var(--fault-ring, var(--ui-page));
    border-radius: 50%;
    background: var(--ui-danger-bg);
    color: var(--ui-on-danger);
    font-size: calc(var(--size) * 0.24);
    font-weight: var(--ui-weight-badge);
    line-height: 1;
}
</style>

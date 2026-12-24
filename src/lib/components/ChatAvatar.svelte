<script lang="ts">
import Avatar from "$ui/primitives/Avatar.svelte";
import { photos } from "../photos.svelte";

// The kit's Avatar for a chat: its photo, once there is one.
let {
    chatId,
    name = "",
    size,
}: { chatId: number; name?: string; size?: string } = $props();

$effect(() => {
    photos.ensure(chatId);
});

// Telegram colours by the bare id; the Bot API puts -100 before a channel's.
const seed = $derived(Number(String(chatId).replace(/^-100/, "")));
</script>

<Avatar {name} src={photos.get(chatId)} {seed} {size} />

<script lang="ts">
import Avatar from "$ui/primitives/Avatar.svelte";

let { username }: { username: string } = $props();
</script>

<!-- Telegram's public picture: the bot's photo, or a letter when it has none. -->
<Avatar
    name={username}
    src="https://t.me/i/userpic/320/{username}.svg"
    seed={5}
    size="var(--ui-media)"
/>

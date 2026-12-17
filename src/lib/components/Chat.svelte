<script lang="ts">
// A chat shown as avatar, name and a caption line. Picker rows and route
// cards build on it; a new place that shows a chat should too.
import type { Snippet } from "svelte";
import Avatar from "../ui/Avatar.svelte";

let {
    chatId,
    name = "",
    description,
    trailing,
    muted = false,
}: {
    chatId: number;
    name?: string;
    description?: Snippet;
    trailing?: Snippet;
    muted?: boolean;
} = $props();
</script>

<span class="chat" class:muted>
    <Avatar {chatId} {name} size="var(--ui-avatar)" />
    <span class="text">
        <span class="title">
            <span class="name">{name || "Unnamed chat"}</span>
        </span>
        {#if description}<span class="detail">{@render description()}</span>{/if}
    </span>
    {#if trailing}<span class="trailing">{@render trailing()}</span>{/if}
</span>

<style>
.chat {
    display: flex;
    /* Centred: one line or two, the text sits level with the avatar. */
    align-items: center;
    gap: var(--ui-gap);
    min-width: 0;
    flex: 1;
}
.text {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 1px;
}
.title {
    display: flex;
    align-items: center;
    gap: 5px;
    min-width: 0;
    /* Matches the name's own line-height: inheriting the root's taller one
       made the row 0.75px deeper than its text and threw the centring off. */
    line-height: 1.3;
}
.name {
    font-size: var(--ui-body);
    font-weight: var(--ui-weight-button);
    line-height: 1.3;
    /* A flex item will not shrink below its text without this, and then the
       ellipsis never arrives. */
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}
.muted .name {
    color: var(--ui-muted);
}
.detail {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 5px;
    min-width: 0;
}
.trailing {
    display: flex;
    align-items: center;
    flex-shrink: 0;
    align-self: center;
}
</style>

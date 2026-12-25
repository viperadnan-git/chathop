<script lang="ts">
import type { Snippet } from "svelte";
import ChatAvatar from "./ChatAvatar.svelte";

let {
    chatId,
    name = "",
    description,
    trailing,
    muted = false,
    faded = false,
    fault = false,
}: {
    chatId: number;
    name?: string;
    description?: Snippet;
    trailing?: Snippet;
    muted?: boolean;
    faded?: boolean;
    /** Marks the photo: a forward broke at this chat. */
    fault?: boolean;
} = $props();
</script>

<span class={["chat", { muted }]}>
    <span class={["photo", { faded }]}><ChatAvatar {chatId} {name} {fault} /></span>
    <span class="text">
        <span class="name">{name || "Unnamed chat"}</span>
        {#if description}<span class="detail">{@render description()}</span>{/if}
    </span>
    {#if trailing}<span class="trailing">{@render trailing()}</span>{/if}
</span>

<style>
.chat {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
    flex: 1;
}
.photo {
    display: flex;
    flex-shrink: 0;
}
.faded {
    opacity: 0.5;
}
.text {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    line-height: 18px;
}
.name {
    font-weight: var(--ui-weight-button);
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
    min-width: 0;
    color: var(--ui-muted);
    font-size: var(--ui-caption);
}
.trailing {
    display: flex;
    align-items: center;
    flex-shrink: 0;
    align-self: center;
}
</style>

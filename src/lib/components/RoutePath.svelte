<script lang="ts">
import Icon from "$ui/primitives/Icon.svelte";
import ChatAvatar from "./ChatAvatar.svelte";

let {
    sourceChatId,
    sourceName,
    destChatId,
    destName,
    tone,
}: {
    sourceChatId: number;
    sourceName?: string;
    destChatId: number;
    destName: string;
    /** on: running. off: paused by the owner. bad: stopped by a failure. */
    tone: "on" | "off" | "bad";
} = $props();

const ARROWS = [0, 1, 2];
</script>

<div class="ends {tone}" aria-hidden="true">
    <ChatAvatar chatId={sourceChatId} name={sourceName ?? ""} size="var(--ui-avatar-lg)" />

    <span class="path">
        {#if tone === "bad"}
            <span class="chevron"><Icon name="onward" size={19} /></span>
            <span class="mark"><Icon name="block" size={17} /></span>
            <span class="chevron"><Icon name="onward" size={19} /></span>
        {:else}
            {#each ARROWS as i (i)}
                <span class="chevron" style="--i: {i}">
                    <Icon name="onward" size={19} />
                </span>
            {/each}
        {/if}
    </span>

    <ChatAvatar chatId={destChatId} name={destName} size="var(--ui-avatar-lg)" />
</div>

<style>
.ends {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    padding-inline: var(--ui-gutter);
    color: var(--ui-muted);
}
.on {
    color: var(--ui-accent);
}
.bad {
    color: var(--ui-danger);
}
.path {
    display: flex;
    align-items: center;
    gap: 0;
    flex: none;
}
.chevron {
    display: flex;
    opacity: 0.4;
}
.on .chevron {
    animation: chase 1.1s linear infinite;
    animation-delay: calc(var(--i) * 0.16s);
}
.bad .chevron {
    opacity: 0.5;
}
@keyframes chase {
    0%,
    60%,
    100% {
        opacity: 0.4;
    }
    22% {
        opacity: 1;
    }
}
.mark {
    display: flex;
    margin: 0 3px;
}
@media (prefers-reduced-motion: reduce) {
    .on .chevron {
        animation: none;
        opacity: 0.85;
    }
}
</style>

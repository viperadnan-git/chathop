<script lang="ts">
import Icon, { type IconName } from "$ui/primitives/Icon.svelte";
import type { BrokenEnd } from "../types";
import ChatAvatar from "./ChatAvatar.svelte";

let {
    sourceChatId,
    sourceName,
    destChatId,
    destName,
    tone,
    broken = [],
}: {
    sourceChatId: number;
    sourceName: string;
    destChatId: number;
    destName: string;
    /** on: running. idle: running, nothing sent yet. off: paused by the
     * owner. busy: being switched. bad: stopped by a failure. */
    tone: "on" | "idle" | "off" | "busy" | "bad";
    /** The ends at fault. With none known, the whole arc is. */
    broken?: BrokenEnd["end"][];
} = $props();

const MARKS: Partial<Record<typeof tone, IconName>> = {
    off: "pause",
    busy: "spinner",
    bad: "close",
};
const mark = $derived(MARKS[tone]);

const faulty = (end: BrokenEnd["end"]) =>
    tone === "bad" && (!broken.length || broken.includes(end));
</script>

{#snippet chat(id: number, name: string, end: BrokenEnd["end"])}
    <span class="chat">
        <ChatAvatar
            chatId={id}
            {name}
            size="var(--ui-avatar-lg)"
            fault={tone === "bad" && broken.includes(end)}
        />
        <span class="name">{name}</span>
    </span>
{/snippet}

<div class="path {tone}" role="img" aria-label="From {sourceName} to {destName}">
    {@render chat(sourceChatId, sourceName, "source")}
    {@render chat(destChatId, destName, "destination")}

    <span class="arc">
        <svg width="112" height="40" viewBox="0 0 112 40" fill="none" aria-hidden="true">
            <path class={{ faulty: faulty("source") }} d="M2 36Q29 14 56 14" />
            <g class={{ faulty: faulty("destination") }}>
                <path d="M56 14Q83 14 110 36" />
                <path class="head" d="M110 26V36H100" />
            </g>
        </svg>
        {#if mark}
            <span class="mark"><Icon name={mark} size={18} /></span>
        {:else if tone === "on"}
            <span class="along"><span class="message"></span></span>
        {/if}
    </span>
</div>

<style>
/* The arc is drawn for avatars of --ui-avatar-lg, 176px between centres. */
.path {
    position: relative;
    display: flex;
    gap: 56px;
    padding-top: 21px;
    color: var(--ui-muted);
}
.on,
.idle {
    color: var(--ui-accent);
}
.chat {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 12px;
    width: 120px;
}
.name {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    max-width: 100%;
    overflow: hidden;
    color: var(--ui-text);
    font-size: var(--ui-body);
    font-weight: var(--ui-weight-button);
    line-height: 18px;
    text-align: center;
    overflow-wrap: anywhere;
}
.arc {
    position: absolute;
    top: 0;
    left: calc(50% - 56px);
}
svg {
    display: block;
    stroke: currentcolor;
    stroke-width: 2;
    stroke-linecap: round;
    stroke-linejoin: round;
}
.faulty {
    stroke: var(--ui-danger);
}
.off path:not(.head),
.busy path:not(.head),
.faulty:not(g),
.faulty path:not(.head) {
    stroke-dasharray: 5 7;
}
.mark {
    position: absolute;
    top: 0;
    left: 42px;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    border-radius: 50%;
    background: var(--ui-page);
}
.busy .mark {
    color: var(--ui-accent);
}
.bad .mark {
    color: var(--ui-danger);
}
.along {
    position: absolute;
    top: 8px;
    left: 50px;
}
.message {
    display: block;
    width: 12px;
    height: 12px;
    border-radius: 50%;
    background: currentcolor;
}
/* Across at one speed, up and down on these curves: together, the arc. */
.on .along {
    animation: across 2.4s linear infinite;
}
.on .message {
    animation: hop 2.4s infinite;
}
:global([inert]) .path :is(.along, .message) {
    animation-play-state: paused;
}
@keyframes across {
    0% {
        transform: translateX(-54px);
        opacity: 0;
    }
    6%,
    44% {
        opacity: 1;
    }
    50%,
    100% {
        transform: translateX(54px);
        opacity: 0;
    }
}
@keyframes hop {
    0% {
        transform: translateY(22px);
        animation-timing-function: cubic-bezier(0.333, 0.667, 0.667, 1);
    }
    25% {
        transform: none;
        animation-timing-function: cubic-bezier(0.333, 0, 0.667, 0.333);
    }
    50%,
    100% {
        transform: translateY(22px);
    }
}
@media (prefers-reduced-motion: reduce) {
    .on :is(.along, .message) {
        animation: none;
    }
}
</style>

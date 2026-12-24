<script lang="ts" module>
import type { IconName } from "$ui/primitives/Icon.svelte";

export type Step = { icon: IconName; title: string; text: string };
</script>

<script lang="ts">
import Icon from "$ui/primitives/Icon.svelte";

// Steps in order, joined by the rail RouteLink draws between chats. For a
// Section.
let { steps }: { steps: Step[] } = $props();
</script>

<ol>
    {#each steps as { icon, title, text }, i (title)}
        <li>
            <span class="stop peer-{i % 3}"><Icon name={icon} size={18} /></span>
            <div class="text">
                <h2>{title}</h2>
                <p>{text}</p>
            </div>
            {#if i < steps.length - 1}
                <span class="rail" aria-hidden="true"></span>
                <svg width="10" height="7" viewBox="0 0 10 7" aria-hidden="true">
                    <path d="M1.5 1.5L5 5L8.5 1.5" />
                </svg>
            {/if}
        </li>
    {/each}
</ol>

<style>
ol {
    margin: 0;
    padding: 14px var(--ui-row-pad) 0;
    list-style: none;
}
li {
    position: relative;
    display: flex;
    gap: 12px;
    padding-bottom: 22px;
}
li:last-child {
    padding-bottom: 14px;
}
.stop {
    display: flex;
    align-items: center;
    justify-content: center;
    flex: none;
    width: var(--ui-avatar);
    height: var(--ui-avatar);
    border-radius: 50%;
    color: var(--ui-on-peer);
}
.peer-0 {
    background: var(--ui-peer-6);
}
.peer-1 {
    background: var(--ui-peer-3);
}
.peer-2 {
    background: var(--ui-peer-4);
}
.text {
    min-width: 0;
}
h2 {
    margin: 0;
    font-size: var(--ui-body);
    font-weight: var(--ui-weight-button);
    line-height: 20px;
}
p {
    margin: 1px 0 0;
    color: var(--ui-muted);
    font-size: var(--ui-note);
    line-height: 18px;
    text-wrap: pretty;
}
/* From one stop to the next, 4px clear of each. */
.rail,
svg {
    position: absolute;
    left: calc(var(--ui-avatar) / 2);
    translate: -50%;
}
.rail {
    top: calc(var(--ui-avatar) + 4px);
    bottom: 5px;
    width: var(--rail-w);
    border-radius: var(--ui-r-pill);
    background: var(--ui-accent);
}
svg {
    bottom: 3px;
    fill: none;
    stroke: var(--ui-accent);
    stroke-width: var(--rail-w);
    stroke-linecap: round;
    stroke-linejoin: round;
}
</style>

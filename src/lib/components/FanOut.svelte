<script lang="ts">
import Icon from "$ui/primitives/Icon.svelte";

// What the bot does, as a picture: one post, and how it can arrive in three
// chats. Joined by the rail RouteLink draws between real ones.
type Part = "photo" | "text" | "link" | "added";

const POST: Part[] = ["photo", "text", "link"];
const COPIES: { label: string; parts: Part[] }[] = [
    { label: "As it is", parts: POST },
    { label: "No caption", parts: ["photo"] },
    { label: "Your line added", parts: [...POST, "added"] },
];
</script>

{#snippet post(parts: Part[])}
    <div class="post">
        {#each parts as part}
            {#if part === "photo"}
                <span class="photo"><Icon name="media" size={20} /></span>
            {:else}
                <span class="line {part}"></span>
            {/if}
        {/each}
    </div>
{/snippet}

<div
    class="fan"
    role="img"
    aria-label="One post goes to three chats: as it is, with no caption, and with your line added"
>
    <div class="origin">{@render post(POST)}</div>
    <!-- 312 wide: the ends are the middles of three columns 12 apart. -->
    <svg viewBox="0 0 312 46" fill="none" aria-hidden="true">
        <path d="M156 4V41" />
        <path d="M156 4V12A10 10 0 0 1 146 22H58A10 10 0 0 0 48 32V41" />
        <path d="M156 4V12A10 10 0 0 0 166 22H254A10 10 0 0 1 264 32V41" />
        <path d="M44 37L48 41L52 37M152 37L156 41L160 37M260 37L264 41L268 37" />
    </svg>
    <div class="copies">
        {#each COPIES as { label, parts }, i}
            <div class="copy" style:--turn={i}>
                {@render post(parts)}
                <span class="label">{label}</span>
            </div>
        {/each}
    </div>
</div>

<style>
.fan {
    width: 100%;
    max-width: 312px;
    color: var(--ui-text);
}
.origin {
    width: 128px;
    margin: 0 auto;
}
.copies {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 12px;
}
.copy {
    display: flex;
    flex-direction: column;
}
/* A message bubble: square where its tail would be. */
.post {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 6px 6px 10px;
    border-radius: var(--ui-r-media) var(--ui-r-media) var(--ui-r-media)
        var(--ui-r-badge);
    background: var(--ui-card);
}
.post:not(:has(.line)) {
    padding-bottom: 6px;
}
.photo {
    display: flex;
    align-items: center;
    justify-content: center;
    height: 44px;
    border-radius: var(--ui-r-card);
    background: var(--ui-peer-3);
    color: var(--ui-on-peer);
}
.origin .photo {
    height: 60px;
}
.line {
    height: 5px;
    margin-left: 4px;
    border-radius: var(--ui-r-pill);
}
.text {
    width: 84%;
    background: var(--ui-caret);
}
.link {
    width: 52%;
    background: var(--ui-accent);
}
.added {
    width: 70%;
    background: var(--ui-success);
}
svg {
    display: block;
    width: 100%;
    stroke: var(--ui-accent);
    stroke-width: var(--rail-w);
    stroke-linecap: round;
    stroke-linejoin: round;
}
/* On one line, whatever the height of the post over it. */
.label {
    margin-top: auto;
    padding-top: 8px;
    color: var(--ui-muted);
    font-size: var(--ui-caption);
    line-height: 16px;
    text-align: center;
}
/* Once, as the page opens: the copies land in turn. */
@media (prefers-reduced-motion: no-preference) {
    .copy {
        animation: land 0.4s var(--ui-ease-out) both;
        animation-delay: calc(0.2s + var(--turn) * 0.12s);
    }
}
@keyframes land {
    from {
        transform: translateY(-14px);
        opacity: 0;
    }
}
</style>

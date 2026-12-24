<script lang="ts">
import type { Snippet } from "svelte";
import Badge from "../primitives/Badge.svelte";

let {
    title,
    tag,
    subtitle,
    media,
    lede,
    action,
}: {
    title: string;
    /** A word raised beside the title, like "beta". */
    tag?: string;
    subtitle?: string;
    /** A 64px picture or icon. */
    media?: Snippet;
    lede?: Snippet;
    action?: Snippet;
} = $props();
</script>

<div class="ui-hero">
    {#if media}<div class="media">{@render media()}</div>{/if}
    <h1>
        {title}{#if tag}<span class="tag"
                ><Badge label={tag} variant="super" /></span
            >{/if}
    </h1>
    {#if subtitle}<p>{subtitle}</p>{/if}
    {#if lede}<p>{@render lede()}</p>{/if}
    {#if action}<div class="action">{@render action()}</div>{/if}
</div>

<style>
.ui-hero {
    display: flex;
    flex-direction: column;
    align-items: center;
    padding: 11px 28px 0;
    text-align: center;
}
.media {
    display: flex;
    justify-content: center;
    margin-bottom: 20px;
    color: var(--ui-accent);
}
h1 {
    margin: 0;
    max-width: 100%;
    font-size: var(--ui-title);
    font-weight: var(--ui-weight-title);
    line-height: 28px;
    letter-spacing: -0.01em;
    overflow-wrap: anywhere;
}
/* Out of the flow: the title alone is centred. s13 */
.tag {
    position: absolute;
    margin-left: 5px;
}
p {
    margin: 5px 0 0;
    max-width: 100%;
    color: var(--ui-muted);
    font-size: var(--ui-note);
    line-height: 17px;
    overflow-wrap: anywhere;
}
.action {
    margin-top: 28px;
}
</style>

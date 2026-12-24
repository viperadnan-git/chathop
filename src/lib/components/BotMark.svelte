<script lang="ts">
import Icon, { type IconName } from "$ui/primitives/Icon.svelte";
import Brand from "./Brand.svelte";

// The bot's own avatar, for a Hero.
let { badge }: { badge?: IconName } = $props();
</script>

<span class="mark">
    <Brand name="mark" size={34} />
    {#if badge}<span class="badge"><Icon name={badge} size={14} /></span>{/if}
</span>

<style>
.mark {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
    width: var(--ui-media);
    height: var(--ui-media);
    border-radius: 50%;
    background: var(--ui-peer-6);
    color: var(--ui-on-peer);
}
/* On the disc's edge, ringed by the page. */
.badge {
    position: absolute;
    right: -5px;
    bottom: -5px;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    border: 3px solid var(--ui-page);
    border-radius: 50%;
    background: var(--ui-text);
    color: var(--ui-page);
}
</style>

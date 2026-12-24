<script lang="ts">
import Link from "../../primitives/Link.svelte";

const href = "https://core.telegram.org/bots";
</script>

<section>
    <h2>Link</h2>
    <p>
        Only the Mini App's origin can call the WebApp SDK.
        <Link {href} arrow>Read more</Link>
    </p>
    <p>
        By publishing this bot, you agree to the
        <Link {href}>Telegram Terms of Service for Developers</Link>.
    </p>
    <p>
        Will be enabled automatically on July 25, 2026.
        <Link onclick={() => {}}>Opt out</Link>
    </p>
    <p class="ui-pressed">Pressed: <Link {href} arrow>Read more</Link></p>
</section>

<style>
p {
    margin: 0 0 var(--ui-gap);
    color: var(--ui-muted);
    font-size: var(--ui-note);
}
</style>

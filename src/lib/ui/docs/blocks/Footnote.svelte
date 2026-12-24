<script lang="ts">
import Footnote from "../../patterns/Footnote.svelte";
import Link from "../../primitives/Link.svelte";
</script>

<section>
    <h2>Footnote</h2>
    <Footnote tone="danger">
        Oops! Please make sure the new owner has sent at least <b
            >one message</b
        > to the bot and didn't block it.
    </Footnote>
    <Footnote>
        Note: This action is irreversible — once transferred, you will no
        longer have access to the bot.
        <Link href="https://core.telegram.org" arrow>Read more</Link>
    </Footnote>
    <Footnote tone="success">This username is available.</Footnote>
    <Footnote busy>Checking the username…</Footnote>
</section>

<script lang="ts">
import Hero from "../../patterns/Hero.svelte";
import Avatar from "../../primitives/Avatar.svelte";
import Button from "../../primitives/Button.svelte";
import Icon from "../../primitives/Icon.svelte";
import Link from "../../primitives/Link.svelte";
</script>

<section>
    <h2>Hero</h2>
    <Hero title="Reddit Bot" subtitle="@redditvbot">
        {#snippet media()}
            <Avatar name="Reddit Bot" seed={1} size="var(--ui-media)" />
        {/snippet}
    </Hero>
    <Hero>
        {#snippet media()}
            <Avatar name="Reddit Bot" seed={1} size="var(--ui-media)" />
        {/snippet}
        {#snippet action()}
            <Button
                label="Set New Photo"
                tone="quiet"
                variant="pill"
                icon="camera"
                onclick={() => {}}
            />
        {/snippet}
    </Hero>
    <Hero title="Serverless" tag="beta">
        {#snippet media()}<Icon name="cloud" size={48} />{/snippet}
        {#snippet lede()}
            Run your bot logic in the cloud without hosting a server. Handle
            updates with JavaScript functions, share code via libraries.
            <Link href="https://core.telegram.org" arrow>Learn more</Link>
        {/snippet}
        {#snippet action()}
            <Button label="Learn More" variant="inline" onclick={() => {}} />
        {/snippet}
    </Hero>
</section>

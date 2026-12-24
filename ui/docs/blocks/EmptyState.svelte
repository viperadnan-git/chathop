<script lang="ts">
import EmptyState from "../../patterns/EmptyState.svelte";
import Hero from "../../patterns/Hero.svelte";
import Screen from "../../patterns/Screen.svelte";
import Button from "../../primitives/Button.svelte";
import Icon from "../../primitives/Icon.svelte";
</script>

<section>
    <h2>EmptyState</h2>
    <div class="phone">
        <Screen>
            <EmptyState>
                <Hero title="Telegram Stars">
                    {#snippet media()}<Icon name="star" size={64} />{/snippet}
                    {#snippet lede()}
                        Stars are used for in-app payments on Telegram. Users
                        buy them through Apple, Google, or @PremiumBot –
                        developers can earn them by offering digital products
                        in bots or mini apps.
                    {/snippet}
                    {#snippet action()}
                        <Button
                            label="Learn More"
                            variant="inline"
                            onclick={() => {}}
                        />
                    {/snippet}
                </Hero>
            </EmptyState>
        </Screen>
    </div>
</section>

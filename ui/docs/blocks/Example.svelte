<script lang="ts">
import BottomBar from "../../patterns/BottomBar.svelte";
import ButtonPair from "../../patterns/ButtonPair.svelte";
import Footnote from "../../patterns/Footnote.svelte";
import Hero from "../../patterns/Hero.svelte";
import Row from "../../patterns/Row.svelte";
import Screen from "../../patterns/Screen.svelte";
import Section from "../../patterns/Section.svelte";
import Avatar from "../../primitives/Avatar.svelte";
import Button from "../../primitives/Button.svelte";
import Icon from "../../primitives/Icon.svelte";
import Input from "../../primitives/Input.svelte";
import Link from "../../primitives/Link.svelte";
import SecretField from "../../primitives/SecretField.svelte";
import Toggle from "../../primitives/Toggle.svelte";

const settings = [
    { label: "Edit Info", icon: "info" },
    { label: "Commands", icon: "command" },
    { label: "Mini Apps", icon: "apps" },
    { label: "Bot Settings", icon: "bot" },
    { label: "Login Widget", icon: "key" },
] as const;
const href = "https://core.telegram.org/bots";
const onclick = () => {};

const scopes = $state({
    "Direct Messages": true,
    "Group Chats": true,
    "Group Administrators": true,
});
let ephemeral = $state(false);
</script>

<section>
    <h2>Example</h2>
    <!-- s02 -->
    <div class="phone">
        <Screen>
            <Hero title="Reddit Bot" subtitle="@redditvbot">
                {#snippet media()}
                    <Avatar name="Reddit Bot" size="var(--ui-media)" />
                {/snippet}
            </Hero>
            <Section compact>
                <SecretField value={"x".repeat(46)} />
                <ButtonPair>
                    <Button label="Copy" {onclick} />
                    <Button label="Revoke" tone="danger" {onclick} />
                </ButtonPair>
                {#snippet note()}
                    <Footnote>
                        Access the API using this token. Keep your token secure
                        and store it safely, anyone can use it to control your
                        bot. <Link {href} arrow>Read more</Link>
                    </Footnote>
                {/snippet}
            </Section>
            <Section title="Settings">
                {#each settings as { label, icon } (label)}
                    <Row {label} chevron {onclick}>
                        {#snippet leading()}<Icon name={icon} size={19} />{/snippet}
                    </Row>
                {/each}
            </Section>
        </Screen>
    </div>
    <!-- s07 -->
    <div class="phone">
        <Screen>
            <Section title="Edit Command" compact>
                <Input label="Command" value="/start" />
                <Input label="Description" value="Start the bot" />
            </Section>
            <Section title="Scope">
                {#each Object.keys(scopes) as (keyof typeof scopes)[] as label (label)}
                    <Row {label}>
                        {#snippet trailing()}
                            <Toggle {label} bind:checked={scopes[label]} />
                        {/snippet}
                    </Row>
                {/each}
                {#snippet note()}
                    <Footnote>
                        Choose who sees this command. You can set up more
                        sophisticated logic through API.
                        <Link {href} arrow>Read More</Link>
                    </Footnote>
                {/snippet}
            </Section>
            <Section>
                <Row label="Ephemeral Command">
                    {#snippet trailing()}
                        <Toggle
                            label="Ephemeral Command"
                            bind:checked={ephemeral}
                        />
                    {/snippet}
                </Row>
                {#snippet note()}
                    <Footnote>
                        When users invoke this command in a group, the command
                        message is hidden from other participants — only the
                        sender and your bot see it.
                    </Footnote>
                {/snippet}
            </Section>
            <BottomBar label="Save" {onclick} />
        </Screen>
    </div>
</section>

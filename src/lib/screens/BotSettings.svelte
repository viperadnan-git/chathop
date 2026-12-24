<script lang="ts">
import Footnote from "$ui/patterns/Footnote.svelte";
import Hero from "$ui/patterns/Hero.svelte";
import Row from "$ui/patterns/Row.svelte";
import Section from "$ui/patterns/Section.svelte";
import Sheet from "$ui/patterns/Sheet.svelte";
import Avatar from "$ui/primitives/Avatar.svelte";
import Choices from "$ui/primitives/Choices.svelte";
import type { Settings } from "../api";

let {
    settings,
    onprivate,
    onstats,
}: {
    settings: Settings;
    onprivate: (on: boolean) => void;
    onstats: () => void;
} = $props();

const AUDIENCES = [
    { value: "all", label: "Everyone", icon: "group" },
    { value: "me", label: "Only me", icon: "owner" },
] as const;
</script>

<Sheet>
    <Hero title="@{settings.bot.username}">
        {#snippet media()}
            <Avatar name={settings.bot.username} seed={5} size="var(--ui-media)" />
        {/snippet}
        {#snippet lede()}You run this bot. Only you see this page.{/snippet}
    </Hero>

    <Section title="Who can use it">
        <Choices
            label="Who can use it"
            options={AUDIENCES}
            value={settings.private ? "me" : "all"}
            onpick={(value) => onprivate(value === "me")}
        />
        {#snippet note()}
            <Footnote>
                {#if settings.private}
                    Everyone else's forwards are paused, not deleted. Switch
                    back to Everyone to start them again.
                {:else}
                    Anyone can add forwards, and each person sees only their own.
                {/if}
            </Footnote>
        {/snippet}
    </Section>

    <Section>
        <Row
            icon="stats"
            label="Stats"
            description="What was forwarded, and what was not"
            chevron
            onclick={onstats}
        />
    </Section>

    <Section title="In our chat">
        <Row icon="channel" label="Message everyone" disabled={settings.private}>
            {#snippet detail()}
                {#if settings.private}
                    Nobody to send to while only you can use it
                {:else}
                    Reply to your message with <code>/broadcast</code>
                {/if}
            {/snippet}
        </Row>
        <Row icon="transfer" label="Give the bot to someone else">
            {#snippet detail()}
                Send <code>/transfer</code> and their user id
            {/snippet}
        </Row>
        <Row icon="key" label="Take it back">
            {#snippet detail()}
                Send <code>/claim</code> and its token from @BotFather
            {/snippet}
        </Row>
        {#snippet note()}
            <Footnote>
                These are messages you send me. Whoever has the token can always
                take the bot back, so keep it safe and never type it into a web
                page.
            </Footnote>
        {/snippet}
    </Section>
</Sheet>

<style>
code {
    color: var(--ui-accent);
    font-family: inherit;
    font-weight: var(--ui-weight-button);
}
</style>

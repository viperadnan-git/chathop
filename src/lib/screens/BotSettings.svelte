<script lang="ts">
import Alert from "$ui/patterns/Alert.svelte";
import Footnote from "$ui/patterns/Footnote.svelte";
import Hero from "$ui/patterns/Hero.svelte";
import Row from "$ui/patterns/Row.svelte";
import Section from "$ui/patterns/Section.svelte";
import Sheet from "$ui/patterns/Sheet.svelte";
import Icon from "$ui/primitives/Icon.svelte";
import Toggle from "$ui/primitives/Toggle.svelte";
import type { Settings } from "../api";

let {
    settings,
    onprivate,
    onstats,
}: {
    settings: Settings;
    onprivate: (on: boolean) => void;
    onstats: () => void;
    onclose: () => void;
} = $props();
</script>

<Sheet>
    <Hero title="@{settings.bot.username}">
        {#snippet media()}<Icon name="gear" size={48} />{/snippet}
        {#snippet lede()}You run this bot. Only you see this page.{/snippet}
    </Hero>

    {#if settings.private}
        <Alert tone="info">
            Only you can use this bot right now. Everyone else's forwards are
            paused, not deleted.
        </Alert>
    {/if}

    <Section title="Who can use it">
        <Row
            label="Keep it to myself"
            description="Nobody else can use it, and their forwards pause"
        >
            {#snippet leading()}<Icon name="owner" size={19} />{/snippet}
            {#snippet trailing()}
                <Toggle
                    checked={settings.private}
                    label="Keep it to myself"
                    onchange={onprivate}
                />
            {/snippet}
        </Row>
        {#snippet note()}
            <Footnote>
                Left open, anyone can use it, and each person sees only their
                own forwards.
            </Footnote>
        {/snippet}
    </Section>

    <Section>
        <Row
            label="Stats"
            description="What was forwarded, and what was not"
            chevron
            onclick={onstats}
        >
            {#snippet leading()}<Icon name="stats" size={19} />{/snippet}
        </Row>
    </Section>

    <Section title="Handing it over">
        <Row
            label="Give it to someone else"
            description="Send /transfer with their user id, then confirm"
        >
            {#snippet leading()}<Icon name="transfer" size={19} />{/snippet}
        </Row>
        <Row
            label="Take it back"
            description="Send /claim with this bot's token from @BotFather"
        >
            {#snippet leading()}<Icon name="key" size={19} />{/snippet}
        </Row>
        {#snippet note()}
            <Footnote>
                Both happen in the chat, not here — a token should never be
                typed into a web page. Holding the token is the proof, so you
                cannot lock yourself out.
            </Footnote>
        {/snippet}
    </Section>
</Sheet>

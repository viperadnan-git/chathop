<script lang="ts">
import Alert from "$ui/patterns/Alert.svelte";
import Footnote from "$ui/patterns/Footnote.svelte";
import Hero from "$ui/patterns/Hero.svelte";
import Row from "$ui/patterns/Row.svelte";
import Screen from "$ui/patterns/Screen.svelte";
import Section from "$ui/patterns/Section.svelte";
import AppFooter from "../components/AppFooter.svelte";
import Brand from "../components/Brand.svelte";
import RepoRow from "../components/RepoRow.svelte";
import { project } from "../project";
</script>

<Screen>
    <Hero title={project.name}>
        {#snippet media()}<Brand name="mark" size={48} />{/snippet}
        {#snippet lede()}{project.short}{/snippet}
    </Hero>

    <Alert tone="info">
        This bot is private. Whoever runs it has kept it to themselves, so it
        will not forward anything for you.
    </Alert>

    <Section title="Run your own">
        <RepoRow />
        {#snippet note()}
            <Footnote>
                Free to copy, change and host. Make a bot with <b>@BotFather</b>,
                turn on Serverless, and deploy — the README has every command.
            </Footnote>
        {/snippet}
    </Section>

    <Section title="What you get">
        <Row
            icon="channel"
            label="Nothing to host"
            description="It runs inside Telegram. No server to rent, nothing to keep alive"
        />
        <Row
            icon="allow"
            label="Different rules per chat"
            description="Allow or block by word, pattern, media type or sender"
        />
        <Row
            icon="replace"
            label="Change the text on the way"
            description="Find and replace, strip links, add a line above or below"
        />
        <Row
            icon="group"
            label="Open to everyone"
            description="Each person sees only the forwards they added"
        />
    </Section>

    <AppFooter />
</Screen>

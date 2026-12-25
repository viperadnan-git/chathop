<script lang="ts">
import Alert from "$ui/patterns/Alert.svelte";
import Footnote from "$ui/patterns/Footnote.svelte";
import Hero from "$ui/patterns/Hero.svelte";
import Item from "$ui/patterns/Item.svelte";
import Row from "$ui/patterns/Row.svelte";
import Screen from "$ui/patterns/Screen.svelte";
import Section from "$ui/patterns/Section.svelte";
import Button from "$ui/primitives/Button.svelte";
import AppFooter from "../components/AppFooter.svelte";
import BotMark from "../components/BotMark.svelte";
import RepoRow from "../components/RepoRow.svelte";
import Steps, { type Step } from "../components/Steps.svelte";
import { project } from "../project";
import { openLink } from "../telegram";

const steps: Step[] = [
    {
        icon: "bot",
        title: "Make a bot",
        text: "Create it with @BotFather, then turn on Serverless in its settings.",
    },
    {
        icon: "cloud",
        title: "Put the code on it",
        text: "On a computer, download the code and run the commands in its README.",
    },
    {
        icon: "key",
        title: "Send it /claim",
        text: "That makes you the one who runs it. Keep it to yourself, or open it to everyone.",
    },
];
</script>

<Screen>
    <Hero title="This bot is private">
        {#snippet media()}<BotMark badge="lock" />{/snippet}
        {#snippet lede()}Only its owner can use it.{/snippet}
    </Hero>

    <Alert tone="info">
        If you had forwards here, they are paused, not deleted.
    </Alert>

    <Section title="Run your own">
        <Item><Steps {steps} /></Item>
        <RepoRow />
        {#snippet note()}
            <Footnote>{project.short}</Footnote>
        {/snippet}
    </Section>

    <Button label="Get the code on GitHub" onclick={() => openLink(project.repo)} />

    <!-- Name no feature here: this stays true whatever the bot learns to
         do. -->
    <Section title="What you get">
        <Row
            icon="apps"
            label="Everything it can do"
            description="It is all in the code, with nothing held back"
        />
        <Row
            icon="cloud"
            label="Nothing to host"
            description="Telegram runs it, so there is no server to rent"
        />
        <Row
            icon="refresh"
            label="New features when you want them"
            description="Download the latest code and deploy it again"
        />
        <Row
            icon="edit"
            label="Yours to change"
            description="Open source, so you can make it work your way"
        />
    </Section>

    <div class="foot"><AppFooter /></div>
</Screen>

<style>
.foot {
    margin-top: auto;
}
</style>

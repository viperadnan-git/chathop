<script lang="ts">
import Row from "../../patterns/Row.svelte";
import Section from "../../patterns/Section.svelte";
import StableText from "../../patterns/StableText.svelte";
import Avatar from "../../primitives/Avatar.svelte";
import Icon from "../../primitives/Icon.svelte";
import Link from "../../primitives/Link.svelte";
import Toggle from "../../primitives/Toggle.svelte";

const onclick = () => {};
let groups = $state(true);
</script>

<section>
    <h2>Row</h2>
    <div class="group">
        <Section>
            <Row label="Create a New Bot" tone="accent" {onclick}>
                {#snippet leading()}<Icon name="plus" size={22} />{/snippet}
            </Row>
            <Row
                label="Reddit Bot"
                description="@redditvbot"
                strong
                chevron
                {onclick}
            >
                {#snippet leading()}
                    <Avatar name="Reddit Bot" seed={1} />
                {/snippet}
            </Row>
        </Section>
        <Section>
            <Row label="Serverless" badge="NEW" chevron {onclick}>
                {#snippet leading()}<Icon name="cloud" size={19} />{/snippet}
            </Row>
            <Row label="Delete Bot" tone="danger" {onclick}>
                {#snippet leading()}<Icon name="trash" size={19} />{/snippet}
            </Row>
        </Section>
        <Section>
            <Row label="Menu Button" value="Disabled" chevron {onclick} />
            <Row
                label="Plan"
                value="Upgrade"
                valueTone="accent"
                chevron
                {onclick}
            />
            <Row label="Callbacks" value="Off" valueTone="plain" />
            <Row label="Status" value="Failed" valueTone="danger" />
            <Row label="Allow Groups">
                {#snippet detail()}
                    <StableText
                        options={{
                            on: "Enable bots in groups for tasks like posting announcements.",
                            off: "Off.",
                        }}
                        active={groups ? "on" : "off"}
                    />
                {/snippet}
                {#snippet trailing()}
                    <Toggle label="Allow Groups" bind:checked={groups} />
                {/snippet}
            </Row>
        </Section>
        <Section>
            <Row label="/start" chevron {onclick}>
                {#snippet aside()}Start the bot{/snippet}
            </Row>
            <Row label="Group Admin Rights">
                {#snippet aside()}
                    0/13<Icon name="arrow" size={14} />
                {/snippet}
                {#snippet trailing()}
                    <Toggle label="Group Admin Rights" />
                {/snippet}
            </Row>
        </Section>
        <Section>
            <div class="ui-pressed">
                <Row label="Pressed" chevron {onclick} />
            </div>
            <Row label="Disabled" value="Off" chevron disabled {onclick} />
            <Row label="Link inside">
                {#snippet detail()}
                    Only the words open it. <Link {onclick}>Read more</Link>
                {/snippet}
                {#snippet trailing()}<Toggle label="Link inside" />{/snippet}
            </Row>
            <Row
                label="Tap and control"
                description="A second line"
                value="On"
                {onclick}
            >
                {#snippet trailing()}<Toggle label="Control" />{/snippet}
            </Row>
            <Row
                label="Both disabled"
                description="A second line"
                disabled
                {onclick}
            >
                {#snippet trailing()}<Toggle label="Blocked" />{/snippet}
            </Row>
        </Section>
        <div class="narrow">
            <Section>
                <Row
                    label="Show message previews in notifications"
                    description="The sender and the first line, even when the phone is locked."
                    value="Disabled"
                    chevron
                    {onclick}
                />
            </Section>
        </div>
    </div>
</section>

<style>
.group {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--ui-gap);
}
/* The card of a 320px screen. */
.narrow {
    max-width: 288px;
}
</style>

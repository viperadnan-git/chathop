<script lang="ts">
import Button from "../../primitives/Button.svelte";

const tones = ["accent", "danger", "quiet"] as const;
const states = [
    { label: "Default" },
    { label: "Pressed", pressed: true },
    { label: "Disabled", disabled: true },
    { label: "Busy", busy: true },
];
const onclick = () => {};
</script>

<section>
    <h2>Button</h2>
    <div class="card">
        <Button label="Copy" {onclick} />
        <Button label="Revoke" tone="danger" {onclick} />
    </div>
    <div class="line">
        <Button label="Learn More" variant="inline" {onclick} />
        <Button label="With icon" variant="inline" icon="plus" {onclick} />
    </div>
    <div class="line">
        <Button
            label="Set New Photo"
            tone="quiet"
            variant="pill"
            icon="camera"
            {onclick}
        />
        <Button label="Accent" variant="pill" {onclick} />
        <Button label="Danger" tone="danger" variant="pill" {onclick} />
    </div>
    {#each tones as tone (tone)}
        <div class="states">
            {#each states as { pressed, ...state } (state.label)}
                <div class={{ "ui-pressed": pressed }}>
                    <Button {...state} {tone} {onclick} />
                </div>
            {/each}
        </div>
    {/each}
    <div class="line">
        {#each states as { pressed, ...state } (state.label)}
            <div class={{ "ui-pressed": pressed }}>
                <Button {...state} tone="quiet" variant="pill" {onclick} />
            </div>
        {/each}
    </div>
</section>

<style>
.card,
.states {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: var(--ui-gap);
    margin-bottom: var(--ui-gap);
}
.card {
    padding: 14px;
    border-radius: var(--ui-r-card);
    background: var(--ui-card);
}
.states div {
    display: grid;
}
</style>

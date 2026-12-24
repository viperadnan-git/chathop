<script lang="ts">
import "../base.css";
import AvatarBlock from "./blocks/Avatar.svelte";
import BadgeBlock from "./blocks/Badge.svelte";
import ButtonBlock from "./blocks/Button.svelte";
import CheckBlock from "./blocks/Check.svelte";
import ChoicesBlock from "./blocks/Choices.svelte";
import DropzoneBlock from "./blocks/Dropzone.svelte";
import IconBlock from "./blocks/Icon.svelte";
import IconButtonBlock from "./blocks/IconButton.svelte";
import InputBlock from "./blocks/Input.svelte";
import LinkBlock from "./blocks/Link.svelte";
import SearchFieldBlock from "./blocks/SearchField.svelte";
import SecretFieldBlock from "./blocks/SecretField.svelte";
import SegmentedBlock from "./blocks/Segmented.svelte";
import SelectBlock from "./blocks/Select.svelte";
import TextareaBlock from "./blocks/Textarea.svelte";
import TextButtonBlock from "./blocks/TextButton.svelte";
import ToggleBlock from "./blocks/Toggle.svelte";
import Tokens from "./blocks/Tokens.svelte";

const themes = {
    // BotFather, sampled.
    dark: {
        bg_color: "#1a2026",
        secondary_bg_color: "#1a2026",
        section_bg_color: "#202932",
        section_separator_color: "#1a2026",
        text_color: "#ffffff",
        hint_color: "#8794a1",
        link_color: "#4cb2ff",
        accent_text_color: "#4cb2ff",
        button_color: "#248bda",
        button_text_color: "#ffffff",
        destructive_text_color: "#f88277",
    },
    // Telegram for iOS, Day.
    light: {
        bg_color: "#ffffff",
        secondary_bg_color: "#efeff4",
        section_bg_color: "#ffffff",
        section_separator_color: "#c8c7cc",
        text_color: "#000000",
        hint_color: "#8e8e93",
        link_color: "#007aff",
        accent_text_color: "#007aff",
        button_color: "#007aff",
        button_text_color: "#ffffff",
        destructive_text_color: "#ff3b30",
    },
};

let theme = $state<keyof typeof themes>("dark");

$effect(() => {
    const root = document.documentElement;
    for (const [key, value] of Object.entries(themes[theme]))
        root.style.setProperty(`--tg-theme-${key.replaceAll("_", "-")}`, value);
    root.style.colorScheme = theme;
});
</script>

<main>
    <fieldset>
        <legend>Theme</legend>
        {#each Object.keys(themes) as name (name)}
            <label>
                <input type="radio" value={name} bind:group={theme} />
                {name}
            </label>
        {/each}
    </fieldset>
    <Tokens />
    <IconBlock />
    <AvatarBlock />
    <BadgeBlock />
    <LinkBlock />
    <ButtonBlock />
    <TextButtonBlock />
    <IconButtonBlock />
    <ToggleBlock />
    <InputBlock />
    <TextareaBlock />
    <SearchFieldBlock />
    <SecretFieldBlock />
    <SelectBlock />
    <DropzoneBlock />
    <CheckBlock />
    <SegmentedBlock />
    <ChoicesBlock />
</main>

<style>
main {
    padding: var(--ui-gutter);
}
main :global(h2) {
    margin: var(--ui-section-gap) 0 var(--ui-gap);
    font-size: var(--ui-heading);
    font-weight: var(--ui-weight-heading);
}
main :global(.line) {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--ui-gap);
    margin-bottom: var(--ui-gap);
}
main :global(.ui-card) {
    margin-bottom: var(--ui-gap);
    overflow: hidden;
    border-radius: var(--ui-r-card);
    background: var(--ui-card);
}
</style>

<script lang="ts">
const themes = {
    dark: {
        bg_color: "#1c2024",
        secondary_bg_color: "#1c2024",
        section_bg_color: "#232a31",
        section_separator_color: "#1c2024",
        text_color: "#ffffff",
        hint_color: "#8b949e",
        link_color: "#6ab2f2",
        accent_text_color: "#6ab2f2",
        button_color: "#4489d5",
        button_text_color: "#ffffff",
        destructive_text_color: "#d36f60",
    },
    light: {
        bg_color: "#ffffff",
        secondary_bg_color: "#efeff4",
        section_bg_color: "#ffffff",
        section_separator_color: "#c8c7cc",
        text_color: "#000000",
        hint_color: "#8e8e93",
        link_color: "#2481cc",
        accent_text_color: "#2481cc",
        button_color: "#2481cc",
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
</main>

<style>
:global(body) {
    margin: 0;
    background: var(--tg-theme-secondary-bg-color);
    color: var(--tg-theme-text-color);
    font-family: system-ui, sans-serif;
}

main {
    padding: 16px;
}
</style>

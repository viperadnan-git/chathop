<script lang="ts">
import Icon from "./Icon.svelte";

let {
    value = $bindable(""),
    placeholder = "Search",
    oninput,
}: {
    value?: string;
    placeholder?: string;
    oninput?: (value: string) => void;
} = $props();
</script>

<label class="ui-search-field">
    <Icon name="search" size={22} />
    <input
        type="search"
        bind:value
        {placeholder}
        aria-label={placeholder}
        oninput={(event) => oninput?.(event.currentTarget.value)}
        enterkeyhint="search"
        spellcheck="false"
        autocapitalize="off"
        autocomplete="off"
    />
</label>

<style>
.ui-search-field {
    display: flex;
    align-items: center;
    gap: 11px;
    height: var(--ui-field);
    padding: 0 var(--ui-row-pad) 0 15px;
    border-radius: var(--ui-r-field);
    background: var(--ui-card);
    color: var(--ui-muted);
    cursor: text;
}
input {
    flex: 1;
    min-width: 0;
    height: 100%;
    /* BotFather's text sits a pixel above the middle. */
    padding: 0 0 2px;
    border: 0;
    border-radius: 0;
    appearance: none;
    background: none;
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-body);
}
input::-webkit-search-cancel-button {
    appearance: none;
}
input::placeholder {
    color: var(--ui-muted);
    opacity: 1;
}
/* The caret shows focus, as in BotFather. */
input:focus {
    outline: none;
}
</style>

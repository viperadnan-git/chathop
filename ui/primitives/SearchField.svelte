<script lang="ts">
import { impact } from "../telegram/haptics";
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

let input: HTMLInputElement;

function set(next: string) {
    value = next;
    oninput?.(next);
}
</script>

<label class="ui-search-field">
    <Icon name="search" size={17} />
    <input
        bind:this={input}
        type="search"
        {value}
        {placeholder}
        aria-label={placeholder}
        oninput={(event) => set(event.currentTarget.value)}
        enterkeyhint="search"
        spellcheck="false"
        autocapitalize="off"
        autocomplete="off"
    />
    {#if value}
        <button
            type="button"
            aria-label="Clear"
            onclick={() => {
                impact();
                set("");
                input.focus();
            }}
        >
            <Icon name="close" size={20} />
        </button>
    {/if}
</label>

<style>
.ui-search-field {
    display: flex;
    align-items: center;
    gap: 13px;
    height: var(--ui-field);
    padding: 0 var(--ui-row-pad) 0 18px;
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
button {
    flex: none;
    display: grid;
    place-items: center;
    width: var(--ui-field);
    height: var(--ui-field);
    margin-right: calc(-1 * var(--ui-row-pad));
    padding: 0;
    color: var(--ui-muted);
    transition: opacity var(--ui-quick) var(--ui-ease);
}
@media (hover: hover) and (pointer: fine) {
    button:hover {
        opacity: var(--ui-hover-fade);
    }
}
button:active {
    opacity: var(--ui-press-fade);
    transition-delay: var(--ui-press-delay);
}
button:focus-visible {
    outline-offset: -2px;
}
</style>

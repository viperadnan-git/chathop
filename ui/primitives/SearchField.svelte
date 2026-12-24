<script lang="ts">
import { impact } from "../telegram/haptics";
import Icon from "./Icon.svelte";

let {
    value = $bindable(""),
    placeholder = "Search",
    label,
    name,
    status = "",
    describedby,
    autofocus = false,
    oninput,
}: {
    value?: string;
    placeholder?: string;
    /** The placeholder, unless it says something else. */
    label?: string;
    name?: string;
    /** Puts a mark in the magnifier's place. */
    status?: "" | "error";
    /** The id of the text that explains an error. */
    describedby?: string;
    /** For a page that is there to fill this field in. */
    autofocus?: boolean;
    oninput?: (value: string) => void;
} = $props();

let input: HTMLInputElement;

function set(next: string) {
    value = next;
    oninput?.(next);
}
</script>

<label class="ui-search-field">
    <span class={["icon", status]}>
        {#if status === "error"}
            <Icon name="alert" size={20} />
        {:else}
            <Icon name="search" size={17} />
        {/if}
    </span>
    <!-- svelte-ignore a11y_autofocus -->
    <input
        bind:this={input}
        type="search"
        {value}
        {placeholder}
        {name}
        {autofocus}
        aria-label={label ?? placeholder}
        aria-invalid={status === "error"}
        aria-describedby={describedby}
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
            <Icon name="close" size={18} />
        </button>
    {/if}
</label>

<style>
.ui-search-field {
    display: flex;
    align-items: center;
    height: var(--ui-field);
    border-radius: var(--ui-r-field);
    background: var(--ui-card);
    color: var(--ui-muted);
    cursor: text;
}
/* An icon's box with a field's inset on both sides; the icon stands a little
   right of the middle. live */
.icon {
    flex: none;
    display: flex;
    justify-content: center;
    width: calc(var(--ui-icon-box) + 2 * var(--ui-field-inset));
    padding-left: 5px;
}
.error {
    color: var(--ui-danger);
}
input {
    flex: 1;
    min-width: 0;
    height: 100%;
    padding: 12px var(--ui-row-pad) 12px 0;
    border: 0;
    border-radius: 0;
    appearance: none;
    background: none;
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-body);
    line-height: 18px;
}
/* The button brings the room to the edge. */
input:has(+ button) {
    padding-right: 0;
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

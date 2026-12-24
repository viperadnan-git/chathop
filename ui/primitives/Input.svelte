<script lang="ts">
import { impact } from "../telegram/haptics";
import Icon from "./Icon.svelte";

let {
    value = $bindable(""),
    placeholder = "",
    label,
    type = "text",
    mono = false,
    status = "",
    clearable = false,
    oninput,
}: {
    value?: string;
    placeholder?: string;
    label: string;
    type?: "text" | "url";
    mono?: boolean;
    status?: "" | "error";
    /** Shows a button that empties the field while it holds something. */
    clearable?: boolean;
    /** For a field whose stored form differs from what is typed. */
    oninput?: (value: string) => void;
} = $props();

let input: HTMLInputElement;

function set(next: string) {
    value = next;
    oninput?.(next);
}
</script>

<div class={["ui-input", { mono }]}>
    {#if status === "error"}
        <span class="alert"><Icon name="alert" size={28} /></span>
    {/if}
    <input
        bind:this={input}
        {type}
        {value}
        {placeholder}
        aria-label={label}
        aria-invalid={status === "error"}
        oninput={(event) => set(event.currentTarget.value)}
        spellcheck="false"
        autocapitalize="off"
        autocomplete="off"
    />
    {#if clearable && value}
        <button
            type="button"
            aria-label="Clear"
            onclick={() => {
                impact();
                set("");
                input.focus();
            }}
        >
            <Icon name="close" size={27} />
        </button>
    {/if}
</div>

<style>
/* content-box: the separator adds to the row's height, as in BotFather. */
.ui-input {
    display: flex;
    align-items: center;
    box-sizing: content-box;
    height: var(--ui-field);
    padding: 0 var(--ui-row-pad);
}
.ui-input:not(:last-child) {
    border-bottom: 1px solid var(--ui-separator);
}
/* The glyph's "!" is a hole; the disc behind it fills it. */
.alert {
    display: grid;
    margin: 0 8px 0 -2px;
    color: var(--ui-alert);
    background: radial-gradient(
        circle,
        var(--ui-on-danger) 7px,
        transparent 7px
    );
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
.mono input {
    font-family: ui-monospace, "SF Mono", SFMono-Regular, Menlo, monospace;
    font-size: var(--ui-note);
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

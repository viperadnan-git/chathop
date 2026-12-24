<script lang="ts">
import { focusOnMount } from "../patterns/focus";
import { impact } from "../telegram/haptics";
import Icon from "./Icon.svelte";

let {
    // No fallback: Svelte refuses to bind undefined to a prop that has one.
    value = $bindable(),
    placeholder = "",
    label,
    name,
    prefix = "",
    describedby,
    type = "text",
    mono = false,
    status = "",
    clearable = false,
    readonly = false,
    maxlength,
    autofocus = false,
    oninput,
}: {
    value?: string;
    placeholder?: string;
    label: string;
    name?: string;
    /** Fixed text the value goes on from, like the / of a command. */
    prefix?: string;
    /** The id of the text that explains an error. */
    describedby?: string;
    type?: "text" | "url";
    mono?: boolean;
    status?: "" | "error";
    /** Shows a button that empties the field while it holds something. */
    clearable?: boolean;
    /** Shows a value that cannot be changed here. */
    readonly?: boolean;
    maxlength?: number;
    /** For a page that is there to fill this field in. */
    autofocus?: boolean;
    /** For a field whose stored form differs from what is typed. */
    oninput?: (value: string) => void;
} = $props();

let input: HTMLInputElement;

function set(next: string) {
    value = next;
    oninput?.(next);
}
</script>

<div class={["ui-input", status, { mono }]}>
    {#if prefix}<span class="prefix" aria-hidden="true">{prefix}</span>{/if}
    <input
        bind:this={input}
        {type}
        {name}
        {value}
        {placeholder}
        {readonly}
        {maxlength}
        aria-label={label}
        aria-invalid={status === "error"}
        aria-describedby={describedby}
        oninput={(event) => set(event.currentTarget.value)}
        spellcheck="false"
        autocapitalize="off"
        autocomplete="off"
        data-ui-autofocus={autofocus ? "" : undefined}
        {@attach focusOnMount}
    />
    {#if clearable}
        <button
            type="button"
            class={{ shown: value }}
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
</div>

<style>
.ui-input {
    position: relative;
    display: flex;
    align-items: center;
    height: var(--ui-field);
}
.ui-input:not(:last-child) {
    margin-bottom: 1px;
    box-shadow: 0 1px 0 var(--ui-separator);
}
.prefix {
    padding-left: var(--ui-row-pad);
    line-height: 18px;
}
input {
    flex: 1;
    min-width: 0;
    height: 100%;
    padding: 11px var(--ui-row-pad);
    border: 0;
    border-radius: 0;
    appearance: none;
    background: none;
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-body);
    line-height: 20px;
}
.prefix + input {
    padding-left: 0;
}
.error input {
    color: var(--ui-danger-bg);
    transition: color 50ms ease-in;
}
input:read-only {
    color: var(--ui-muted);
    cursor: default;
}
/* Text stops short of the button that lies over its end. */
input:has(+ .shown) {
    padding-right: var(--ui-field);
}
.mono input {
    font-family: ui-monospace, "SF Mono", SFMono-Regular, Menlo, monospace;
    font-size: var(--ui-note);
}
/* The caret shows focus, as in BotFather. */
input:focus {
    outline: none;
}
button {
    position: absolute;
    right: 0;
    display: grid;
    place-items: center;
    width: var(--ui-field);
    height: var(--ui-field);
    color: var(--ui-muted);
    visibility: hidden;
    opacity: 0;
    transition:
        visibility var(--ui-swift) var(--ui-ease),
        opacity var(--ui-swift) var(--ui-ease);
}
.shown {
    visibility: visible;
    opacity: 1;
}
button:active {
    opacity: var(--ui-press-fade);
    transition-delay: var(--ui-press-delay);
}
button:focus-visible {
    outline-offset: -2px;
}
</style>

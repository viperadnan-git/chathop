<script lang="ts">
import { focusOnMount } from "../patterns/focus";

// No fallback on the bindable: Svelte refuses to bind undefined to a prop
// that has one.
let {
    value = $bindable(),
    placeholder = "",
    label,
    maxlength,
    autofocus = false,
}: {
    value?: string;
    placeholder?: string;
    label: string;
    maxlength?: number;
    /** For a page that is there to fill this field in. */
    autofocus?: boolean;
} = $props();
</script>

<div class="ui-textarea" data-value={value ?? ""}>
    <textarea
        bind:value
        {placeholder}
        {maxlength}
        aria-label={label}
        rows="1"
        data-ui-autofocus={autofocus ? "" : undefined}
        {@attach focusOnMount}
    ></textarea>
</div>

<style>
/* Sizes itself: an invisible copy of the text shares the textarea's cell. */
.ui-textarea {
    display: grid;
    min-height: var(--ui-field);
    font-size: var(--ui-body);
    line-height: 20px;
}
.ui-textarea:not(:last-child) {
    margin-bottom: 1px;
    box-shadow: 0 1px 0 var(--ui-separator);
}
.ui-textarea::after,
textarea {
    grid-area: 1 / 1;
    min-width: 0;
    padding: 11px var(--ui-row-pad);
    font: inherit;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
}
.ui-textarea::after {
    content: attr(data-value) " ";
    visibility: hidden;
}
textarea {
    border: 0;
    border-radius: 0;
    appearance: none;
    background: none;
    color: var(--ui-text);
    resize: none;
    overflow: hidden;
}
/* The caret shows focus, as in BotFather. */
textarea:focus {
    outline: none;
}
</style>

<script lang="ts">
// No fallback on the bindable: Svelte refuses to bind undefined to a prop
// that has one.
let {
    value = $bindable(),
    placeholder = "",
}: { value?: string; placeholder?: string } = $props();
</script>

<div class="ui-textarea" data-value={value ?? ""}>
    <textarea bind:value {placeholder} rows="1"></textarea>
</div>

<style>
/* Sizes itself: an invisible copy of the text shares the textarea's cell. */
.ui-textarea {
    display: grid;
    /* One line is as tall as an Input, its text a pixel above the middle. */
    padding: 10px var(--ui-row-pad) 12px;
    font-size: var(--ui-body);
    line-height: calc(var(--ui-field) - 22px);
}
.ui-textarea:not(:last-child) {
    border-bottom: 1px solid var(--ui-separator);
}
.ui-textarea::after,
textarea {
    grid-area: 1 / 1;
    min-width: 0;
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
    padding: 0;
    appearance: none;
    background: none;
    color: var(--ui-text);
    resize: none;
    overflow: hidden;
}
textarea::placeholder {
    color: var(--ui-muted);
    opacity: 1;
}
/* The caret shows focus, as in BotFather. */
textarea:focus {
    outline: none;
}
</style>

<script lang="ts">
import Row from "../patterns/Row.svelte";
import { selection } from "../telegram/haptics";

let {
    value = $bindable(),
    label,
    placeholder = "Default",
    onchange,
}: {
    /** `#rrggbb`, or nothing while none is chosen. */
    value?: string;
    label: string;
    /** Shown while none is chosen. */
    placeholder?: string;
    onchange?: (value: string) => void;
} = $props();
</script>

<Row {label}>
    {#snippet trailing()}
        <span class="ui-color">
            {#if value}<span class="swatch" style:background={value}></span>{/if}
            <span class="value">{value ?? placeholder}</span>
            <!-- Invisible over the whole row: the platform's own picker. -->
            <input
                type="color"
                aria-label={label}
                value={value ?? "#000000"}
                oninput={(event) => (value = event.currentTarget.value)}
                onchange={(event) => {
                    selection();
                    onchange?.(event.currentTarget.value);
                }}
            />
        </span>
    {/snippet}
</Row>

<style>
.ui-color {
    display: flex;
    align-items: center;
    gap: var(--ui-inline-gap);
    border-radius: var(--ui-r-badge);
}
.value {
    font-family: ui-monospace, "SF Mono", SFMono-Regular, Menlo, monospace;
    font-size: var(--ui-body);
    line-height: 20px;
}
.swatch {
    width: 16px;
    height: 16px;
    border-radius: 50%;
    box-shadow: inset 0 0 0 1px var(--ui-separator);
}
input {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    opacity: 0;
    cursor: pointer;
}
.ui-color:has(input:focus-visible) {
    outline: 2px solid var(--ui-accent);
    outline-offset: 4px;
}
</style>

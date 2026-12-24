<script lang="ts">
import { selection } from "../telegram/haptics";
import Icon, { type IconName } from "./Icon.svelte";

let {
    options,
    value,
    label,
    onpick,
    disabled = false,
}: {
    options: readonly { value: string; label: string; icon: IconName }[];
    /** The one chosen, where one always is: a picture over each name. */
    value?: string;
    /** What is being chosen. */
    label?: string;
    onpick: (value: string) => void;
    disabled?: boolean;
} = $props();

const picker = $derived(value !== undefined);
</script>

<fieldset class={["ui-choices", { picker }]} aria-label={label}>
    {#each options as option (option.value)}
        <button
            type="button"
            {disabled}
            aria-pressed={picker ? option.value === value : undefined}
            onclick={() => {
                if (picker) {
                    if (option.value === value) return;
                    selection();
                }
                onpick(option.value);
            }}
        >
            <Icon name={option.icon} size={picker ? 44 : 20} />
            <span>{option.label}</span>
        </button>
    {/each}
</fieldset>

<style>
.ui-choices {
    display: grid;
    grid-auto-flow: column;
    grid-auto-columns: minmax(0, 1fr);
}
.ui-choices:not(:last-child) {
    margin-bottom: 1px;
    box-shadow: 0 1px 0 var(--ui-separator);
}
button {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: var(--ui-inline-gap);
    min-height: var(--ui-row);
    /* Centred, so it shows only when tight: three fit a 320px screen. */
    padding: var(--ui-row-block) calc(var(--ui-inline-gap) / 2);
    color: var(--ui-accent);
    font-size: var(--ui-body);
    line-height: 20px;
}
button:not(:first-child) {
    border-left: 1px solid var(--ui-separator);
}
button:disabled {
    opacity: var(--ui-disabled);
    cursor: default;
}
.picker {
    grid-auto-columns: auto;
    justify-content: space-around;
    padding: 18px 18px 12px;
}
.picker button {
    flex-direction: column;
    gap: 12px;
    padding: 0;
    border: 0;
    color: var(--ui-muted);
    font-size: var(--ui-caption);
    line-height: calc(10 / 7);
}
.picker span {
    padding: 3px 8px 2px;
    border-radius: var(--ui-r-pill);
}
.picker button > :global(*) {
    transition: all var(--ui-quick) ease-in;
}
.picker [aria-pressed="false"] > :global(.ui-icon) {
    opacity: 0.4;
}
.picker [aria-pressed="true"] > span {
    background: var(--ui-button-bg);
    color: var(--ui-on-accent);
}
@media (hover: hover) and (pointer: fine) {
    .ui-choices:not(.picker) > button:hover:not(:disabled) {
        background: var(--ui-hover);
    }
}
.ui-choices:not(.picker) > button:active:not(:disabled) {
    background: var(--ui-hover);
    transition: background-color 0s var(--ui-press-delay);
}
</style>

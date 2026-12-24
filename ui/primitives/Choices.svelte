<script lang="ts">
import { impact } from "../telegram/haptics";
import Icon, { type IconName } from "./Icon.svelte";

let {
    options,
    onpick,
    disabled = false,
}: {
    options: readonly { value: string; label: string; icon: IconName }[];
    onpick: (value: string) => void;
    disabled?: boolean;
} = $props();
</script>

<div class="ui-choices">
    {#each options as option (option.value)}
        <button
            type="button"
            {disabled}
            onclick={() => {
                impact();
                onpick(option.value);
            }}
        >
            <Icon name={option.icon} size={20} />
            {option.label}
        </button>
    {/each}
</div>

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
    padding: var(--ui-row-block) var(--ui-row-pad);
    color: var(--ui-accent);
    font-size: var(--ui-body);
    line-height: 20px;
    transition: background-color var(--ui-swift) var(--ui-ease);
}
button:not(:first-child) {
    border-left: 1px solid var(--ui-separator);
}
@media (hover: hover) and (pointer: fine) {
    button:hover:not(:disabled) {
        background: var(--ui-hover);
    }
}
button:active:not(:disabled) {
    background: var(--ui-press);
    transition-duration: 0s;
    transition-delay: var(--ui-press-delay);
}
button:disabled {
    opacity: var(--ui-disabled);
    cursor: default;
}
</style>

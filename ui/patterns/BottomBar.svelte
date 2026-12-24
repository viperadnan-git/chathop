<script lang="ts">
import Button from "../primitives/Button.svelte";
import { bottomButton } from "../telegram";
import { getCovered } from "./covered";

let {
    label,
    disabled = false,
    busy = false,
    onclick,
}: {
    label: string;
    disabled?: boolean;
    busy?: boolean;
    onclick: () => void;
} = $props();

const owner = {};
const covered = getCovered();
let drawn = $state(false);

$effect(() => {
    const state = covered() ? null : { label, disabled, busy, onclick };
    drawn = !bottomButton(state, undefined, owner);
});
$effect(() => () => {
    bottomButton(null, undefined, owner);
});
</script>

{#if drawn}
    <div class="ui-bottom-bar">
        <Button {label} {disabled} {busy} {onclick} />
    </div>
{/if}

<style>
.ui-bottom-bar {
    /* Telegram's own. */
    --ui-button: var(--ui-main-button);
    --ui-r-button: var(--ui-r-main-button);
    --ui-weight-button: 500;
    --ui-body: var(--ui-main-button-text);
    position: sticky;
    bottom: 0;
    z-index: var(--ui-z-bar);
    display: grid;
    /* Out over the Screen's gutters, to its edges. */
    margin: auto calc(-1 * (var(--ui-safe-right) + var(--ui-gutter))) 0
        calc(-1 * (var(--ui-safe-left) + var(--ui-gutter)));
    padding: var(--ui-main-button-gap)
        calc(var(--ui-safe-right) + var(--ui-main-button-gap))
        calc(var(--ui-safe-bottom) + var(--ui-main-button-gap))
        calc(var(--ui-safe-left) + var(--ui-main-button-gap));
    background: var(--ui-card);
}
</style>

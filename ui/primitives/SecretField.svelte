<script lang="ts" module>
const HEIGHT = 16;
const CHAR = 6.1;
const DOTS = 4.8;
const LEVELS = [1, 1, 1, 0.6, 0.25];

const noise = (n: number) => {
    const x = Math.sin(n) * 43758.5453;
    return x - Math.floor(x);
};

/** Telegram's spoiler: specks placed by index, so only the length shows. */
function specks(length: number) {
    const width = length * CHAR;
    const paths = LEVELS.map(() => "");
    for (let i = 0; i < length * DOTS; i++) {
        const x = 1 + noise(i * 2 + 1) * (width - 2);
        const y = 1 + noise(i * 2 + 2) * (HEIGHT - 2);
        paths[i % LEVELS.length] += `M${x.toFixed(1)} ${y.toFixed(1)}h0`;
    }
    return { width, paths };
}
</script>

<script lang="ts">
import { impact } from "../telegram/haptics";
import Icon, { type IconName } from "./Icon.svelte";

let {
    value,
    icon = "key",
    oncopy,
}: {
    value: string;
    icon?: IconName;
    /** Takes taps: the first shows the value, the next calls this. */
    oncopy?: () => void;
} = $props();

// The value that was shown, so another one starts hidden.
let seen = $state<string>();
const shown = $derived(seen === value);

function tap() {
    impact();
    if (shown) oncopy?.();
    seen = value;
}

const mask = $derived(specks(value.length));
</script>

<svelte:element
    this={oncopy ? "button" : "div"}
    type={oncopy ? "button" : undefined}
    class="ui-secret-field"
    role={oncopy ? "button" : "img"}
    aria-label={shown ? undefined : oncopy ? "Show the value" : "Hidden value"}
    title={shown ? "Copy" : undefined}
    onclick={oncopy ? tap : undefined}
>
    <span class="icon"><Icon name={icon} size={19} /></span>
    {#if shown}
        <span class="shown">{value}</span>
    {:else}
        <span class="mask">
            <svg width={mask.width} height={HEIGHT} aria-hidden="true">
                {#each mask.paths as d, i (i)}
                    <path {d} opacity={LEVELS[i]} />
                {/each}
            </svg>
        </span>
    {/if}
</svelte:element>

<style>
.ui-secret-field {
    display: flex;
    align-items: center;
    width: calc(100% - 2 * var(--ui-row-pad));
    height: var(--ui-field);
    margin: var(--ui-row-pad) var(--ui-row-pad) 8px;
    padding: 9px var(--ui-field-inset);
    border-radius: var(--ui-r-button);
    background: var(--ui-inset);
}
/* A field in the card, not a row of it. */
.ui-secret-field:last-child {
    margin-bottom: var(--ui-row-pad);
}
/* What is left of a Row's slot and gap, so text starts on its icon column. */
.icon {
    flex: none;
    display: grid;
    place-items: center;
    width: var(--ui-icon-box);
    height: var(--ui-icon-box);
    margin-right: calc(
        var(--ui-icon-slot) + var(--ui-inline-gap) - var(--ui-field-inset) -
            var(--ui-icon-box)
    );
}
.mask {
    display: flex;
    min-width: 0;
    overflow: hidden;
}
.shown {
    min-width: 0;
    overflow: hidden;
    text-align: left;
    text-overflow: ellipsis;
    white-space: nowrap;
    animation: show 0.15s ease;
}
@keyframes show {
    from {
        color: transparent;
    }
}
svg {
    flex: none;
}
path {
    stroke: currentColor;
    stroke-width: 1.8;
    stroke-linecap: round;
}
</style>

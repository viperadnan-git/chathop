<script lang="ts">
import type { Snippet } from "svelte";
import { impact, selection } from "../telegram/haptics";
import Icon from "./Icon.svelte";

let {
    file = $bindable(),
    label,
    caption,
    accept = "image/*",
    action,
    onchange,
}: {
    file?: File | null;
    label: string;
    /** A line under the picture, in the same frame. */
    caption?: string;
    accept?: string;
    /** Under the frame: a pill Button. Gets the function that opens the
     * picker. */
    action?: Snippet<[() => void]>;
    onchange?: (file: File | null) => void;
} = $props();

let input: HTMLInputElement;
let preview = $state("");

$effect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    preview = url;
    return () => {
        URL.revokeObjectURL(url);
        preview = "";
    };
});

function pick() {
    const next = input.files?.[0];
    // Emptied, so the same file can be picked again after a clear.
    input.value = "";
    // A dropped file is not held to `accept`.
    if (!next?.type.startsWith("image/")) return;
    file = next;
    selection();
    onchange?.(next);
}

function clear() {
    file = null;
    impact();
    onchange?.(null);
    input.focus();
}
</script>

<div class="ui-dropzone">
    <div class={["frame", { filled: preview, captioned: caption }]}>
        <div class="target">
            {#if preview}
                <img src={preview} alt={file?.name} />
            {:else}
                <Icon name="camera" size={28} />
            {/if}
            <!-- Invisible over the target: it takes the tap and the drop. -->
            <input
                bind:this={input}
                type="file"
                {accept}
                aria-label={label}
                onchange={pick}
            />
        </div>
        {#if preview}
            <button type="button" aria-label="Remove picture" onclick={clear}>
                <Icon name="close" size={18} />
            </button>
        {/if}
        {#if caption}<div class="caption">{caption}</div>{/if}
    </div>
    {#if action}
        <div class="action">{@render action(() => input.click())}</div>
    {/if}
</div>

<style>
.ui-dropzone {
    padding: 18px; /* live */
}
.ui-dropzone:has(> .action) {
    padding-bottom: 12px;
}
.ui-dropzone:not(:last-child) {
    margin-bottom: 1px;
    box-shadow: 0 1px 0 var(--ui-separator);
}
.action {
    display: flex;
    justify-content: center;
    margin-top: 12px;
}
.frame {
    position: relative;
    width: 100%;
    max-width: 292px;
    margin-inline: auto;
    padding: 2px;
    overflow: hidden;
    border-radius: var(--ui-r-media);
    background: var(--ui-quiet);
}
.target {
    position: relative;
    display: grid;
    place-items: center;
    aspect-ratio: 16 / 9;
    border: 1px dashed var(--ui-accent);
    border-radius: calc(var(--ui-r-media) - 2px);
    background: color-mix(in srgb, var(--ui-accent) 7%, var(--ui-quiet));
    color: var(--ui-accent);
}
.captioned .target {
    border-bottom-left-radius: 6px;
    border-bottom-right-radius: 6px;
}
.captioned {
    padding-bottom: 10px;
}
.filled .target {
    border-color: transparent;
}
/* Out over the border and the frame. */
img {
    position: absolute;
    inset: -3px;
    width: calc(100% + 6px);
    height: calc(100% + 6px);
    object-fit: cover;
}
input {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    opacity: 0;
    cursor: pointer;
}
.frame:has(input:focus-visible) {
    outline: 2px solid var(--ui-accent);
    outline-offset: 2px;
}
/* The press tint, over the fill or the picture. */
.target::after {
    content: "";
    position: absolute;
    inset: -1px;
    border-radius: inherit;
    background: var(--ui-press);
    opacity: 0;
    pointer-events: none;
    transition: opacity var(--ui-quick) var(--ui-ease);
}
.filled .target::after {
    inset: -3px;
    border-radius: 0;
}
@media (hover: hover) and (pointer: fine) {
    .target:hover::after {
        background: var(--ui-hover);
        opacity: 1;
    }
}
.target:active::after {
    background: var(--ui-press);
    opacity: 1;
    transition-delay: var(--ui-press-delay);
}
button {
    position: absolute;
    top: 8px;
    right: 8px;
    display: grid;
    place-items: center;
    width: var(--ui-pill);
    height: var(--ui-pill);
    border-radius: 50%;
    background: var(--ui-quiet);
    color: var(--ui-text);
}
/* The tap target. */
button::before {
    content: "";
    position: absolute;
    inset: -8px;
}
button::after {
    content: "";
    position: absolute;
    inset: 0;
    border-radius: 50%;
    background: var(--ui-press);
    opacity: 0;
    transition: opacity var(--ui-quick) var(--ui-ease);
}
@media (hover: hover) and (pointer: fine) {
    button:hover::after {
        background: var(--ui-hover);
        opacity: 1;
    }
}
button:active::after {
    background: var(--ui-press);
    opacity: 1;
    transition-delay: var(--ui-press-delay);
}
.caption {
    padding: 10px 10px 0;
    font-weight: var(--ui-weight-button);
    line-height: 20px;
    overflow-wrap: anywhere;
}
</style>

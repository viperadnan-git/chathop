<script lang="ts">
import { type Snippet, tick } from "svelte";
import { impact, selection } from "../telegram/haptics";
import Icon from "./Icon.svelte";
import Menu from "./Menu.svelte";

let {
    file = $bindable(),
    label,
    caption,
    accept = "image/*",
    busy = false,
    action,
    onchange,
    onreject,
}: {
    file?: File | null;
    label: string;
    /** A line under the picture, in the same frame. */
    caption?: string;
    accept?: string;
    /** Uploading: the picture is blurred. */
    busy?: boolean;
    /** Under the frame: a pill Button. Gets the function that opens the
     * picker. */
    action?: Snippet<[() => void]>;
    onchange?: (file: File | null) => void;
    /** A file it did not take. It shows nothing itself: say so. */
    onreject?: (reason: "type", file: File) => void;
} = $props();

let input: HTMLInputElement;
let button: HTMLButtonElement | undefined = $state();
let preview = $state("");
let menu = $state(false);
const id = $props.id();

$effect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    preview = url;
    return () => {
        URL.revokeObjectURL(url);
        preview = "";
    };
});

// The picker only offers what `accept` names, and a drop goes past it.
function takes({ name, type }: File) {
    if (!type.startsWith("image/")) return false;
    if (!accept) return true;
    return accept
        .toLowerCase()
        .split(",")
        .map((part) => part.trim())
        .some((part) => {
            if (part.startsWith(".")) return name.toLowerCase().endsWith(part);
            if (part.endsWith("/*"))
                return part === "*/*" || type.startsWith(part.slice(0, -1));
            return part === type;
        });
}

async function take(next?: File) {
    if (!next) return;
    if (!takes(next)) return onreject?.("type", next);
    const held = document.activeElement === input;
    file = next;
    selection();
    onchange?.(next);
    await tick();
    // The picker gives way to the menu's button.
    if (held) button?.focus();
}

async function clear() {
    file = null;
    impact();
    onchange?.(null);
    await tick();
    input.focus();
}
</script>

<div class="ui-dropzone">
    <div
        class={["frame", { filled: preview, captioned: caption, busy }]}
        aria-busy={busy}
    >
        <Menu
            {id}
            bind:open={menu}
            {label}
            align="end"
            items={[
                { label: "Replace picture", onclick: () => input.click() },
                { label: "Remove picture", onclick: clear },
            ]}
        />
        <div class={["target", { open: menu }]}>
            {#if preview}
                <img src={preview} alt={file?.name} />
            {:else}
                <Icon name="camera" size={28} />
            {/if}
            <!-- Both lie invisible over the target and take the tap and the
                 drop: the picker while it is empty, then the menu's button. -->
            <input
                bind:this={input}
                type="file"
                {accept}
                aria-label={label}
                hidden={!!preview}
                onchange={() => {
                    const next = input.files?.[0];
                    // Emptied, so the same file can be picked again.
                    input.value = "";
                    take(next);
                }}
            />
            {#if preview}
                <button
                    bind:this={button}
                    type="button"
                    aria-label="{label}: replace or remove"
                    aria-haspopup="menu"
                    aria-expanded={menu}
                    aria-controls={id}
                    onclick={() => {
                        impact("soft");
                        menu = !menu;
                    }}
                    ondragover={(event) => event.preventDefault()}
                    ondrop={(event) => {
                        event.preventDefault();
                        take(event.dataTransfer?.files[0]);
                    }}
                ></button>
            {/if}
        </div>
        {#if caption}<div class="caption">{caption}</div>{/if}
    </div>
    {#if action}
        <div class="action">{@render action(() => input.click())}</div>
    {/if}
</div>

<style>
.ui-dropzone {
    padding: 18px;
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
.busy img {
    filter: blur(15px);
}
/* Over its menu's scrim. */
.open {
    z-index: var(--ui-z-dialog);
}
input,
button {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    opacity: 0;
    cursor: pointer;
}
.frame:has(.target > :focus-visible) {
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
.target:active::after {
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

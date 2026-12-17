<script lang="ts">
import { tick } from "svelte";
import { CHAT_KINDS } from "../telegram";
import Icon from "../ui/Icon.svelte";
import IconButton from "../ui/IconButton.svelte";

// One end of a forward: Telegram's own list (one button per kind, since
// request_chat cannot offer both), or a chat typed in. Typing grows the third
// cell over the row rather than adding one, so the card keeps its height.
let {
    onpick,
    onfind,
    disabled = false,
    finding = false,
}: {
    onpick: (kind: "channel" | "group") => void;
    onfind: (input: string) => void;
    disabled?: boolean;
    finding?: boolean;
} = $props();

let typing = $state(false);
let value = $state("");
let input = $state<HTMLInputElement>();
let enter = $state<HTMLButtonElement>();

async function open() {
    typing = true;
    await tick();
    input?.focus();
}

async function shut() {
    typing = false;
    await tick();
    enter?.focus();
}

function find() {
    if (value.trim() && !finding) onfind(value.trim());
}
</script>

<div class="ui-chooser" class:typing>
    {#each CHAT_KINDS as kind (kind.value)}
        <button
            type="button"
            class="cell kind"
            disabled={disabled || typing}
            inert={typing}
            onclick={() => onpick(kind.value)}
        >
            <span class="face"><Icon name={kind.icon} size={22} />{kind.label}</span>
        </button>
    {/each}

    <div class="third">
        <button
            type="button"
            class="cell enter"
            {disabled}
            inert={typing}
            bind:this={enter}
            onclick={open}
        >
            <span class="face"><Icon name="keyword" size={22} />Link / ID</span>
        </button>
        <form
            class="entry"
            inert={!typing}
            onsubmit={(e) => {
                e.preventDefault();
                find();
            }}
        >
            <span class="glyph" aria-hidden="true">
                <Icon name="keyword" size={22} />
            </span>
            <input
                bind:this={input}
                bind:value
                placeholder="@username, t.me link or chat id"
                aria-label="Chat"
                spellcheck="false"
                autocapitalize="off"
                autocomplete="off"
                enterkeyhint="search"
                onkeydown={(e) => e.key === "Escape" && shut()}
            />
            <!-- One action at a time: nothing typed, the way back; something
                 typed, the way on. -->
            {#if finding}
                <IconButton
                    name="spinner"
                    label="Finding the chat"
                    variant="normal"
                    onclick={find}
                />
            {:else if value.trim()}
                <IconButton
                    name="search"
                    label="Find this chat"
                    variant="normal"
                    onclick={find}
                />
            {:else}
                <IconButton name="close" label="Back to Channel and Group" onclick={shut} />
            {/if}
        </form>
    </div>
</div>

<style>
.ui-chooser {
    display: grid;
    grid-template-columns: 1fr 1fr 1fr;
    min-height: var(--ui-row);
    transition: grid-template-columns var(--ui-swift) var(--ui-ease-out);
}
/* Channel and Group fold away to nothing; the third cell takes the row. */
.typing {
    grid-template-columns: 0fr 0fr 1fr;
}
.cell {
    display: flex;
    align-items: center;
    justify-content: center;
    min-width: 0;
    /* A track can only reach 0 if the cell has no padding of its own: the
       padding lives on the face instead. */
    padding: 0;
    overflow: hidden;
    border: 0;
    background: none;
    color: var(--ui-accent);
    font: inherit;
    font-size: var(--ui-body);
    cursor: pointer;
    transition:
        opacity var(--ui-quick) var(--ui-ease),
        background-color var(--ui-swift) var(--ui-ease);
}
.face {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 9px 10px;
    white-space: nowrap;
}
.cell + .cell,
.third {
    box-shadow: inset 1px 0 0 var(--ui-separator);
}
.typing .third {
    box-shadow: none;
}
.cell:active:not(:disabled) {
    background: var(--ui-press);
    transition-duration: 0s;
    transition-delay: var(--ui-press-delay);
}
@media (hover: hover) and (pointer: fine) {
    .cell:hover:not(:disabled) {
        background: var(--ui-hover);
    }
}
.cell:disabled {
    opacity: var(--ui-disabled);
    cursor: default;
}
.typing .kind {
    opacity: 0;
}

/* The button and the field share one spot and cross-fade in it. */
.third {
    display: grid;
    min-width: 0;
}
.third > * {
    grid-area: 1 / 1;
}
.typing .enter {
    opacity: 0;
}
.entry {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
    padding: 0 var(--ui-gutter);
    opacity: 0;
    transition: opacity var(--ui-quick) var(--ui-ease);
}
/* In after the row has mostly opened, out at once. */
.typing .entry {
    opacity: 1;
    transition-delay: 80ms;
}
.glyph {
    display: flex;
    flex: none;
    color: var(--ui-muted);
}
input {
    flex: 1;
    min-width: 0;
    padding: 12px 0;
    border: 0;
    background: none;
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-body);
}
input::placeholder {
    color: var(--ui-muted);
}
input:focus {
    outline: none;
}
</style>

<script lang="ts">
import { flushSync, tick } from "svelte";
import Choices from "$ui/primitives/Choices.svelte";
import IconButton from "$ui/primitives/IconButton.svelte";
import SearchField from "$ui/primitives/SearchField.svelte";
import { impact } from "$ui/telegram/haptics";
import { CHAT_KINDS } from "../telegram";

// One end of a forward, in a card: Telegram's own list (one button per kind,
// since request_chat cannot offer both), or a chat typed in.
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

const OPTIONS = [
    ...CHAT_KINDS,
    { value: "typed", label: "Link / ID", icon: "keyword" },
] as const;

let typing = $state(false);
let value = $state("");
let root: HTMLElement;
let field: SearchField | undefined = $state();

function choose(option: string) {
    if (option !== "typed") return onpick(option as "channel" | "group");
    // The field opening in the buttons' place is felt, as a section is.
    impact("soft");
    // Within the tap, or iOS keeps the keyboard shut.
    flushSync(() => (typing = true));
    field?.focus();
}

async function shut() {
    typing = false;
    await tick();
    root.querySelector<HTMLElement>("button:last-of-type")?.focus();
}

function find() {
    if (value.trim() && !finding) onfind(value.trim());
}
</script>

<div bind:this={root}>
    {#if typing}
        <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
        <form
            onsubmit={(e) => {
                e.preventDefault();
                find();
            }}
            onkeydown={(e) => {
                if (e.key !== "Escape") return;
                // Or a search field empties itself.
                e.preventDefault();
                shut();
            }}
        >
            <div class="field">
                <SearchField
                    bind:this={field}
                    bind:value
                    label="Chat"
                    placeholder="@username, t.me link or chat id"
                    status={finding ? "busy" : ""}
                />
            </div>
            <!-- One action at a time: nothing typed, the way back; something
                 typed, the way on. -->
            {#if value.trim()}
                <IconButton
                    name="source"
                    label={finding ? "Finding the chat" : "Find this chat"}
                    variant="normal"
                    disabled={finding}
                    onclick={find}
                />
            {:else}
                <IconButton
                    name="undo"
                    label="Back to Channel and Group"
                    onclick={shut}
                />
            {/if}
        </form>
    {:else}
        <Choices options={OPTIONS} label="Chat" onpick={choose} {disabled} />
    {/if}
</div>

<style>
form {
    display: flex;
    align-items: center;
    padding-right: var(--ui-row-end);
}
.field {
    flex: 1;
    min-width: 0;
}
</style>

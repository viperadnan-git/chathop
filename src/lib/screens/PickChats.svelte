<script lang="ts" module>
import type { PickedChat } from "../api";
import type { Route } from "../types";

export type Role = "source" | "destination";

/** What the picker is for: a new forward, another destination for a source,
 * or one end of an existing route replaced. A new way to choose chats is a
 * new kind here, not a new screen. */
export type PickMode =
    | { kind: "new" }
    | { kind: "add"; source: PickedChat }
    | {
          kind: "swap";
          route: Pick<Route, "id" | "version">;
          end: Role;
          source: PickedChat;
          dest: PickedChat;
      };
</script>

<script lang="ts">
import * as api from "../api";
import Chat from "../components/Chat.svelte";
import ChatChooser from "../components/ChatChooser.svelte";
import CopyId from "../components/CopyId.svelte";
import RepoCard from "../components/RepoCard.svelte";
import { run } from "../haptics";
import { until } from "../poll";
import { requestChat, TOO_OLD } from "../telegram";
import Alert from "../ui/Alert.svelte";
import Button from "../ui/Button.svelte";
import Card from "../ui/Card.svelte";
import HeaderAction from "../ui/HeaderAction.svelte";
import Heading from "../ui/Heading.svelte";
import Hero from "../ui/Hero.svelte";
import Icon from "../ui/Icon.svelte";
import IconButton from "../ui/IconButton.svelte";
import Note from "../ui/Note.svelte";
import Row from "../ui/Row.svelte";
import Sheet from "../ui/Sheet.svelte";

type Kind = "channel" | "group";

let {
    mode,
    onclose,
    oncreated,
    onstale,
}: {
    mode: PickMode;
    onclose: () => void;
    oncreated: (route: Route) => void;
    /** A swap was refused as made over a newer route: load that one. */
    onstale?: () => Promise<void>;
} = $props();

const other = (role: Role): Role =>
    role === "source" ? "destination" : "source";

/** The end decided already: shown, not picked. */
const kept: Role | null = $derived(
    mode.kind === "add"
        ? "source"
        : mode.kind === "swap"
          ? other(mode.end)
          : null,
);
/** The end being chosen; in a new forward, the first of two. */
const open: Role = $derived(kept ? other(kept) : "source");

const copy = $derived(
    mode.kind === "swap"
        ? {
              title: "Change chat",
              hero: `Change ${mode.end}`,
              icon: "swap",
              go: `Use this ${mode.end}`,
              busy: "Changing…",
          }
        : {
              title: "Add forwarding",
              hero: mode.kind === "add" ? "Add a destination" : "Choose two chats",
              icon: "forward",
              go: "Start forwarding",
              busy: "Setting it up…",
          },
);

let pickedSource = $state<PickedChat | null>(null);
let pickedDest = $state<PickedChat | null>(null);
const source = $derived(
    kept === "source" && mode.kind !== "new" ? mode.source : pickedSource,
);
const dest = $derived(
    kept === "destination" && mode.kind === "swap" ? mode.dest : pickedDest,
);
// The chat a swap replaces.
const current = $derived(
    mode.kind === "swap"
        ? mode.end === "source"
            ? mode.source
            : mode.dest
        : null,
);
// Settled by read() as soon as the picker's state arrives.
let asking = $state<Role | null>(null);
let waiting = $state<Role | null>(null);
let error = $state("");
// At the limit of forwards: the way on is the project itself.
let full = $state(false);
let creating = $state(false);
let finding = $state<Role | null>(null);

const unchanged = $derived(
    !!current && (open === "source" ? source : dest)?.chatId === current.chatId,
);
const ready = $derived(
    !!source &&
        !!dest &&
        source.chatId !== dest.chatId &&
        !unchanged &&
        !waiting &&
        !finding,
);

read();

async function read() {
    try {
        const state = await api.pickState();
        pickedSource = state.source;
        pickedDest = state.dest;
        error = state.error ?? "";
        asking = next();
    } catch {}
}

async function choose(role: Role, kind: Kind) {
    if (waiting) return;
    error = "";
    waiting = role;
    try {
        // Opening the list forgets this end, on both sides, so the screen
        // shows what is true and the wait below has something to wait for.
        const buttons = await api.pickButtons(role);
        if (role === "source") pickedSource = null;
        else pickedDest = null;

        const picked = await requestChat(buttons[kind]);
        if (picked === "unsupported") error = TOO_OLD;
        // `unknown` means Telegram never said: the server is the only witness.
        else if (picked !== "cancelled") await settle(role);
    } catch (e) {
        error = api.message(e);
    } finally {
        waiting = null;
        asking = (role === "source" ? source : dest) ? next() : role;
    }
}

async function settle(role: Role) {
    const landed = await until(
        () => api.pickState(),
        (state) => {
            if (state.error) {
                error = state.error;
                return true;
            }
            if (!(role === "source" ? state.source : state.dest)) return false;
            pickedSource = state.source;
            pickedDest = state.dest;
            return true;
        },
        { tries: 15 },
    );
    if (!landed) {
        error =
            "Telegram has not confirmed that yet. Give it a moment and try again.";
    }
}

/** A chat typed rather than picked: I have to be in it already. */
async function find(role: Role, input: string) {
    if (finding) return;
    finding = role;
    error = "";
    try {
        const resolved = await run(() => api.resolveChat(input));
        const chat = { chatId: resolved.chatId, name: resolved.title };
        if (role === "source") pickedSource = chat;
        else pickedDest = chat;
        asking = next();
    } catch (e) {
        error = api.message(e);
    } finally {
        finding = null;
    }
}

/** The end still to choose, if any. */
function next(): Role | null {
    if (!source) return "source";
    return dest ? null : "destination";
}

async function create() {
    const start = source;
    const to = dest;
    if (!ready || creating || !start || !to) return;
    creating = true;
    error = "";
    full = false;
    try {
        const made = await run(() =>
            mode.kind === "swap"
                ? api.swapChat(
                      mode.route,
                      open,
                      (open === "source" ? start : to).chatId,
                  )
                : api.createRoute(start.chatId, to.chatId),
        );
        await api.clearPicker().catch(() => {});
        oncreated(made);
    } catch (e) {
        error = api.message(e);
        full = e instanceof api.ApiError && e.code === "TOO_MANY";
        // Or trying again sends the same version, and is refused the same.
        if (e instanceof api.ApiError && e.code === "CONFLICT")
            await onstale?.().catch(() => {});
    } finally {
        creating = false;
    }
}

async function startOver() {
    await run(() => api.clearPicker()).catch(() => {});
    pickedSource = pickedDest = null;
    error = "";
    asking = open;
}
</script>

{#snippet field(role: Role, chosen: PickedChat | null)}
    <Card>
        {#if waiting === role}
            <Row label="Waiting for Telegram…">
                {#snippet leading()}<Icon name="spinner" size={20} />{/snippet}
            </Row>
        {:else if chosen && (kept === role || asking !== role)}
            {#snippet id()}<CopyId id={chosen.chatId} />{/snippet}
            {#snippet change()}
                <IconButton
                    name="edit"
                    variant="normal"
                    label="Change {chosen.name || 'this chat'}"
                    onclick={() => (asking = role)}
                />
            {/snippet}
            <!-- A kept end is shown, not chosen: nothing to change. -->
            <div class="chosen">
                <Chat
                    chatId={chosen.chatId}
                    name={chosen.name}
                    description={id}
                    trailing={kept === role ? undefined : change}
                />
            </div>
        {:else}
            <ChatChooser
                onpick={(kind) => choose(role, kind)}
                onfind={(input) => find(role, input)}
                disabled={!!waiting || (!!finding && finding !== role)}
                finding={finding === role}
            />
        {/if}
    </Card>
{/snippet}

{#snippet clearAction()}
    <HeaderAction
        label="Clear"
        tone="danger"
        prominent
        disabled={kept
            ? !(open === "source" ? pickedSource : pickedDest)
            : !source && !dest}
        onclick={startOver}
    >
        {#snippet leading()}<Icon name="undo" size={16} />{/snippet}
    </HeaderAction>
{/snippet}

<Sheet
    onback={onclose}
    backLabel="Cancel"
    title={copy.title}
    action={clearAction}
>
    <Hero title={copy.hero}>
        {#snippet glyph()}
            <Icon name={copy.icon} size={46} stroke={1.6} />
        {/snippet}
        {#snippet lede()}
            {#if current}
                {open === "source" ? "Messages will come from" : "Messages will go to"}
                the chat you choose instead of <b>{current.name || "the current one"}</b>.
                Filters and settings stay as they are.
            {:else if kept}
                New messages in this chat also get copied into the one you
                choose. Its other destinations stay as they are.
            {:else}
                New messages in the first chat get copied into the second.
                Nothing happens until you tap <b>Start forwarding</b>.
            {/if}
        {/snippet}
    </Hero>

    {#if error}
        <Alert>{error}</Alert>
        {#if full}<Card><RepoCard /></Card>{/if}
    {/if}

    <Heading title="Forward from" />
    {@render field("source", source)}
    {#if kept !== "source"}
        <Note>
            Channel or Group adds me as an admin, so I can read every message.
            For a link or ID, add me first; in a channel, as an admin.
        </Note>
    {/if}

    <Heading title="Forward to" />
    {@render field("destination", dest)}
    {#if kept !== "destination"}
        <Note>
            Channel or Group adds me with permission to post. For a link or ID,
            I have to be able to post there already.
        </Note>
    {/if}

    {#if source && dest && source.chatId === dest.chatId}
        <Note tone="danger">A chat cannot forward to itself.</Note>
    {:else if unchanged}
        <Note tone="danger">That is the chat it uses now.</Note>
    {/if}

    <Button
        label={creating ? copy.busy : copy.go}
        disabled={!ready || creating}
        onclick={create}
    />
</Sheet>

<style>
.chosen {
    display: flex;
    padding: 9px var(--ui-gutter);
}
</style>

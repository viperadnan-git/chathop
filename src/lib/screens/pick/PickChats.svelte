<script lang="ts" module>
import type { PickedChat } from "../../api";
import type { Route } from "../../types";

export type Role = "source" | "destination";

/** A new forward, another destination for a source, or one end of a route
 * replaced. */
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
import { onDestroy } from "svelte";
import Alert from "$ui/patterns/Alert.svelte";
import ChatChooser from "$ui/patterns/ChatChooser.svelte";
import Footnote from "$ui/patterns/Footnote.svelte";
import Hero from "$ui/patterns/Hero.svelte";
import MainButton from "$ui/patterns/MainButton.svelte";
import Row from "$ui/patterns/Row.svelte";
import Section from "$ui/patterns/Section.svelte";
import Sheet from "$ui/patterns/Sheet.svelte";
import Icon from "$ui/primitives/Icon.svelte";
import IconButton from "$ui/primitives/IconButton.svelte";
import Link from "$ui/primitives/Link.svelte";
import { notify, run } from "$ui/telegram/haptics";
import * as api from "../../api";
import ChatAvatar from "../../components/ChatAvatar.svelte";
import CopyId from "../../components/CopyId.svelte";
import { until } from "../../poll";
import { project } from "../../project";
import { requestChat, STUCK, TOO_OLD } from "../../telegram";

let {
    mode,
    oncreated,
    onstale,
}: {
    mode: PickMode;
    oncreated: (route: Route) => void;
    /** A swap was refused as made over a newer route: load that one. */
    onstale?: () => Promise<void>;
} = $props();

const other = (role: Role): Role =>
    role === "source" ? "destination" : "source";

const kept: Role | null = $derived(
    mode.kind === "add"
        ? "source"
        : mode.kind === "swap"
          ? other(mode.end)
          : null,
);
const open: Role = $derived(kept ? other(kept) : "source");

const copy = $derived(
    mode.kind === "swap"
        ? {
              title: `Change ${mode.end}`,
              icon: "swap" as const,
              go: `Use this ${mode.end}`,
              busy: "Changing…",
          }
        : {
              title:
                  mode.kind === "add"
                      ? "Add a destination"
                      : "Choose two chats",
              icon: "forward" as const,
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

function put(role: Role, chat: PickedChat | null) {
    if (role === "source") pickedSource = chat;
    else pickedDest = chat;
}

let gone = false;
onDestroy(() => {
    gone = true;
});

async function choose(role: Role, kind: "channel" | "group") {
    if (waiting) return;
    error = "";
    full = false;
    waiting = role;
    try {
        // Opening the list forgets this end on both sides, so the wait below
        // has something to wait for.
        const buttons = await api.pickButtons(role);
        // Or the list opens over whatever screen came next.
        if (gone) return;
        put(role, null);

        const picked = await requestChat(buttons[kind]);
        if (picked === "unsupported") error = `${TOO_OLD} use Link / ID instead.`;
        else if (picked === "stuck") error = `${STUCK} use Link / ID instead.`;
        // `unknown`: Telegram never said, so ask the server.
        else if (picked !== "cancelled") {
            await settle(role);
            notify(error ? "error" : "success");
        }
    } catch (e) {
        error = api.message(e);
        notify("error");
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
            const chat = role === "source" ? state.source : state.dest;
            if (!chat) return false;
            // This end only: the server knows nothing of one set by link.
            put(role, chat);
            return true;
        },
        { tries: 15 },
    );
    if (!landed) {
        error =
            "Telegram has not confirmed that yet. Give it a moment and try again.";
    }
}

/** I have to be in it already. */
async function find(role: Role, input: string) {
    if (finding) return;
    finding = role;
    error = "";
    full = false;
    try {
        const resolved = await run(() => api.resolveChat(input));
        const chat = { chatId: resolved.chatId, name: resolved.title };
        put(role, chat);
        asking = next();
    } catch (e) {
        error = api.message(e);
    } finally {
        finding = null;
    }
}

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
    full = false;
    asking = open;
}
</script>

{#snippet field(role: Role, chosen: PickedChat | null)}
    {#if waiting === role}
        <Row label="Waiting for Telegram…">
            {#snippet leading()}<Icon name="spinner" size={20} />{/snippet}
        </Row>
    {:else if chosen && (kept === role || asking !== role)}
        {#snippet change()}
            <IconButton
                name="edit"
                label="Change {chosen.name || 'this chat'}"
                onclick={() => (asking = role)}
            />
        {/snippet}
        <Row
            label={chosen.name || "Unnamed chat"}
            strong
            trailing={kept === role ? undefined : change}
        >
            {#snippet leading()}
                <ChatAvatar chatId={chosen.chatId} name={chosen.name} />
            {/snippet}
            {#snippet detail()}<CopyId id={chosen.chatId} />{/snippet}
        </Row>
    {:else}
        <ChatChooser
            lists={["channel", "group"]}
            onpick={(kind) => choose(role, kind)}
            onfind={(input) => find(role, input)}
            busy={!!finding}
            disabled={!!waiting}
        />
    {/if}
{/snippet}

<Sheet>
    <Hero title={copy.title}>
        {#snippet media()}<Icon name={copy.icon} size={48} />{/snippet}
        {#snippet lede()}
            {#if current}
                {open === "source" ? "Messages will come from" : "Messages will go to"}
                the chat you choose instead of <b>{current.name || "the current one"}</b>.
                Filters and settings stay as they are.
            {:else if kept}
                I also copy new messages from this chat into the one you choose. Its
                other destinations stay as they are.
            {:else}
                I copy new messages from the first chat into the second.
            {/if}
        {/snippet}
    </Hero>

    {#if error}
        <Alert>
            {error}
            {#if full}
                Delete one, or run your own
                <Link href={project.repo}>{project.name}</Link> for more.
            {/if}
        </Alert>
    {/if}

    <Section title="Forward from">
        {@render field("source", source)}
        {#snippet note()}
            {#if kept !== "source"}
                <Footnote>
                    With Channel or Group, Telegram adds me as an admin so I can
                    read every message. With a link or ID, add me first, as an admin
                    in a channel.
                </Footnote>
            {/if}
        {/snippet}
    </Section>

    <Section title="Forward to">
        {@render field("destination", dest)}
        {#snippet note()}
            {#if kept !== "destination"}
                <Footnote>
                    With Channel or Group, Telegram adds me with permission to post.
                    With a link or ID, I have to be able to post there already.
                </Footnote>
            {/if}
            {#if source && dest && source.chatId === dest.chatId}
                <Footnote tone="danger">
                    A chat can't forward to itself. Choose two different chats.
                </Footnote>
            {:else if unchanged}
                <Footnote tone="danger">
                    That is the chat it uses now. Choose a different one.
                </Footnote>
            {/if}
        {/snippet}
    </Section>

    {#if kept ? (open === "source" ? pickedSource : pickedDest) : source || dest}
        <Section>
            <Row icon="undo" label="Clear" onclick={startOver} />
        </Section>
    {/if}

    {#if ready}
        <MainButton
            label={creating ? copy.busy : copy.go}
            busy={creating}
            onclick={create}
        />
    {/if}
</Sheet>

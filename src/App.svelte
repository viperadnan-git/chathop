<script lang="ts">
import { alert, ask } from "$ui/patterns/confirm.svelte";
import Dialog from "$ui/patterns/Dialog.svelte";
import Toast from "$ui/patterns/Toast.svelte";
import { run } from "$ui/telegram/haptics";
import * as api from "./lib/api";
import { ApiError } from "./lib/api";
import Layer from "./lib/components/Layer.svelte";
import { photos } from "./lib/photos.svelte";
import { until } from "./lib/poll";
import { evict } from "./lib/query.svelte";
import {
    back,
    currentStack,
    isOverlay,
    type Loc,
    layerKey,
    needsRoutes,
    onLocation,
    push,
    replace,
    start,
    undo,
} from "./lib/router";
import BotSettings from "./lib/screens/BotSettings.svelte";
import BotStats from "./lib/screens/BotStats.svelte";
import Help from "./lib/screens/Help.svelte";
import PickChats from "./lib/screens/PickChats.svelte";
import Private from "./lib/screens/Private.svelte";
import RouteEditor from "./lib/screens/RouteEditor.svelte";
import Routes from "./lib/screens/Routes.svelte";
import { cached, forget, remember } from "./lib/snapshot.svelte";
import {
    askToMessage,
    backButton,
    closingConfirmation,
    init,
    isPicking,
    onBackButton,
    onReturn,
    onSettingsButton,
    settingsButton,
} from "./lib/telegram";
import type { BrokenEnd, Route, RouteConfig } from "./lib/types";
import { isStopped, statusLabel, stuckReason } from "./lib/types";

let routes = $state<Route[]>(cached?.routes ?? []);
let loading = $state(true);
let settings = $state<api.Settings | null>(cached?.settings ?? null);
let error = $state("");
let locked = $state(false);

// Every open screen, bottom first. Only the top one takes input; the rest
// stay mounted, so going back finds them as they were left.
let stack = $state<Loc[]>(currentStack());
const top = $derived(stack[stack.length - 1]);
const depth = $derived(stack.length - 1);
// Unsaved edits, by route id: two editors can be open at once.
const dirty = $state<Record<string, boolean>>({});

type Entry = { key: string; loc: Loc };

const layers = $derived.by(() => {
    const out: Entry[] = [];
    for (const loc of stack) {
        const key = layerKey(loc);
        const below = out[out.length - 1];
        // A rule pane is drawn by its editor, not as an editor of its own.
        if (loc.name === "route" && below?.key === key) below.loc = loc;
        else out.push({ key, loc });
    }
    return out;
});

const findRoute = (id: string) => routes.find((r) => r.id === id) ?? null;

/** Takes up a route as the server holds it now. */
async function reload(id: string) {
    keep(await api.getRoute(id));
}

/** Puts a route the server answered with in the list, new or changed. */
function keep(route: Route) {
    generation++;
    routes = findRoute(route.id)
        ? routes.map((r) => (r.id === route.id ? route : r))
        : [...routes, route];
}

let refreshing = $state(false);

// What the next launch paints. It follows the state rather than only the load
// that fetched it: a save or a delete otherwise leaves it a version behind,
// and a screen opening on it would save over newer settings.
$effect(() => {
    if (locked || !settings) return;
    remember({
        routes: $state.snapshot(routes),
        settings: $state.snapshot(settings),
    });
});

// Stored state only: re-checking every chat costs a call each, which is what
// Refresh is for. A picker's return is the caller's, and it polls this itself.
let returning = false;
onReturn(async () => {
    if (!loaded || refreshing || returning || isPicking()) return;
    returning = true;
    try {
        await load();
    } finally {
        returning = false;
    }
});

async function report(message: string) {
    if (isOverlay(top)) await alert("That did not work", message);
    else error = message;
}

async function confirmRefresh(id: string) {
    const ok = await ask(
        "Refresh this forward?",
        [
            "I will ask Telegram for both chats' current names, and check whether a stopped forward works again.",
            "Doing this often slows the bot down, so use it when something looks out of date.",
        ],
        "Refresh",
        false,
    );
    if (ok) await refresh(id);
}

// Bumped by everything that writes `routes`, so a poll answer issued before a
// save or a delete cannot land on top of it.
let generation = 0;

function whyStuck(route: Route, end?: BrokenEnd["end"]): string {
    const broken = (route.broken ?? []).filter((b) => !end || b.end === end);
    return broken.length
        ? stuckReason(broken)
        : `It is still stopped: ${statusLabel(route.status)}.`;
}

/** `end`: the one just reconnected. Another end still waiting is the next
 * step, not a failure, so only that end decides whether this worked. */
async function recheck(id: string, end?: BrokenEnd["end"]) {
    const mine = ++generation;
    refreshing = true;
    error = "";
    try {
        const settled = (list: Route[]) => {
            // Superseded: stop, rather than overwrite what replaced us.
            if (mine !== generation) return true;
            routes = list;
            const route = list.find((r) => r.id === id);
            if (!route) return true;
            return end
                ? !(route.broken ?? []).some((b) => b.end === end)
                : !isStopped(route.status);
        };

        // The list, not the one route: a repair is the chat's, so its other
        // forwards change with it.
        if (await until(() => api.listRoutes(), settled)) return;
        if (mine !== generation) return;

        const forced = await api.refreshChatNames(id);
        // settled() has already returned true if the route is gone.
        const route = forced.routes.find((r) => r.id === id);
        if (route && !settled(forced.routes))
            await report(whyStuck(route, end));
    } catch (e) {
        await report(api.message(e));
    } finally {
        refreshing = false;
    }
}

async function refresh(id: string) {
    generation++;
    refreshing = true;
    error = "";
    try {
        const result = await run(
            () => api.refreshChatNames(id),
            (r) => (r.failed || r.stopped ? "warning" : "success"),
        );
        routes = result.routes;
        if (result.revived) {
            await alert(
                "Back on",
                result.revived === 1
                    ? "One stopped forward works again."
                    : `${result.revived} stopped forwards work again.`,
            );
        }
    } catch (e) {
        error = api.message(e);
    } finally {
        refreshing = false;
    }
}

let loaded = false;

function ensureRoutes(next: Loc) {
    if (!needsRoutes(next) || loaded) return;
    load();
}

function go(next: Loc) {
    error = "";
    push(next);
    stack = currentStack();
    ensureRoutes(next);
}

function land(next: Loc) {
    error = "";
    replace(next);
    stack = currentStack();
    ensureRoutes(next);
}

const editorIds = (list: Loc[]) =>
    new Set(list.flatMap((l) => (l.name === "route" ? [l.id] : [])));

onLocation(async (next, prev) => {
    const kept = editorIds(next);
    const closing = [...editorIds(prev)].filter((id) => !kept.has(id));
    if (
        closing.some((id) => dirty[id]) &&
        !(await ask(
            "Discard unsaved changes?",
            "Your changes here are not saved yet.",
            "Discard",
        ))
    ) {
        undo(next.length - prev.length);
        return;
    }
    for (const id of closing) delete dirty[id];
    error = "";
    stack = next;
    ensureRoutes(next[next.length - 1]);
});

onBackButton(() => back());
// The bot's settings are an admin's.
onSettingsButton(() => {
    if (top.name !== "bot") go({ name: "bot" });
});

$effect(() => {
    backButton(depth > 0);
});
$effect(() => {
    settingsButton(!!settings?.isAdmin);
});
// Telegram's close button skips the discard question.
$effect(() => {
    closingConfirmation(Object.values(dirty).some(Boolean));
});

async function load() {
    loading = !loaded && !cached;
    error = "";
    try {
        const boot = await api.bootstrap();
        generation++;
        routes = boot.routes;
        photos.keep(routes.flatMap((r) => [r.sourceChatId, r.destChatId]));
        const live = new Set(routes.map((r) => r.id));
        evict(
            ([kind, id]) =>
                kind !== "stats" ||
                (id === "bot" ? boot.settings.isAdmin : live.has(id)),
        );
        settings = boot.settings;
        loaded = true;
        // A route that is gone takes its editor and every pane with it.
        const alive = stack.findLastIndex(
            (l) => l.name !== "route" || findRoute(l.id),
        );
        if (alive < depth) back(depth - alive);
    } catch (e) {
        if (e instanceof ApiError && e.code === "PRIVATE") {
            forget();
            evict(() => false);
            routes = [];
            // Telegram's Settings item and its question on closing follow these.
            settings = null;
            for (const id in dirty) delete dirty[id];
            locked = true;
            return;
        }
        error = api.message(e);
    } finally {
        loading = false;
    }
}

async function setPrivate(on: boolean) {
    const ok = on
        ? await ask(
              "Keep this bot to yourself?",
              "Nobody else can use it, and their forwards pause until you open it to everyone again.",
              "Only me",
          )
        : await ask(
              "Open this bot to everyone?",
              "Anyone can use it, and forwards that were paused start again.",
              "Everyone",
              false,
          );
    if (!ok) return;
    const was = settings;
    settings = settings && { ...settings, private: on };
    try {
        await run(() => api.setPrivate(on));
    } catch (e) {
        settings = was;
        error = api.message(e);
    }
}

async function save(
    id: string,
    patch: { version: number; config?: RouteConfig; status?: string },
) {
    let updated: Route;
    try {
        updated = await run(() => api.updateRoute(id, patch));
    } catch (e) {
        // Edited somewhere else since this screen loaded it: show that one,
        // which the editor takes up once it has let go of this edit.
        if (e instanceof ApiError && e.code === "CONFLICT") await reload(id);
        throw e;
    }
    keep(updated);
}

async function remove(id: string) {
    const ok = await ask(
        "Delete this destination?",
        "The source keeps forwarding to its other chats.",
        "Delete",
    );
    if (!ok) return;
    await run(() => api.deleteRoute(id));
    generation++;
    routes = routes.filter((r) => r.id !== id);
    dirty[id] = false;
    back();
}

// Last, so nothing in the Telegram handshake can stop the app wiring up.
init();

start();
const first = currentStack();
stack = first;
// An overlay always needs them, and so does the page drawn under it.
if (first.some(needsRoutes)) load();
else loading = false;
</script>

{#snippet screen(loc: Loc, under: boolean)}
    {#if loc.name === "settings"}
        <Routes
            {routes}
            {loading}
            {error}
            onopen={(route) => go({ name: "route", id: route.id, pane: null })}
            onpick={() => go({ name: "pick" })}
            onhelp={() => go({ name: "help" })}
            onbot={() => go({ name: "bot" })}
            {settings}
        />
    {:else if loc.name === "help"}
        <Help />
    {:else if loc.name === "route"}
        {const route = $derived(findRoute(loc.id))}
        {#if route}
            <RouteEditor
                {route}
                pane={loc.pane}
                onpane={(next) =>
                    next ? go({ name: "route", id: route.id, pane: next }) : back()}
                onsave={(patch) => save(route.id, patch)}
                ondelete={() => remove(route.id)}
                ondirty={(d) => (dirty[route.id] = d)}
                onrefresh={() => confirmRefresh(route.id)}
                onfixed={(end) => recheck(route.id, end)}
                onreread={load}
                onadd={() => go({ name: "pick", from: route.sourceChatId })}
                onswap={(end) => go({ name: "swap", id: route.id, end })}
                refreshing={refreshing && !under}
            />
        {/if}
    {:else if loc.name === "bot"}
        {#if settings}
            <BotSettings
                {settings}
                onprivate={setPrivate}
                onstats={() => go({ name: "stats" })}
            />
        {/if}
    {:else if loc.name === "stats"}
        <BotStats />
    {:else if loc.name === "pick"}
        {const from = $derived(loc.from)}
        {const name = $derived(routes.find((r) => r.sourceChatId === from)?.sourceName)}
        <PickChats
            mode={from
                ? { kind: "add", source: { chatId: from, name } }
                : { kind: "new" }}
            oncreated={(route) => {
                keep(route);
                // Replaces the picker rather than popping it and pushing: the
                // popstate lands after the push and would undo it. Its own
                // settings are where anyone goes next anyway.
                land({ name: "route", id: route.id, pane: null });
                askToMessage();
            }}
        />
    {:else if loc.name === "swap"}
        {const route = $derived(findRoute(loc.id))}
        {#if route}
            <PickChats
                mode={{
                    kind: "swap",
                    route,
                    end: loc.end,
                    source: { chatId: route.sourceChatId, name: route.sourceName },
                    dest: { chatId: route.destChatId, name: route.destName },
                }}
                onstale={() => reload(route.id)}
                oncreated={(swapped) => {
                    keep(swapped);
                    // Its editor is underneath, already showing the change.
                    back();
                }}
            />
        {/if}
    {/if}
{/snippet}

{#if locked}
    <Private />
{:else}
    {#each layers as layer, i (`${i}:${layer.key}`)}
        {const under = $derived(i < layers.length - 1)}
        <Layer covered={under}>
            {@render screen(layer.loc, under)}
        </Layer>
    {/each}
{/if}

<Dialog />
<Toast />

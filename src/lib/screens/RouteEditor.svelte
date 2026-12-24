<script lang="ts">
import { untrack } from "svelte";
import {
    defaultConfig,
    hasCaptionTransform,
    isBlankReplacement,
    isBlankRule,
    pruneConfig,
    replacementIssue,
    ruleIssue,
} from "$config";
import { stopReason } from "$notice";
import { bars, type Period, total } from "$stats";
import { isStopped, statusLabel } from "$status";
import Alert from "$ui/patterns/Alert.svelte";
import { alert, ask } from "$ui/patterns/confirm.svelte";
import Footnote from "$ui/patterns/Footnote.svelte";
import Hero from "$ui/patterns/Hero.svelte";
import MainButton from "$ui/patterns/MainButton.svelte";
import { toast } from "$ui/patterns/notice.svelte";
import Row from "$ui/patterns/Row.svelte";
import Section from "$ui/patterns/Section.svelte";
import Sheet from "$ui/patterns/Sheet.svelte";
import StableText from "$ui/patterns/StableText.svelte";
import Choices from "$ui/primitives/Choices.svelte";
import Icon from "$ui/primitives/Icon.svelte";
import IconButton from "$ui/primitives/IconButton.svelte";
import Segmented from "$ui/primitives/Segmented.svelte";
import Toggle from "$ui/primitives/Toggle.svelte";
import * as api from "../api";
import Activity from "../components/Activity.svelte";
import ChatAvatar from "../components/ChatAvatar.svelte";
import ChatId from "../components/ChatId.svelte";
import Deliveries from "../components/Deliveries.svelte";
import Reasons from "../components/Reasons.svelte";
import RouteLink from "../components/RouteLink.svelte";
import RoutePath from "../components/RoutePath.svelte";
import RulePane from "../components/RulePane.svelte";
import { query } from "../query.svelte";
import { PAGE_OF, type Pane } from "../router";
import { CHAT_KINDS, requestChat, TOO_OLD } from "../telegram";
import {
    type Route,
    type RouteConfig,
    type Rule,
    relativeTime,
    withDefaults,
} from "../types";

let {
    route,
    pane,
    onpane,
    onsave,
    ondelete,
    ondirty,
    onrefresh,
    onfixed,
    onreread,
    onadd,
    onswap,
    refreshing,
}: {
    route: Route;
    pane: Pane | null;
    onpane: (pane: Pane | null) => void;
    onsave: (patch: {
        version: number;
        config?: RouteConfig;
        status?: string;
    }) => Promise<void>;
    ondelete: () => Promise<void>;
    ondirty: (dirty: boolean) => void;
    onrefresh: () => void;
    onfixed: (end?: "source" | "destination") => Promise<void>;
    onreread: () => Promise<void>;
    onadd: () => void;
    onswap: (end: "source" | "destination") => void;
    refreshing: boolean;
} = $props();

// Read once on purpose: the parent keys this component on route.id, so a
// different route remounts rather than reusing this state. untrack says so
// to the compiler, which otherwise warns about the one-time read.
const wasActive = untrack(() => route.status === "active");

const seed = untrack(() => withDefaults(route.config));
let openedConfig = $state<RouteConfig>(seed);
// The version this form was filled from, and so the one a save is made over.
// Not the list's: that can move on under an edit, and the save would then
// pass for one made over the newer route.
let openedVersion = $state(untrack(() => route.version));
// Its own copy: withDefaults is deep, so editing one is not editing the other.
let config = $state<RouteConfig>(withDefaults(seed));
let saving = $state(false);

// Asked for once the screen is up, and never waited for: the editor works
// without it, so a failure only leaves the section out.
// undefined: still asking. null: it failed.
const asked = query(() => ({
    key: ["stats", route.id],
    fn: () => api.routeStats(route.id),
    staleTime: 60_000,
    persist: true,
}));
const stats = $derived(asked.data ?? (asked.error ? null : undefined));
let period = $state<Period>("7d");
const lost = $derived(
    stats?.stats ? total(bars(stats.stats, period, stats.hour)) : null,
);

const changed = $derived(relativeTime(route.updatedAt));
const delivered = $derived(relativeTime(route.lastForwardedAt ?? undefined));

let serverActive = $state(wasActive);
let active = $state(wasActive);

$effect(() => {
    const now = route.status === "active";
    if (now === serverActive) return;
    serverActive = now;
    active = now;
});

// An empty box and an absent field are the same stored config, so typing a
// character and deleting it is not an edit.
const fingerprint = (config: RouteConfig) =>
    JSON.stringify(config, (_, v) => (v === "" ? undefined : v));

const snapshot = $derived($state.snapshot(config));
const opened = $derived(fingerprint(openedConfig));
const dirty = $derived(fingerprint(snapshot) !== opened);

$effect(() => ondirty(dirty));

// A cached launch paints the list before the server answers, so this screen
// can open on a config that is already out of date. Re-seeded only while
// nothing is pending: a save then posts what the server holds, plus the edit.
$effect(() => {
    if (dirty || saving) return;
    openedVersion = route.version;
    const fresh = withDefaults(route.config);
    if (fingerprint(fresh) === opened) return;
    openedConfig = fresh;
    config = withDefaults(route.config);
});

const stopped = $derived(isStopped(route.status));

const FIXABLE = ["removed", "no_rights", "not_admin", "gone"];
const fixable = $derived(FIXABLE.includes(route.status));
// One end at fault can be swapped out; with both, there is nothing to keep.
const brokenEnd = $derived.by(() => {
    const ends = new Set((route.broken ?? []).map((b) => b.end));
    return ends.size === 1 ? [...ends][0] : null;
});
const repairs = $derived(
    (route.broken ?? [])
        .filter((b) => b.type && b.type !== "private")
        .map((b) => ({
            ...b,
            kind: (b.type === "channel" ? "channel" : "group") as
                | "channel"
                | "group",
            what: b.type === "channel" ? "Channel" : "Group",
        })),
);

// The chat being connected, so one row waits without the others going quiet.
let fixing = $state<number | "chooser" | null>(null);

async function fix(
    kind: "channel" | "group",
    at: number | "chooser",
    end?: "source" | "destination",
) {
    if (fixing !== null) return;
    fixing = at;
    try {
        const buttons = await api.pickButtons("fix");
        const picked = await requestChat(buttons[kind]);
        if (picked === "unsupported") await alert("Update Telegram", TOO_OLD);
        else if (picked === "picked") await onfixed(end);
        else if (picked === "unknown") await onreread();
    } catch (e) {
        await alert("That did not work", api.message(e));
    } finally {
        fixing = null;
    }
}

// Without the blank rules a save drops, so no summary counts them.
const kept = $derived(pruneConfig(config));
const transforms = $derived(hasCaptionTransform(kept));
const conflict = $derived(
    config.mode === "forward" && (transforms || config.removeButtons),
);

const bad = (rules: Rule[]) =>
    rules.filter((r) => !isBlankRule(r) && ruleIssue(r)).length;

const badAllow = $derived(bad(config.filters.whitelist));
const badBlock = $derived(bad(config.filters.blacklist));
const badRules = $derived(badAllow + badBlock);
const badReplacements = $derived(
    config.caption.replace.filter(
        (r) => !isBlankReplacement(r) && replacementIssue(r),
    ).length,
);
const incomplete = $derived(badRules + badReplacements > 0);
const needs = (n: number, what: string, where: string) =>
    n
        ? `${n === 1 ? `A ${what} needs` : `${n} ${what}s need`} finishing in ${where}.`
        : "";
const unfinished = $derived(
    [
        needs(badRules, "rule", "Filters"),
        needs(badReplacements, "replacement", "Find and replace"),
    ]
        .filter(Boolean)
        .join(" "),
);

// Leaves the status alone: resuming a paused destination would start
// delivering, which is not what "reset the settings" implies.
const DEFAULTS = JSON.stringify(defaultConfig());
const isDefault = $derived(JSON.stringify(snapshot) === DEFAULTS);

async function reset() {
    const ok = await ask(
        "Reset to defaults?",
        [
            "Every filter and text rule here is cleared, and messages go back to a plain copy.",
            "Nothing is saved until you tap Save.",
        ],
        "Reset",
    );
    if (ok) config = defaultConfig();
}

async function save() {
    if (saving || switching) return;
    // Said on the tap: the page that explains it may not be the one open.
    if (conflict || incomplete) {
        await alert(
            "Not saved yet",
            conflict
                ? `Forward sends the original as it is, so I cannot change the text or drop buttons. ${wayOut("editor")}`
                : unfinished,
        );
        return;
    }
    saving = true;
    // The fields stay editable while this is in flight.
    const sent = $state.snapshot(config) as RouteConfig;
    try {
        await onsave({
            version: openedVersion,
            config: pruneConfig(sent),
        });
        // What was saved is the new baseline, or Save stays lit and
        // backing out asks about changes already written.
        openedConfig = withDefaults(sent);
        openedVersion = route.version;
        toast("Saved");
    } catch (e) {
        await alert("Could not save", api.message(e));
        // Saved again as it is, this edit would undo the change it lost to.
        // Let go of, the form takes up the newer route the parent has loaded.
        if (e instanceof api.ApiError && e.code === "CONFLICT")
            config = withDefaults(openedConfig);
    } finally {
        saving = false;
    }
}

let switching = $state(false);

/** The switch acts at once, as a switch does. It sends the status alone,
 * so an edit in progress stays unsaved. */
async function setActive(on: boolean) {
    switching = true;
    try {
        await onsave({
            version: openedVersion,
            status: on ? "active" : "paused",
        });
        openedVersion = route.version;
        toast(on ? "Forwarding is on" : "Forwarding is paused");
    } catch (e) {
        active = serverActive;
        await alert("Could not save", api.message(e));
        if (e instanceof api.ApiError && e.code === "CONFLICT")
            config = withDefaults(openedConfig);
    } finally {
        switching = false;
    }
}

const from = $derived(String(route.sourceName || route.sourceChatId));
const to = $derived(String(route.destName || route.destChatId));

const title = $derived(
    serverActive ? "Forwarding" : stopped ? "Stopped" : "Paused",
);
const tone = $derived(
    switching
        ? "busy"
        : stopped
          ? "bad"
          : !serverActive
            ? "off"
            : route.forwarded
              ? "on"
              : "idle",
);
const subtitle = $derived.by(() => {
    if (switching) return active ? "Switching it back on…" : "Pausing it…";
    if (stopped) {
        if (route.broken && route.broken.length > 1)
            return "I need access to both chats again.";
        // Either end may be the one: do not name the wrong chat.
        if (fixable && !brokenEnd) return `${statusLabel(route.status)}.`;
        const { happened, next } = stopReason(
            route.status,
            brokenEnd === "source" ? from : to,
        );
        // What I can repair has its own section under this.
        return fixable ? happened : `${happened} ${next}`;
    }
    if (!serverActive) return "Nothing is sent until you switch it back on.";
    return route.forwarded
        ? "New messages go across as they arrive."
        : "Waiting for the first new message.";
});

const page = $derived(pane && PAGE_OF[pane]);

const count = (n: number) => (n === 0 ? "None" : `${n}`);

const above = $derived(!!config.caption.prepend?.trim());
const below = $derived(!!config.caption.append?.trim());
const addedText = $derived(
    above && below
        ? "Above and below"
        : above
          ? "Above"
          : below
            ? "Below"
            : "None",
);

/** The ways out of a conflict, each with the page it is on unless that is
 * the one being read. */
function wayOut(on: "editor" | "delivery" | "caption") {
    const away = on !== "delivery";
    const off = [
        config.removeButtons &&
            `turn off Remove buttons${away ? " there" : ""}`,
        transforms &&
            `undo the changes ${on === "caption" ? "here" : "in Caption"}`,
    ].filter(Boolean);
    return `${away ? "In Delivery, switch" : "Switch"} to Copy, or ${off.join(" and ")}.`;
}
</script>

{#snippet modeHint()}
    <StableText
        active={config.mode}
        options={{
            copy: "Sent as a new message",
            forward: "Shows “Forwarded from”"
        }}
    />
{/snippet}

{#snippet statusHint()}
    <StableText
        active={active ? "on" : stopped ? "stopped" : "paused"}
        options={{
            on: "New messages are copied to this destination",
            stopped: "Stopped because sending failed",
            paused: "Paused — nothing is sent to this destination"
        }}
    />
{/snippet}

{#snippet waitingIcon()}<Icon name="spinner" size={18} />{/snippet}

{#snippet conflictAlert(on: "editor" | "delivery" | "caption")}
    {#if conflict}
        <Alert>
            Forward sends the original as it is, so I cannot change the text
            or drop buttons. {wayOut(on)}
        </Alert>
    {/if}
{/snippet}

{#snippet delivery()}
    <Section>
        <Row label="How to send">
            {#snippet detail()}{@render modeHint()}{/snippet}
            {#snippet trailing()}
                <Segmented
                    bind:value={config.mode}
                    label="How to send"
                    options={[
                        { value: "copy", label: "Copy" },
                        { value: "forward", label: "Forward" }
                    ]}
                />
            {/snippet}
        </Row>
        <Row label="Restrict saving" description="Nobody can save the media or copy the text">
            {#snippet trailing()}<Toggle bind:checked={config.protectContent} label="Restrict saving" />{/snippet}
        </Row>
        <Row label="Send silently" description="Arrives without a notification sound">
            {#snippet trailing()}<Toggle bind:checked={config.silent} label="Send silently" />{/snippet}
        </Row>
        <Row label="Remove buttons" description="Drop the buttons under the original message">
            {#snippet trailing()}<Toggle bind:checked={config.removeButtons} label="Remove buttons" />{/snippet}
        </Row>
        <Row label="Split albums" description="Send each photo or video in an album as its own message">
            {#snippet trailing()}<Toggle bind:checked={config.splitAlbums} label="Split albums" />{/snippet}
        </Row>
    </Section>

    {@render conflictAlert("delivery")}
{/snippet}

{#snippet filters()}
    <Section>
        <Row
            label="Allow only"
            value={count(kept.filters.whitelist.length)}
            valueTone={badAllow ? "danger" : ""}
            chevron
            onclick={() => onpane("allow")}
        >
            {#snippet leading()}<Icon name="allow" size={19} />{/snippet}
        </Row>
        <Row
            label="Never forward"
            value={count(kept.filters.blacklist.length)}
            valueTone={badBlock ? "danger" : ""}
            chevron
            onclick={() => onpane("block")}
        >
            {#snippet leading()}<Icon name="block" size={19} />{/snippet}
        </Row>
        {#snippet note()}
            <Footnote>
                With no allow rules everything gets through. Blocking always wins.
            </Footnote>
        {/snippet}
    </Section>
{/snippet}

{#snippet caption()}
    <Section>
        <Row label="Remove caption" description="Send the media with no text at all">
            {#snippet trailing()}<Toggle bind:checked={config.caption.strip} label="Remove caption" />{/snippet}
        </Row>
        {#if !config.caption.strip}
            <Row label="Remove links">
                {#snippet trailing()}<Toggle bind:checked={config.caption.removeLinks} label="Remove links" />{/snippet}
            </Row>
            <Row label="Remove @mentions">
                {#snippet trailing()}<Toggle bind:checked={config.caption.removeMentions} label="Remove @mentions" />{/snippet}
            </Row>
        {/if}
    </Section>

    {#if !config.caption.strip}
        <Section>
            <Row
                label="Added text"
                value={addedText}
                chevron
                onclick={() => onpane("text")}
            >
                {#snippet leading()}<Icon name="keyword" size={19} />{/snippet}
            </Row>
            {#snippet note()}
                <Footnote>
                    Your own text above and below the caption, each on its own line.
                </Footnote>
            {/snippet}
        </Section>
    {/if}

    <!-- An unfinished one blocks the save even while nothing uses it. -->
    {#if !config.caption.strip || badReplacements}
        <Section>
            <Row
                label="Find and replace"
                value={count(kept.caption.replace.length)}
                valueTone={badReplacements ? "danger" : ""}
                chevron
                onclick={() => onpane("replace")}
            >
                {#snippet leading()}<Icon name="replace" size={19} />{/snippet}
            </Row>
            {#snippet note()}
                <Footnote>
                    Bold, links and other formatting are kept and re-aligned around your
                    edits.
                </Footnote>
            {/snippet}
        </Section>
    {/if}

    {#if badReplacements}
        <Alert>
            {badReplacements === 1
                ? "A replacement needs"
                : `${badReplacements} replacements need`} finishing in Find and
            replace before I can save this.
        </Alert>
    {/if}
    {#if transforms}{@render conflictAlert("caption")}{/if}
{/snippet}

{#snippet activity()}
    {#if stats === null || (stats && !stats.stats)}
        <Section>
            <Row
                label="Nothing to show yet"
                description="I count each new message from the moment it arrives"
            />
        </Section>
    {:else}
        <Section>
            <Activity doc={stats?.stats} hour={stats?.hour} bind:period />
        </Section>
        {#if lost?.failed}<Reasons sum={lost} {period} />{/if}
    {/if}
{/snippet}

<Sheet covered={!!pane}>
    <Hero {title} {subtitle}>
        {#snippet media()}
            <RoutePath
                sourceChatId={route.sourceChatId}
                sourceName={from}
                destChatId={route.destChatId}
                destName={to}
                {tone}
                broken={(route.broken ?? []).map((b) => b.end)}
            />
        {/snippet}
    </Hero>

    {#if stopped}
        {#if fixable}
            <Section title="Give me access">
                {#each repairs as fixme (fixme.chatId)}
                    {const waiting = $derived(fixing === fixme.chatId)}
                    <Row
                        label={fixme.name}
                        value={waiting ? "" : "Connect"}
                        valueTone="accent"
                        strong
                        chevron={!waiting}
                        trailing={waiting ? waitingIcon : undefined}
                        onclick={() => fix(fixme.kind, fixme.chatId, fixme.end)}
                    >
                        {#snippet leading()}
                            <ChatAvatar chatId={fixme.chatId} name={fixme.name} />
                        {/snippet}
                        {#snippet detail()}
                            {#if waiting}
                                Waiting for Telegram…
                            {:else}
                                <span class="whatis">
                                    <ChatId id={fixme.chatId} />
                                    <span>·</span>
                                    {CHAT_KINDS.find(
                                        (k) => k.value === fixme.kind,
                                    )?.label}
                                </span>
                            {/if}
                        {/snippet}
                    </Row>
                {:else}
                    {#if fixing === "chooser"}
                        <Row label="Waiting for Telegram…" leading={waitingIcon} />
                    {:else}
                        <Choices
                            options={CHAT_KINDS}
                            label="Give me access"
                            onpick={(kind) =>
                                fix(
                                    kind as "channel" | "group",
                                    "chooser",
                                    brokenEnd ?? undefined,
                                )}
                        />
                    {/if}
                {/each}
                {#snippet note()}
                    {#if repairs.length > 1}
                        <Footnote>
                            Both ends need me back. Telegram will ask you to
                            confirm each one.
                        </Footnote>
                    {:else if repairs.length}
                        <Footnote>
                            Telegram will ask you to confirm, then put me back
                            with the rights this forward needs.
                        </Footnote>
                    {:else if fixing !== "chooser"}
                        <Footnote>
                            Telegram will ask which chat, and add me there with
                            the rights this forward needs.
                        </Footnote>
                    {/if}
                {/snippet}
            </Section>
        {/if}
        {#if brokenEnd}
            <Section>
                <Row
                    label="Use a different chat"
                    tone="accent"
                    chevron
                    onclick={() => onswap(brokenEnd)}
                >
                    {#snippet leading()}<Icon name="swap" size={19} />{/snippet}
                </Row>
                {#snippet note()}
                    <Footnote>
                        Keeps this forward's filters and settings, and replaces
                        only the {brokenEnd}.
                    </Footnote>
                {/snippet}
            </Section>
        {/if}
    {/if}

    <Section title="Status">
        <Row label="Forwarding active">
            {#snippet detail()}{@render statusHint()}{/snippet}
            {#snippet trailing()}<Toggle bind:checked={active} disabled={switching || saving} label="Forwarding active" onchange={setActive} />{/snippet}
        </Row>
        <Deliveries forwarded={route.forwarded} last={delivered} />
        <!-- While asking, only a forward that has delivered is sure to have any. -->
        {#if stats === undefined ? route.forwarded : stats?.stats}
            <Row
                label="Activity"
                value={lost?.failed
                    ? `${lost.failed.toLocaleString()} not delivered`
                    : ""}
                valueTone="danger"
                chevron
                onclick={() => onpane("activity")}
            />
        {/if}
        {#snippet note()}
            {#if changed}<Footnote>Last changed {changed}</Footnote>{/if}
        {/snippet}
    </Section>

    <Section title="Settings">
        <Row
            label="Delivery"
            value={config.mode === "copy" ? "Copy" : "Forward"}
            chevron
            onclick={() => onpane("delivery")}
        >
            {#snippet leading()}<Icon name="forward" size={19} />{/snippet}
        </Row>
        <Row
            label="Filters"
            value={count(
                kept.filters.whitelist.length +
                    kept.filters.blacklist.length,
            )}
            valueTone={badRules ? "danger" : ""}
            chevron
            onclick={() => onpane("filters")}
        >
            {#snippet leading()}<Icon name="filter" size={19} />{/snippet}
        </Row>
        <Row
            label="Caption"
            value={badReplacements
                ? "Unfinished"
                : config.caption.strip
                  ? "Removed"
                  : transforms
                    ? "Edited"
                    : "Unchanged"}
            valueTone={badReplacements ? "danger" : ""}
            chevron
            onclick={() => onpane("caption")}
        >
            {#snippet leading()}<Icon name="edit" size={19} />{/snippet}
        </Row>
        <Row
            label="Try your rules"
            description="Preview one before saving"
            chevron
            onclick={() => onpane("test")}
        >
            {#snippet leading()}<Icon name="tryout" size={19} />{/snippet}
        </Row>
    </Section>

    {@render conflictAlert("editor")}

    {#if incomplete}
        <Alert>{unfinished}</Alert>
    {/if}

    <Section title="Chats">
        {#snippet trailing()}
            <IconButton
                name={refreshing ? "spinner" : "refresh"}
                label="Refresh chat names"
                disabled={refreshing}
                onclick={onrefresh}
            />
        {/snippet}
        <RouteLink
            sourceChatId={route.sourceChatId}
            sourceName={route.sourceName}
            routes={[route]}
            ids
            onchange={onswap}
        />
        <Row label="Add another destination" tone="accent" onclick={onadd}>
            {#snippet leading()}<Icon name="plus" size={22} />{/snippet}
        </Row>
    </Section>

    <Section title="Actions">
        <Row
            label="Reset to defaults"
            disabled={isDefault || saving}
            onclick={reset}
        >
            {#snippet leading()}<Icon name="undo" size={19} />{/snippet}
        </Row>
        <Row label="Delete this destination" tone="danger" onclick={ondelete}>
            {#snippet leading()}<Icon name="trash" size={19} />{/snippet}
        </Row>
        {#snippet note()}
            <Footnote>
                Deleting leaves the source forwarding to its other destinations.
            </Footnote>
        {/snippet}
    </Section>

    {#if dirty}
        <MainButton label="Save" busy={saving || switching} onclick={save} />
    {/if}
</Sheet>

{#if page}
    <RulePane
        pane={page}
        covered={pane !== page}
        bind:config
        {from}
        {dirty}
        saving={saving || switching}
        onsave={save}
        children={{ delivery, filters, caption, activity }[page]}
    />
{/if}
{#if pane && pane !== page}
    <RulePane {pane} bind:config {from} {dirty} saving={saving || switching} onsave={save} />
{/if}

<style>
.whatis {
    display: flex;
    align-items: center;
    gap: 5px;
    min-width: 0;
}
</style>

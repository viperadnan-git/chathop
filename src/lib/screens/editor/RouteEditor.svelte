<script lang="ts">
import { onDestroy, untrack } from "svelte";
import {
    defaultConfig,
    hasCaptionTransform,
    isBlankReplacement,
    isBlankRule,
    pruneConfig,
    replacementIssue,
    ruleIssue,
} from "$shared/config.js";
import { ABSENT, isStopped, statusLabel } from "$shared/health.js";
import { stopReason } from "$shared/notice.js";
import { bars, type Period, total } from "$shared/stats.js";
import Alert from "$ui/patterns/Alert.svelte";
import ChatChooser from "$ui/patterns/ChatChooser.svelte";
import { alert, ask } from "$ui/patterns/confirm.svelte";
import Footnote from "$ui/patterns/Footnote.svelte";
import Hero from "$ui/patterns/Hero.svelte";
import MainButton from "$ui/patterns/MainButton.svelte";
import { toast } from "$ui/patterns/notice.svelte";
import Row from "$ui/patterns/Row.svelte";
import Section from "$ui/patterns/Section.svelte";
import Sheet from "$ui/patterns/Sheet.svelte";
import StableText from "$ui/patterns/StableText.svelte";
import Icon from "$ui/primitives/Icon.svelte";
import IconButton from "$ui/primitives/IconButton.svelte";
import Segmented from "$ui/primitives/Segmented.svelte";
import Toggle from "$ui/primitives/Toggle.svelte";
import * as api from "../../api";
import Activity from "../../components/Activity.svelte";
import ChatAvatar from "../../components/ChatAvatar.svelte";
import ChatId from "../../components/ChatId.svelte";
import RouteLink from "../../components/RouteLink.svelte";
import { query } from "../../query.svelte";
import { PAGE_OF, type Pane } from "../../router";
import { requestChat, STUCK, TOO_OLD } from "../../telegram";
import {
    type Route,
    type RouteConfig,
    type Rule,
    relativeTime,
    withDefaults,
} from "../../types";
import Reasons from "./Reasons.svelte";
import RoutePath from "./RoutePath.svelte";
import RulePane, { META } from "./RulePane.svelte";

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

// Read once on purpose: the parent keys this component on route.id.
const seed = untrack(() => withDefaults(route.config));
let openedConfig = $state<RouteConfig>(seed);
// The version this form was filled from. Not the list's: that can move on under
// an edit, and a stale save would pass for a fresh one.
let openedVersion = $state(untrack(() => route.version));
let config = $state<RouteConfig>(withDefaults(seed));
let saving = $state(false);
let switching = $state(false);
const busy = $derived(saving || switching);

// Optional: a failure only leaves the section out. undefined: still asking.
// null: it failed.
const asked = query(() => ({
    key: ["stats", route.id],
    fn: () => api.routeStats(route.id),
}));
const stats = $derived(asked.data ?? (asked.error ? null : undefined));
let period = $state<Period>("7d");
const lost = $derived(
    stats?.stats ? total(bars(stats.stats, period, stats.hour)) : null,
);

const changed = $derived(relativeTime(route.updatedAt));
const delivered = $derived(relativeTime(route.lastForwardedAt ?? undefined));

const serverActive = $derived(route.status === "active");
let active = $derived(serverActive);

// An empty box and an absent field are the same stored config.
const fingerprint = (config: RouteConfig) =>
    JSON.stringify(config, (_, v) => (v === "" ? undefined : v));

const snapshot = $derived($state.snapshot(config));
const opened = $derived(fingerprint(openedConfig));
const dirty = $derived(fingerprint(snapshot) !== opened);

$effect(() => ondirty(dirty));

// A cached launch can open this on an outdated config. Re-seeded only while
// nothing is pending.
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

let fixing = $state<number | "chooser" | null>(null);

let gone = false;
onDestroy(() => {
    gone = true;
});

async function fix(
    kind: "channel" | "group",
    at: number | "chooser",
    end?: "source" | "destination",
) {
    if (fixing !== null) return;
    fixing = at;
    try {
        const buttons = await api.pickButtons("fix");
        // Or the list opens over whatever screen came next.
        if (gone) return;
        const picked = await requestChat(buttons[kind]);
        if (picked === "unsupported") await alert("Update Telegram", `${TOO_OLD} add me to the chat yourself.`);
        else if (picked === "stuck") await alert("Open the app again", `${STUCK} add me to the chat yourself.`);
        else if (picked === "picked") await onfixed(end);
        else if (picked === "unknown") await onreread();
    } catch (e) {
        if (!gone) await alert("That did not work", api.message(e));
    } finally {
        fixing = null;
    }
}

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

// Leaves the status alone: resuming would start delivering.
const DEFAULTS = JSON.stringify(defaultConfig());
const isDefault = $derived(JSON.stringify(snapshot) === DEFAULTS);

async function reset() {
    const ok = await ask(
        "Reset to defaults?",
        [
            "This clears every filter, caption and delivery setting here.",
            "Nothing changes until you tap Save.",
        ],
        "Reset",
    );
    if (ok) config = defaultConfig();
}

async function refused(e: unknown) {
    await alert("Could not save", api.message(e));
    // Saved again as it is, this edit would undo the change it lost to.
    if (e instanceof api.ApiError && e.code === "CONFLICT")
        config = withDefaults(openedConfig);
}

async function save() {
    if (busy) return;
    if (conflict || incomplete) {
        await alert(
            "Not saved yet",
            conflict
                ? conflictText("editor")
                : unfinished,
        );
        return;
    }
    saving = true;
    const sent = $state.snapshot(config) as RouteConfig;
    try {
        await onsave({
            version: openedVersion,
            config: pruneConfig(sent),
        });
        // What was saved is the new baseline, or Save stays lit.
        openedConfig = withDefaults(sent);
        openedVersion = route.version;
        toast("Saved");
    } catch (e) {
        await refused(e);
    } finally {
        saving = false;
    }
}

/** Sends the status alone, so an edit in progress stays unsaved. */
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
        await refused(e);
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
        if (brokenEnd === "source" && !ABSENT.includes(route.status))
            return `I can't read ${from} any more.`;
        const { happened, next } = stopReason(
            route.status,
            brokenEnd === "source" ? from : to,
        );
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

/** What is wrong and the ways out, each with its page unless that is open. */
function conflictText(on: "editor" | "delivery" | "caption") {
    const away = on !== "delivery";
    const off = [
        config.removeButtons &&
            `turn off Remove buttons${away ? " there" : ""}`,
        transforms &&
            `undo the changes ${on === "caption" ? "here" : "in Caption"}`,
    ].filter(Boolean);
    return `Forward sends the original as it is, so I can't change the text or drop buttons. ${away ? "In Delivery, switch" : "Switch"} to Copy, or ${off.join(" and ")}.`;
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
            stopped: "Stopped, for the reason at the top",
            paused: "Paused — nothing is sent to this destination"
        }}
    />
{/snippet}

{#snippet waitingIcon()}<Icon name="spinner" size={18} />{/snippet}

{#snippet conflictAlert(on: "editor" | "delivery" | "caption")}
    {#if conflict}
        <Alert>{conflictText(on)}</Alert>
    {/if}
{/snippet}

{#snippet paneRow(to: Pane, value = "", bad = false, description = "")}
    <Row
        icon={META[to].icon}
        label={META[to].title}
        {description}
        {value}
        valueTone={bad ? "danger" : ""}
        chevron
        onclick={() => onpane(to)}
    />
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
        <Toggle
            row
            bind:checked={config.protectContent}
            label="Restrict saving"
            description="Nobody can forward it, save the media or copy the text"
        />
        <Toggle
            row
            bind:checked={config.silent}
            label="Send silently"
            description="Arrives without a notification sound"
        />
        <Toggle
            row
            bind:checked={config.removeButtons}
            label="Remove buttons"
            description="Drop the buttons under the original message"
        />
        <Toggle
            row
            bind:checked={config.splitAlbums}
            label="Split albums"
            description="Send each photo or video in an album as its own message"
        />
    </Section>

    {@render conflictAlert("delivery")}
{/snippet}

{#snippet filters()}
    <Section>
        {@render paneRow("allow", count(kept.filters.whitelist.length), !!badAllow)}
        {@render paneRow("block", count(kept.filters.blacklist.length), !!badBlock)}
        {#snippet note()}
            <Footnote>
                With no allow rules, everything gets through except what you block.
            </Footnote>
        {/snippet}
    </Section>
{/snippet}

{#snippet caption()}
    <Section>
        <Toggle
            row
            bind:checked={config.caption.strip}
            label="Remove caption"
            description="Send the media with no text at all"
        />
        {#if !config.caption.strip}
            <Toggle row bind:checked={config.caption.removeLinks} label="Remove links" />
            <Toggle row bind:checked={config.caption.removeMentions} label="Remove @mentions" />
        {/if}
    </Section>

    {#if !config.caption.strip}
        <Section>
            {@render paneRow("text", addedText)}
            {#snippet note()}
                <Footnote>
                    Your own text above and below the caption, each on its own line.
                </Footnote>
            {/snippet}
        </Section>
    {/if}

    <!-- An unfinished rule blocks the save even while nothing uses it. -->
    {#if !config.caption.strip || badReplacements}
        <Section>
            {@render paneRow("replace", count(kept.caption.replace.length), !!badReplacements)}
            {#snippet note()}
                <Footnote>
                    Bold, links and other formatting are kept.
                </Footnote>
            {/snippet}
        </Section>
    {/if}

    {#if badReplacements}
        <Alert>
            {needs(
                badReplacements,
                "replacement",
                "Find and replace before I can save this",
            )}
        </Alert>
    {/if}
    {#if transforms}{@render conflictAlert("caption")}{/if}
{/snippet}

{#snippet activity()}
    {#if stats === null || (stats && !stats.stats)}
        <Section>
            <Row
                label={stats ? "Nothing to show yet" : "I could not load this"}
                description={stats
                    ? "I count each new message from the moment it arrives"
                    : "Go back and open it again"}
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
                                    {fixme.what}
                                </span>
                            {/if}
                        {/snippet}
                    </Row>
                {:else}
                    {#if fixing === "chooser"}
                        <Row label="Waiting for Telegram…" leading={waitingIcon} />
                    {:else}
                        <ChatChooser
                            lists={["channel", "group"]}
                            label="Give me access"
                            onpick={(kind) =>
                                fix(kind, "chooser", brokenEnd ?? undefined)}
                        />
                    {/if}
                {/each}
                {#snippet note()}
                    {#if repairs.length > 1}
                        <Footnote>
                            I need access to both chats. Telegram will ask you to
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
                    icon="swap"
                    label="Use a different chat"
                    tone="accent"
                    chevron
                    onclick={() => onswap(brokenEnd)}
                />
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
            {#snippet trailing()}<Toggle bind:checked={active} disabled={busy} label="Forwarding active" onchange={setActive} />{/snippet}
        </Row>
        {#if route.forwarded}
            <Row
                label="{route.forwarded.toLocaleString()} delivered"
                value="last {delivered ?? 'a while ago'}"
            />
        {:else}
            <Row
                label="Nothing forwarded yet"
                description="Only new messages are copied, not old ones"
            />
        {/if}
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
        {@render paneRow("delivery", config.mode === "copy" ? "Copy" : "Forward")}
        {@render paneRow(
            "filters",
            count(kept.filters.whitelist.length + kept.filters.blacklist.length),
            !!badRules,
        )}
        {@render paneRow(
            "caption",
            badReplacements
                ? "Unfinished"
                : config.caption.strip
                  ? "Removed"
                  : transforms
                    ? "Edited"
                    : "Unchanged",
            !!badReplacements,
        )}
        {@render paneRow("test", "", false, "See what happens to a message before you save")}
    </Section>

    {@render conflictAlert("editor")}

    {#if incomplete}
        <Alert>{unfinished}</Alert>
    {/if}

    <Section title="Chats">
        {#snippet trailing()}
            <IconButton
                name={refreshing ? "spinner" : "refresh"}
                label="Refresh this forward"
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
            icon="undo"
            label="Reset to defaults"
            disabled={isDefault || saving}
            onclick={reset}
        />
        <Row icon="trash" label="Delete this forward" tone="danger" onclick={ondelete} />
        {#snippet note()}
            <Footnote>
                Other forwards from the same chat keep working.
            </Footnote>
        {/snippet}
    </Section>

    {#if dirty}
        <MainButton label="Save" {busy} onclick={save} />
    {/if}
</Sheet>

{#if page}
    <RulePane
        pane={page}
        covered={pane !== page}
        bind:config
        {from}
        {dirty}
        saving={busy}
        onsave={save}
        children={{ delivery, filters, caption, activity }[page]}
    />
{/if}
{#if pane && pane !== page}
    <RulePane {pane} bind:config {from} {dirty} saving={busy} onsave={save} />
{/if}

<style>
.whatis {
    display: flex;
    align-items: center;
    gap: 5px;
    min-width: 0;
}
</style>

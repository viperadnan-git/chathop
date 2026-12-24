<script lang="ts">
import type { Attachment } from "svelte/attachments";
import Item from "$ui/patterns/Item.svelte";
import Chevron from "$ui/primitives/Chevron.svelte";
import Icon, { type IconName } from "$ui/primitives/Icon.svelte";
import IconButton from "$ui/primitives/IconButton.svelte";
import { type Route, statusLabel } from "../types";
import Chat from "./Chat.svelte";
import ChatId from "./ChatId.svelte";
import CopyId from "./CopyId.svelte";

// A source and the chats it forwards to, joined by the rail: rows for a card
// that the caller brings. The rail is the status, drawn as RoutePath draws it:
// solid while messages flow, dashed while paused, red where it is broken.
// Words appear only for what needs the reader.
let {
    sourceChatId,
    sourceName,
    routes,
    marks,
    onopen,
    onchange,
    ids = false,
}: {
    sourceChatId: number;
    sourceName?: string;
    routes: Route[];
    marks?: (route: Route) => IconName[];
    onopen?: (route: Route) => void;
    /** Puts a button on each chat that swaps it for another. */
    onchange?: (end: "source" | "destination") => void;
    /** The detail view: a copyable id on every row in place of the status,
     * which the page around it already spells out. */
    ids?: boolean;
} = $props();

type Flow = "on" | "paused" | "broken" | "idle";

// Every route here shares the source, so any one of them knowing it is
// unreadable is enough.
const sourceDown = $derived(
    routes.some((r) => failsAt(r, "source")),
);

/** A disconnected source idles every branch: their own status would only
 * repeat the source's problem in other words. */
function flow(route: Route): { flow: Flow; note?: string } {
    if (sourceDown) return { flow: "idle" };
    if (route.status === "active") return { flow: "on" };
    if (route.status === "paused") return { flow: "paused", note: "Paused" };
    return {
        flow: "broken",
        note: failsAt(route, "destination")
            ? "I can't post here"
            : statusLabel(route.status),
    };
}

const failsAt = (route: Route, end: "source" | "destination") =>
    !!route.broken?.some((b) => b.end === end);

/** How a stretch of rail is drawn. on: messages flow. off: paused. bad: the
 * side at fault. ok: the side that is not. */
type Tone = "on" | "off" | "bad" | "ok";

/** The trunk down to the first of these, which it serves along with the rest. */
function trunkTone(rest: Route[]): Tone {
    if (sourceDown) return "bad";
    if (rest.some((r) => r.status === "active")) return "on";
    if (rest.some((r) => r.status === "paused")) return "off";
    return rest.some((r) => failsAt(r, "destination")) ? "ok" : "bad";
}

function armTone(route: Route): Tone {
    if (sourceDown) return failsAt(route, "destination") ? "bad" : "ok";
    if (route.status === "active") return "on";
    return route.status === "paused" ? "off" : "bad";
}

const dashed = (tone: Tone) => tone === "off" || tone === "bad";

// Measured, since rows grow with notes and ids.
let tree = $state<HTMLElement>();
type Line = { d: string; tone: Tone; head?: string };
type Points = [number, number][];
let lines = $state<Line[]>([]);
let pulses = $state<Points[]>([]);
let origin = $state({ x: 0, y: 0 });
let cycle = $state(0);
// What was last drawn: the same again restarts every pulse for nothing.
let drawn = "";

const SPEED = 90; // px per second
const REST = 110; // px of quiet between two pulses
const GAP = 4; // px between the rail and an avatar
const HEAD = 3.5; // px an arrowhead reaches back

function measure() {
    if (!tree) return;
    const box = tree.getBoundingClientRect();
    // Screen px to the svg's own px: they differ under zoom or a scale.
    const k = tree.offsetWidth / box.width || 1;
    const face = tree
        .querySelector(".source .ui-avatar")
        ?.getBoundingClientRect();
    if (!face) return;
    const R = Number.parseFloat(
        getComputedStyle(tree).getPropertyValue("--rail-r"),
    );
    const x = (face.left + face.width / 2 - box.left) * k;
    const top = (face.bottom - box.top) * k + GAP;

    const trunk: Line[] = [];
    const arms: Line[] = [];
    const next: Points[] = [];
    let from = top;
    let longest = 0;
    for (const [i, row] of [...tree.querySelectorAll(".dest")].entries()) {
        const to = row.querySelector(".ui-avatar")?.getBoundingClientRect();
        const route = routes[i];
        if (!to || !route) continue;
        const y = (to.top + to.height / 2 - box.top) * k;
        const end = (to.left - box.left) * k - GAP;
        const turn = y - R;
        trunk.push({
            d: `M${x} ${from}V${turn}`,
            tone: trunkTone(routes.slice(i)),
        });
        const tone = armTone(route);
        // A dashed arm off a trunk that goes on starts clear of it, 60° into
        // its turn, or its first dash lands on the trunk.
        const clear = dashed(tone) && i < routes.length - 1;
        const start = clear
            ? `${x + R / 2} ${turn + (R * Math.sqrt(3)) / 2}`
            : `${x} ${turn}`;
        arms.push({
            d: `M${start}A${R} ${R} 0 0 0 ${x + R} ${y}H${end}`,
            head: `M${end - HEAD} ${y - HEAD}L${end} ${y}L${end - HEAD} ${y + HEAD}`,
            tone,
        });
        from = turn;
        // No message has gone there yet, so none is shown going.
        if (tone !== "on" || !route.forwarded) continue;
        const down = y - top;
        longest = Math.max(longest, down + end - x);
        next.push([
            [0, 0],
            [0, down - R],
            ...[1, 2, 3].map((n): [number, number] => {
                const a = (n * Math.PI) / 8;
                return [R - R * Math.cos(a), down - R + R * Math.sin(a)];
            }),
            [R, down],
            [end - x, down],
        ]);
    }

    // Solid over dashed: no dash shows on a solid line's end.
    const all = [...trunk, ...arms].sort(
        (a, b) => Number(dashed(b.tone)) - Number(dashed(a.tone)),
    );
    const key = JSON.stringify([all, next]);
    if (key === drawn) return;
    drawn = key;
    lines = all;
    pulses = next;
    origin = { x, y: top };
    cycle = longest + REST;
}

/**
 * Runs a pulse along its path with transform and opacity only, which the
 * compositor animates without repainting. Pulses share one period on the
 * document's clock and leave the source in turn, evenly spaced: leaving
 * together, they would ride the trunk as one dot, and a short first branch
 * would never show its own.
 */
function pulse(
    points: Points,
    period: number,
    turn: number,
): Attachment<HTMLElement> {
    return (el) => {
        if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
        let walked = 0;
        const frames: Keyframe[] = points.map(([px, py], i) => {
            if (i) {
                const [qx, qy] = points[i - 1];
                walked += Math.hypot(px - qx, py - qy);
            }
            return {
                transform: `translate(${px}px, ${py}px)`,
                offset: walked / period,
            };
        });
        const [lx, ly] = points[points.length - 1];
        frames.push({ transform: `translate(${lx}px, ${ly}px)`, offset: 1 });
        const fade = 10 / period;
        const end = walked / period;
        const timing = {
            duration: (period / SPEED) * 1000,
            iterations: Infinity,
        };
        const moves = [
            el.animate(frames, timing),
            el.animate(
                [
                    { opacity: 0, offset: 0 },
                    { opacity: 1, offset: fade },
                    { opacity: 1, offset: Math.max(fade, end - fade) },
                    { opacity: 0, offset: end },
                    { opacity: 0, offset: 1 },
                ],
                timing,
            ),
        ];
        for (const m of moves) m.startTime = turn * timing.duration;
        return () => {
            for (const m of moves) m.cancel();
        };
    };
}

// A status can change without moving anything: this reruns on the data too.
$effect(measure);

$effect(() => {
    if (!tree) return;
    const watch = new ResizeObserver(measure);
    watch.observe(tree);
    return () => watch.disconnect();
});
</script>

<!-- The second line: what needs the reader if anything does, else the id. -->
{#snippet detail(id: number, note: string, bad: boolean)}
    {#if ids}
        <span class="note id"><CopyId {id} /></span>
    {:else if note}
        <span class={["note", { bad }]}>{note}</span>
    {:else}
        <span class="note id"><ChatId {id} /></span>
    {/if}
{/snippet}

{#snippet change(end: "source" | "destination")}
    <IconButton name="edit" label="Change {end}" onclick={() => onchange?.(end)} />
{/snippet}
{#snippet changeSource()}{@render change("source")}{/snippet}
{#snippet changeDest()}{@render change("destination")}{/snippet}

<Item>
    <div class="tree" bind:this={tree}>
        <div class="source">
            {#snippet sourceDetail()}
                {@render detail(sourceChatId, sourceDown ? "I can't read this chat" : "", true)}
            {/snippet}
            <Chat
                chatId={sourceChatId}
                name={sourceName}
                description={sourceDetail}
                fault={sourceDown}
                trailing={onchange && changeSource}
            />
        </div>

        {#each routes as route (route.id)}
            {const state = $derived(flow(route))}
            {const glyphs = $derived(marks?.(route) ?? [])}
            <div class={["dest", { opens: onopen }]}>
                {#if onopen}
                    <button
                        type="button"
                        class="hit"
                        onclick={() => onopen(route)}
                        aria-label="Edit {route.destName || route.destChatId}{state.note
                            ? `, ${state.note}`
                            : ''}"
                    ></button>
                {/if}
                {#snippet destDetail()}
                    {@render detail(route.destChatId, state.note ?? "", state.flow === "broken")}
                {/snippet}
                <Chat
                    chatId={route.destChatId}
                    name={route.destName}
                    muted={state.flow === "idle" || state.flow === "paused"}
                    faded={(state.flow === "idle" || state.flow === "paused") &&
                        !failsAt(route, "destination")}
                    fault={failsAt(route, "destination")}
                    description={destDetail}
                    trailing={onchange && changeDest}
                />
                {#if glyphs.length}
                    <span class="marks" aria-hidden="true">
                        {#each glyphs as glyph (glyph)}
                            <Icon name={glyph} size={14} />
                        {/each}
                    </span>
                {/if}
                {#if onopen}<Chevron />{/if}
            </div>
        {/each}

        <svg aria-hidden="true">
            {#each lines as { d, tone, head }}
                <path class={tone} {d} />
                {#if head}<path class={[tone, "head"]} d={head} />{/if}
            {/each}
        </svg>
        {#each pulses as points, k}
            <span
                class="pulse"
                style:left="{origin.x}px"
                style:top="{origin.y}px"
                aria-hidden="true"
                {@attach pulse(points, cycle, k / pulses.length)}
            ></span>
        {/each}
    </div>
</Item>

<style>
/* The kit's avatar row: its height, insets and gap. */
.source,
.dest {
    /* Copy, in it, reaches over this. */
    --row-block: 7px;
    --rail-x: calc(var(--ui-row-pad) + var(--ui-avatar) / 2);
    position: relative;
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: var(--ui-row-tall);
    padding: var(--row-block) var(--ui-row-pad);
}
.dest {
    padding-left: calc(var(--rail-x) + var(--rail-arm));
}
.dest:not(:last-of-type)::after {
    content: "";
    position: absolute;
    left: calc(var(--rail-x) + var(--rail-arm) + var(--ui-avatar) + 8px);
    right: 0;
    bottom: 0;
    height: 1px;
    background: var(--ui-separator);
}

.note {
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}
.note.bad {
    color: var(--ui-danger);
}
.note.id {
    overflow: visible;
}
.marks {
    display: flex;
    align-items: center;
    gap: 7px;
    flex: none;
    color: var(--ui-muted);
}
.opens {
    padding-right: var(--ui-row-text-end);
}

.hit {
    position: absolute;
    inset: 0;
    border: 0;
    background: none;
    cursor: pointer;
    transition: background-color var(--ui-swift) var(--ui-ease);
}
/*
 * The hit area covers the row, so content sits above it and lets clicks
 * through. CopyId puts `pointer-events: auto` back on itself — it is the one
 * thing in the row that is not the row.
 */
.dest > :global(.chat),
.dest > :not(.hit) {
    position: relative;
    z-index: var(--ui-z-raised);
}
/* Only where there is a hit area to reach: a row that does not open keeps
   its own buttons. */
.opens > :global(.chat),
.opens > :not(.hit) {
    pointer-events: none;
}
.hit:active {
    background: var(--ui-press);
    transition-duration: 0s;
    transition-delay: var(--ui-press-delay);
}
@media (hover: hover) and (pointer: fine) {
    .hit:hover {
        background: var(--ui-hover);
    }
}

.tree {
    --fault-ring: var(--ui-card);
    position: relative;
}
svg {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    overflow: visible;
    pointer-events: none;
    fill: none;
    stroke: var(--ui-muted);
    stroke-width: var(--rail-w);
    stroke-linecap: round;
    stroke-linejoin: round;
}
.on {
    stroke: var(--ui-accent);
}
.bad {
    stroke: var(--ui-danger);
}
.off:not(.head),
.bad:not(.head) {
    stroke-dasharray: 3 5;
}
/* Starts on the trunk under the source; the animation moves it. */
.pulse {
    position: absolute;
    width: 8px;
    height: 8px;
    translate: -50% -50%;
    border-radius: 50%;
    background: var(--ui-accent);
    opacity: 0;
    pointer-events: none;
}
@media (prefers-reduced-motion: reduce) {
    .pulse {
        display: none;
    }
}
/* Nothing to see under a screen drawn over this one. */
:global([inert]) .pulse {
    display: none;
}
</style>

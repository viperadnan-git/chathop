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
// that the caller brings. The rail is the status: solid while messages flow,
// dashed while paused, red where it is broken. Words appear only for what
// needs the reader.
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
    routes.some((r) => r.broken?.some((b) => b.end === "source")),
);

/** A disconnected source idles every branch: their own status would only
 * repeat the source's problem in other words. */
function flow(route: Route): { flow: Flow; note?: string } {
    if (sourceDown) return { flow: "idle" };
    if (route.status === "active") return { flow: "on" };
    if (route.status === "paused") return { flow: "paused", note: "Paused" };
    return {
        flow: "broken",
        note: route.broken?.some((b) => b.end === "destination")
            ? "I can't post here"
            : statusLabel(route.status),
    };
}
// The live part of the tree, drawn over the rails: one path from the source
// to each working destination. Measured, since rows grow with notes and ids.
let tree = $state<HTMLElement>();
type Live = { d: string; points: [number, number][] };
let live = $state<Live[]>([]);
let origin = $state({ x: 0, y: 0 });
let cycle = $state(0);
// What was last drawn: the same again restarts every pulse for nothing.
let drawn = "";

const SPEED = 90; // px per second
const REST = 110; // px of quiet between two pulses

function measure() {
    if (!tree) return;
    const box = tree.getBoundingClientRect();
    // Screen px to the svg's own px: they differ under zoom or a scale.
    const k = tree.offsetWidth / box.width || 1;
    const at = (el: Element | null) => {
        const r = el?.getBoundingClientRect();
        return r
            ? {
                  left: (r.left - box.left) * k,
                  top: (r.top - box.top) * k,
                  width: r.width * k,
                  height: r.height * k,
              }
            : null;
    };
    const face = at(tree.querySelector(".source .ui-avatar"));
    const rows = [...tree.querySelectorAll<HTMLElement>(".dest")];
    if (!face) return;
    // The rails are CSS borders; the paths run down their centre lines.
    const css = getComputedStyle(tree);
    const RAIL = Number.parseFloat(css.getPropertyValue("--ui-rail-w")) / 2;
    const CORNER =
        Number.parseFloat(css.getPropertyValue("--ui-rail-r")) - RAIL;
    const x = face.left + face.width / 2 + RAIL;
    const top = face.top + face.height;
    let longest = 0;
    const next = rows.flatMap((row, i): Live[] => {
        if (!row.classList.contains("on")) return [];
        const end = at(row.querySelector(".ui-avatar"))?.left ?? x;
        const line = at(row);
        if (!line) return [];
        const mid = line.top + line.height / 2;
        longest = Math.max(longest, mid - top + end - x);
        const last = i === rows.length - 1;
        // A straight arm's stroke hangs below the row's middle; the last
        // turn's bottom border sits inside its box, so just above it.
        const y = last ? mid - RAIL : mid + RAIL;
        const down = y - top;
        let d = `M${x} ${top}`;
        const points: [number, number][] = [[0, 0]];
        if (last) {
            // The last branch is the trunk's rounded turn.
            d += `V${y - CORNER}A${CORNER} ${CORNER} 0 0 0 ${x + CORNER} ${y}`;
            points.push([0, down - CORNER]);
            for (const n of [1, 2, 3]) {
                const a = (n * Math.PI) / 8;
                points.push([
                    CORNER - CORNER * Math.cos(a),
                    down - CORNER + CORNER * Math.sin(a),
                ]);
            }
            points.push([CORNER, down]);
        } else {
            d += `V${y}`;
            points.push([0, down]);
        }
        points.push([end - x, down]);
        return [{ d: `${d}H${end}`, points }];
    });

    const key = `${x},${top},${longest}:${next.map((l) => l.d).join("|")}`;
    if (key === drawn) return;
    drawn = key;
    origin = { x, y: top };
    live = next;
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
    points: [number, number][],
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

// A status can change without moving anything, so redraw on the data too.
$effect(() => {
    for (const r of routes) void r.status;
    measure();
});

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
        <div class={["source", { down: sourceDown }]}>
            <span class="rail trunk from" aria-hidden="true"></span>
            {#snippet sourceDetail()}
                {@render detail(sourceChatId, sourceDown ? "I can't read this chat" : "", true)}
            {/snippet}
            <Chat
                chatId={sourceChatId}
                name={sourceName}
                description={sourceDetail}
                trailing={onchange && changeSource}
            />
        </div>

        {#each routes as route, i (route.id)}
            {const state = $derived(flow(route))}
            {const glyphs = $derived(marks?.(route) ?? [])}
            {const last = $derived(i === routes.length - 1)}
            <div class={["dest", state.flow, { down: sourceDown, opens: onopen }]}>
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
                <span class={["rail trunk", { turn: last }]} aria-hidden="true"></span>
                <span class="rail branch" aria-hidden="true"></span>

                {#snippet destDetail()}
                    {@render detail(route.destChatId, state.note ?? "", state.flow === "broken")}
                {/snippet}
                <Chat
                    chatId={route.destChatId}
                    name={route.destName}
                    muted={state.flow === "idle" || state.flow === "paused"}
                    faded={state.flow !== "on"}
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

        {#if live.length}
            <!-- One group, its opacity on the group: the paths share the trunk,
                 and translucent strokes laid over each other would darken. -->
            <svg class="live" aria-hidden="true">
                <g class="lit">
                    {#each live as l}<path d={l.d} />{/each}
                </g>
            </svg>
            {#each live as l, k}
                <span
                    class="pulse"
                    style:left="{origin.x}px"
                    style:top="{origin.y}px"
                    aria-hidden="true"
                    {@attach pulse(l.points, cycle, k / live.length)}
                ></span>
            {/each}
        {/if}
    </div>
</Item>

<style>
/* The kit's avatar row: its height, insets and gap. */
.source,
.dest {
    /* Copy, in it, reaches over this. */
    --row-block: 7px;
    --rail-w: var(--ui-rail-w);
    --rail-x: calc(var(--ui-row-pad) + var(--ui-avatar) / 2);
    --rail-arm: var(--ui-rail-arm);
    --rail-color: var(--ui-rail);
    --rail-style: solid;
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
/* A dead source dries up the whole tree, trunk and all. */
.down {
    --rail-color: var(--ui-danger);
    --rail-style: dashed;
}
.dest.paused {
    --branch-style: dashed;
}
.dest.broken {
    --branch-color: var(--ui-danger);
    --branch-style: dashed;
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
.dest > :not(.hit, .rail) {
    position: relative;
    z-index: var(--ui-z-raised);
}
/* Only where there is a hit area to reach: a row that does not open keeps
   its own buttons. */
.opens > :global(.chat),
.opens > :not(.hit, .rail) {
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

/* The stroke is translucent, so two of them must never cross: where they do,
   the colour doubles and the junction shows as a dark pip. Hence the width in
   a variable — the branch starts where the trunk's stroke ends. */
.rail {
    position: absolute;
    left: var(--rail-x);
    pointer-events: none;
}
.trunk {
    border-left: var(--rail-w) var(--rail-style) var(--rail-color);
}
/* From the avatar's lower edge. */
.source > .from {
    top: calc(50% + var(--ui-avatar) / 2);
    bottom: 0;
}
.dest > .trunk {
    top: 0;
    bottom: 0;
}
/* The last branch is the trunk turning, not a stem with an arm: one stroke,
   so a dashed or red branch is the whole corner. */
.dest > .trunk.turn {
    bottom: auto;
    width: var(--rail-arm);
    height: 50%;
    border-bottom: var(--rail-w) var(--branch-style, var(--rail-style))
        var(--branch-color, var(--rail-color));
    border-bottom-left-radius: var(--ui-rail-r);
}
.dest > .branch {
    top: 50%;
    left: calc(var(--rail-x) + var(--rail-w));
    width: calc(var(--rail-arm) - var(--rail-w));
    border-bottom: var(--rail-w) var(--branch-style, var(--rail-style))
        var(--branch-color, var(--rail-color));
}
.dest:last-of-type > .branch {
    display: none;
}

/* Messages on the move: the working paths glow faintly, and pulses run
   from the source out to each working destination. */
.tree {
    position: relative;
}
.live {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    overflow: visible;
    pointer-events: none;
}
.live path {
    fill: none;
    stroke: var(--ui-accent);
    stroke-width: 1.5;
    stroke-linecap: round;
    stroke-linejoin: round;
}
.lit {
    opacity: 0.45;
}
/* Starts on the trunk under the source; the animation moves it. */
.pulse {
    position: absolute;
    width: 5px;
    height: 5px;
    translate: -50% -50%;
    border-radius: 50%;
    background: var(--ui-accent);
    box-shadow: 0 0 6px 1px var(--ui-accent);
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

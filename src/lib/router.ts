// Every screen is a Loc with an address: parse() and path() must round-trip
// it, so a reload or a deep link restores the whole stack. Add a screen here,
// and to the round trip in tests/router.test.js.

export type Pane =
    | "delivery"
    | "filters"
    | "caption"
    | "allow"
    | "block"
    | "replace"
    | "text"
    | "test"
    | "activity";
export type RulePane = Pane;

/** The page a pane belongs to, which stays under a rule pane. */
export const PAGE_OF: Partial<
    Record<Pane, "delivery" | "filters" | "caption" | "activity">
> = {
    activity: "activity",
    delivery: "delivery",
    filters: "filters",
    allow: "filters",
    block: "filters",
    caption: "caption",
    text: "caption",
    replace: "caption",
};

export type Loc =
    | { name: "settings" | "help" | "bot" | "stats" }
    | { name: "pick"; from?: number }
    | { name: "swap"; id: string; end: "source" | "destination" }
    | { name: "route"; id: string; pane: Pane | null };

const TOP = ["settings", "help", "pick", "bot", "stats"] as const;

const PANES: readonly string[] = [
    "delivery",
    "filters",
    "caption",
    "allow",
    "block",
    "replace",
    "text",
    "test",
    "activity",
];

export function parse(path: string = location.pathname): Loc {
    const parts = path
        .replace(/^\//, "")
        .replace(/\/$/, "")
        .split("/")
        .filter(Boolean);

    if (parts[0] === "route" && parts[1]) {
        return {
            name: "route",
            id: parts[1],
            pane: PANES.includes(parts[2]) ? (parts[2] as Pane) : null,
        };
    }
    if (
        parts[0] === "swap" &&
        parts[1] &&
        (parts[2] === "source" || parts[2] === "destination")
    ) {
        return { name: "swap", id: parts[1], end: parts[2] };
    }
    if (parts[0] === "pick" && /^-?\d+$/.test(parts[1] ?? "")) {
        return { name: "pick", from: Number(parts[1]) };
    }
    if ((TOP as readonly string[]).includes(parts[0])) {
        return { name: parts[0] as (typeof TOP)[number] };
    }
    return { name: "settings" };
}

function path(loc: Loc): string {
    if (loc.name === "route")
        return `/route/${loc.id}${loc.pane ? `/${loc.pane}` : ""}`;
    if (loc.name === "swap") return `/swap/${loc.id}/${loc.end}`;
    if (loc.name === "pick" && loc.from) return `/pick/${loc.from}`;
    return `/${loc.name}`;
}

export const href = (loc: Loc) =>
    `${path(loc)}${location.search}${location.hash}`;

/** Which screen a location is drawn by: a rule pane is its editor's. */
export const layerKey = (loc: Loc) =>
    loc.name === "route" ? `/route/${loc.id}` : path(loc);

export const needsRoutes = (loc: Loc) => loc.name !== "help";

/** Drawn as a sheet over whatever is under it, rather than as a page. */
export const isOverlay = (loc: Loc) =>
    loc.name !== "settings" && loc.name !== "help";

// Every screen under the top stays mounted, so the browser has nothing to
// restore and must not try.
if ("scrollRestoration" in history) history.scrollRestoration = "manual";

/**
 * Each history entry carries the whole stack up to itself, so a popstate — or
 * a reload — knows every screen that is open, not just the top one.
 */
type Entry = { stack: Loc[] };

/** An older build may have written the entry, with a pane that is gone since. */
const restore = (state: unknown): Loc[] =>
    (state as Partial<Entry> | null)?.stack?.map((loc) => parse(path(loc))) ?? [
        parse(),
    ];

let stack: Loc[] = restore(history.state);

export const currentStack = () => stack;

export function replace(loc: Loc) {
    stack = [...stack.slice(0, -1), loc];
    history.replaceState({ stack } satisfies Entry, "", href(loc));
}

export function push(loc: Loc) {
    stack = [...stack, loc];
    history.pushState({ stack } satisfies Entry, "", href(loc));
}

/** What a screen is opened from, bottom first, then the screen itself. */
function pathTo(loc: Loc): Loc[] {
    if (loc.name !== "route" || !loc.pane) return [loc];
    const page = PAGE_OF[loc.pane];
    return [
        { ...loc, pane: null },
        ...(page && page !== loc.pane ? [{ ...loc, pane: page }] : []),
        loc,
    ];
}

/** Writes the stack into the entry, so a reload restores every screen on it.
 * A link that opened a sheet has nothing under it to go back to: it gets the
 * screens it is opened from. */
export function start() {
    const last = stack[stack.length - 1];
    if (!isOverlay(stack[0])) return replace(last);
    replace({ name: "settings" });
    for (const loc of pathTo(last)) push(loc);
}

export const back = (steps = 1) => history.go(-steps);

/** Undoes a popstate the app refused: `steps` back is negative. */
export const undo = (steps: number) => history.go(-steps);

export function onLocation(cb: (next: Loc[], prev: Loc[]) => void) {
    addEventListener("popstate", (event) => {
        const prev = stack;
        stack = restore(event.state);
        cb(stack, prev);
    });
}

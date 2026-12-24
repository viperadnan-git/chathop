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
    | "reasons";
/** The panes that edit the config; `reasons` only reads. */
export type RulePane = Exclude<Pane, "reasons">;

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
    "reasons",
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

let stack: Loc[] = (history.state as Partial<Entry> | null)?.stack ?? [parse()];

export const currentStack = () => stack;

export function replace(loc: Loc) {
    stack = [...stack.slice(0, -1), loc];
    history.replaceState({ stack } satisfies Entry, "", href(loc));
}

export function push(loc: Loc) {
    stack = [...stack, loc];
    history.pushState({ stack } satisfies Entry, "", href(loc));
}

export const back = () => history.back();

/** Undoes a popstate the app refused: `steps` back is negative. */
export const undo = (steps: number) => history.go(-steps);

export function onLocation(cb: (next: Loc[], prev: Loc[]) => void) {
    addEventListener("popstate", (event) => {
        const prev = stack;
        stack = (event.state as Partial<Entry> | null)?.stack ?? [parse()];
        cb(stack, prev);
    });
}

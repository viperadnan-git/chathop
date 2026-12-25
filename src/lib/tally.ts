import type { Route } from "./types";

export type Tally = { tone: "on" | "off" | "bad"; label: string };

export const toneOf = (status: string): Tally["tone"] =>
    status === "active" ? "on" : status === "paused" ? "off" : "bad";

const LABELS = [
    ["bad", "to fix"],
    ["on", "running"],
    ["off", "paused"],
] as const;

/** Worst first; states with no forwards are left out. */
export const tally = (routes: Pick<Route, "status">[]): Tally[] =>
    LABELS.flatMap(([tone, words]) => {
        const n = routes.filter((r) => toneOf(r.status) === tone).length;
        return n ? [{ tone, label: `${n} ${words}` }] : [];
    });

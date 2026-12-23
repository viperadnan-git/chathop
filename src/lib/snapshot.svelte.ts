import type { Settings } from "./api";
import { slot } from "./store.svelte";
import type { Route } from "./types";

export type Snapshot = {
    routes: Route[];
    settings: Settings | null;
};

// Bumped when the shape changes: a cached route from before `version` existed
// would be saved without one.
const EMPTY: Snapshot = { routes: [], settings: null };
const store = slot<Snapshot>("chathop:snapshot:3", EMPTY);

const held = store.read();
export const cached = Array.isArray(held.routes) && held.settings ? held : null;

export const remember = (value: Snapshot) => store.write(value);
export const forget = () => store.clear();

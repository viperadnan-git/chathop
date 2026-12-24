import { untrack } from "svelte";
import { slot } from "./store.svelte";

// A small cache of server answers, in TanStack Query's words: a key names an
// answer, which is kept in localStorage, shown at once, and fetched again when
// something opens on it stale.
// shortcut: no invalidation, no refetch on focus, nothing garbage-collected
// in memory; move to @tanstack/svelte-query when a screen needs those.

const PREFIX = "chathop:query:1:";
/** How long an answer is shown without asking again, in ms. */
const STALE = 60_000;

type Held<T> = { data: T; at: number };

class Entry<T> {
    data = $state<T>();
    error = $state<unknown>(null);
    /** When `data` was fetched. */
    at = 0;
    flight: Promise<void> | null = null;
}

const entries = new Map<string, Entry<unknown>>();

type QueryOptions<T> = {
    key: readonly (string | number)[];
    fn: () => Promise<T>;
};

const idOf = (key: QueryOptions<unknown>["key"]) => key.join(":");

function entryOf<T>(id: string): Entry<T> {
    let entry = entries.get(id) as Entry<T> | undefined;
    if (!entry) {
        entry = new Entry<T>();
        const held = slot<Held<T> | null>(PREFIX + id, null).read();
        if (held) {
            entry.data = held.data;
            entry.at = held.at;
        }
        entries.set(id, entry);
    }
    return entry;
}

/** One request per key, however many ask. A failure keeps the old answer. */
function run<T>(entry: Entry<T>, id: string, fn: () => Promise<T>) {
    entry.flight ??= (async () => {
        try {
            const data = await fn();
            entry.data = data;
            entry.error = null;
            entry.at = Date.now();
            slot<Held<T> | null>(PREFIX + id, null).write({
                data,
                at: entry.at,
            });
        } catch (error) {
            entry.error = error;
        } finally {
            entry.flight = null;
        }
    })();
    return entry.flight;
}

/**
 * For a component's script. The options are a function so a key built from
 * props follows them.
 */
export function query<T>(options: () => QueryOptions<T>) {
    const current = $derived(options());
    const id = $derived(idOf(current.key));
    const entry = $derived(entryOf<T>(id));

    $effect(() => {
        const [e, key] = [entry, id];
        // Not the options: they are new whenever a prop they read is.
        untrack(() => {
            if (Date.now() - e.at >= STALE) run(e, key, current.fn);
        });
    });

    return {
        /** undefined until the first answer, stored or fetched. */
        get data() {
            return entry.data;
        },
        get error() {
            return entry.error;
        },
    };
}

/** Drops every stored answer whose key `keep` turns down. */
export function evict(keep: (key: string[]) => boolean) {
    for (const id of entries.keys())
        if (!keep(id.split(":"))) entries.delete(id);
    try {
        for (const stored of Object.keys(localStorage)) {
            if (!stored.startsWith(PREFIX)) continue;
            if (!keep(stored.slice(PREFIX.length).split(":")))
                localStorage.removeItem(stored);
        }
    } catch {}
}

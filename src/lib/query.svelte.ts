import { untrack } from "svelte";
import { slot } from "./store.svelte";

// A small cache of server answers, in TanStack Query's words: a key names an
// answer, which is shown at once and fetched again once it is stale.
// shortcut: no invalidation, no refetch on focus, nothing garbage-collected
// in memory; move to @tanstack/svelte-query when a screen needs those.

const PREFIX = "chathop:query:1:";

type Held<T> = { data: T; at: number };

class Entry<T> {
    data = $state<T>();
    error = $state<unknown>(null);
    pending = $state(false);
    /** When `data` was fetched. */
    at = 0;
    flight: Promise<void> | null = null;
}

const entries = new Map<string, Entry<unknown>>();

export type QueryOptions<T> = {
    key: readonly (string | number)[];
    fn: () => Promise<T>;
    /** How long an answer is shown without asking again, in ms. */
    staleTime?: number;
    /** Kept in localStorage, so the next launch starts from it. */
    persist?: boolean;
};

const idOf = (key: QueryOptions<unknown>["key"]) => key.join(":");

function entryOf<T>(id: string, persist: boolean): Entry<T> {
    let entry = entries.get(id) as Entry<T> | undefined;
    if (!entry) {
        entry = new Entry<T>();
        const held = persist
            ? slot<Held<T> | null>(PREFIX + id, null).read()
            : null;
        if (held) {
            entry.data = held.data;
            entry.at = held.at;
        }
        entries.set(id, entry);
    }
    return entry;
}

/** One request per key, however many ask. A failure keeps the old answer. */
function run<T>(entry: Entry<T>, id: string, options: QueryOptions<T>) {
    entry.flight ??= (async () => {
        entry.pending = true;
        try {
            const data = await options.fn();
            entry.data = data;
            entry.error = null;
            entry.at = Date.now();
            if (options.persist)
                slot<Held<T> | null>(PREFIX + id, null).write({
                    data,
                    at: entry.at,
                });
        } catch (error) {
            entry.error = error;
        } finally {
            entry.pending = false;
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
    const entry = $derived(entryOf<T>(id, !!current.persist));

    $effect(() => {
        const [e, key, o] = [entry, id, current];
        untrack(() => {
            if (Date.now() - e.at >= (o.staleTime ?? 0)) run(e, key, o);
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
        get pending() {
            return entry.pending;
        },
        refetch: () => run(entry, id, current),
    };
}

/** Drops every stored answer whose key `keep` turns down. */
export function evict(keep: (id: string) => boolean) {
    for (const id of entries.keys()) if (!keep(id)) entries.delete(id);
    try {
        for (const stored of Object.keys(localStorage)) {
            if (!stored.startsWith(PREFIX)) continue;
            if (!keep(stored.slice(PREFIX.length)))
                localStorage.removeItem(stored);
        }
    } catch {}
}

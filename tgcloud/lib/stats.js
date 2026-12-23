// What happened to a route's posts, counted by unix hour and unix day (UTC):
//   { h: { <hour>: { <outcome>: n } }, d: { <day>: { <outcome>: n } },
//     e: { <what an unrecognised error said>: <the hour it last did> } }
// Outcomes are `sent`, `skipped`, or a failure code from ./health.js.
// No `sdk` here: the Mini App reads the same document.

const HOUR = 3_600_000;
// Hours feed the rolling 24 h; days the rest. 91 days is 13 whole weeks,
// which is what the 90-day view draws.
export const KEEP_HOURS = 48;
export const KEEP_DAYS = 91;
const TEXT = 200; // characters of an error kept
export const KEEP_ERRORS = 10; // different ones, per route

export const hourOf = () => Math.floor(Date.now() / HOUR);

// `of`: 0 when the time is the key, 1 when it is the value.
const since = (by, from, of = 0) =>
    Object.fromEntries(
        Object.entries(by ?? {}).filter((entry) => entry[of] > from),
    );

/** The document with `n` more of `outcome` at `hour`, and nothing too old:
 * every write trims it, so it never grows past its window. `text`: what the
 * error said, kept only for `other`: a known code already says it. */
export function bump(doc, outcome, n, hour, text) {
    const day = Math.floor(hour / 24);
    const h = since(doc?.h, hour - KEEP_HOURS);
    const d = since(doc?.d, day - KEEP_DAYS);
    for (const [by, at] of [
        [h, hour],
        [d, day],
    ])
        by[at] = { ...by[at], [outcome]: (by[at]?.[outcome] ?? 0) + n };
    const e = since(doc?.e, hour - KEEP_DAYS * 24, 1);
    if (text && outcome === "other") e[String(text).slice(0, TEXT)] = hour;
    const old = Object.keys(e).sort((a, b) => e[b] - e[a]);
    for (const said of old.slice(KEEP_ERRORS)) delete e[said];
    return Object.keys(e).length ? { h, d, e } : { h, d };
}

/** Several routes' documents as one. */
export function merge(docs) {
    const out = { h: {}, d: {} };
    for (const doc of docs)
        for (const part of ["h", "d"])
            for (const [at, counts] of Object.entries(doc?.[part] ?? {}))
                for (const [outcome, n] of Object.entries(counts)) {
                    out[part][at] ??= {};
                    out[part][at][outcome] = (out[part][at][outcome] ?? 0) + n;
                }
    for (const doc of docs)
        for (const [said, at] of Object.entries(doc?.e ?? {}))
            if (!(out.e?.[said] >= at)) out.e = { ...out.e, [said]: at };
    return out;
}

// `span`: how many hours or days one bar covers.
export const PERIODS = {
    "24h": { by: "h", bars: 24, span: 1 },
    "7d": { by: "d", bars: 7, span: 1 },
    "30d": { by: "d", bars: 30, span: 1 },
    "90d": { by: "d", bars: 13, span: 7 },
};

/**
 * The bars of a period, oldest first, the last one holding `hour`:
 * `{ at, sent, skipped, failed, why }`. `at` is the unix hour or day a bar
 * starts on; `why` counts each failure code.
 */
export function bars(doc, period, hour) {
    const { by, bars, span } = PERIODS[period];
    const now = by === "h" ? hour : Math.floor(hour / 24);
    return Array.from({ length: bars }, (_, i) => {
        const at = now - (bars - i) * span + 1;
        const bar = { at, sent: 0, skipped: 0, failed: 0, why: {} };
        for (let t = at; t < at + span; t++)
            for (const [outcome, n] of Object.entries(doc?.[by]?.[t] ?? {})) {
                if (outcome === "sent" || outcome === "skipped")
                    bar[outcome] += n;
                else {
                    bar.failed += n;
                    bar.why[outcome] = (bar.why[outcome] ?? 0) + n;
                }
            }
        return bar;
    });
}

/** Bars added up into one. */
export function total(list) {
    const sum = { sent: 0, skipped: 0, failed: 0, why: {} };
    for (const bar of list) {
        sum.sent += bar.sent;
        sum.skipped += bar.skipped;
        sum.failed += bar.failed;
        for (const [code, n] of Object.entries(bar.why))
            sum.why[code] = (sum.why[code] ?? 0) + n;
    }
    return sum;
}

/** Why posts did not arrive, most often first, the unknown last:
 * `[code, count]`. */
export const reasons = (sum) =>
    Object.entries(sum?.why ?? {}).sort(
        ([x, a], [y, b]) => (x === "other") - (y === "other") || b - a,
    );

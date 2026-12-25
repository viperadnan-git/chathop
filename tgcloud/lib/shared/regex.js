// User patterns. The native engine backtracks, and some patterns make it do so
// for minutes; only ones that plainly cannot go to it. ./linear.js runs the
// rest, more slowly but in bounded time.

import { linear, Unsupported } from "./linear.js";

const MAX_INPUT = 4096;

/** What one route's patterns may add up to in `complexity`: the time a message
 * takes grows with it. Half a second or so for the longest message. */
export const MAX_COMPLEXITY = 5000;

/** The steps one message's patterns share, over every route it goes to: twice
 * what one route at the limit needs for the longest message. With `weight`,
 * the patterns' `cost` added up, the steps one route gets of them. */
export const newWork = (weight = MAX_COMPLEXITY) => ({
    left: Math.max(1, 2 * weight * MAX_INPUT),
});

/** Thrown when the steps run out. The answer is unknown, so the caller must not
 * act as if nothing matched. */
export class TooSlow extends Error {}

const spend = (work) => {
    if (work.left <= 0) throw new TooSlow("the patterns took too long");
};

/** What running the pattern costs: its share of the steps, per character. */
export function cost(pattern, caseSensitive = true) {
    try {
        return isPlain(pattern)
            ? 0
            : (finder(pattern, caseSensitive).size ?? 0);
    } catch {
        return 0;
    }
}

// For patterns saved before there was a limit.
const MAX_SAVED_SIZE = 20_000;

/**
 * The pattern with escapes and character classes blanked to `x`, so a scan for
 * operators cannot be fooled by `\+` or `[*+]`.
 */
const skeleton = (pattern) =>
    pattern.replace(/\\[\s\S]|\[(?:\\[\s\S]|[^\]\\])*\]/g, "x");

/** One group, or one repeat with nothing after it that could fail and send the
 * engine back: these cost next to nothing, however they are fed. */
function isPlain(pattern) {
    const flat = skeleton(pattern).replaceAll("(?:", "(");
    return /^[^*+?{(]*(?:[*+?]?|\([^*+?{(]*)$/.test(flat);
}

const cache = new Map();

export function checkPattern(pattern) {
    if (pattern.length > 512)
        return {
            ok: false,
            error: "that pattern is too long. Use 512 characters or fewer.",
        };
    try {
        new RegExp(pattern);
        linear(pattern, "", MAX_COMPLEXITY);
        return { ok: true };
    } catch (e) {
        return {
            ok: false,
            error: String(e.message).replace(
                /^Invalid regular expression:.*?: /,
                "",
            ),
        };
    }
}

/** A pattern's share of `MAX_COMPLEXITY`. One `checkPattern` refuses has none. */
export const complexity = (pattern) =>
    checkPattern(pattern).ok ? cost(pattern) : 0;

const native = (pattern, flags) => {
    const re = new RegExp(pattern, `${flags}g`);
    return (text, from) => {
        re.lastIndex = from;
        const m = re.exec(text);
        return m ? { start: m.index, end: m.index + m[0].length } : undefined;
    };
};

function build(pattern, flags) {
    if (isPlain(pattern)) return native(pattern, flags);
    new RegExp(pattern); // throws on bad syntax, which `linear` takes as given
    try {
        return linear(pattern, flags, MAX_SAVED_SIZE);
    } catch (e) {
        if (!(e instanceof Unsupported)) throw e;
        // Saved before `checkPattern` refused it. Dropping the rule could let
        // through what it blocks, so it runs as it always has.
        return native(pattern, flags);
    }
}

function finder(pattern, caseSensitive) {
    const flags = caseSensitive ? "" : "i";
    const key = `${flags} ${pattern}`;
    let find = cache.get(key);
    if (!find) {
        find = build(pattern, flags);
        cache.set(key, find);
    }
    return find;
}

export function test(pattern, text, caseSensitive = true, work = newWork()) {
    if (text.length > MAX_INPUT) return false;
    let find;
    try {
        find = finder(pattern, caseSensitive);
    } catch {
        return false;
    }
    // Every part of an album, and every route, may ask about one caption.
    if (find.tested !== text) {
        const hit = find(text, 0, work, true) !== undefined;
        if (!hit) spend(work);
        find.hit = hit;
        find.tested = text;
    }
    return find.hit;
}

export function matchSpans(
    pattern,
    text,
    caseSensitive = true,
    work = newWork(),
) {
    if (text.length > MAX_INPUT) return [];
    const spans = [];
    let find;
    try {
        find = finder(pattern, caseSensitive);
    } catch {
        return spans;
    }
    for (let from = 0; from <= text.length; ) {
        const span = find(text, from, work);
        spend(work);
        if (!span) break;
        if (span.end > span.start) spans.push(span);
        // An empty match would be found again at the same index for ever.
        from = Math.max(span.end, span.start + 1);
    }
    return spans;
}

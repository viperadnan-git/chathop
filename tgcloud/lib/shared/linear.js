// A regex matcher that never backtracks: it follows every way to match at once
// (a Pike VM), so the time grows with text × pattern. The native engine can
// take minutes over `a*a*a*b`, and a run gets seconds of CPU.
//
// Matches agree with the native engine for all it accepts. What it cannot do,
// or would do differently, throws `Unsupported`.

export class Unsupported extends Error {}

const isWord = (text, i) => /\w/.test(text.charAt(i));
const atBoundary = (text, i) => isWord(text, i - 1) !== isWord(text, i);

const ASSERTIONS = {
    "^": (_, i) => i === 0,
    $: (text, i) => i === text.length,
    "\\b": atBoundary,
    "\\B": (text, i) => !atBoundary(text, i),
};

// An escape, a character class or one plain character.
const ATOM =
    /\\(?:x[\da-f]{2}|u[\da-f]{4}|c[a-z]|[\s\S])|\[(?:\\[\s\S]|[^\]\\])*\]|[\s\S]/iy;
const REPEAT = /(?:([*+?])|\{(\d+)(?:(,)(\d*))?\})(\??)/y;

/** One character's test. The native engine decides, so `\w`, `[^a-z]` and case
 * folding mean what they always do. */
function charTest(source, flags) {
    const re = new RegExp(`^${source}$`, flags);
    const known = new Map();
    return (code) => {
        let hit = known.get(code);
        if (hit === undefined) {
            hit = re.test(String.fromCharCode(code));
            known.set(code, hit);
        }
        return hit;
    };
}

/** `pattern` must be one the native engine accepts. */
function parse(pattern, flags) {
    let at = 0;
    const take = (re) => {
        re.lastIndex = at;
        const found = re.exec(pattern);
        if (found) at = re.lastIndex;
        return found;
    };

    function alternatives() {
        const options = [sequence()];
        while (pattern[at] === "|") {
            at++;
            options.push(sequence());
        }
        return {
            options,
            canBeEmpty: options.some((o) => o.canBeEmpty),
        };
    }

    function sequence() {
        const items = [];
        while (at < pattern.length && !"|)".includes(pattern[at]))
            items.push(repeated(single()));
        return { items, canBeEmpty: items.every((i) => i.canBeEmpty) };
    }

    function single() {
        if (pattern[at] === "(") {
            if (!take(/\((?:\?:|\?<[^=!>][^>]*>|(?!\?))/y))
                throw new Unsupported(
                    "lookarounds and inline flags, such as (?=…) and (?i:…), are not supported",
                );
            const body = alternatives();
            at++; // ")"
            return body;
        }
        const [source] = take(ATOM);
        if (Object.hasOwn(ASSERTIONS, source))
            return { holds: ASSERTIONS[source], canBeEmpty: true };
        if (/^\\[1-9k]/.test(source))
            throw new Unsupported(
                "references to a group, such as \\1, are not supported",
            );
        return {
            // A lone "{" or "]" is only text, but not to every engine.
            matches: charTest(
                /^[{}\]]$/.test(source) ? `\\${source}` : source,
                flags,
            ),
            canBeEmpty: false,
        };
    }

    function repeated(body) {
        const found = take(REPEAT);
        if (!found) return body;
        // Engines disagree on what repeating nothing matches.
        if (body.canBeEmpty)
            throw new Unsupported(
                "a repeated group must always match something; simplify the pattern",
            );
        const [, sign, low, comma, high, lazy] = found;
        const min = sign ? Number(sign === "+") : Number(low);
        let max = Number.POSITIVE_INFINITY;
        if (sign === "?") max = 1;
        else if (!sign && !comma) max = min;
        else if (high) max = Number(high);
        return { body, min, max, lazy: !!lazy, canBeEmpty: min === 0 };
    }

    return alternatives();
}

/** The tree as a list of instructions. A split tries `next` before `other`. */
function assemble(tree, maxSize) {
    const code = [];
    const add = (instruction) => {
        if (code.length >= maxSize)
            throw new Unsupported(
                "that pattern repeats too much; use smaller counts",
            );
        return code.push(instruction) - 1;
    };
    // From a split into what follows it, or past all there is so far.
    const branch = (at, lazy) => {
        const past = code.length;
        code[at].next = lazy ? past : at + 1;
        code[at].other = lazy ? at + 1 : past;
    };

    function emit(node) {
        if (node.items) for (const item of node.items) emit(item);
        else if (node.options) {
            const exits = [];
            for (const option of node.options.slice(0, -1)) {
                const fork = add({});
                emit(option);
                exits.push(add({}));
                branch(fork);
            }
            emit(node.options.at(-1));
            for (const exit of exits) code[exit].next = code.length;
        } else if (node.body) {
            for (let i = 0; i < node.min; i++) emit(node.body);
            if (node.max === Number.POSITIVE_INFINITY) {
                const fork = add({});
                emit(node.body);
                add({ next: fork });
                branch(fork, node.lazy);
                return;
            }
            const forks = [];
            for (let i = node.min; i < node.max; i++) {
                forks.push(add({}));
                emit(node.body);
            }
            for (const fork of forks) branch(fork, node.lazy);
        } else {
            const { matches, holds } = node;
            const at = add({ matches, holds });
            code[at].next = at + 1;
        }
    }

    emit(tree);
    code.push({ done: true });
    return code;
}

/** `maxSize`: the most instructions, once `{n}` is written out; `find.size` is how
 * many it took.
 *
 * `find(text, from, work)`: the first match at or after `from`, as
 * `{ start, end }`. One search is bounded by text × pattern, but repeating it is
 * not: `work.left` steps are shared between searches, and at zero it gives up.
 * `any`: stop at the first sign of a match, whose `end` may be too early. */
export function linear(pattern, flags, maxSize) {
    const code = assemble(parse(pattern, flags), maxSize);

    function find(
        text,
        from = 0,
        work = { left: Number.POSITIVE_INFINITY },
        any = false,
    ) {
        const seen = new Int32Array(code.length).fill(-1);
        const pending = []; // empty between calls to `follow`
        let found;
        let threads = []; // best first

        const follow = (list, first, start, i) => {
            pending.push(first);
            while (pending.length) {
                const at = pending.pop();
                if (seen[at] === i) continue;
                seen[at] = i;
                work.left--;
                const { matches, holds, done, next, other } = code[at];
                if (matches || done) list.push({ at, start });
                else if (!holds || holds(text, i)) {
                    if (other !== undefined) pending.push(other);
                    pending.push(next);
                }
            }
        };

        for (let i = from; i <= text.length && work.left > 0; i++) {
            // An earlier start wins, so a new one joins last.
            if (!found) follow(threads, 0, i, i);
            else if (threads.length === 0) break;

            const ahead = [];
            const char = text.charCodeAt(i); // NaN at the end
            for (const { at, start } of threads) {
                if (code[at].done) {
                    found = { start, end: i };
                    if (any) return found;
                    break; // the rest are worse
                }
                if (i < text.length && code[at].matches(char))
                    follow(ahead, code[at].next, start, i + 1);
            }
            threads = ahead;
        }
        return found;
    }
    find.size = code.length;
    return find;
}

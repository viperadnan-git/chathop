// Filter rules, config parsing and the regex pattern guard.

import { test } from "bun:test";
import assert from "node:assert/strict";
import {
    configIssue,
    defaultConfig,
    hasCaptionTransform,
    MAX_RULES,
    parseConfig,
} from "../tgcloud/lib/config.js";
import {
    explain,
    mediaKind,
    passes,
} from "../tgcloud/lib/forwarding/filters.js";
import { linear, Unsupported } from "../tgcloud/lib/forwarding/linear.js";
import {
    checkPattern,
    complexity,
    test as matches,
    matchSpans,
    TooSlow,
} from "../tgcloud/lib/forwarding/regex.js";
import { applyCaption } from "../tgcloud/lib/forwarding/transforms.js";

test("media kinds", () => {
    const photo = { photo: [{ file_id: "x" }], chat: { id: 1 }, message_id: 2 };
    assert.equal(mediaKind(photo), "photo");
    const onlyPhotos = parseConfig({
        filters: { whitelist: [{ type: "media", kinds: ["photo"] }] },
    });
    assert.equal(passes(onlyPhotos, photo), true);
    assert.equal(
        passes(onlyPhotos, { text: "hi", chat: { id: 1 }, message_id: 3 }),
        false,
    );
});

test("sender usernames are normalised", () => {
    const msg = {
        text: "hi",
        from: { id: 42, username: "Spammer" },
        chat: { id: 1 },
        message_id: 4,
    };
    const byName = parseConfig({
        filters: { blacklist: [{ type: "sender", usernames: ["@SPAMMER"] }] },
    });
    assert.equal(
        passes(byName, msg),
        false,
        "usernames are normalised on both sides",
    );
});

test("explain names the deciding rule", () => {
    const msg = { text: "Buy CHEAP pills", chat: { id: 1 }, message_id: 1 };
    const block = parseConfig({
        filters: { blacklist: [{ type: "keyword", value: "cheap" }] },
    });
    const denied = explain(block, msg);
    assert.equal(denied.pass, false);
    assert.equal(denied.list, "block");
    assert.equal(denied.rule.value, "cheap");
    assert.equal(passes(block, msg), denied.pass);

    const allow = parseConfig({
        filters: { whitelist: [{ type: "keyword", value: "pills" }] },
    });
    const ok = explain(allow, msg);
    assert.deepEqual(
        [ok.pass, ok.list, ok.rule.value],
        [true, "allow", "pills"],
    );

    const missed = explain(
        parseConfig({
            filters: { whitelist: [{ type: "keyword", value: "socks" }] },
        }),
        msg,
    );
    assert.deepEqual(
        [missed.pass, missed.list, missed.rule],
        [false, "allow", undefined],
    );

    const both = parseConfig({
        filters: {
            whitelist: [{ type: "keyword", value: "pills" }],
            blacklist: [{ type: "keyword", value: "buy" }],
        },
    });
    assert.equal(explain(both, msg).list, "block", "a block rule wins");

    assert.deepEqual(explain(defaultConfig(), msg), { pass: true });
});

test("bad config values fall back", () => {
    const c = parseConfig({
        mode: "nonsense",
        caption: { prepend: "" },
        filters: { blacklist: [{ type: "keyword", value: "  " }] },
    });
    assert.equal(c.mode, "copy", "unknown mode falls back");
    assert.equal(c.caption.prepend, undefined, "empty string means absent");
    assert.deepEqual(
        c.filters.blacklist,
        [],
        "blank rules are dropped, not kept as never-matching",
    );
    assert.equal(hasCaptionTransform(c), false);
    assert.deepEqual(
        parseConfig(null),
        defaultConfig(),
        "a corrupt config falls back rather than going dark",
    );
});

test("no pattern can hang a run", () => {
    // The native engine needs seconds to centuries for these when the text
    // lacks the ending, and they still have to match when it is there.
    const text = "a".repeat(4095);
    for (const [pattern, ending] of [
        ["(a+)+!", "!"],
        ["(a|a)+!", "!"],
        ["(\\w|\\d)*!", "!"],
        ["a*a*a*b", "b"],
        ["\\w*\\w*\\w*!", "!"],
        [`${"(a|a)".repeat(40)}b`, "b"],
        ["(?:a{1,20}){1,20}b", "b"],
        // Too big to save, but one saved earlier still has to finish.
        ["(?:a{1,50}){1,50}b", "b"],
    ]) {
        const started = performance.now();
        assert.equal(matches(pattern, text), false, pattern);
        assert.equal(matches(pattern, text + ending), true, pattern);
        matchSpans(pattern, text);
        const took = performance.now() - started;
        assert.ok(took < 4000, `${pattern} took ${took} ms`);
    }
}, 20_000);

test("which patterns can be saved", () => {
    for (const pattern of [
        "\\d+",
        "(abc)+",
        "([*+])+",
        "(\\d{1,3}\\.){3}\\d{1,3}",
        "(?<word>\\w+) (?:x|y)",
        "foo.*bar.*baz",
    ])
        assert.deepEqual(checkPattern(pattern), { ok: true }, pattern);
    for (const [pattern, why] of [
        ["(", /^(?!allowed)/],
        ["a(?=b)", /lookarounds/],
        ["(a)\\1", /references/],
        ["(a?)+", /always match something/],
        ["(?:a{1,60}){1,60}b", /smaller counts/],
        ["x".repeat(513), /too long/],
    ])
        assert.match(checkPattern(pattern).error ?? "allowed", why, pattern);
});

test("a saved lookaround still runs", () => {
    assert.equal(matches("buy(?! now)", "buy later"), true);
    assert.equal(matches("buy(?! now)", "buy now"), false);
});

test("the linear matcher agrees with the native engine", () => {
    // Random patterns and texts, the same ones every time.
    let seed = 7;
    const below = (n) => {
        seed = (seed * 1103515245 + 12345) & 0x7fffffff;
        return (seed >> 8) % n;
    };
    const pick = (from) => from[below(from.length)];
    const ATOMS = ["a", "b", "B", ".", "[ab]", "[^a]", "\\w", "\\s", "\\x61"];
    const EDGES = ["^", "$", "\\b", "\\B"];
    const REPEATS = ["*", "+", "?", "{2}", "{1,2}", "{1,}", "*?", "+?", "??"];
    const pattern = (depth) =>
        Array.from({ length: 1 + below(3) }, () => {
            if (below(6) === 0) return pick(EDGES);
            const other = below(2) ? `|${pattern(0)}` : "";
            const body =
                depth && below(3) === 0
                    ? `(${pattern(depth - 1)}${other})`
                    : pick(ATOMS);
            return body + (below(3) === 0 ? pick(REPEATS) : "");
        }).join("");

    let compared = 0;
    for (let i = 0; i < 5000; i++) {
        const source = pattern(2);
        const flags = pick(["", "i"]);
        let find;
        try {
            find = linear(source, flags, 1000);
        } catch (error) {
            assert.ok(error instanceof Unsupported, `${source}: ${error}`);
            continue;
        }
        const text = Array.from({ length: below(9) }, () => pick("abAB \n"));
        const input = text.join("");
        const native = new RegExp(source, flags).exec(input);
        const found = find(input);
        assert.deepEqual(
            found && [found.start, found.end],
            native
                ? [native.index, native.index + native[0].length]
                : undefined,
            JSON.stringify({ source, flags, input }),
        );
        compared++;
    }
    assert.ok(compared > 3000, `${compared} compared`);
});

test("regex rules honour case sensitivity", () => {
    const msg = { text: "Buy SPAM now", chat: { id: 1 }, message_id: 1 };
    const loose = parseConfig({
        filters: { blacklist: [{ type: "regex", pattern: "spam|scam" }] },
    });
    assert.equal(passes(loose, msg), false);
    const strict = parseConfig({
        filters: {
            blacklist: [
                { type: "regex", pattern: "spam|scam", caseSensitive: true },
            ],
        },
    });
    assert.equal(passes(strict, msg), true);
});

test("only patterns the native engine is quick at are free", () => {
    for (const free of ["\\d+", "spam|scam", "\\b(?:buy|sell)\\b", "[*+]\\?x"])
        assert.equal(complexity(free), 0, free);
    for (const counted of ["a*b", "a+$", "(a)(b)", "(a+)", "a{9}", "(a|b)+"])
        assert.ok(complexity(counted) > 0, counted);
    assert.equal(complexity("("), 0, "refused for what it is instead");
});

// `n` rules, each with a pattern of its own.
const list = (n, pattern) =>
    Array.from({ length: n }, (_, i) => ({
        type: "regex",
        isRegex: true,
        pattern: pattern(i),
        replacement: "",
    }));

const config = (blacklist, whitelist = [], replace = []) =>
    parseConfig({
        filters: { blacklist, whitelist },
        caption: { replace },
    });

test("a route's patterns share one limit", () => {
    const heavy = (i) => `(?:a{1,20}){1,20}b${i}`; // 802 each

    assert.equal(configIssue(config(list(6, heavy))), null);
    assert.match(configIssue(config(list(7, heavy))), /too complex together/);
    const split = config(list(3, heavy), list(2, heavy), list(2, heavy));
    assert.match(configIssue(split), /too complex together/, "over all lists");

    for (const usual of [
        "https?://\\S+/",
        "\\b(?:buy|sell)\\b",
        "\\d+ (off|%) ",
    ]) {
        const each = (i) => usual + i;
        assert.equal(
            configIssue(config(list(100, each), list(100, each))),
            null,
            usual,
        );
    }
});

test("the heaviest route allowed stays within a run", () => {
    const text = "a".repeat(4096);
    for (const [what, blacklist, replace] of [
        ["big", list(6, (i) => `(?:a{1,20}){1,20}b${i}`), []],
        ["small", list(100, (i) => `a*b${i}`), []],
        ["replacing", [], list(100, (i) => `(a|b|c|d)*x${i}|a`)],
        ["replacing, plainly", [], list(100, (i) => `x${i}|a+`)],
    ]) {
        const route = config(blacklist, [], replace);
        assert.equal(configIssue(route), null, what);
        const started = performance.now();
        assert.equal(passes(route, { text }), true);
        // Some cannot finish in the steps a post gets; then it must say so.
        try {
            applyCaption(route.caption, { text, entities: [] });
        } catch (error) {
            assert.ok(error instanceof TooSlow, error);
        }
        const took = performance.now() - started;
        assert.ok(took < 2000, `${what} took ${took} ms`);
    }
});

test("replacements that run out of steps are not half applied", () => {
    // Each `a` is a match, and each search reads on to the end for an `x`.
    const replace = [
        ...list(3, (i) => `(a|b|c|d)*x${i}|a`),
        { isRegex: true, pattern: "sec+ret\\d+", replacement: "X" },
    ];
    const route = config([], [], replace);
    assert.equal(configIssue(route), null);
    const text = `${"a".repeat(4000)} secret42`;
    assert.throws(
        () => applyCaption(route.caption, { text, entities: [] }),
        TooSlow,
    );
});

test("an album's shared caption is matched once", () => {
    const route = config(list(1, () => "(?:[a-z ]{1,60}){75}zzz"));
    assert.equal(configIssue(route), null);
    const time = (times) => {
        const started = performance.now();
        const text = `${times} `.padEnd(1024, "ab ");
        for (let i = 0; i < times; i++)
            assert.equal(passes(route, { text }), true);
        return performance.now() - started;
    };
    time(1);
    const [once, album] = [time(2), time(10)];
    assert.ok(album < once * 3, `${album} ms against ${once} ms`);
    assert.equal(passes(route, { text: `${"ab ".repeat(40)}zzz` }), false);
});

test("too many rules is refused", () => {
    const many = (n) => ({
        type: "keyword",
        value: "x",
        caseSensitive: false,
        target: "text",
        n,
    });
    const over = parseConfig({
        filters: {
            blacklist: Array.from({ length: MAX_RULES + 1 }, (_, i) => many(i)),
        },
    });
    assert.ok(configIssue(over), "too many filter rules is refused");
    assert.equal(configIssue(defaultConfig()), null);
});

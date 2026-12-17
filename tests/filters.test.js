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
import { checkPattern } from "../tgcloud/lib/forwarding/regex.js";

test("keyword allow and block lists", () => {
    const msg = { text: "Buy CHEAP pills", chat: { id: 1 }, message_id: 1 };
    const block = parseConfig({
        filters: { blacklist: [{ type: "keyword", value: "cheap" }] },
    });
    assert.equal(passes(block, msg), false, "case-insensitive by default");

    const allow = parseConfig({
        filters: { whitelist: [{ type: "keyword", value: "pills" }] },
    });
    assert.equal(passes(allow, msg), true);

    const both = parseConfig({
        filters: {
            whitelist: [{ type: "keyword", value: "pills" }],
            blacklist: [{ type: "keyword", value: "buy" }],
        },
    });
    assert.equal(passes(both, msg), false);

    assert.equal(
        passes(defaultConfig(), msg),
        true,
        "empty config forwards everything",
    );
});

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

test("the pattern guard refuses patterns that can hang", () => {
    assert.equal(checkPattern("\\d+").ok, true);
    assert.equal(
        checkPattern("(a+)+$").ok,
        false,
        "nested quantifier is refused",
    );
    assert.equal(checkPattern("(a|a)+$").ok, false, "alternation repeats too");
    assert.equal(checkPattern("(a|ab)+c").ok, false);
    assert.equal(
        checkPattern("(\\w|\\d)*!").ok,
        false,
        "escapes are not literals",
    );
    assert.equal(
        checkPattern("(a{1,2})+").ok,
        false,
        "a bounded inner repeat too",
    );
    assert.equal(checkPattern("((a+))+").ok, false, "through a nested group");
    assert.equal(checkPattern("(a?)+").ok, false);
    assert.equal(checkPattern("(").ok, false, "unparseable is refused");

    assert.equal(
        checkPattern("(abc)+").ok,
        true,
        "an unambiguous group is fine",
    );
    assert.equal(
        checkPattern("([*+])+").ok,
        true,
        "specials in a class are not",
    );
    assert.equal(
        checkPattern("(\\d{1,3}\\.){3}").ok,
        true,
        "a bounded outer repeat cannot blow up",
    );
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

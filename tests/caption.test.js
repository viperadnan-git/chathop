// Caption changes and the entity offsets they must keep in step.

import { test } from "bun:test";
import assert from "node:assert/strict";
import { defaultConfig } from "../tgcloud/lib/config.js";
import { applyCaption, clamp } from "../tgcloud/lib/forwarding/transforms.js";

const caption = (over = {}) => ({ ...defaultConfig().caption, ...over });

test("a replacement shifts later entities", () => {
    const out = applyCaption(
        caption({
            replace: [
                {
                    pattern: "hello",
                    replacement: "hi",
                    isRegex: false,
                    caseSensitive: true,
                },
            ],
        }),
        {
            text: "hello world",
            entities: [{ type: "bold", offset: 6, length: 5 }],
        },
    );
    assert.equal(out.text, "hi world");
    assert.deepEqual(out.entities, [{ type: "bold", offset: 3, length: 5 }]);
});

test("a removed span takes its entity with it", () => {
    const out = applyCaption(
        caption({
            replace: [
                {
                    pattern: "spam",
                    replacement: "",
                    isRegex: false,
                    caseSensitive: true,
                },
            ],
        }),
        {
            text: "a spam b",
            entities: [{ type: "bold", offset: 2, length: 4 }],
        },
    );
    assert.equal(out.text, "a  b");
    assert.deepEqual(out.entities, []);
});

test("prepending shifts entities", () => {
    const out = applyCaption(caption({ prepend: "via me" }), {
        text: "hi",
        entities: [{ type: "bold", offset: 0, length: 2 }],
    });
    assert.equal(out.text, "via me\nhi");
    assert.deepEqual(out.entities, [{ type: "bold", offset: 7, length: 2 }]);
});

test("removing links drops their entities", () => {
    const out = applyCaption(caption({ removeLinks: true }), {
        text: "see http://x.test now",
        entities: [{ type: "url", offset: 4, length: 13 }],
    });
    assert.equal(out.text, "see  now");
    assert.deepEqual(out.entities, []);
});

test("clamp trims an entity at the cut", () => {
    const out = clamp(
        { text: "abcdef", entities: [{ type: "bold", offset: 4, length: 2 }] },
        5,
    );
    assert.equal(out.text, "abcde");
    assert.deepEqual(out.entities, [{ type: "bold", offset: 4, length: 1 }]);
});

test("clamp never splits a surrogate pair", () => {
    // The cut must not land between the halves of a surrogate pair: Telegram
    // refuses the whole send over one orphaned half.
    const out = clamp(
        {
            text: `${"a".repeat(1023)}\u{1F600}tail`,
            entities: [{ type: "bold", offset: 1020, length: 5 }],
        },
        1024,
    );
    assert.equal(out.text.length, 1023);
    assert.ok(
        !/[\uD800-\uDBFF]$/.test(out.text),
        "no lone high surrogate at the end",
    );
    assert.deepEqual(out.entities, [{ type: "bold", offset: 1020, length: 3 }]);
});

test("a case-insensitive replace keeps offsets", () => {
    const out = applyCaption(
        caption({
            replace: [
                {
                    pattern: "AD",
                    replacement: "",
                    isRegex: false,
                    caseSensitive: false,
                },
            ],
        }),
        {
            text: "buy ad now",
            entities: [{ type: "bold", offset: 7, length: 3 }],
        },
    );
    assert.equal(out.text, "buy  now");
    assert.deepEqual(out.entities, [{ type: "bold", offset: 5, length: 3 }]);
});

test("case folding that changes length does not shift a match", () => {
    // Case folding can change length, and an index into a folded copy is not
    // an index into the text the entities are measured against.
    const out = applyCaption(
        caption({
            replace: [
                {
                    pattern: "AD",
                    replacement: "X",
                    isRegex: false,
                    caseSensitive: false,
                },
            ],
        }),
        {
            text: "\u0130 buy ad now",
            entities: [{ type: "bold", offset: 9, length: 3 }],
        },
    );
    assert.equal(
        out.text,
        "\u0130 buy X now",
        "a wider-folding character earlier in the text must not shift the match",
    );
    assert.deepEqual(out.entities, [{ type: "bold", offset: 8, length: 3 }]);
});

test("a literal stays literal, a pattern stays a pattern", () => {
    const replace = (over) =>
        caption({ replace: [{ pattern: "a.b", replacement: "X", ...over }] });
    const run = (over, text) =>
        applyCaption(replace(over), { text, entities: [] }).text;

    assert.equal(run({ caseSensitive: false }, "A.B a.b"), "X X");
    assert.equal(run({ caseSensitive: true }, "A.B a.b"), "A.B X");
    assert.equal(
        run({}, "axb a.b"),
        "axb X",
        "a literal's regex specials are escaped, not honoured",
    );
    assert.equal(
        run({ isRegex: true }, "axb a.b"),
        "X X",
        "a pattern rule still means the pattern",
    );
});

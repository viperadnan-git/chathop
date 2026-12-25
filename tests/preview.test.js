// The editor's preview must show what the forwarder really sends.

import { test } from "bun:test";
import assert from "node:assert/strict";
import { addRoute } from "./helpers/data.js";
import { runJobs } from "./helpers/jobs.js";
import { calls, respond, setup } from "./helpers/sdk.js";

const { parseConfig } = await import("../tgcloud/lib/shared/config.js");
const { fanOut } = await import("../tgcloud/lib/forwarding/forward.js");
const { asMessage, linkParts, preview } = await import(
    "../src/lib/screens/editor/preview.ts"
);

setup();

const caption = (over) => ({ caption: over });
const never = (rule) => ({ filters: { blacklist: [rule] } });

// [what, config, draft, what arrives]: a draft is a text saying "hello" unless
// it says more, and nothing arrives when there is no text for it.
const CASES = [
    ["no rules", {}, {}, "hello"],
    ["blocked", never({ type: "keyword", value: "hell" }), {}],
    [
        "added lines",
        caption({ prepend: "via", append: "end" }),
        {},
        "via\nhello\nend",
    ],
    [
        "links and mentions",
        caption({ removeLinks: true, removeMentions: true }),
        { body: "see https://x.test/a or ask @someone now" },
        "see  or ask  now",
    ],
    [
        "replaced text",
        caption({ replace: [{ pattern: "hello", replacement: "hi" }] }),
        {},
        "hi",
    ],
    [
        "emptied text",
        caption({ replace: [{ pattern: "hello", replacement: "" }] }),
        {},
    ],
    ["remove caption, text", caption({ strip: true }), {}, "hello"],
    ["remove caption, photo", caption({ strip: true }), { kind: "photo" }, ""],
    [
        "forward mode",
        { mode: "forward", ...caption({ prepend: "via", strip: true }) },
        {},
        "hello",
    ],
    [
        "too long a text",
        caption({ prepend: "via" }),
        { body: "x".repeat(4096) },
        `via\n${"x".repeat(4092)}`,
    ],
    [
        "too long a caption",
        caption({ prepend: "via" }),
        { body: "x".repeat(1024), kind: "photo" },
        `via\n${"x".repeat(1020)}`,
    ],
];

for (const [what, raw, over, arrives] of CASES)
    test(`preview matches the forwarder: ${what}`, async () => {
        const draft = { body: "hello", kind: "text", ...over };
        for (const method of ["sendMessage", "copyMessage", "forwardMessage"])
            respond(method, {});
        addRoute("r", 1, 1, 2, { config: raw });
        await fanOut({ ...asMessage(draft), date: 1 });
        await runJobs();

        const shown = preview(parseConfig(raw), draft);
        const goesOut = shown.verdict.pass && !shown.dropped;
        assert.equal(goesOut, arrives !== undefined);
        assert.equal(calls.length, goesOut ? 1 : 0);
        if (!goesOut) return;
        assert.equal(shown.text, arrives);

        const [{ method, params }] = calls;
        assert.equal(method === "forwardMessage", shown.forwarded);
        // Neither field: Telegram sends the original as it is.
        assert.equal(params.text ?? params.caption ?? draft.body, shown.text);
        const entities = params.entities ?? params.caption_entities;
        if (entities) assert.deepEqual(entities, shown.entities);
    });

test("a draft's file name, kind and sender reach the rules", () => {
    const blocks = (rule, over) =>
        !preview(parseConfig(never(rule)), {
            body: "hello",
            kind: "document",
            ...over,
        }).verdict.pass;
    const mkv = { type: "keyword", value: ".mkv", target: "filename" };
    assert.equal(blocks(mkv, { fileName: "show.mkv" }), true);
    assert.equal(blocks(mkv, { fileName: "show.avi" }), false);
    const photos = { type: "media", kinds: ["photo"] };
    assert.equal(blocks(photos, { kind: "photo" }), true);
    assert.equal(blocks(photos, {}), false);
    const people = { type: "sender", usernames: ["spammer"], ids: [42] };
    assert.equal(blocks(people, { sender: "@SpamMer" }), true);
    assert.equal(blocks(people, { sender: "42" }), true);
    assert.equal(blocks(people, { sender: "43" }), false);
});

test("links are found in what is sent, and one in another counts once", () => {
    const links = (text) => {
        const parts = linkParts(text);
        assert.equal(parts.map((p) => p.text).join(""), text);
        return parts.filter((p) => p.link).map((p) => p.text);
    };
    assert.deepEqual(links("no links"), []);
    assert.deepEqual(links("see https://x.test/a\nvia @someone"), [
        "https://x.test/a",
        "@someone",
    ]);
    assert.equal(links("@example.com/x").length, 1);
});

test("an empty draft is not one the rules emptied", () => {
    const config = parseConfig(caption({ removeLinks: true }));
    const draft = (body) => preview(config, { body, kind: "text" }).dropped;
    assert.equal(draft(""), false);
    assert.equal(draft("https://x.test/a"), true);
});

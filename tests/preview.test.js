// The editor's preview of what a route would send.

import { test } from "bun:test";
import assert from "node:assert/strict";
import { parseConfig } from "../tgcloud/lib/config.js";

test("preview matches the forwarder", async () => {
    const { preview } = await import("../src/lib/preview.ts");
    const cfg = (over) => parseConfig(over);
    const draft = (over = {}) => ({ body: "hello", kind: "text", ...over });

    const plain = preview(cfg({}), draft());
    assert.deepEqual(
        [plain.verdict.pass, plain.text, plain.dropped],
        [true, "hello", false],
    );

    const blocked = preview(
        cfg({ filters: { blacklist: [{ type: "keyword", value: "spam" }] } }),
        draft({ body: "buy SPAM now" }),
    );
    assert.equal(blocked.verdict.pass, false);
    assert.equal(blocked.verdict.list, "block");
    assert.equal(blocked.verdict.rule.value, "spam");

    const byName = cfg({
        filters: {
            whitelist: [{ type: "keyword", value: ".mkv", target: "filename" }],
        },
    });
    assert.equal(
        preview(byName, draft({ kind: "document", fileName: "show.mkv" }))
            .verdict.pass,
        true,
    );
    assert.equal(
        preview(byName, draft({ kind: "document", fileName: "show.avi" }))
            .verdict.pass,
        false,
    );
    assert.equal(preview(byName, draft({ kind: "photo" })).verdict.pass, false);

    const onlyPhotos = cfg({
        filters: { whitelist: [{ type: "media", kinds: ["photo"] }] },
    });
    assert.equal(
        preview(onlyPhotos, draft({ kind: "photo" })).verdict.pass,
        true,
    );
    assert.equal(preview(onlyPhotos, draft()).verdict.pass, false);

    const bySender = cfg({
        filters: { blacklist: [{ type: "sender", usernames: ["spammer"] }] },
    });
    assert.equal(
        preview(bySender, draft({ sender: "@SpamMer" })).verdict.pass,
        false,
    );
    assert.equal(
        preview(bySender, draft({ sender: "@someone" })).verdict.pass,
        true,
    );
    const byId = cfg({
        filters: { blacklist: [{ type: "sender", ids: [42] }] },
    });
    assert.equal(preview(byId, draft({ sender: "42" })).verdict.pass, false);
    assert.equal(preview(byId, draft({ sender: "43" })).verdict.pass, true);

    assert.equal(
        preview(cfg({ caption: { prepend: "via", append: "end" } }), draft())
            .text,
        "via\nhello\nend",
    );
    assert.equal(
        preview(
            cfg({
                caption: {
                    replace: [{ pattern: "hello", replacement: "hi" }],
                },
            }),
            draft(),
        ).text,
        "hi",
    );

    assert.equal(
        preview(
            cfg({ caption: { removeLinks: true } }),
            draft({
                body: "see https://x.test/a now",
            }),
        ).text,
        "see  now",
    );
    assert.equal(
        preview(
            cfg({ caption: { removeMentions: true } }),
            draft({
                body: "ping @someone please",
            }),
        ).text,
        "ping  please",
    );

    const stripped = preview(cfg({ caption: { strip: true } }), draft());
    assert.equal(stripped.text, "");
    assert.equal(stripped.dropped, true);
    assert.equal(
        preview(cfg({ caption: { strip: true } }), draft({ kind: "photo" }))
            .dropped,
        false,
    );

    const fwd = preview(
        cfg({ mode: "forward", caption: { prepend: "via", strip: true } }),
        draft(),
    );
    assert.deepEqual(
        [fwd.forwarded, fwd.text, fwd.dropped],
        [true, "hello", false],
    );

    const long = "x".repeat(5000);
    assert.equal(preview(cfg({}), draft({ body: long })).text.length, 4096);
    assert.equal(
        preview(cfg({}), draft({ body: long, kind: "photo" })).text.length,
        1024,
    );

    const both = cfg({
        filters: {
            whitelist: [{ type: "keyword", value: "hello" }],
            blacklist: [{ type: "keyword", value: "hello" }],
        },
    });
    assert.equal(preview(both, draft()).verdict.list, "block");
});

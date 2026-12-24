// Every screen address must survive href() then parse().

import { test } from "bun:test";
import assert from "node:assert/strict";

test("href and parse round-trip", async () => {
    // href() and parse() are each other's inverse. They drifted apart once —
    // href kept writing the old /app prefix that parse no longer stripped, so
    // every back navigation landed on the settings screen.
    globalThis.location = { pathname: "/", search: "", hash: "" };
    globalThis.history = {
        state: null,
        replaceState() {},
        pushState() {},
        back() {},
    };
    globalThis.addEventListener = () => {};

    const { parse, href } = await import("../src/lib/router.ts");

    for (const loc of [
        { name: "settings" },
        { name: "help" },
        { name: "pick" },
        { name: "pick", from: -1001234567890 },
        { name: "swap", id: "r1", end: "source" },
        { name: "swap", id: "r1", end: "destination" },
        { name: "route", id: "mgq1x8k2abc", pane: null },
        { name: "route", id: "mgq1x8k2abc", pane: "delivery" },
        { name: "route", id: "mgq1x8k2abc", pane: "filters" },
        { name: "route", id: "mgq1x8k2abc", pane: "caption" },
        { name: "route", id: "mgq1x8k2abc", pane: "allow" },
        { name: "route", id: "mgq1x8k2abc", pane: "replace" },
        { name: "route", id: "mgq1x8k2abc", pane: "reasons" },
        { name: "stats" },
    ]) {
        assert.deepEqual(parse(href(loc)), loc, `round trip: ${href(loc)}`);
    }

    globalThis.location = {
        pathname: "/",
        search: "?x=1",
        hash: "#tgWebAppData=y",
    };
    assert.equal(href({ name: "help" }), "/help?x=1#tgWebAppData=y");
    assert.deepEqual(
        parse("/"),
        { name: "settings" },
        "the launch URL opens the list",
    );

    delete globalThis.location;
    delete globalThis.history;
    delete globalThis.addEventListener;
});

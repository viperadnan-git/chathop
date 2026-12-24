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
        { name: "route", id: "mgq1x8k2abc", pane: "activity" },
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

test("a link to a sheet opens what it is opened from under it", async () => {
    // A history that starts on `path` with no state, as a link does.
    const open = (path) => {
        const entries = [{ state: null, path }];
        let at = 0;
        let popped;
        globalThis.location = { pathname: path, search: "", hash: "" };
        const show = (state, path) => {
            entries.length = at;
            entries.push({ state, path });
            globalThis.location.pathname = path;
        };
        globalThis.history = {
            replaceState: (state, _, path) => show(state, path),
            pushState(state, _, path) {
                at++;
                show(state, path);
            },
            go(steps) {
                at += steps;
                globalThis.location.pathname = entries[at].path;
                popped({ state: entries[at].state });
            },
        };
        globalThis.addEventListener = (_, listener) => {
            popped = listener;
        };
        return () => popped({ state: null });
    };

    const router = await import("../src/lib/router.ts");
    const { parse, href } = router;

    for (const [path, ...under] of [
        ["/route/1/allow", "/route/1/filters", "/route/1", "/settings"],
        ["/route/1/replace", "/route/1/caption", "/route/1", "/settings"],
        ["/route/1/filters", "/route/1", "/settings"],
        ["/route/1/test", "/route/1", "/settings"],
        ["/route/1", "/settings"],
        ["/bot", "/settings"],
        ["/help"],
    ]) {
        const arrive = open(path);
        router.onLocation(() => {});
        arrive();
        router.start();
        assert.equal(href(parse()), path);
        for (const [i, below] of under.entries()) {
            router.back();
            assert.equal(globalThis.location.pathname, below, path);
            assert.equal(router.currentStack().length, under.length - i);
        }
    }

    delete globalThis.location;
    delete globalThis.history;
    delete globalThis.addEventListener;
});

test("a stack saved by an older build loses the panes that are gone", async () => {
    let popped;
    globalThis.location = { pathname: "/", search: "", hash: "" };
    globalThis.history = { state: null };
    globalThis.addEventListener = (_, listener) => {
        popped = listener;
    };

    const router = await import("../src/lib/router.ts");
    router.onLocation(() => {});
    const route = { name: "route", id: "1", pane: "activity" };
    popped({
        state: {
            stack: [{ name: "settings" }, route, { ...route, pane: "reasons" }],
        },
    });
    assert.deepEqual(router.currentStack(), [
        { name: "settings" },
        route,
        { ...route, pane: null },
    ]);

    delete globalThis.location;
    delete globalThis.history;
    delete globalThis.addEventListener;
});

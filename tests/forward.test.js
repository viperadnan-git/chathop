// What a post turns into at each destination.

import { afterEach, beforeEach, setSystemTime, test } from "bun:test";
import assert from "node:assert/strict";
import { addRoute, message, statusOf } from "./helpers/data.js";
import { isDue, jobs, runJobs } from "./helpers/jobs.js";
import {
    calls,
    enqueued,
    refuse,
    respond,
    run,
    sent,
    setup,
    sqlite,
} from "./helpers/sdk.js";

const { fanOut } = await import("../tgcloud/lib/forwarding/forward.js");
const { default: forwardAlbum } = await import(
    "../tgcloud/tasks/forwardAlbum.js"
);
const { default: onMessage } = await import("../tgcloud/handlers/message.js");
const store = await import("../tgcloud/lib/store.js");
const { configIssue, parseConfig } = await import("../tgcloud/lib/config.js");

setup();

const SENDS = [
    "sendMessage",
    "copyMessage",
    "forwardMessage",
    "copyMessages",
    "forwardMessages",
    "sendMediaGroup",
];
beforeEach(() => {
    for (const method of SENDS) respond(method, {});
});
afterEach(() => setSystemTime());

/** A post arrives, and the worker sends what it can. */
const post = async (msg) => {
    await run(() => fanOut(msg));
    await runJobs();
};
const forwarded = (id) =>
    sqlite.query("SELECT forwarded AS n FROM routes WHERE id = ?").get(id).n;
const via = { caption: { prepend: "via" } };

test("each destination gets its own version", async () => {
    addRoute("copy", 1, -1, -2, {
        config: { silent: true, protectContent: true },
    });
    addRoute("forward", 1, -1, -3, { config: { mode: "forward" } });
    addRoute("changed", 1, -1, -4, { config: via });
    addRoute("blocked", 1, -1, -5, {
        config: {
            filters: { blacklist: [{ type: "keyword", value: "hello" }] },
        },
    });
    addRoute("paused", 1, -1, -6, { status: "paused" });
    addRoute("elsewhere", 1, -7, -8);
    const msg = message(-1);
    await post(msg);

    assert.equal(calls.length, 3);
    const [copy] = sent("copyMessage");
    assert.deepEqual(
        [copy.chat_id, copy.from_chat_id, copy.message_id],
        [-2, -1, msg.message_id],
    );
    assert.deepEqual(
        [copy.disable_notification, copy.protect_content],
        [true, true],
    );
    assert.equal(sent("forwardMessage")[0].chat_id, -3);
    assert.equal(sent("sendMessage")[0].text, "via\nhello");
    assert.deepEqual(
        ["copy", "forward", "changed", "blocked"].map(forwarded),
        [1, 1, 1, 0],
    );
});

test("buttons are kept unless the route removes them", async () => {
    const reply_markup = { inline_keyboard: [[{ text: "Go", url: "x" }]] };
    addRoute("keeps", 1, -1, -2);
    addRoute("removes", 1, -1, -3, { config: { removeButtons: true } });
    await post(message(-1, { text: "hello", reply_markup }));
    const to = (id) => sent("copyMessage").find((c) => c.chat_id === id);
    assert.deepEqual(to(-2).reply_markup, reply_markup);
    assert.equal(to(-3).reply_markup, undefined);
});

test("only media that takes a caption is sent one", async () => {
    addRoute("r", 1, -1, -2, { config: via });
    await post(message(-1, { sticker: {} }));
    await post(message(-1, { photo: [{ file_id: "p" }] }));
    const [sticker, photo] = sent("copyMessage");
    assert.ok(!("caption" in sticker));
    assert.equal(photo.caption, "via");
});

test("service messages and linked-channel echoes go nowhere", async () => {
    addRoute("r", 1, -1, -2);
    await post(message(-1, { pinned_message: {} }));
    await post(message(-1, { text: "x", is_automatic_forward: true }));
    assert.equal(calls.length, 0);
});

test("in private mode only the admin's forwards run", async () => {
    addRoute("admin", 1, -1, -2);
    addRoute("other", 2, -1, -3);
    await store.setAdmin(1);
    await store.setPrivate(true);
    await post(message(-1));
    assert.deepEqual(
        sent("copyMessage").map((c) => c.chat_id),
        [-2],
    );
    await store.setPrivate(false);
    await post(message(-1));
    assert.equal(calls.length, 3, "the other one was only quiet");
});

test("one failing destination does not hold up the rest", async () => {
    for (let i = 0; i < 12; i++) addRoute(`r${i}`, 1, -1, -10 - i);
    respond("copyMessage", ({ chat_id }) => {
        if (chat_id === -10)
            throw refuse(429, "Too Many Requests", { retry_after: 5 });
    });
    await post(message(-1));
    await runJobs(); // the two past a batch
    assert.equal(sent("copyMessage").length, 12);
    assert.equal(statusOf("r0"), "active");
    assert.equal(forwarded("r0"), 0);
    assert.equal(forwarded("r11"), 1);

    respond("copyMessage", {});
    isDue();
    await runJobs();
    assert.equal(forwarded("r0"), 1, "sent once Telegram allows it");
    assert.equal(jobs().length, 0);
});

test("a destination that became a supergroup is followed", async () => {
    addRoute("r", 1, -1, -2);
    respond("getChat", ({ chat_id }) => ({
        id: chat_id === -2 ? -1002 : chat_id,
    }));
    respond("copyMessage", ({ chat_id }) => {
        if (chat_id === -2)
            throw refuse(400, "Bad Request: group chat was upgraded", {
                migrate_to_chat_id: -1002,
            });
    });
    await post(message(-1));
    await runJobs();
    assert.deepEqual(
        sent("copyMessage").map((c) => c.chat_id),
        [-2, -1002],
    );
    assert.equal(forwarded("r"), 1);
    assert.equal((await store.listRoutes(1))[0].destChatId, -1002);
});

test("a source that became a supergroup keeps its forwards", async () => {
    addRoute("r", 1, -1, -2);
    await onMessage(message(-1, { migrate_to_chat_id: -1001 }));
    await onMessage(message(-1001));
    await runJobs();
    assert.equal(sent("copyMessage")[0].from_chat_id, -1001);
});

/** Puts a send in progress into -2, so what follows waits behind it. */
const busy = () =>
    sqlite.run(
        `INSERT INTO jobs (kind, lane, input, started, tries, due_at)
         VALUES ('forward', '-2', '{"route":"gone","source":-1,"method":"copyMessage","params":{}}', 1, 1, unixepoch() + 10)`,
    );
const goOn = async () => {
    for (let i = 0; i < 9 && jobs().length; i++) {
        isDue();
        await runJobs();
    }
};

test("a forward that waited goes only where its route still sends", async () => {
    const ids = ["stays", "paused", "removed", "swapped", "shut out"];
    for (const [i, id] of ids.entries())
        addRoute(id, id === "shut out" ? 2 : 1, -10 - i, -2);
    busy();
    for (const i of ids.keys()) await post(message(-10 - i));
    assert.equal(calls.length, 0);
    await store.updateRoute("paused", { status: "paused" });
    await store.updateRoute("swapped", { destChatId: -3 });
    sqlite.run("DELETE FROM routes WHERE id = 'removed'");
    await store.setAdmin(1);
    await store.setPrivate(true);
    await goOn();
    assert.deepEqual(
        sent("copyMessage").map((c) => c.from_chat_id),
        [-10],
    );
});

test("a chat that breaks empties its line", async () => {
    addRoute("r", 1, -1, -2);
    busy();
    for (let i = 0; i < 8; i++) await post(message(-1));
    respond("getMe", { id: 9, username: "bot" });
    respond(
        "copyMessage",
        refuse(403, "Forbidden: bot was kicked from the channel chat"),
    );
    isDue();
    await runJobs();
    assert.equal(statusOf("r"), "removed");
    assert.equal(sent("copyMessage").length, 1, "one refusal is enough");
    assert.equal(jobs().filter((j) => j.lane).length, 0);
});

test("a line follows a chat that became a supergroup", async () => {
    addRoute("r", 1, -1, -2);
    busy();
    await post(message(-1));
    await store.migrateChat(-2, -1002);
    await goOn();
    assert.deepEqual(
        sent("copyMessage").map((c) => c.chat_id),
        [-1002],
    );
});

test("a send cut off with its run is counted, not repeated", async () => {
    addRoute("r", 1, -1, -2);
    respond("copyMessage", () => new Promise(() => {}));
    post(message(-1));
    await Bun.sleep(5);
    assert.equal(sent("copyMessage").length, 1);
    respond("copyMessage", {});
    isDue();
    await runJobs();
    assert.equal(sent("copyMessage").length, 1);
    assert.equal(forwarded("r"), 1);
});

test("a send that could not be counted is not repeated", async () => {
    addRoute("r", 1, -1, -2);
    respond("copyMessage", () => {
        sqlite.run("ALTER TABLE routes RENAME TO away");
        return {};
    });
    await post(message(-1));
    sqlite.run("ALTER TABLE away RENAME TO routes");
    assert.equal(jobs().length, 0);
});

test("a message that cannot be sent does not hold up the next", async () => {
    addRoute("r", 1, -1, -2);
    respond("copyMessage", refuse(400, "Bad Request: MESSAGE_ID_INVALID"));
    await post(message(-1));
    assert.equal(jobs().length, 0);
    respond("copyMessage", {});
    await post(message(-1));
    assert.equal(forwarded("r"), 1);
    assert.equal(statusOf("r"), "active");
});

test("patterns that take too long cost only their own routes the post", async () => {
    const heavy = (i) => ({
        type: "regex",
        pattern: `(?:[a-z ]{1,60}){8}zz${i}`,
        target: "text",
    });
    for (let i = 0; i < 40; i++)
        addRoute(`heavy${i}`, 5, -1, -100 - i, {
            config: {
                filters: { blacklist: [0, 1, 2].map((n) => heavy(i * 3 + n)) },
            },
        });
    addRoute("light", 6, -1, -2);
    assert.equal(
        configIssue(
            parseConfig({ filters: { blacklist: [0, 1, 2].map(heavy) } }),
        ),
        null,
    );
    const started = performance.now();
    await run(() => fanOut(message(-1, { text: "ab ".repeat(1365) })));
    const took = performance.now() - started;
    assert.ok(took < 2000, `judging took ${took} ms`);
    const lanes = jobs().map((j) => j.lane);
    assert.ok(lanes.includes("-2"), "the light route is judged first");
    assert.ok(lanes.length < 41, "the budget ran out on the heavy ones");
});

// --- albums ------------------------------------------------------------------

const part = (over = {}) =>
    message(-1, {
        media_group_id: "g",
        photo: [{ file_id: "small" }, { file_id: "big" }],
        ...over,
    });

const flushes = () => enqueued.filter((t) => t.name === "forwardAlbum").length;

/** Runs the album tasks that are waiting, `seconds` from now. */
async function later(seconds) {
    setSystemTime(new Date(Date.now() + seconds * 1000));
    for (const { name, input } of enqueued.splice(0))
        if (name === "forwardAlbum") await run(() => forwardAlbum(input));
    await runJobs();
}

test("an album goes out once, as one group, in order", async () => {
    addRoute("copy", 1, -1, -2);
    addRoute("forward", 1, -1, -3, { config: { mode: "forward" } });
    addRoute("changed", 1, -1, -4, { config: via });
    const parts = [part(), part({ caption: "trip" }), part()];
    for (const i of [1, 0, 2]) await post(parts[i]);
    assert.equal(flushes(), 1, "one flush for the group");
    assert.equal(calls.length, 0);

    await later(3);
    const ids = parts.map((p) => p.message_id);
    assert.deepEqual(sent("copyMessages")[0].message_ids, ids);
    assert.deepEqual(sent("forwardMessages")[0].message_ids, ids);
    const [{ media }] = sent("sendMediaGroup");
    assert.deepEqual(
        media.map((m) => [m.media, m.caption]),
        [
            ["big", undefined],
            ["big", "via\ntrip"],
            ["big", undefined],
        ],
    );
    assert.equal(forwarded("copy"), 3);
    await later(3);
    assert.equal(calls.length, 3);
});

test("an album still arriving is waited for", async () => {
    addRoute("r", 1, -1, -2);
    await post(part());
    setSystemTime(new Date(Date.now() + 2500));
    await post(part());
    await later(0.5);
    assert.equal(calls.length, 0);
    assert.equal(flushes(), 1, "it looks again");
    await later(2);
    assert.equal(sent("copyMessages")[0].message_ids.length, 2);
});

test("a part that comes after the album went is not lost", async () => {
    addRoute("r", 1, -1, -2);
    await post(part());
    await post(part());
    await later(3);
    await post(part());
    await later(3);
    assert.equal(sent("copyMessages").length, 1);
    assert.equal(sent("copyMessage").length, 1);
    assert.equal(forwarded("r"), 3);
});

test("a text rule judges an album by its one caption", async () => {
    addRoute("r", 1, -1, -2, {
        config: {
            filters: { blacklist: [{ type: "keyword", value: "advert" }] },
        },
    });
    await post(part({ caption: "advert" }));
    await post(part());
    await later(3);
    assert.equal(calls.length, 0);
});

test("a route can take album parts one by one", async () => {
    addRoute("r", 1, -1, -2, { config: { splitAlbums: true } });
    await post(part());
    await post(part());
    assert.equal(sent("copyMessage").length, 2);
    assert.equal(flushes(), 0);
});

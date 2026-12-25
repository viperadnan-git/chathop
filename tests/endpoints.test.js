import { test } from "bun:test";
import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { addChat, addRoute, message, statusOf } from "./helpers/data.js";
import { runJobs } from "./helpers/jobs.js";
import { calls, refuse, respond, setup, sqlite } from "./helpers/sdk.js";

const folder = new URL("../tgcloud/endpoints/", import.meta.url);
const endpoints = Object.fromEntries(
    await Promise.all(
        readdirSync(folder).map(async (file) => [
            file.replace(".js", ""),
            (await import(new URL(file, folder).href)).default,
        ]),
    ),
);
const store = await import("../tgcloud/lib/store.js");
const { overLimit } = await import("../tgcloud/lib/limit.js");
const { lostOp } = await import("../tgcloud/lib/ops.js");
const { default: onMessage } = await import("../tgcloud/handlers/message.js");

setup();

const ME = 1;
const OTHER = 2;
// The bridge refuses a reply holding an object with a key that reads as an
// array index ("v8::Object key is not a string"), so the tests do too.
function bridged(value) {
    if (value && typeof value === "object") {
        for (const [key, inner] of Object.entries(value)) {
            if (!Array.isArray(value) && /^(0|[1-9]\d*)$/.test(key))
                throw new Error(`the bridge refuses the key ${key}`);
            bridged(inner);
        }
    }
    return value;
}
const call = async (name, input, userId = ME) =>
    bridged(
        await endpoints[name](input, { initData: { user: { id: userId } } }),
    );
const refused = (promise, code) =>
    assert.rejects(promise, (error) => {
        assert.equal(error.parameters?.code, code, error.message);
        return true;
    });
const allRoutes = () => sqlite.query("SELECT * FROM routes").all();
const settle = async (name, input, userId = ME) => {
    const { op } = await call(name, input, userId);
    await runJobs();
    return call("getOp", { id: op }, userId);
};

test("every endpoint refuses a stranger", async () => {
    await store.setAdmin(ME);
    await store.setPrivate(true);
    const input = { role: "source" };
    for (const [name, endpoint] of Object.entries(endpoints)) {
        await refused(endpoint(input, {}), "NO_USER");
        await refused(call(name, input, OTHER), "PRIVATE");
    }
    assert.equal(calls.length, 0);
});

test("only the admin can close the bot", async () => {
    await store.setAdmin(ME);
    await refused(call("setPrivate", { private: true }, OTHER), "NOT_ADMIN");
    assert.equal(await store.isPrivate(), false);
    assert.deepEqual(await call("setPrivate", { private: true }), {
        private: true,
    });
});

test("nobody can touch another user's forward", async () => {
    addRoute("theirs", OTHER, -1, -2);
    const before = allRoutes();
    for (const [name, input] of [
        ["saveRoute", { id: "theirs", status: "paused", version: 0 }],
        ["removeRoute", { id: "theirs" }],
        ["getRoute", { id: "theirs" }],
        [
            "swapChat",
            { routeId: "theirs", end: "source", chatId: -3, version: 0 },
        ],
    ])
        await refused(call(name, input), "NOT_FOUND");
    assert.deepEqual(allRoutes(), before);
    assert.deepEqual((await call("getRoutes", {})).routes, []);
});

test("removing a forward leaves everyone else's", async () => {
    addRoute("mine", ME, -1, -2);
    addRoute("mine too", ME, -1, -3);
    addRoute("theirs", OTHER, -1, -2);
    await call("removeRoute", { id: "mine" });
    assert.deepEqual(
        allRoutes().map((r) => r.id),
        ["mine too", "theirs"],
    );
});

test("a chat id has to be one", async () => {
    addRoute("r", ME, -1, -2);
    for (const bad of [null, undefined, "", 0, "0", false, [], {}, 1.5, "x"]) {
        await refused(
            call("addRoute", { sourceChatId: bad, destChatId: -2 }),
            "BAD_INPUT",
        );
        await refused(
            call("swapChat", { routeId: "r", end: "source", chatId: bad }),
            "BAD_INPUT",
        );
    }
});

test("adding a forward takes the right to both chats", async () => {
    const add = () =>
        settle("addRoute", { sourceChatId: -1, destChatId: "-2" });
    const members = { [-1]: "member", [-2]: "member" };
    respond("getChat", ({ chat_id }) => ({ id: chat_id, type: "supergroup" }));
    respond("getChatMember", ({ chat_id, user_id }) => {
        assert.equal(user_id, ME);
        return { status: members[chat_id] };
    });

    await refused(add(), "FORBIDDEN");
    members[-2] = "administrator";
    members[-1] = "left";
    await refused(add(), "FORBIDDEN");
    assert.equal(allRoutes().length, 0);

    members[-1] = "member";
    const { route } = await add();
    assert.equal(allRoutes().length, 1);
    assert.equal(route.status, "active");
    assert.deepEqual((await call("getRoute", { id: route.id })).route, route);
    assert.match(route.createdAt, /^\d{4}-.*Z$/, "a Date would arrive as {}");
    await refused(add(), "DUPLICATE");
    await refused(
        call("addRoute", { sourceChatId: -1, destChatId: -1 }),
        "SAME_CHAT",
    );
});

test("saving checks the rules and the status", async () => {
    addRoute("r", ME, -1, -2);
    const save = (input) =>
        call("saveRoute", { id: "r", version: 0, ...input });
    const block = (rule) => ({ config: { filters: { blacklist: [rule] } } });

    await refused(save({}), "EMPTY_PATCH");
    await refused(save({ status: "removed" }), "EMPTY_PATCH");
    await refused(save(block({ type: "regex", pattern: "(" })), "BAD_PATTERN");
    await refused(
        save({ config: { caption: { append: "x".repeat(1025) } } }),
        "BAD_PATTERN",
    );
    assert.equal(allRoutes()[0].config, "{}");

    const { route } = await save({
        status: "paused",
        ...block({ type: "keyword", value: "spam" }),
    });
    assert.equal(route.status, "paused");
    assert.equal(route.config.filters.blacklist[0].value, "spam");
});

test("a broken forward cannot be switched on until it is fixed", async () => {
    addChat(-1, { title: "News" });
    addChat(-2, { title: "Team", facts: { canPost: false } });
    addRoute("r", ME, -1, -2, { status: "no_rights" });
    const start = () =>
        call("saveRoute", { id: "r", status: "active", version: 0 });

    await assert.rejects(start(), /can't post in Team/);
    assert.equal(statusOf("r"), "no_rights");
    await store.notePostRights(-2, { ok: true });
    await start();
    assert.equal(statusOf("r"), "active");
});

test("swapping a chat clears a stop but keeps a pause", async () => {
    await store.setAdmin(ME);
    addRoute("stopped", ME, -1, -2, { status: "removed" });
    addRoute("paused", ME, -1, -3, { status: "paused" });
    const swap = (routeId, chatId) =>
        settle("swapChat", {
            routeId,
            end: "destination",
            chatId,
            version: 0,
        });

    await refused(swap("stopped", -3), "DUPLICATE");
    await refused(swap("stopped", -2), "UNCHANGED");
    await swap("stopped", -4);
    await swap("paused", -5);
    assert.equal(statusOf("stopped"), "active");
    assert.equal(statusOf("paused"), "paused");
});

test("photos are only for chats the user has", async () => {
    // A private chat's id is positive: see `bridged`.
    for (const id of [ME, -2, -9]) {
        addChat(id);
        await store.savePhoto(id, `p${id}`, new Uint8Array([1, 2, 3]));
    }
    addRoute("mine", ME, ME, -2);
    addRoute("theirs", OTHER, -9, -2);
    const { photos } = await call("getChatPhotos", {
        chatIds: [ME, -2, -9],
        known: { "-2": "p-2" },
    });
    assert.deepEqual(photos, [
        { chatId: ME, id: "p1", uri: "data:image/jpeg;base64,AQID" },
    ]);
});

test("the buttons that open Telegram's list come from a job", async () => {
    let made = 0;
    respond("savePreparedKeyboardButton", ({ user_id, button }) => {
        assert.equal(user_id, ME);
        return { id: `${button.text}${++made}` };
    });
    const { op } = await call("pickButtons", { role: "source" });
    assert.equal(calls.length, 0, "the endpoint itself asks nothing");
    await runJobs();
    assert.deepEqual((await call("getOp", { id: op })).result, {
        channel: "Channel1",
        group: "Group2",
    });

    respond("savePreparedKeyboardButton", refuse(500, "Internal error"));
    await refused(settle("pickButtons", { role: "fix" }), "FAILED");
});

test("a chat picked in Telegram reaches the app", async () => {
    const pick = (chat_id) =>
        onMessage(
            message(ME, {
                from: { id: ME },
                chat_shared: { request_id: 1, chat_id, title: "News" },
            }),
        );
    respond("getChat", { id: -1, type: "channel", title: "News" });
    await pick(-1);
    const state = await call("pickState", {});
    assert.deepEqual(state.source, { chatId: -1, name: "News" });
    assert.equal(state.dest, null);
    assert.equal((await call("pickState", {}, OTHER)).source, null);

    respond("getChat", refuse(400, "Bad Request: chat not found"));
    respond("sendMessage", {});
    await pick(-7);
    assert.match(
        (await call("pickState", {})).error,
        /can't use News\. Add me/,
    );

    assert.deepEqual(await call("clearPicker", {}), { cleared: true });
    assert.equal((await call("pickState", {})).source, null);
});

test("a save over a newer one is refused", async () => {
    addRoute("r", ME, -1, -2);
    const save = (version, status) =>
        call("saveRoute", { id: "r", version, status });

    await refused(save(undefined, "paused"), "BAD_INPUT");
    const { route } = await save(0, "paused");
    assert.equal(route.version, 1);
    // The other device still holds what it loaded.
    await refused(save(0, "active"), "CONFLICT");
    assert.equal(statusOf("r"), "paused");
    await save(1, "active");
    assert.equal(statusOf("r"), "active");
});

test("a swap made over a newer edit is refused", async () => {
    await store.setAdmin(ME);
    addRoute("r", ME, -1, -2);
    const swap = (version) => ({
        routeId: "r",
        end: "destination",
        chatId: -3,
        version,
    });
    const { op } = await call("swapChat", swap(0));
    // Saved while the swap waited its turn.
    await call("saveRoute", { id: "r", version: 0, status: "paused" });
    await runJobs();
    await refused(call("getOp", { id: op }), "CONFLICT");
    await refused(call("swapChat", swap(0)), "CONFLICT");
    assert.equal(allRoutes()[0].dest_chat_id, -2);
});

test("an op is its owner's, and a job run twice ends the same", async () => {
    await store.setAdmin(ME);
    const { op } = await call("addRoute", { sourceChatId: -1, destChatId: -2 });
    assert.deepEqual(await call("getOp", { id: op }), { done: false });
    await refused(call("getOp", { id: op }, OTHER), "NOT_FOUND");
    await refused(call("getOp", { id: "../x" }), "NOT_FOUND");

    await runJobs();
    const first = await call("getOp", { id: op });
    assert.equal(first.route.destChatId, -2);
    const again = await call("addRoute", { sourceChatId: -1, destChatId: -3 });
    const twin = await call("addRoute", { sourceChatId: -1, destChatId: -3 });
    await runJobs();
    assert.equal(
        (await call("getOp", { id: again.op })).route.id,
        (await call("getOp", { id: twin.op })).route.id,
    );
    assert.equal(allRoutes().length, 2);
});

test("a typed chat is found by an op", async () => {
    respond("getChat", { id: -5, type: "channel", title: "News" });
    // A private chat is named only to someone in it.
    respond("getChatMember", { status: "left" });
    await assert.rejects(
        settle("resolveChat", { input: "-5" }),
        /only look up chats you are in/,
    );
    assert.equal(sqlite.query("SELECT count(*) AS n FROM chats").get().n, 0);
    respond("getChatMember", { status: "member" });
    const { result } = await settle("resolveChat", { input: "-5" });
    assert.deepEqual(result, {
        chatId: -5,
        title: "News",
        type: "channel",
    });
    await refused(call("resolveChat", { input: "?" }), "UNRESOLVED");
    respond("getChat", refuse(400, "Bad Request: chat not found"));
    await refused(settle("resolveChat", { input: "-6" }), "UNRESOLVED");
});

test("a refresh is an op that answers with the list", async () => {
    addRoute("r", ME, -1, -2);
    respond("getChat", ({ chat_id }) => ({
        id: chat_id,
        type: "channel",
        title: `Chat ${chat_id}`,
    }));
    respond("getChatMember", {
        status: "administrator",
        can_post_messages: true,
    });
    const { result, routes } = await settle("refreshChats", { routeId: "r" });
    assert.equal(result.updated, 2);
    assert.equal(routes[0].sourceName, "Chat -1");
});

test("one user cannot spend the bot's calls to Telegram", async () => {
    addRoute("r", ME, -1, -2);
    respond("sendMessage", {});
    await onMessage(message(ME, { text: "/reload", from: { id: ME } }));
    // The command and the app's button share one a minute.
    await refused(call("refreshChats", { routeId: "r" }), "RATE_LIMITED");
    await refused(call("refreshChats", { recheck: true }), "RATE_LIMITED");
    await refused(
        call("refreshChats", { recheck: true, routeId: [] }),
        "RATE_LIMITED",
    );
    await call("refreshChats", { routeId: "r", recheck: true });
    await call("refreshChats", {}, OTHER);
});

test("a refresh that failed can be asked for again at once", async () => {
    const op = { id: "x", userId: ME, kind: "refresh" };
    assert.equal(await overLimit(ME, "refreshChats"), false);
    await lostOp({ ...op, input: { routeId: "r" } });
    assert.equal(await overLimit(ME, "refreshChats"), true);
    await lostOp({ ...op, input: { routeId: "" }, limited: "refreshChats" });
    assert.equal(await overLimit(ME, "refreshChats"), false);
});

test("a user is held to a hundred forwards; whoever runs the bot is not", async () => {
    await store.setAdmin(OTHER);
    for (let i = 1; i <= 100; i++) {
        addRoute(`m${i}`, ME, -1, -1000 - i);
        addRoute(`o${i}`, OTHER, -1, -1000 - i);
    }
    const next = { sourceChatId: -1, destChatId: -5 };
    await assert.rejects(call("addRoute", next), (error) => {
        assert.equal(error.parameters.code, "TOO_MANY");
        assert.match(error.message, /have 100 forwards/);
        return true;
    });
    assert.ok((await call("addRoute", next, OTHER)).op);
});

// What the Mini App may ask for, and on whose behalf.

import { test } from "bun:test";
import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { addChat, addRoute, message, statusOf } from "./helpers/data.js";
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
const { default: onMessage } = await import("../tgcloud/handlers/message.js");

setup();

const ME = 1;
const OTHER = 2;
const call = (name, input, userId = ME) =>
    endpoints[name](input, { initData: { user: { id: userId } } });
const refused = (promise, code) =>
    assert.rejects(promise, (error) => {
        assert.equal(error.parameters?.code, code, error.message);
        return true;
    });
const allRoutes = () => sqlite.query("SELECT * FROM routes").all();

test("every endpoint refuses a stranger", async () => {
    await store.setAdmin(ME);
    await store.setPrivate(true);
    // pickButtons looks at the role first.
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
        ["saveRoute", { id: "theirs", status: "paused" }],
        ["removeRoute", { id: "theirs" }],
        ["swapChat", { routeId: "theirs", end: "source", chatId: -3 }],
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
    const add = () => call("addRoute", { sourceChatId: -1, destChatId: "-2" });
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
    const { route, routes } = await add();
    assert.equal(routes.length, 1);
    assert.equal(route.status, "active");
    assert.match(route.createdAt, /^\d{4}-.*Z$/, "a Date would arrive as {}");
    await refused(add(), "DUPLICATE");
    await refused(
        call("addRoute", { sourceChatId: -1, destChatId: -1 }),
        "SAME_CHAT",
    );
});

test("saving checks the rules and the status", async () => {
    addRoute("r", ME, -1, -2);
    const save = (input) => call("saveRoute", { id: "r", ...input });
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
    const start = () => call("saveRoute", { id: "r", status: "active" });

    await assert.rejects(start(), /cannot post in Team/);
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
        call("swapChat", { routeId, end: "destination", chatId });

    await refused(swap("stopped", -3), "DUPLICATE");
    await refused(swap("stopped", -2), "UNCHANGED");
    await swap("stopped", -4);
    await swap("paused", -5);
    assert.equal(statusOf("stopped"), "active");
    assert.equal(statusOf("paused"), "paused");
});

test("photos are only for chats the user has", async () => {
    for (const id of [-1, -2, -9]) {
        addChat(id);
        await store.savePhoto(id, `p${id}`, new Uint8Array([1, 2, 3]));
    }
    addRoute("mine", ME, -1, -2);
    addRoute("theirs", OTHER, -9, -2);
    const { photos } = await call("getChatPhotos", {
        chatIds: [-1, -2, -9],
        known: { "-2": "p-2" },
    });
    assert.deepEqual(photos, {
        "-1": { id: "p-1", uri: "data:image/jpeg;base64,AQID" },
    });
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
    assert.match((await call("pickState", {})).error, /will not work/);

    assert.deepEqual(await call("clearPicker", {}), { cleared: true });
    assert.equal((await call("pickState", {})).source, null);
});

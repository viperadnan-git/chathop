// The commands that hand out control of the bot, or must work when others fail.

import { beforeEach, test } from "bun:test";
import assert from "node:assert/strict";
import { addRoute, message, statusOf } from "./helpers/data.js";
import { runJobs } from "./helpers/jobs.js";
import { BOT, calls, respond, sent, setup } from "./helpers/sdk.js";

const { default: onMessage } = await import("../tgcloud/handlers/message.js");
const { default: onPress } = await import(
    "../tgcloud/handlers/callback_query.js"
);
const store = await import("../tgcloud/lib/store.js");

setup();

const ADMIN = 1;
const OTHER = 2;
const TOKEN = `123456789:${"A".repeat(34)}-`;

const say = (userId, text) =>
    onMessage(message(userId, { text, from: { id: userId } }));
const lastReply = () => sent("sendMessage").at(-1).text;

beforeEach(() => {
    for (const method of [
        "sendMessage",
        "deleteMessage",
        "answerCallbackQuery",
        "editMessageText",
    ])
        respond(method, {});
});

test("the first /claim wins, and the next needs the token", async () => {
    await say(ADMIN, "/claim");
    assert.equal(await store.getAdmin(), ADMIN);
    await say(OTHER, "/claim");
    assert.equal(await store.getAdmin(), ADMIN);
    assert.match(lastReply(), /Someone else runs this bot/);
});

test("/claim takes only this bot's token, and deletes it", async () => {
    await store.setAdmin(ADMIN);
    // A bot handed to the wrong id must not be lost because it is private.
    await store.setPrivate(true);
    const telegramSays = (body) => respond("fetch", { json: async () => body });

    telegramSays({ ok: true, result: { id: BOT.id + 1 } });
    await say(OTHER, `/claim ${TOKEN}`);
    telegramSays({ ok: false });
    await say(OTHER, `/claim ${TOKEN}`);
    respond("fetch", new Error("network"));
    await say(OTHER, `/claim ${TOKEN}`);
    assert.equal(await store.getAdmin(), ADMIN);
    assert.equal(sent("deleteMessage").length, 3);
    assert.equal(new Set(sent("sendMessage").map((m) => m.text)).size, 1);

    telegramSays({ ok: true, result: { id: BOT.id } });
    await say(OTHER, `/claim ${TOKEN}`);
    assert.equal(await store.getAdmin(), OTHER);
    assert.ok(sent("fetch").at(-1).includes(TOKEN), "the whole token");
    assert.ok(!sent("sendMessage").some((m) => m.text.includes(TOKEN)));
});

test("only the admin's press hands the bot over", async () => {
    await store.setAdmin(ADMIN);
    respond("getChat", { id: OTHER, first_name: "<b>Bo" });
    const press = (from, data) =>
        onPress({ id: "q", from: { id: from }, data });

    await say(ADMIN, `/transfer ${OTHER}`);
    assert.match(lastReply(), /&lt;b&gt;Bo/);
    assert.equal(await store.getAdmin(), ADMIN, "asked, not done");

    await press(OTHER, `admin:${OTHER}`);
    for (const bad of ["admin:cancel", "admin:x", "admin:-5", "admin:"])
        await press(ADMIN, bad);
    assert.equal(await store.getAdmin(), ADMIN);

    await press(ADMIN, `admin:${OTHER}`);
    assert.equal(await store.getAdmin(), OTHER);
});

test("admin commands and private mode shut others out", async () => {
    await store.setAdmin(ADMIN);
    await say(OTHER, "/private on");
    await say(OTHER, `/transfer ${OTHER}`);
    assert.equal(await store.isPrivate(), false);
    assert.equal(await store.getAdmin(), ADMIN);

    await say(ADMIN, "/private on");
    await say(OTHER, "/get");
    assert.equal(lastReply(), "This bot is private.");
});

test("/rm works by id without asking Telegram", async () => {
    addRoute("gone", 1, -1, -2, { status: "removed" });
    addRoute("kept", 1, -1, -3);
    addRoute("theirs", 2, -1, -2);
    await say(1, "/rm -1 -2");
    assert.equal(calls.length, 1, "only the reply");
    assert.equal(statusOf("gone"), undefined);
    assert.equal(statusOf("kept"), "active");
    await say(1, "/rm -1");
    assert.equal(statusOf("kept"), undefined);
    assert.equal(statusOf("theirs"), "active");
});

test("what is not a command is forwarded", async () => {
    respond("copyMessage", {});
    addRoute("group", 1, -1, -2);
    addRoute("private", 1, 1, -2);
    await say(1, "/constructor");
    await onMessage(message(-1, { text: "/help", from: { id: 1 } }));
    await runJobs();
    assert.equal(sent("copyMessage").length, 2);
    assert.equal(sent("sendMessage").length, 0);
});

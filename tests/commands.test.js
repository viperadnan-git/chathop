// The commands that hand out control of the bot, or must work when others fail.

import { afterEach, beforeEach, setSystemTime, test } from "bun:test";
import assert from "node:assert/strict";
import {
    addChat,
    addRoute,
    message,
    press as pressed,
    statusOf,
} from "./helpers/data.js";
import { drain, isDue, runJobs } from "./helpers/jobs.js";
import { BOT, calls, refuse, respond, sent, setup } from "./helpers/sdk.js";

const { default: onMessage } = await import("../tgcloud/handlers/message.js");
const { default: onPress } = await import(
    "../tgcloud/handlers/callback_query.js"
);
const store = await import("../tgcloud/lib/store.js");
const { overLimit } = await import("../tgcloud/lib/limit.js");
const { lostCommand } = await import("../tgcloud/lib/commands.js");

setup();
afterEach(() => setSystemTime());

const ADMIN = 1;
const OTHER = 2;
const press = (from, data) => onPress(pressed(from, data));
const TOKEN = `123456789:${"A".repeat(34)}-`;

const say = (userId, text) =>
    onMessage(message(userId, { text, from: { id: userId } }));
const lastReply = () => sent("sendMessage").at(-1).text;

const inEveryChat = () => {
    respond("getChat", ({ chat_id }) => ({ id: chat_id, type: "channel" }));
    respond("getChatMember", {
        status: "administrator",
        can_post_messages: true,
    });
};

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

test("of two /claims at once, one wins and only that one is told so", async () => {
    // Both have already read that nobody runs the bot.
    await store.getAdmin();
    await Promise.all([say(ADMIN, "/claim"), say(OTHER, "/claim")]);
    const won = sent("sendMessage").filter((m) => /you do now/.test(m.text));
    assert.deepEqual(
        won.map((m) => m.chat_id),
        [await store.getAdmin()],
    );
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

    await say(ADMIN, `/transfer ${OTHER}`);
    assert.match(lastReply(), /&lt;b&gt;Bo/);
    assert.equal(await store.getAdmin(), ADMIN, "asked, not done");

    await press(OTHER, `confirm:yes:transfer:${OTHER}`);
    for (const bad of [
        `confirm:no:transfer:${OTHER}`,
        "confirm:yes:transfer:x",
        "confirm:yes:transfer:-5",
        "confirm:yes:transfer",
        `confirm:yes:constructor:${OTHER}`,
        "confirm:",
    ])
        await press(ADMIN, bad);
    assert.equal(await store.getAdmin(), ADMIN);

    const [[yes]] = sent("sendMessage").at(-1).reply_markup.inline_keyboard;
    await press(ADMIN, yes.callback_data);
    assert.equal(await store.getAdmin(), OTHER);
    await runJobs();
    assert.equal(sent("sendMessage").at(-1).chat_id, OTHER, "and is told");
});

test("the bot is handed only to someone it knows", async () => {
    await store.setAdmin(ADMIN);
    respond("getChat", refuse(400, "Bad Request: chat not found"));
    await say(ADMIN, "/transfer 555");
    assert.match(lastReply(), /do not know that user/);
    assert.equal(sent("sendMessage").at(-1).reply_markup, undefined);
    // From a message sent while they were still known.
    await press(ADMIN, "confirm:yes:transfer:555");
    assert.equal(await store.getAdmin(), ADMIN);
});

test("admin commands and private mode shut others out", async () => {
    await store.setAdmin(ADMIN);
    await say(OTHER, "/private on");
    await say(OTHER, "/access");
    assert.equal(lastReply(), "Only whoever runs this bot can do that.");
    await say(OTHER, `/transfer ${OTHER}`);
    assert.equal(await store.isPrivate(), false);
    assert.equal(await store.getAdmin(), ADMIN);

    await store.setPrivate(true);
    await say(OTHER, "/get");
    assert.match(lastReply(), /^This bot is <b>private<\/b>\./);
});

test("only the admin's press makes the bot private", async () => {
    await store.setAdmin(ADMIN);
    const shown = () => sent("editMessageText").at(-1);
    const button = (reply, i = 0) =>
        reply.reply_markup.inline_keyboard[0][i].callback_data;

    await say(ADMIN, "/access");
    const make = button(sent("sendMessage").at(-1));
    await press(OTHER, make);
    await press(ADMIN, "access:");
    assert.equal(shown(), undefined);

    await press(ADMIN, make);
    assert.match(shown().text, /Make this bot <b>private<\/b>\?/);
    await press(OTHER, button(shown()));
    assert.equal(await store.isPrivate(), false, "asked, not done");
    await press(ADMIN, button(shown(), 1));
    assert.match(shown().text, /is open to <b>everyone/);
    assert.equal(await store.isPrivate(), false, "cancelled");

    // The old name still takes its answer typed, and asks too.
    await say(ADMIN, "/private on");
    await press(ADMIN, button(sent("sendMessage").at(-1)));
    assert.equal(await store.isPrivate(), true);
    assert.match(shown().text, /This bot is <b>private/);
    await press(ADMIN, button(shown()));
    await press(ADMIN, button(shown()));
    assert.equal(await store.isPrivate(), false);
});

test("/rm works by id without asking Telegram", async () => {
    addRoute("gone", 1, -1, -2, { status: "removed" });
    addRoute("kept", 1, -1, -3);
    addRoute("theirs", 2, -1, -2);
    await say(1, "/rm -1 -2");
    assert.equal(calls.length, 1, "only the reply");
    assert.match(lastReply(), /^Removed <b>.+<\/b> → <b>.+<\/b>\.$/);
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

test("/reload is held to the app's own limit on refreshing", async () => {
    addRoute("r", OTHER, -1, -2);
    inEveryChat();
    await say(OTHER, "/reload");
    await drain();
    assert.match(lastReply(), /Refreshed <b>2 of 2/);
    const asked = calls.length;
    await say(OTHER, "/reload");
    assert.match(lastReply(), /too often/);
    assert.equal(
        sent("getChat").length,
        2,
        "the second asked Telegram nothing",
    );
    assert.ok(calls.length > asked);
});

test("/reload waits a full minute from the last one", async () => {
    const at = (time) => {
        setSystemTime(new Date(`2026-01-01T${time}Z`));
        return overLimit(OTHER, "refreshChats");
    };
    assert.equal(await at("12:00:59"), false);
    assert.equal(await at("12:01:00"), true, "a new minute on the clock");
    assert.equal(await at("12:01:58"), true);
    assert.equal(await at("12:01:59"), false, "a refused try costs nothing");
    setSystemTime(new Date("2026-01-01T13:00:00Z"));
    const both = [1, 2].map(() => overLimit(OTHER, "refreshChats"));
    assert.deepEqual((await Promise.all(both)).sort(), [false, true]);
});

test("/set names a chat only to someone in it", async () => {
    respond("getChat", ({ chat_id }) => ({
        id: chat_id,
        type: "supergroup",
        title: "Secret plans",
    }));
    respond("getChatMember", { status: "left" });
    await say(OTHER, "/set -100111 -100222");
    assert.equal(calls.length, 0, "the handler asks Telegram nothing");
    await drain();
    assert.match(lastReply(), /only look up chats you are in/);
    assert.doesNotMatch(lastReply(), /Secret plans/);
});

test("/reload goes through many forwards in steps, and counts a chat once", async () => {
    inEveryChat();
    // One source for all of them; the last destination is gone.
    for (let i = 0; i < 25; i++)
        addRoute(`r${String(i).padStart(2, "0")}`, OTHER, -1, -100 - i);
    respond("getChat", ({ chat_id }) =>
        chat_id === -124
            ? refuse(400, "Bad Request: chat not found")
            : { id: chat_id, type: "channel" },
    );
    await say(OTHER, "/reload");
    assert.equal(calls.length, 0, "the handler asks Telegram nothing");
    await runJobs();
    assert.equal(sent("getChat").length, 20);
    await drain();
    const said = sent("sendMessage").filter((m) => /Refreshed/.test(m.text));
    assert.equal(said.length, 1);
    assert.match(said[0].text, /<b>25 of 26<\/b>/);
    assert.match(said[0].text, /could not reach <b>-124<\/b>/);
});

// A reply Telegram never took: the job is run again.
const failReplyOnce = () => {
    let failed = false;
    respond("sendMessage", () => {
        if (failed) return {};
        failed = true;
        throw new Error("network");
    });
};

test("a /set whose reply failed still says it made the forward", async () => {
    inEveryChat();
    failReplyOnce();
    await say(OTHER, "/set -100111 -100222");
    await drain();
    isDue();
    await drain();
    assert.equal(sent("sendMessage").length, 2);
    assert.match(lastReply(), /^Forwarding /);
});

test("a /reload whose reply failed still counts what it revived", async () => {
    addRoute("r", OTHER, -1, -2, { status: "removed" });
    inEveryChat();
    failReplyOnce();
    await say(OTHER, "/reload");
    await drain();
    isDue();
    await drain();
    assert.equal(sent("sendMessage").length, 2);
    assert.match(lastReply(), /One stopped forward is back/);
});

test("a /reload that was lost can be sent again at once", async () => {
    assert.equal(await overLimit(OTHER, "refreshChats"), false);
    await lostCommand({ name: "set", userId: OTHER, chatId: OTHER });
    assert.equal(await overLimit(OTHER, "refreshChats"), true);
    await lostCommand({ name: "reload", userId: OTHER, chatId: OTHER });
    assert.equal(await overLimit(OTHER, "refreshChats"), false);
});

test("/reload names a few of many lost chats, and fits in a message", async () => {
    for (let i = 0; i < 60; i++) addRoute(`r${i}`, OTHER, -1000 - i, -100 - i);
    respond("getChat", refuse(400, "Bad Request: chat not found"));
    await say(OTHER, "/reload");
    await drain();
    const said = sent("sendMessage").find((m) => /Refreshed/.test(m.text));
    assert.match(said.text, /and 110 more\. Check that I am still in them/);
    assert.ok(said.text.length < 4096);
});

test("/get fits many forwards in a message, and counts the rest", async () => {
    for (let i = 0; i < 100; i++) {
        addChat(-1000 - i, { title: `${i} ${"s".repeat(100)}` });
        addRoute(`r${i}`, OTHER, -1000 - i, -1, { status: "removed" });
    }
    await say(OTHER, "/get");
    const text = lastReply();
    assert.ok(text.length <= 4096);
    const listed = text.match(/→/g).length;
    assert.ok(listed > 0);
    assert.match(text, new RegExp(`And ${100 - listed} more`));
    assert.match(text, /\/reload/);
});

test("/reload asks about a chat many forwards share only once", async () => {
    inEveryChat();
    for (let i = 0; i < 50; i++)
        addRoute(`r${i}`, OTHER, -1 - Math.floor(i / 10), -100 - (i % 10));
    await say(OTHER, "/reload");
    await drain();
    assert.equal(sent("getChat").length, 15);
    assert.match(lastReply(), /<b>15 of 15<\/b>/);
});

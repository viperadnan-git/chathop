// /id: whose id it gives, and where it answers.

import { beforeEach, test } from "bun:test";
import assert from "node:assert/strict";
import { addRoute, message } from "./helpers/data.js";
import { runJobs } from "./helpers/jobs.js";
import { BOT, refuse, respond, sent, setup } from "./helpers/sdk.js";

const { default: onMessage } = await import("../tgcloud/handlers/message.js");
const { default: onPost } = await import("../tgcloud/handlers/channel_post.js");
const store = await import("../tgcloud/lib/store.js");

setup();

const ME = 1;
const GROUP = -100222;
const CHANNEL = -100111;
const from = { id: ME, first_name: "<Al>" };
const group = { id: GROUP, type: "supergroup", title: "Team" };
const channel = { id: CHANNEL, type: "channel", title: "News" };

const say = (text, over) => onMessage(message(ME, { text, from, ...over }));
const sayInGroup = (text, over) =>
    onMessage(message(GROUP, { text, from, chat: group, ...over }));
const last = () => sent("sendMessage").at(-1);
/** The ids in the last answer, in order. */
const ids = () =>
    [...last().text.matchAll(/<code>(-?\d+)</g)].map((m) => Number(m[1]));

beforeEach(() => {
    respond("sendMessage", {});
    respond("copyMessage", {});
});

test("in private: your own, and how to get another", async () => {
    await say("/id");
    assert.deepEqual(ids(), [ME]);
    assert.match(last().text, /Get another ID/);
    assert.equal(last().reply_markup, undefined);
});

test("by username: name, type, username and id", async () => {
    respond("getChat", { ...channel, username: "news" });
    const card = `<b>News</b>\nChannel · @news\n<code>${CHANNEL}</code>`;
    await say("/id @news");
    assert.equal(last().text, card);
    await sayInGroup("/id t.me/news");
    assert.equal(last().text, card);
    respond("getChat", { id: 93, type: "private", username: "BotFather" });
    await say("/id @BotFather");
    assert.match(last().text, /Bot · @BotFather/);
    await say("/id a<b");
    assert.match(last().text, /can't use <code>a&lt;b/);
});

test("a user's username is found among those who used me", async () => {
    const bo = { id: 8, type: "private", first_name: "Bo" };
    let names = ["bo_the_1st"];
    respond("getChat", ({ chat_id }) =>
        chat_id === 8
            ? { ...bo, username: names[0], active_usernames: names }
            : refuse(400, "Bad Request: chat not found"),
    );
    await store.saveUser({ ...bo, username: "bo_the_1st" });
    await say("/id @Bo_The_1st");
    assert.equal(last().text, "<b>Bo</b>\nUser · @bo_the_1st\n<code>8</code>");

    names = ["renamed"];
    await say("/id @bo_the_1st");
    assert.match(last().text, /can't find <code>@bo_the_1st</);
    await say("/id @stranger");
    assert.match(last().text, /can't find[\s\S]*forwarded from them/);
    respond("getChat", refuse(429, "Too Many Requests"));
    await say("/id @stranger");
    assert.match(last().text, /Too Many Requests/);
});

test("by id or private link: named only to someone in the chat", async () => {
    respond("getChat", channel);
    respond("getChatMember", { status: "left" });
    await say("/id https://t.me/c/111/5");
    assert.deepEqual(ids(), [CHANNEL]);
    assert.doesNotMatch(last().text, /News/);

    respond("getChatMember", { status: "member" });
    await say("/id https://t.me/c/111/5");
    assert.equal(last().text, `<b>News</b>\nChannel\n<code>${CHANNEL}</code>`);
});

test("in private, a reply: where the message came from", async () => {
    const forwarded = (forward_origin) =>
        say("/id", { reply_to_message: { from, forward_origin } });

    await forwarded({ type: "channel", chat: channel });
    assert.equal(last().text, `<b>News</b>\nChannel\n<code>${CHANNEL}</code>`);
    await forwarded({ type: "user", sender_user: { id: 8, is_bot: true } });
    assert.match(last().text, /Bot\n<code>8</);
    await forwarded({ type: "hidden_user", sender_user_name: "<Shy>" });
    assert.match(last().text, /^<b>&lt;Shy&gt;<\/b> hides their account/);
    await say("/id", { reply_to_message: { from: { id: BOT.id } } });
    assert.deepEqual(ids(), [BOT.id]);

    // A reply made here to a message in a group.
    const origin = { type: "user", sender_user: { id: 8, first_name: "Bo" } };
    await say("/id", { external_reply: { origin, chat: group } });
    assert.deepEqual(ids(), [GROUP, 8]);
});

test("in a group: the group, and who asked or was replied to", async () => {
    await sayInGroup("/id");
    assert.deepEqual(ids(), [GROUP, ME]);
    assert.match(last().text, /&lt;Al&gt;/);
    assert.ok(last().reply_parameters.message_id);

    await sayInGroup("/id", { reply_to_message: { from: { id: 8 } } });
    assert.deepEqual(ids(), [GROUP, 8]);
    const forward_origin = { type: "channel", chat: channel };
    await sayInGroup("/ID@Bot", {
        reply_to_message: { from: { id: 8 }, forward_origin },
    });
    assert.deepEqual(ids(), [GROUP, 8, CHANNEL]);

    // An anonymous admin posts as the group itself.
    await sayInGroup("/id", { from: { id: 1087968824 }, sender_chat: group });
    assert.deepEqual(ids(), [GROUP]);

    // In a forum every message points at its topic's first one.
    await sayInGroup("/id", {
        is_topic_message: true,
        message_thread_id: 5,
        reply_to_message: { from: { id: 8 }, forum_topic_created: {} },
    });
    assert.deepEqual(ids(), [GROUP, ME]);
    assert.equal(last().message_thread_id, 5);
});

test("in a channel: the channel, and it is not forwarded", async () => {
    addRoute("r", ME, CHANNEL, -2);
    const post = (text) =>
        onPost(message(CHANNEL, { text, chat: channel, sender_chat: channel }));
    await post("/id");
    assert.deepEqual(ids(), [CHANNEL]);
    respond("sendMessage", refuse(403, "Forbidden: not enough rights"));
    await post("/id");
    await runJobs();
    assert.equal(sent("copyMessage").length, 0);
    await post("/idea");
    await runJobs();
    assert.equal(sent("copyMessage").length, 1);
});

test("in a group, what is not for me is a message like any other", async () => {
    addRoute("r", ME, GROUP, -2);
    await sayInGroup("/id@otherbot");
    await sayInGroup("/id", { forward_origin: { type: "user" } });
    await store.setAdmin(ME);
    await store.setPrivate(true);
    await sayInGroup("/id", { from: { id: 2 } });
    await runJobs();
    assert.equal(sent("sendMessage").length, 0);
    assert.equal(sent("copyMessage").length, 3);
});

test("in a group, asking too often is met with silence", async () => {
    for (let i = 0; i < 25; i++) await sayInGroup("/id");
    assert.equal(sent("sendMessage").length, 20);
});

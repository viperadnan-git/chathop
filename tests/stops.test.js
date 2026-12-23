// What a stopped forward does, end to end: which routes stop, and who is told.

import { beforeEach, test } from "bun:test";
import assert from "node:assert/strict";
import { addRoute, message } from "./helpers/data.js";
import { drain, jobs, runJobs } from "./helpers/jobs.js";
import { refuse, respond, run, sent, setup, sqlite } from "./helpers/sdk.js";

const { fanOut } = await import("../tgcloud/lib/forwarding/forward.js");
const { reconcileChat } = await import("../tgcloud/lib/access.js");

setup();

const group = (permissions) => ({ id: -2, type: "supergroup", permissions });
const removed = (id) => reconcileChat({ id }, { ok: false, status: "removed" });
const post = (chat) => run(() => fanOut(message(chat)));
const notices = () => sent("sendMessage");
const count = (status) =>
    sqlite
        .query("SELECT count(*) AS n FROM routes WHERE status = ?")
        .get(status).n;

beforeEach(() => {
    respond(
        "copyMessage",
        refuse(403, "Forbidden: bot was kicked from the group chat"),
    );
    respond("getChatMember", { status: "member" });
    respond("sendMessage", {});
});

test("a chat that breaks stops every route into it, once", async () => {
    for (let i = 1; i <= 5; i++) addRoute(`mine${i}`, 1, -100 - i, -2);
    addRoute("theirs", 2, -101, -2);
    addRoute("paused", 1, -200, -2, { status: "paused" });

    await Promise.all([post(-101), post(-102)]);
    await runJobs();
    await removed(-2);

    assert.equal(count("active"), 0);
    assert.equal(count("paused"), 1, "a pause is the user's");
    assert.equal(jobs().length, 2);
    await drain();
    assert.equal(notices().length, 2, "one message per owner");
    assert.match(
        notices().find((m) => m.chat_id === 1).text,
        /there from <b>5 chats<\/b>/,
    );
    const [[button]] = notices().find((m) => m.chat_id === 2).reply_markup
        .inline_keyboard;
    assert.equal(button.text, "Add me back");
    assert.match(button.web_app.url, /tgcloud\.ai\/route\/theirs$/);
});

test("a fan-out saves a notice for everything it stopped", async () => {
    for (let i = 0; i < 40; i++) addRoute(`r${i}`, 1, -1, -300 - i);
    await post(-1);
    await drain();
    assert.equal(notices().length, 40);
});

test("only a group that takes nothing stops a route", async () => {
    addRoute("a", 1, -1, -2);
    const media = { can_send_messages: false, can_send_photos: true };
    const closed = {
        can_send_messages: false,
        can_send_photos: false,
        can_send_other_messages: true,
    };
    for (const why of [
        "Bad Request: the message can't be copied",
        "Bad Request: messages can't be forwarded",
        "Bad Request: not enough rights to send text messages to the chat",
    ]) {
        sqlite.run("UPDATE routes SET status = 'active'");
        sqlite.run("DELETE FROM jobs");
        respond("copyMessage", refuse(400, why));

        respond("getChat", group(media));
        await post(-1);
        await runJobs();
        respond("getChat", refuse(502, "Bad Gateway"));
        await post(-1);
        await runJobs();
        assert.equal(count("active"), 1, "it still takes photos");
        assert.equal(jobs().length, 0);

        respond("getChat", group(closed));
        await post(-1);
        await runJobs();
        assert.equal(count("no_rights"), 1);
        assert.equal(jobs().length, 1);
    }
});

test("an owner is not told about their own chat with the bot", async () => {
    addRoute("own", 7, -1, 7);
    await reconcileChat({ id: 7 }, { ok: false, status: "blocked" });
    assert.equal(count("blocked"), 1);
    assert.equal(jobs().length, 0);
});

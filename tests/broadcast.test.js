import { beforeEach, test } from "bun:test";
import assert from "node:assert/strict";
import { message, press as pressed } from "./helpers/data.js";
import { isDue, jobs, runJobs, sweep } from "./helpers/jobs.js";
import {
    queries,
    refuse,
    respond,
    sent,
    setup,
    sqlite,
} from "./helpers/sdk.js";

const { default: onMessage } = await import("../tgcloud/handlers/message.js");
const { default: onPress } = await import(
    "../tgcloud/handlers/callback_query.js"
);
const store = await import("../tgcloud/lib/store.js");
const { sendBatch } = await import("../tgcloud/lib/broadcast.js");

setup();

const ADMIN = 1000;
const SOURCE = { message_id: 77, chat: { id: ADMIN } };

let refusals; // user id -> the errors copies to them throw, in turn

const addUsers = (n, from = 1) => {
    for (let id = from; id < from + n; id++)
        sqlite.run("INSERT INTO users (user_id) VALUES (?)", [id]);
};
const say = (userId, text, over = {}) =>
    onMessage(message(userId, { text, from: { id: userId }, ...over }));
const BUTTONS = {
    send: "confirm:yes:broadcast",
    cancel: "confirm:no:broadcast",
    stop: "bc:stop",
};
const press = (action, from = ADMIN) =>
    onPress(pressed(from, `${BUTTONS[action]}:${broadcast().id}`));
const broadcast = () =>
    sqlite.query("SELECT id, status, sent, failed FROM broadcasts").get() ?? {};
const reached = () =>
    sent("copyMessage")
        .map((m) => m.chat_id)
        .filter((id) => id !== ADMIN);
const lastReply = () => sent("sendMessage").at(-1).text;
const statusOf = (id) =>
    sqlite.query("SELECT status FROM users WHERE user_id = ?").get(id).status;
async function finish() {
    for (let i = 0; i < 50 && jobs().length; i++) {
        isDue();
        await runJobs();
    }
}
const start = async () => {
    await say(ADMIN, "/broadcast", { reply_to_message: SOURCE });
    await press("send");
};

beforeEach(async () => {
    refusals = {};
    await store.setAdmin(ADMIN);
    for (const method of [
        "sendMessage",
        "answerCallbackQuery",
        "editMessageText",
        "editMessageReplyMarkup",
    ])
        respond(method, {});
    respond("copyMessage", ({ chat_id }) => {
        const error = refusals[chat_id]?.shift();
        if (error) throw error;
        return {};
    });
});

test("everyone gets it once, across batches, and the admin gets totals", async () => {
    addUsers(60);
    await say(ADMIN, "/broadcast", { reply_to_message: SOURCE });
    assert.equal(sent("copyMessage").length, 1, "the preview");
    assert.match(lastReply(), /Send this to <b>60 people<\/b>/);
    assert.equal(jobs().length, 0, "asked, not started");

    await press("send");
    await runJobs();
    assert.equal(reached().length, 25, "a batch a step");
    assert.equal(jobs()[0].wait, 1);
    await finish();
    assert.deepEqual(
        reached().toSorted((a, b) => a - b),
        Array.from({ length: 60 }, (_, i) => i + 1),
    );
    assert.deepEqual(broadcast().status, "done");
    assert.equal(broadcast().sent, 60);
    assert.match(lastReply(), /Done\. I sent it to <b>60 people<\/b>\.$/);
});

test("only the admin starts one, and only as a reply, when open", async () => {
    addUsers(2);
    await say(1, "/broadcast", { reply_to_message: SOURCE });
    assert.match(lastReply(), /Only whoever runs this bot/);
    await say(ADMIN, "/broadcast");
    assert.match(lastReply(), /reply to it with \/broadcast/);
    await store.setPrivate(true);
    await say(ADMIN, "/broadcast", { reply_to_message: SOURCE });
    assert.match(lastReply(), /private/);
    assert.equal(broadcast().id, undefined);

    await store.setPrivate(false);
    await say(ADMIN, "/broadcast", { reply_to_message: SOURCE });
    await press("send", 1);
    assert.equal(broadcast().status, "draft", "not their button");
});

test("the button under /news turns it off and on again", async () => {
    addUsers(2);
    const tap = (data, from) => onPress(pressed(from, data));
    const offered = () =>
        sent("sendMessage").at(-1).reply_markup.inline_keyboard[0][0];
    const shown = () => sent("editMessageText").at(-1);

    await say(1, "/news");
    assert.equal(offered().callback_data, "news:off");
    await tap(offered().callback_data, 1);
    assert.match(shown().text, /News is <b>off<\/b>/);
    assert.equal(
        shown().reply_markup.inline_keyboard[0][0].callback_data,
        "news:on",
    );

    await start();
    await finish();
    assert.deepEqual(reached(), [2], "1 opted out with the button");

    await tap("news:on", 1);
    assert.match(shown().text, /News is <b>on<\/b>/);
    await tap("news:maybe", 1);
    assert.match(shown().text, /News is <b>on<\/b>/, "nothing else is taken");
});

test("the blocked, the opted out and the admin are left out", async () => {
    addUsers(4);
    sqlite.run("INSERT INTO users (user_id) VALUES (?)", [ADMIN]);
    sqlite.run("UPDATE users SET status = 'blocked' WHERE user_id = 2");
    await say(3, "/news off");
    assert.match(lastReply(), /News is <b>off<\/b>/);
    await say(4, "/news off");
    await say(4, "/news on");
    await say(4, "/news");
    assert.match(lastReply(), /News is <b>on<\/b>/);
    await say(9, "/news off");

    await start();
    await finish();
    assert.deepEqual(reached(), [1, 4]);
});

test("a refusal is saved on the person; flood control only waits", async () => {
    addUsers(3);
    refusals[1] = [refuse(403, "Forbidden: bot was blocked by the user")];
    refusals[2] = [
        refuse(429, "Too Many Requests", { retry_after: 7 }),
        refuse(429, "Too Many Requests", { retry_after: 7 }),
        refuse(429, "Too Many Requests", { retry_after: 7 }),
    ];
    await start();
    await runJobs();
    assert.equal(jobs()[0].wait, 7);
    await finish();
    assert.equal(statusOf(1), "blocked");
    assert.deepEqual(broadcast(), {
        id: broadcast().id,
        status: "done",
        sent: 2,
        failed: 1,
    });
    assert.equal(reached().filter((id) => id === 2).length, 4);
    assert.match(lastReply(), /I could not reach <b>1<\/b>\. They/);
});

test("a passing fault gets three tries", async () => {
    addUsers(2);
    refusals[1] = [refuse(502, "Bad Gateway")];
    refusals[2] = Array.from({ length: 5 }, () => refuse(502, "Bad Gateway"));
    await start();
    await finish();
    assert.equal(reached().filter((id) => id === 2).length, 3);
    assert.equal(broadcast().sent, 1);
    assert.equal(broadcast().failed, 1);
    assert.equal(statusOf(2), "active");
});

test("Stop ends it at the next step; Send twice starts it once", async () => {
    addUsers(60);
    await say(ADMIN, "/broadcast", { reply_to_message: SOURCE });
    await Promise.all([press("send"), press("send")]);
    assert.equal(jobs().length, 1);
    await runJobs();
    await say(ADMIN, "/broadcast", { reply_to_message: SOURCE });
    assert.match(lastReply(), /still going out/);

    await press("stop");
    await finish();
    assert.equal(reached().length, 25);
    assert.equal(broadcast().status, "cancelled");
    assert.match(lastReply(), /Stopped\. I sent it to <b>25 people<\/b>/);
    await press("send");
    assert.equal(jobs().length, 0, "over is over");
});

test("Cancel sends nothing", async () => {
    addUsers(2);
    await say(ADMIN, "/broadcast", { reply_to_message: SOURCE });
    await press("cancel");
    await press("send");
    assert.equal(broadcast().status, "cancelled");
    assert.equal(reached().length, 0);
});

test("a message that cannot be copied ends it, once", async () => {
    addUsers(60);
    await say(ADMIN, "/broadcast", { reply_to_message: SOURCE });
    respond(
        "copyMessage",
        refuse(400, "Bad Request: message to copy not found"),
    );
    await press("send");
    await finish();
    assert.equal(broadcast().status, "failed");
    assert.equal(reached().length, 25, "one batch, not everyone");
    assert.equal(statusOf(1), "active");
    assert.match(lastReply(), /can no longer copy/);

    await say(ADMIN, "/broadcast", { reply_to_message: SOURCE });
    assert.match(lastReply(), /can't copy that message/);
});

test("a job the queue gives up on does not leave it sending", async () => {
    addUsers(2);
    await say(ADMIN, "/broadcast", { reply_to_message: SOURCE });
    await press("send");
    // As if every run had been killed.
    sqlite.run(
        "INSERT INTO jobs (kind, input, tries, due_at) VALUES ('broadcast', ?, 4, 0)",
        [JSON.stringify({ id: broadcast().id })],
    );
    sqlite.run("UPDATE broadcasts SET status = 'sending'");
    await sweep();
    assert.equal(broadcast().status, "failed");
    assert.match(lastReply(), /Something went wrong/);
});

test("a second one waits for the first", async () => {
    addUsers(60);
    await say(ADMIN, "/broadcast", { reply_to_message: SOURCE });
    await say(ADMIN, "/broadcast", { reply_to_message: SOURCE });
    const [first, second] = sqlite
        .query("SELECT id FROM broadcasts ORDER BY rowid")
        .all();
    const send = (id) => onPress(pressed(ADMIN, `${BUTTONS.send}:${id}`));
    await send(first.id);
    await send(second.id);
    assert.equal(jobs().length, 1);
    assert.match(
        sent("answerCallbackQuery").at(-1).text,
        /Another one is still going out/,
    );
    await finish();
    await send(second.id);
    assert.equal(jobs().length, 1);
});

test("a batch run again after a kill reaches nobody twice", async () => {
    addUsers(60);
    await start();
    const { id } = broadcast();
    // The first run sends and is killed before its progress is saved.
    await sendBatch({ id });
    const again = await sendBatch({ id });
    assert.equal(reached().length, 25);
    assert.equal(again.next.sent, 25);
    assert.equal(again.next.cursor, 25);
});

test("the outcome is told even if telling it failed the first time", async () => {
    addUsers(2);
    let failures = 1;
    respond("sendMessage", ({ text }) => {
        if (text.startsWith("Done") && failures-- > 0)
            throw refuse(429, "Too Many Requests", { retry_after: 1 });
        return {};
    });
    await start();
    await finish();
    assert.equal(broadcast().status, "done");
    assert.equal(reached().length, 2);
    const told = sent("sendMessage").filter((m) => m.text.startsWith("Done"));
    assert.match(told.at(-1).text, /Done\. I sent it to <b>2 people<\/b>/);
    assert.equal(told.length, 2);
});

test("finding whom to send to reads the index, not every user", async () => {
    addUsers(3);
    await start();
    await runJobs();
    assert.deepEqual(reached(), [1, 2, 3]);

    const found = queries.filter(([text]) =>
        text.includes("$.announcements') IS NOT 0"),
    );
    assert.ok(found.length > 1, "the count and a batch");
    for (const [text, params] of found) {
        const plan = sqlite.query(`EXPLAIN QUERY PLAN ${text}`).all(params);
        assert.match(plan[0].detail, /USING INDEX idx_users_audience/, text);
    }
});

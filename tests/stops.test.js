// What a stopped forward does, end to end: which routes stop, who is told, and
// how the job queue sends the messages. The platform's `sdk` is faked over SQLite.

import { Database } from "bun:sqlite";
import { beforeEach, mock, test } from "bun:test";
import assert from "node:assert/strict";

const db = new Database(":memory:");
db.run("CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT)");
db.run(
    "CREATE TABLE chats (chat_id INTEGER PRIMARY KEY, title TEXT, username TEXT, facts TEXT)",
);
db.run(
    `CREATE TABLE routes (id TEXT PRIMARY KEY, user_id INTEGER,
        source_chat_id INTEGER, dest_chat_id INTEGER, config TEXT DEFAULT '{}',
        status TEXT DEFAULT 'active', updated_at INTEGER)`,
);
db.run(
    `CREATE TABLE jobs (id INTEGER PRIMARY KEY, kind TEXT NOT NULL,
        input TEXT NOT NULL, tries INTEGER NOT NULL DEFAULT 0,
        due_at INTEGER NOT NULL, priority INTEGER NOT NULL DEFAULT 0)`,
);
db.run("INSERT INTO chats (chat_id, title) VALUES (-1, 'News'), (-2, 'Team')");
db.query("INSERT INTO settings VALUES ('me', ?)").run(
    JSON.stringify({ id: 9, username: "bot", at: Date.now() }),
);

let wakes; // delays the worker was woken with
let tasksDown;
let sent;
let refusals; // chat id -> the error a message to it throws
let copyError; // what every forward throws, if anything
let permissions; // of every group
let chatsDown;

const refuse = (code, description, parameters) =>
    Object.assign(new Error(description), { code, description, parameters });

const deliver = async (message) => {
    if (refusals[message.chat_id]) throw refusals[message.chat_id];
    sent.push(message);
};

// The query builder: any chain, ending in the chats table or in nothing.
const chain = () =>
    new Proxy(
        {},
        {
            get: (_, step) => {
                if (step === "then") return undefined;
                if (step === "all")
                    return async () =>
                        db
                            .query(
                                "SELECT chat_id AS chatId, title, username FROM chats",
                            )
                            .all();
                if (step === "run") return async () => [];
                return chain;
            },
        },
    );
const anything = new Proxy(() => {}, {
    get: (_, key) => (key === "then" ? undefined : anything),
    apply: () => anything,
});

mock.module("sdk", () => ({
    db: {
        run: async (sql, params) => ({ rows: db.query(sql).all(params ?? {}) }),
        all: async (sql, params) => db.query(sql).all(params ?? {}),
        select: chain,
        update: chain,
    },
    kv: {},
    tasks: {
        async enqueue(name, _input, { delay }) {
            if (tasksDown) throw new Error("refused");
            assert.equal(name, "runJobs");
            wakes.push(delay);
        },
    },
    api: {
        sendMessage: deliver,
        async copyMessage() {
            if (copyError) throw copyError;
        },
        async getChat({ chat_id }) {
            if (chatsDown) throw refuse(502, "Bad Gateway");
            return { id: chat_id, type: "supergroup", permissions };
        },
        getChatMember: async () => ({ status: "member" }),
    },
}));
mock.module("sdk/db", () =>
    Object.fromEntries(
        "and blob eq inArray index integer json sql table text uniqueIndex"
            .split(" ")
            .map((name) => [name, anything]),
    ),
);

const { fanOut } = await import("../tgcloud/lib/forwarding/forward.js");
const { enqueue } = await import("../tgcloud/lib/queue.js");
const { default: runJobs } = await import("../tgcloud/tasks/runJobs.js");
const { reconcileChat } = await import("../tgcloud/lib/access.js");

const KICKED = refuse(403, "Forbidden: bot was kicked from the group chat");
const removed = (id) => reconcileChat({ id }, { ok: false, status: "removed" });
const post = (chat) => fanOut({ chat: { id: chat }, message_id: 1, text: "x" });
const add = (id, userId, source, dest, status = "active") =>
    db
        .query(
            "INSERT INTO routes (id, user_id, source_chat_id, dest_chat_id, status) VALUES (?, ?, ?, ?, ?)",
        )
        .run(id, userId, source, dest, status);
const count = (status) =>
    db.query("SELECT count(*) AS n FROM routes WHERE status = ?").get(status).n;
const jobs = () =>
    db
        .query(
            "SELECT id, input, tries, due_at - unixepoch() AS wait FROM jobs ORDER BY id",
        )
        .all()
        .map((job) => ({ ...job, input: JSON.parse(job.input) }));
const isDue = () => db.run("UPDATE jobs SET due_at = unixepoch()");
const drain = async () => {
    for (let i = 0; i < 1000 && jobs().some((j) => j.wait <= 0); i++)
        await runJobs();
};
const message = (chat_id) => ({
    method: "sendMessage",
    params: { chat_id, text: "x" },
});
const recipients = () => new Set(sent.map((m) => m.chat_id)).size;

beforeEach(() => {
    db.run("DELETE FROM routes");
    db.run("DELETE FROM jobs");
    wakes = [];
    tasksDown = false;
    sent = [];
    refusals = {};
    copyError = KICKED;
    permissions = { can_send_messages: true };
    chatsDown = false;
    for (const level of ["info", "warn"]) console[level] = () => {};
});

test("a chat that breaks stops every route into it, once", async () => {
    for (let i = 1; i <= 5; i++) add(`mine${i}`, 1, -100 - i, -2);
    add("theirs", 2, -101, -2);
    add("paused", 1, -200, -2, "paused");

    await Promise.all([post(-101), post(-102)]);
    await removed(-2);

    assert.equal(count("active"), 0);
    assert.equal(count("paused"), 1, "a pause is the user's");
    assert.equal(jobs().length, 2);
    await drain();
    assert.equal(sent.length, 2, "one message per owner");
    assert.match(
        sent.find((m) => m.chat_id === 1).text,
        /there from <b>5 chats<\/b>/,
    );
});

test("a fan-out saves a notice for everything it stopped", async () => {
    for (let i = 0; i < 40; i++) add(`r${i}`, 1, -1, -300 - i);
    await post(-1);
    assert.equal(jobs().length, 40);
    await drain();
    assert.equal(sent.length, 40);
});

test("only a group that takes nothing stops a route", async () => {
    add("a", 1, -1, -2);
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
        db.run("UPDATE routes SET status = 'active'");
        db.run("DELETE FROM jobs");
        copyError = refuse(400, why);

        permissions = media;
        await post(-1);
        chatsDown = true;
        await post(-1);
        chatsDown = false;
        assert.equal(count("active"), 1, "it still takes photos");
        assert.equal(jobs().length, 0);

        permissions = closed;
        await post(-1);
        assert.equal(count("no_rights"), 1);
        assert.equal(jobs().length, 1);
    }
});

test("an owner is not told about their own chat with the bot", async () => {
    add("own", 7, -1, 7);
    await reconcileChat({ id: 7 }, { ok: false, status: "blocked" });
    assert.equal(count("blocked"), 1);
    assert.equal(jobs().length, 0);
});

test("two workers at once send everything, nobody twice", async () => {
    await enqueue(
        "call",
        Array.from({ length: 200 }, (_, i) => message(i + 1)),
    );
    await runJobs();
    assert.equal(sent.length, 5, "a batch at a time");
    assert.equal(wakes.length, 2, "a full batch wakes the next run");
    await Promise.all([drain(), drain()]);
    assert.equal(sent.length, 200);
    assert.equal(recipients(), 200);
    assert.equal(jobs().length, 0);
});

test("a notice goes ahead of a broadcast already waiting", async () => {
    await enqueue(
        "call",
        Array.from({ length: 20 }, (_, i) => message(i + 1)),
        { priority: 1 },
    );
    db.run("UPDATE jobs SET due_at = due_at - 60");
    await enqueue("call", [message(99)]);
    await runJobs();
    assert.ok(sent.some((m) => m.chat_id === 99));
    await drain();
    assert.equal(recipients(), 21);
});

test("flood control waits as told and costs no try; a refusal is final", async () => {
    refusals[1] = refuse(429, "Too Many Requests", { retry_after: 700 });
    refusals[2] = refuse(403, "Forbidden: bot was blocked by the user");
    await enqueue("call", [message(1), message(2)]);
    await runJobs();
    const [job, ...rest] = jobs();
    assert.equal(rest.length, 0);
    assert.equal(job.input.params.chat_id, 1);
    assert.equal(job.tries, 0);
    assert.ok(job.wait > 690);
});

test("a passing fault is retried, but not for ever", async () => {
    for (const fault of [refuse(502, "Bad Gateway"), new Error("network")]) {
        sent = [];
        refusals = { 5: fault };
        await enqueue("call", [message(5)]);
        for (let tries = 1; tries <= 4; tries++) {
            await runJobs();
            assert.equal(jobs()[0].tries, tries);
            assert.ok(jobs()[0].wait > 50, "not before the lease ends");
            isDue();
        }
        refusals = {};
        await runJobs();
        assert.equal(jobs().length, 0);
        assert.equal(sent.length, 0);

        refusals = { 5: fault };
        await enqueue("call", [message(5)]);
        await runJobs();
        refusals = {};
        isDue();
        await runJobs();
        assert.equal(sent.length, 1);
    }
});

test("a job waits for its delay, and survives a refused task", async () => {
    tasksDown = true;
    await enqueue("call", [message(1)], { delay: 200_000 });
    await runJobs();
    assert.equal(sent.length, 0);
    isDue();
    await runJobs();
    assert.equal(sent.length, 1);
});

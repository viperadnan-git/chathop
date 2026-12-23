// Who gets saved as a user, and what is known about them.

import { test } from "bun:test";
import assert from "node:assert/strict";
import { addChat, addRoute, message } from "./helpers/data.js";
import { respond, sent, setup, sqlite } from "./helpers/sdk.js";

const store = await import("../tgcloud/lib/store.js");
const { default: onMessage } = await import("../tgcloud/handlers/message.js");
const { default: onMember } = await import(
    "../tgcloud/handlers/my_chat_member.js"
);
const { default: bootstrap } = await import(
    "../tgcloud/endpoints/bootstrap.js"
);

setup();

const ANN = {
    id: 1,
    first_name: "Ann",
    last_name: "Lee",
    username: "ann",
    language_code: "en",
};
const userOf = (id) =>
    sqlite
        .query(
            `SELECT name, username, lang, status, prefs,
                    unixepoch() - last_seen_at AS ago
             FROM users WHERE user_id = ?`,
        )
        .get(id);
const say = (from, over = { text: "hi" }) =>
    onMessage(message(from.id, { from, ...over }));
const member = (status) =>
    onMember({
        chat: { ...ANN, type: "private" },
        from: ANN,
        new_chat_member: { status },
    });
const age = (seconds) =>
    sqlite.run("UPDATE users SET last_seen_at = unixepoch() - ?", [seconds]);

test("a private message saves its sender; a group's does not", async () => {
    await say(ANN);
    const { ago, ...user } = userOf(1);
    assert.deepEqual(user, {
        name: "Ann Lee",
        username: "ann",
        lang: "en",
        status: "active",
        prefs: "{}",
    });
    assert.ok(ago <= 1);
    await onMessage(message(-5, { from: { id: 2 }, text: "hi" }));
    assert.equal(userOf(2), null);
});

test("last seen moves once a day, a new name at once", async () => {
    await say(ANN);
    age(3600);
    await say(ANN);
    assert.ok(userOf(1).ago >= 3600);

    await say({ ...ANN, username: undefined });
    assert.equal(userOf(1).username, null);
    assert.ok(userOf(1).ago <= 1);

    age(90_000);
    // A client may leave the language out; that is not a change.
    await say({ ...ANN, language_code: undefined });
    assert.ok(userOf(1).ago <= 1);
    assert.equal(userOf(1).lang, "en");
});

test("a block and a return change the status, not last seen", async () => {
    await member("kicked");
    assert.equal(userOf(1).status, "blocked");
    assert.equal(userOf(1).ago, null);

    await say(ANN);
    assert.equal(userOf(1).status, "active");
    age(3600);
    await member("kicked");
    assert.equal(userOf(1).status, "blocked");
    await member("member");
    assert.equal(userOf(1).status, "active");
    assert.ok(userOf(1).ago >= 3600);
});

test("opening the app proves a person can be messaged only if it says so", async () => {
    const open = (user) => bootstrap({}, { initData: { user } });
    await open(ANN);
    assert.equal(userOf(1).status, "never_messaged");
    await open({ ...ANN, allows_write_to_pm: true });
    assert.equal(userOf(1).status, "active");
    await open(ANN);
    assert.equal(userOf(1).status, "active");
});

test("the reply goes first, and its failure does not lose the user", async () => {
    let savedBefore;
    respond("sendMessage", () => {
        savedBefore = userOf(1) !== null;
        throw new Error("network");
    });
    await assert.rejects(say(ANN, { text: "/help" }), /network/);
    assert.equal(savedBefore, false);
    assert.equal(userOf(1).status, "active");
});

test("a user that cannot be saved is still answered", async () => {
    respond("sendMessage", {});
    sqlite.run("ALTER TABLE users RENAME TO away");
    try {
        await say(ANN, { text: "/help" });
    } finally {
        sqlite.run("ALTER TABLE away RENAME TO users");
    }
    assert.equal(sent("sendMessage").length, 1);
});

test("the backfill adds who is missing and leaves the rest alone", async () => {
    await say(ANN);
    addRoute("a", 1, -1, -2);
    addRoute("b", 2, -1, -2);
    addRoute("c", 2, -1, -3);
    addRoute("d", 3, -1, -2);
    addChat(1, { title: "Old name", type: "private" });
    addChat(3, { title: "Cy", type: "private", facts: { block: "blocked" } });
    addChat(4, { title: "Di", type: "private", facts: { canPost: true } });
    addChat(-1, { title: "A channel" });
    sqlite.run("UPDATE routes SET created_at = 1000 WHERE id = 'c'");

    assert.equal(await store.backfillUsers(), 3);
    assert.equal(await store.backfillUsers(), 0);

    assert.equal(userOf(1).name, "Ann Lee");
    assert.deepEqual(
        sqlite
            .query(
                "SELECT user_id AS id, name, status FROM users WHERE user_id > 1 ORDER BY id",
            )
            .all(),
        [
            { id: 2, name: null, status: "active" },
            { id: 3, name: "Cy", status: "blocked" },
            { id: 4, name: "Di", status: "active" },
        ],
    );
    const { since } = sqlite
        .query("SELECT created_at AS since FROM users WHERE user_id = 2")
        .get();
    assert.equal(since, 1000);
});

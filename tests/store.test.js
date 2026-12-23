// The queries whose WHERE clause is the logic.

import { test } from "bun:test";
import assert from "node:assert/strict";
import { addChat, addRoute, statusOf } from "./helpers/data.js";
import { setup, sqlite } from "./helpers/sdk.js";

const store = await import("../tgcloud/lib/store.js");

setup();

test("a migration survives rows already under the new id", async () => {
    addChat(-2, { title: "Old", type: "group" });
    addChat(-1002, { title: "New", type: "supergroup" });
    addRoute("old", 1, -1, -2);
    addRoute("new", 1, -1, -1002);
    addRoute("source", 1, -2, -3);
    addRoute("theirs", 2, -1, -2);
    // Both sides announce it, so it runs twice.
    await store.migrateChat(-2, -1002);
    await store.migrateChat(-2, -1002);

    const rows = sqlite
        .query(
            "SELECT user_id AS user, source_chat_id AS source, dest_chat_id AS dest FROM routes ORDER BY user, source DESC",
        )
        .all();
    assert.deepEqual(rows, [
        { user: 1, source: -1, dest: -1002 },
        { user: 1, source: -1002, dest: -3 },
        { user: 2, source: -1, dest: -1002 },
    ]);
    assert.deepEqual(sqlite.query("SELECT chat_id AS id FROM chats").all(), [
        { id: -1002 },
    ]);
    assert.equal(await store.movedTo(-2), -1002);
    assert.equal(await store.movedTo(-3), -3);
});

test("a forward restarts only when both its ends work", async () => {
    addChat(-1, { facts: { block: "removed", canPost: false } });
    addChat(-2, { facts: { canPost: true } });
    addRoute("source gone", 1, -1, -2, { status: "removed" });
    addRoute("fine", 1, -3, -2, { status: "removed" });
    addRoute("paused", 1, -4, -2, { status: "paused" });
    addRoute("needs a send", 1, -5, -2, { status: "deactivated" });

    assert.equal(await store.reviveRoutesForChat(-2), 1);
    assert.equal(statusOf("fine"), "active");
    assert.equal(statusOf("source gone"), "removed");
    assert.equal(statusOf("paused"), "paused");
    assert.equal(statusOf("needs a send"), "deactivated");

    await store.notePostRights(-1, { ok: true });
    assert.equal(await store.reviveRoutesForChat(-1), 1);
    assert.equal(statusOf("source gone"), "active");
});

test("a chat that cannot be posted to still works as a source", async () => {
    addRoute("into", 1, -1, -2);
    addRoute("out of", 1, -2, -3);
    const stop = (scope) => store.stopRoutesForChat(-2, "no_rights", scope);
    assert.deepEqual(
        (await stop("destination")).map((r) => r.id),
        ["into"],
    );
    assert.deepEqual(await stop("destination"), [], "reported once");
    assert.deepEqual(
        (await stop("any")).map((r) => r.id),
        ["out of"],
    );
});

test("a new name keeps the photo and what is known", async () => {
    addChat(-1, { title: "Old", facts: { canPost: true } });
    await store.savePhoto(-1, "p", new Uint8Array([7]));
    const photoId = await store.saveChat({
        id: -1,
        title: "New",
        type: "channel",
    });
    assert.equal(photoId, "p");
    const chat = sqlite.query("SELECT title, facts, photo FROM chats").get();
    assert.equal(chat.title, "New");
    assert.equal(chat.photo.length, 1);
    assert.equal(JSON.parse(chat.facts).canPost, true);
});

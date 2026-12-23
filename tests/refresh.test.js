// Refresh asks Telegram about each chat. Only a sure answer may stop a route.

import { beforeEach, test } from "bun:test";
import assert from "node:assert/strict";
import { addRoute, statusOf } from "./helpers/data.js";
import { BOT, refuse, respond, setup } from "./helpers/sdk.js";

const { refreshFor } = await import("../tgcloud/lib/refresh.js");
const { default: onMember } = await import(
    "../tgcloud/handlers/my_chat_member.js"
);
const store = await import("../tgcloud/lib/store.js");

setup();

let chats; // id -> what getChat answers, if not a plain supergroup
let members; // id -> what getChatMember answers about the bot

beforeEach(() => {
    chats = {};
    members = {};
    respond(
        "getChat",
        ({ chat_id }) => chats[chat_id] ?? { id: chat_id, type: "supergroup" },
    );
    respond("getChatMember", ({ chat_id, user_id }) => {
        assert.equal(user_id, BOT.id);
        return members[chat_id] ?? { status: "member" };
    });
});

test("an answer that proves nothing stops nothing", async () => {
    addRoute("r", 1, -1, -2);
    for (const fault of [
        refuse(429, "Too Many Requests: retry after 3", { retry_after: 3 }),
        refuse(502, "Bad Gateway"),
        new Error("network"),
    ]) {
        chats = {};
        members = { [-1]: fault, [-2]: fault };
        assert.equal((await refreshFor(1)).stopped, 0);
        chats = { [-1]: fault, [-2]: fault };
        assert.equal((await refreshFor(1)).stopped, 0);
        assert.equal(statusOf("r"), "active");
    }
});

test("a chat that is gone stops everyone's forwards through it", async () => {
    addRoute("mine", 1, -1, -2);
    addRoute("theirs", 2, -3, -2);
    addRoute("unrelated", 1, -4, -5);
    chats = { [-2]: refuse(400, "Bad Request: chat not found") };
    const { stopped, unreachable } = await refreshFor(1);
    assert.equal(stopped, 2);
    assert.deepEqual(unreachable, [-2]);
    assert.equal(statusOf("mine"), "gone");
    assert.equal(statusOf("theirs"), "gone");
    assert.equal(statusOf("unrelated"), "active");
});

test("a public source the bot was removed from is noticed", async () => {
    addRoute("r", 1, -1, -2);
    members = { [-1]: { status: "kicked" } };
    await refreshFor(1);
    assert.equal(statusOf("r"), "removed");
});

test("what works again restarts, a pause does not", async () => {
    addRoute("fixed", 1, -1, -2, { status: "removed" });
    addRoute("paused", 1, -1, -3, { status: "paused" });
    addRoute("needs a send", 1, -1, -4, { status: "never_messaged" });
    addRoute("half", 1, -5, -2, { status: "removed" });
    members = { [-5]: { status: "left" } };
    assert.equal((await refreshFor(1)).revived, 1);
    assert.equal(statusOf("fixed"), "active");
    assert.equal(statusOf("paused"), "paused");
    assert.equal(statusOf("needs a send"), "never_messaged");
    assert.equal(statusOf("half"), "removed");
});

test("a chat that moved is checked under its new id", async () => {
    addRoute("r", 1, -1, -2);
    chats = {
        [-2]: refuse(400, "Bad Request: group chat was upgraded", {
            migrate_to_chat_id: -1002,
        }),
    };
    assert.equal((await refreshFor(1)).failed, 0);
    assert.equal((await store.listRoutes(1))[0].destChatId, -1002);
    assert.equal(statusOf("r"), "active");
});

test("losing and regaining a chat stops and restarts it", async () => {
    addRoute("r", 1, -1, -2);
    const now = (status, over) =>
        onMember({
            chat: { id: -2, type: "channel", title: "Team" },
            new_chat_member: { status, ...over },
        });
    await now("administrator", { can_post_messages: false });
    assert.equal(statusOf("r"), "no_rights");
    await now("administrator", { can_post_messages: true });
    assert.equal(statusOf("r"), "active");
    await now("kicked");
    assert.equal(statusOf("r"), "removed");
});

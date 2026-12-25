// Rows and updates for the tests that use ./sdk.js.

import { sqlite } from "./sdk.js";

export function addChat(chatId, { title, type = "channel", facts } = {}) {
    sqlite
        .query(
            "INSERT INTO chats (chat_id, title, type, facts) VALUES (?, ?, ?, ?)",
        )
        .run(chatId, title ?? null, type, facts ? JSON.stringify(facts) : null);
}

export function addRoute(
    id,
    userId,
    source,
    dest,
    { status = "active", config = {} } = {},
) {
    sqlite
        .query(
            `INSERT INTO routes (id, user_id, source_chat_id, dest_chat_id, status, config)
             VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .run(id, userId, source, dest, status, JSON.stringify(config));
}

export const statusOf = (id) =>
    sqlite.query("SELECT status FROM routes WHERE id = ?").get(id)?.status;

let lastId = 0;

/** A message update; `chat` is an id, and `over` anything else it carries. */
export const message = (chat, over = { text: "hello" }) => ({
    message_id: ++lastId,
    date: Math.floor(Date.now() / 1000),
    chat: { id: chat, type: chat > 0 ? "private" : "supergroup" },
    ...over,
});

/** A press of an inline button by `from`, on a message in their own chat. */
export const press = (from, data) => ({
    id: "q",
    from: { id: from },
    data,
    message: { message_id: 5, chat: { id: from } },
});

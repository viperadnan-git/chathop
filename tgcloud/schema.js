import {
    blob,
    index,
    integer,
    json,
    sql,
    table,
    text,
    uniqueIndex,
} from "sdk/db";

// Open to everyone: routes belong to the user who added them, not to the bot.
// `settings.admin` is only whoever administers the bot itself.
// No foreign keys: the runtime runs with them off (see AGENTS.md).
//
// Keeping migrations rare, given what this platform charges for each kind:
//   new table / column / index — safe, applied together, no thought needed
//   dropping anything          — `.deprecated()`, confirmed one at a time
//   changing a column's TYPE   — manual, by hand, with raw SQL
// So: types are the only decisions worth agonising over, and adding later is
// free — which is the reason nothing here is pre-created "for later".
//   1. Per-route settings grow inside `config`, never as new columns.
//   2. Any column added later must be nullable or carry a default.
//   3. Anything with an open-ended set of values is TEXT, not an enum.

export const settings = table("settings", {
    key: text("key").primaryKey(),
    value: text("value").notNull(),
});

export const chats = table("chats", {
    chatId: integer("chat_id").primaryKey(),
    title: text("title"),
    username: text("username"),
    type: text("type"),
    photo: blob("photo"),
    photoId: text("photo_id"),
    // What we last learned, beyond name and picture — absent means never:
    //   { canPost, block, at }   can the bot post, why not, when we checked
    // One JSON column by rule 1 above: the set of facts here is open-ended.
    facts: json("facts"),
});

// People who use the bot. `chats` holds the places a route can touch, so a
// person may be in both.
export const users = table(
    "users",
    {
        // Also the id of their private chat.
        userId: integer("user_id").primaryKey(),
        name: text("name"),
        username: text("username"),
        lang: text("lang"), // language_code, as Telegram sends it
        // 'active', or why a message cannot reach them, named as in lib/shared/health.js.
        status: text("status").notNull().default("active"),
        // Their own choices, such as opt-outs.
        prefs: json("prefs").notNull().default({}),
        // To the day: see store.saveUser. Null: known, but not seen yet.
        lastSeenAt: integer("last_seen_at", { mode: "timestamp" }),
        createdAt: integer("created_at", { mode: "timestamp" }).default(
            sql`(unixepoch())`,
        ),
    },
    // Who a broadcast goes to. SQLite uses it only for a query that says this
    // in the same words: AUDIENCE in lib/broadcast.js.
    (t) => ({
        audience: index("idx_users_audience")
            .on(t.userId)
            .where(
                sql`status = 'active' AND json_extract(prefs, '$.announcements') IS NOT 0`,
            ),
    }),
);

// A message the admin sends to everyone. Its place in the list of users is in
// its job, not here.
export const broadcasts = table("broadcasts", {
    id: text("id").primaryKey(),
    createdBy: integer("created_by").notNull(),
    fromChatId: integer("from_chat_id").notNull(),
    messageId: integer("message_id").notNull(),
    // 'draft' | 'sending' | 'done' | 'cancelled' | 'failed'
    status: text("status").notNull().default("draft"),
    sent: integer("sent").notNull().default(0),
    failed: integer("failed").notNull().default(0),
    createdAt: integer("created_at", { mode: "timestamp" }).default(
        sql`(unixepoch())`,
    ),
    finishedAt: integer("finished_at", { mode: "timestamp" }),
});

// Work for tasks/runJobs. A row is deleted once its job is done.
export const jobs = table(
    "jobs",
    {
        id: integer("id").primaryKey(),
        // A handler in tasks/runJobs.js.
        kind: text("kind").notNull(),
        // Jobs of one lane run one at a time, in order. Null: on its own.
        lane: text("lane"),
        seq: integer("seq").notNull().default(0), // place in it, lowest first
        input: json("input").notNull(),
        priority: integer("priority").notNull().default(0), // lowest first
        tries: integer("tries").notNull().default(0),
        // Runs of this try so far: above 1, an earlier one was killed.
        started: integer("started").notNull().default(0),
        // Unix seconds. Null: waiting for its turn in the lane.
        dueAt: integer("due_at"),
        expiresAt: integer("expires_at"), // unix seconds; null: never
    },
    // Partial, so a long line costs the worker nothing.
    (t) => ({
        due: index("idx_jobs_due")
            .on(t.priority, t.dueAt)
            .where(sql`due_at IS NOT NULL`),
        byLane: index("idx_jobs_lane")
            .on(t.lane, t.dueAt, t.seq)
            .where(sql`lane IS NOT NULL`),
    }),
);

export const routes = table(
    "routes",
    {
        // TEXT, not autoincrement: an opaque id can be minted anywhere, and two
        // instances' rows never collide. A type change is the costly migration.
        id: text("id").primaryKey(),
        userId: integer("user_id").notNull(),
        sourceChatId: integer("source_chat_id").notNull(),
        destChatId: integer("dest_chat_id").notNull(),
        config: json("config").notNull().default({}),
        // Goes up with each edit by its owner: a save names the one it saw.
        version: integer("version").notNull().default(0),
        // 'active' | 'paused' | a stopped reason from lib/shared/health.js.
        status: text("status").notNull().default("active"),
        forwarded: integer("forwarded").notNull().default(0),
        lastForwardedAt: integer("last_forwarded_at", { mode: "timestamp" }),
        createdAt: integer("created_at", { mode: "timestamp" }).default(
            sql`(unixepoch())`,
        ),
        updatedAt: integer("updated_at", { mode: "timestamp" }).default(
            sql`(unixepoch())`,
        ),
    },
    (t) => ({
        pair: uniqueIndex("uidx_routes_pair").on(
            t.userId,
            t.sourceChatId,
            t.destChatId,
        ),
        bySource: index("idx_routes_source").on(t.sourceChatId, t.status),
        byUser: index("idx_routes_user").on(t.userId),
    }),
);

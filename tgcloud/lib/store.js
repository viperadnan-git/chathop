import { db, kv } from "sdk";
import { and, eq, inArray, sql } from "sdk/db";
import { chats, routes, settings } from "../schema.js";
import { newId } from "./id.js";
import { moveLane } from "./queue.js";
import { ABSENT, brokenEnds } from "./shared/health.js";
import { bump, hourOf, merge } from "./shared/stats.js";
import { chatTitle } from "./shared/text.js";

// --- settings --------------------------------------------------------------

export async function getSetting(key) {
    const row = await db
        .select()
        .from(settings)
        .where(eq(settings.key, key))
        .get();
    return row?.value;
}

export async function setSetting(key, value) {
    accessMemo = undefined;
    await db
        .insert(settings)
        .values({ key, value })
        .onConflictDoUpdate({ target: settings.key, set: { value } })
        .run();
}

export const botFacts = async () => (await access()).me;

export const saveBotFacts = (facts) => setSetting("me", JSON.stringify(facts));

// Nothing survives an invocation, so this cannot go stale between requests.
let accessMemo;

export function access() {
    // The promise, not the value: concurrent callers share the one query.
    accessMemo ??= readAccess().catch((error) => {
        accessMemo = undefined;
        throw error;
    });
    return accessMemo;
}

async function readAccess() {
    // 'me' rides along: every launch wants it too, and it is the same table.
    const rows = await db.all(
        "SELECT key, value FROM settings WHERE key IN ('private', 'admin', 'me')",
    );
    const value = Object.fromEntries(rows.map((r) => [r.key, r.value]));
    return {
        private: value.private === "1",
        admin: value.admin === undefined ? undefined : Number(value.admin),
        me: value.me ? safeParse(value.me) : undefined,
    };
}

export async function getAdmin() {
    return (await access()).admin;
}

export const setAdmin = (userId) => setSetting("admin", String(userId));

/** True if nobody ran the bot and this person does now. One statement, so of
 * two at once only one gets it. */
export async function claimAdmin(userId) {
    accessMemo = undefined;
    const { rowsAffected } = await db.run(
        `INSERT INTO settings (key, value) VALUES ('admin', :id)
         ON CONFLICT (key) DO NOTHING`,
        { ":id": String(userId) },
    );
    return rowsAffected > 0;
}

export const isPrivate = async () => (await access()).private;

/** Private mode is on, and this is not the admin. */
export async function isShutOut(userId) {
    const { private: locked, admin } = await access();
    return locked && userId !== admin;
}

export const setPrivate = (on) => setSetting("private", on ? "1" : "0");

// --- chats -----------------------------------------------------------------

export async function saveChat(chat) {
    const row = {
        chatId: chat.id,
        title: chatTitle(chat, null),
        username: chat.username ?? null,
        type: chat.type ?? null,
    };
    // No photo columns, so the upsert leaves a stored avatar alone — and
    // answers with it, which saves capturePhoto a read.
    const [back] = await db
        .insert(chats)
        .values(row)
        .onConflictDoUpdate({ target: chats.chatId, set: row })
        .returning({ photoId: chats.photoId })
        .run();
    return back?.photoId ?? null;
}

/**
 * Merges rather than replaces: a rename and a demotion arrive as different
 * updates. json_patch drops any key given as null.
 */
async function noteChat(chatId, patch) {
    if (!patch) return;
    await db.run(
        `UPDATE chats SET facts = json_patch(coalesce(facts, '{}'), :patch)
      WHERE chat_id = :chat`,
        {
            ":patch": JSON.stringify({
                ...patch,
                at: Math.floor(Date.now() / 1000),
            }),
            ":chat": chatId,
        },
    );
}

export const notePostRights = (chatId, verdict) =>
    verdict &&
    noteChat(chatId, {
        canPost: verdict.ok,
        block: verdict.ok ? null : (verdict.status ?? null),
    });

export async function savePhoto(chatId, photoId, photo) {
    await db
        .update(chats)
        .set({ photoId, photo })
        .where(eq(chats.chatId, chatId))
        .run();
}

export async function chatPhotoIds(chatIds) {
    if (!chatIds.length) return [];
    return db
        .select({ chatId: chats.chatId, photoId: chats.photoId })
        .from(chats)
        .where(inArray(chats.chatId, chatIds))
        .all();
}

export async function chatPhotoBytes(chatIds) {
    if (!chatIds.length) return [];
    return db
        .select({
            chatId: chats.chatId,
            photo: chats.photo,
            photoId: chats.photoId,
        })
        .from(chats)
        .where(inArray(chats.chatId, chatIds))
        .all();
}

// Never `select()`: that would carry every avatar out to label a list.
const NAMES = {
    chatId: chats.chatId,
    title: chats.title,
    username: chats.username,
};

// What judging a route's ends needs on top of a label.
const ENDS = { ...NAMES, type: chats.type, facts: chats.facts };

const chatName = (chat, chatId) =>
    chat?.title || (chat?.username ? `@${chat.username}` : String(chatId));

async function chatLookup(chatIds, columns) {
    const rows = await db
        .select(columns)
        .from(chats)
        .where(inArray(chats.chatId, [...new Set(chatIds)]))
        .all();
    const byId = new Map(rows.map((c) => [c.chatId, c]));
    return { byId, name: (id) => chatName(byId.get(id), id) };
}

/** What to call each of those chats, as a lookup. */
export const chatNames = async (chatIds) =>
    (await chatLookup(chatIds, NAMES)).name;

// --- users -----------------------------------------------------------------

/**
 * `status`: what this contact proved, or undefined for nothing. `seen`: false
 * when it was not them using the bot. Writes only news, or a last_seen_at over
 * a day old. Never throws: what they asked for matters more.
 */
export async function saveUser(user, { status = null, seen = true } = {}) {
    try {
        await db.run(
            `INSERT INTO users (user_id, name, username, lang, status, last_seen_at)
             VALUES (:id, :name, :username, :lang,
                     coalesce(:status, 'never_messaged'),
                     CASE WHEN :seen THEN unixepoch() END)
             ON CONFLICT (user_id) DO UPDATE SET
                 name = excluded.name,
                 username = excluded.username,
                 lang = coalesce(excluded.lang, lang),
                 status = coalesce(:status, status),
                 last_seen_at = coalesce(excluded.last_seen_at, last_seen_at)
             WHERE name IS NOT excluded.name
                OR username IS NOT excluded.username
                OR lang IS NOT coalesce(excluded.lang, lang)
                OR status IS NOT coalesce(:status, status)
                OR excluded.last_seen_at - coalesce(last_seen_at, 0) > 86400`,
            {
                ":id": user.id,
                ":name": chatTitle(user, null),
                ":username": user.username ?? null,
                ":lang": user.language_code ?? null,
                ":status": status,
                ":seen": seen ? 1 : 0,
            },
        );
    } catch (error) {
        console.warn(`could not save a user: ${error?.message}`);
    }
}

/** shortcut: reads the whole table, index username past some 30,000 users. */
export async function userIdOf(username) {
    const [row] = await db.all(
        `SELECT user_id AS id FROM users WHERE username = :name COLLATE NOCASE
         ORDER BY last_seen_at DESC LIMIT 1`,
        { ":name": username },
    );
    return row?.id;
}

/** Adds the people known only from their routes or private chat. */
export async function backfillUsers() {
    const { rowsAffected } = await db.run(
        `INSERT INTO users (user_id, name, username, status, created_at)
         SELECT p.id, c.title, c.username,
                coalesce(json_extract(c.facts, '$.block'), 'active'),
                coalesce(min(p.since), unixepoch())
         FROM (SELECT user_id AS id, created_at AS since FROM routes
               UNION ALL
               SELECT chat_id, NULL FROM chats WHERE type = 'private') p
         LEFT JOIN chats c ON c.chat_id = p.id
         GROUP BY p.id
         ON CONFLICT (user_id) DO NOTHING`,
    );
    return rowsAffected;
}

// --- kv ------------------------------------------------------------------

// compareAndSwap, not get-then-set: a kv read may lag a write, and a stale
// read would drop a change made a moment before. `next` returns undefined to
// leave the value alone; `current`, when given, is a value already read.
// Returns the value that was there before.
async function swap(key, next, ttl, current) {
    if (current === undefined) current = await kv.get(key);
    for (;;) {
        const value = next(current);
        if (value === undefined) return current;
        const result = await kv.compareAndSwap(key, current, value, { ttl });
        if (result.ok) return current;
        current = result.value;
    }
}

// --- the chat picker's scratch pad --------------------------------------

/** An abandoned pick should not greet someone days later. */
const PICK_TTL = 30 * 60;

const pickKey = (userId) => `pick:${userId}`;

// A cleared field is undefined, so it drops out of the stored JSON.
const touch = (userId, set) =>
    swap(pickKey(userId), (current) => ({ ...current, ...set }), PICK_TTL);

export const setPick = (userId, role, chat, name) =>
    touch(
        userId,
        role === "source"
            ? { sourceChatId: chat.id, sourceName: name, error: undefined }
            : { destChatId: chat.id, destName: name, error: undefined },
    );

/** Opening the picker forgets that end; re-picking it would otherwise be
 * no change at all, and the app would wait for ever. */
export const clearRole = (userId, role) =>
    touch(
        userId,
        role === "source"
            ? {
                  sourceChatId: undefined,
                  sourceName: undefined,
                  error: undefined,
              }
            : { destChatId: undefined, destName: undefined, error: undefined },
    );

export const failPick = (userId, error) => touch(userId, { error });

export const clearPick = (userId) => kv.delete(pickKey(userId));

export async function readPick(userId) {
    const pick = await kv.get(pickKey(userId));
    if (!pick) return undefined;
    const [sourceChatId, destChatId] = await Promise.all([
        movedTo(pick.sourceChatId),
        movedTo(pick.destChatId),
    ]);
    return { ...pick, sourceChatId, destChatId };
}

// --- album parts waiting to go out as one group ----------------------------
// A part is stored under its own key (one message stays well under kv's 64 KB;
// ten with long captions may not), and its id joins the album's list.

// Seconds. Outlasts the flush's retries; a lane held for an album lets go by then.
export const ALBUM_TTL = 300;

const albumKey = (msg) => `album:${msg.chat.id}:${msg.media_group_id}`;

/** Returns the album's key when this part starts a group: its flush is due. */
export async function holdAlbumPart(msg) {
    const key = albumKey(msg);
    await kv.set(`${key}:${msg.message_id}`, msg, { ttl: ALBUM_TTL });
    const before = await swap(
        key,
        (c) => ({ ids: [...(c?.ids ?? []), msg.message_id], at: Date.now() }),
        ALBUM_TTL,
    );
    return before?.ids?.length ? undefined : key;
}

export const albumState = (key) => kv.get(key, { consistent: true });

/** The group's parts in order. They stay held. */
export async function albumParts(key, { ids }) {
    const parts = await kv.getMany(
        [...ids].sort((a, b) => a - b).map((id) => `${key}:${id}`),
        { consistent: true },
    );
    return parts.filter(Boolean); // expired: the flush ran later than the TTL
}

/** Lets go of the parts in `state`, as read. Returns how many others still
 * wait: they arrived meanwhile. */
export async function dropAlbumParts(key, state) {
    const left = (c) => (c?.ids ?? []).filter((id) => !state.ids.includes(id));
    const before = await swap(
        key,
        (c) => (c?.ids?.length ? { ...c, ids: left(c) } : undefined),
        ALBUM_TTL,
        state,
    );
    return left(before).length;
}

// --- routes ----------------------------------------------------------------

// In private mode only the admin's routes fire. A stranger's go quiet rather
// than being deleted, so unlocking restores them.
const FIRES = `r.status = 'active'
        AND ((SELECT value FROM settings WHERE key = 'private') IS NOT '1'
             OR r.user_id = CAST((SELECT value FROM settings WHERE key = 'admin') AS INTEGER))`;

/** The hot path: one query per message, so private mode is folded in. */
export async function activeRoutes(sourceChatId) {
    const rows = await db.all(
        `SELECT r.id            AS id,
            r.user_id       AS userId,
            r.dest_chat_id  AS destChatId,
            r.config        AS config
       FROM routes r
      WHERE r.source_chat_id = :chat
        AND ${FIRES}`,
        { ":chat": sourceChatId },
    );

    return rows.map((row) => ({
        ...row,
        config:
            typeof row.config === "string" ? safeParse(row.config) : row.config,
    }));
}

const safeParse = (text) => {
    try {
        return JSON.parse(text);
    } catch {
        return {};
    }
};

/** Does that route still send into that chat? Asked of a forward that waited. */
export async function stillFires(id, destChatId) {
    const rows = await db.all(
        `SELECT 1 FROM routes r
      WHERE r.id = :id AND r.dest_chat_id = :dest AND ${FIRES}`,
        { ":id": id, ":dest": destChatId },
    );
    return rows.length > 0;
}

export async function listRoutes(userId) {
    return db
        .select()
        .from(routes)
        .where(eq(routes.userId, userId))
        .orderBy(routes.sourceChatId, routes.id)
        .all();
}

export const listRoutesWithNames = async (userId) =>
    named(await listRoutes(userId));

export async function getRouteWithNames(userId, id) {
    const row = await getUserRoute(userId, id);
    return row ? (await named([row]))[0] : undefined;
}

export async function countRoutes(userId) {
    const [{ n }] = await db.all(
        "SELECT count(*) AS n FROM routes WHERE user_id = :user",
        { ":user": userId },
    );
    return n;
}

/** Two lookups rather than a self-join: `sdk/db` documents no `alias`. */
async function named(rows) {
    if (rows.length === 0) return [];

    const { byId, name } = await chatLookup(
        rows.flatMap((r) => [r.sourceChatId, r.destChatId]),
        ENDS,
    );

    return rows.map((r) => ({
        ...r,
        sourceName: name(r.sourceChatId),
        destName: name(r.destChatId),
        broken: brokenEnds(
            byId.get(r.sourceChatId),
            byId.get(r.destChatId),
        ).map((end) => {
            const id = end === "source" ? r.sourceChatId : r.destChatId;
            return {
                end,
                chatId: id,
                name: name(id),
                type: byId.get(id)?.type ?? null,
            };
        }),
    }));
}

/** The two chats a route runs between, as the facts recorded for them. */
export async function endsOf(route) {
    const { byId, name } = await chatLookup(
        [route.sourceChatId, route.destChatId],
        ENDS,
    );
    return {
        source: byId.get(route.sourceChatId),
        dest: byId.get(route.destChatId),
        name,
    };
}

export async function getUserRoute(userId, id) {
    return db
        .select()
        .from(routes)
        .where(and(eq(routes.userId, userId), eq(routes.id, id)))
        .get();
}

/** The user's route between those two chats, if there is one. */
export const findRoute = (userId, sourceChatId, destChatId) =>
    db
        .select()
        .from(routes)
        .where(
            and(
                eq(routes.userId, userId),
                eq(routes.sourceChatId, sourceChatId),
                eq(routes.destChatId, destChatId),
            ),
        )
        .get();

export async function createRoute(userId, sourceChatId, destChatId) {
    const existing = await findRoute(userId, sourceChatId, destChatId);
    if (existing) return { created: false, route: existing };

    try {
        const [route] = await db
            .insert(routes)
            .values({ id: newId(), userId, sourceChatId, destChatId })
            .returning()
            .run();
        return { created: true, route };
    } catch (error) {
        // Made between the look and the insert: a double tap, or a job run twice.
        const raced = await findRoute(userId, sourceChatId, destChatId);
        if (!raced) throw error;
        return { created: false, route: raced };
    }
}

/** `version`: the one the caller saw. Nothing is written, and nothing
 * returned, if the route has been edited since. */
export async function updateRoute(id, patch, version) {
    const [row] = await db
        .update(routes)
        .set({
            ...patch,
            updatedAt: new Date(),
            version: sql`${routes.version} + 1`,
        })
        .where(and(eq(routes.id, id), eq(routes.version, version)))
        .returning()
        .run();
    return row;
}

/** Everyone's active routes for that chat. Losing the right to send breaks a
 * destination but not a source; losing membership breaks both. Returns what it
 * stopped, so of several failures at once only one reports it. */
export async function stopRoutesForChat(chatId, status, scope = "any") {
    const { rows } = await db.run(
        `UPDATE routes SET status = :status, updated_at = unixepoch()
     WHERE status = 'active' AND ${SCOPES[scope]}
     RETURNING id, user_id AS userId, source_chat_id AS sourceChatId,
               dest_chat_id AS destChatId`,
        { ":chat": chatId, ":status": status },
    );
    return rows;
}

// What being back in a chat contradicts. A route paused by hand stays paused;
// 'gone' is here because a chat never joined answers like one that is gone.
export const CHECKABLE_STOPS = [
    "removed",
    "blocked",
    "no_rights",
    "not_admin",
    "gone",
];

const SCOPES = {
    any: "(dest_chat_id = :chat OR source_chat_id = :chat)",
    source: "source_chat_id = :chat",
    destination: "dest_chat_id = :chat",
};

/** `scope`: reading a source needs membership, posting into a destination
 * needs rights, and only the caller knows which it just established. */
export async function reviveRoutesForChat(
    chatId,
    { scope = "any", statuses = CHECKABLE_STOPS } = {},
) {
    const list = statuses.map((s) => `'${s}'`).join(", ");
    const result = await db.run(
        `UPDATE routes SET status = 'active', updated_at = unixepoch()
     WHERE status IN (${list}) AND ${SCOPES[scope]}
       -- One end being back says nothing about the other. The last verdict
       -- recorded for each does, and an unknown one reads as fine.
       AND coalesce(
             json_extract((SELECT facts FROM chats WHERE chat_id = routes.dest_chat_id),
                          '$.canPost'),
             1) = 1
       AND coalesce(
             json_extract((SELECT facts FROM chats WHERE chat_id = routes.source_chat_id),
                          '$.block'),
             '') NOT IN (${ABSENT.map((s) => `'${s}'`).join(", ")})`,
        { ":chat": chatId },
    );
    return result?.rowsAffected ?? 0;
}

/** `from` guards it: a route paused by hand is never restarted. */
export async function reviveRoutes(ids, from) {
    if (!ids.length) return 0;
    const result = await db
        .update(routes)
        .set({ status: "active", updatedAt: sql`(unixepoch())` })
        .where(and(inArray(routes.id, ids), inArray(routes.status, from)))
        .run();
    return result?.rowsAffected ?? 0;
}

export async function deleteRoutesFrom(userId, sourceChatId, destChatId) {
    const where =
        destChatId === undefined
            ? and(
                  eq(routes.userId, userId),
                  eq(routes.sourceChatId, sourceChatId),
              )
            : and(
                  eq(routes.userId, userId),
                  eq(routes.sourceChatId, sourceChatId),
                  eq(routes.destChatId, destChatId),
              );
    const gone = await db.delete(routes).where(where).returning().run();
    await Promise.all(gone.map((route) => kv.delete(statKey(route.id))));
    return gone;
}

/** `sent`: Telegram messages delivered, so an album of five counts five. */
export async function countForwarded(routeId, sent) {
    // Together: a second write in turn would double the time this takes.
    await Promise.all([
        db
            .update(routes)
            .set({
                forwarded: sql`${routes.forwarded} + ${sent}`,
                lastForwardedAt: sql`(unixepoch())`,
            })
            .where(eq(routes.id, routeId))
            .run(),
        countStat(routeId, "sent", sent),
    ]);
}

// --- stats: see ./shared/stats.js ------------------------------------------

const statKey = (routeId) => `stat:${routeId}`;

/** Never throws: a count must not cost a forward. */
export async function countStat(routeId, outcome, n = 1, text) {
    try {
        const hour = hourOf();
        await swap(statKey(routeId), (doc) =>
            bump(doc, outcome, n, hour, text),
        );
    } catch (error) {
        console.warn(`route ${routeId}: ${outcome} not counted`, error);
    }
}

export const routeStats = (routeId) => kv.get(statKey(routeId));

/** Every route's stats as one document.
 * shortcut: a removed route's history leaves the total, and the read grows
 * with routes; keep bot-wide counters past a few thousand routes. */
export async function botStats() {
    const ids = (await db.all("SELECT id FROM routes")).map((r) => r.id);
    // One page at a time: kv refuses two of 100 keys at once.
    const docs = [];
    for (let i = 0; i < ids.length; i += 100)
        docs.push(...(await kv.getMany(ids.slice(i, i + 100).map(statKey))));
    return merge(docs);
}

/** What the admin's page counts, beyond the forwards themselves. */
export async function botCounts() {
    const [[users], [forwards], [jobs]] = await Promise.all([
        db.all(
            `SELECT count(*) AS total,
                    count(CASE WHEN last_seen_at >= unixepoch() - 7 * 86400 THEN 1 END) AS recent,
                    count(CASE WHEN status != 'active' THEN 1 END) AS unreachable
             FROM users`,
        ),
        db.all(
            `SELECT count(CASE WHEN status = 'active' THEN 1 END) AS active,
                    count(CASE WHEN status = 'paused' THEN 1 END) AS paused,
                    count(CASE WHEN status NOT IN ('active', 'paused') THEN 1 END) AS stopped
             FROM routes`,
        ),
        // In messages, as the stats count them: an album is its parts.
        db.all(
            `SELECT coalesce(sum(coalesce(
                        json_array_length(input, '$.params.message_ids'),
                        json_array_length(input, '$.params.media'),
                        1)), 0) AS waiting
             FROM jobs WHERE kind = 'forward'`,
        ),
    ]);
    return { users, forwards, waiting: jobs.waiting };
}

/**
 * `OR REPLACE`: the new id may already have rows — my_chat_member for the
 * supergroup can arrive first — and a collision would otherwise reject the
 * update, leaving half the migration applied on every retry.
 */
export async function migrateChat(fromId, toId) {
    // Recorded first: a pick or a stale app still holding the old id maps it
    // through movedTo, even if a statement below fails.
    await kv.set(movedKey(fromId), toId);
    for (const stmt of [
        "UPDATE OR REPLACE routes SET source_chat_id = :to WHERE source_chat_id = :from",
        "UPDATE OR REPLACE routes SET dest_chat_id = :to WHERE dest_chat_id = :from",
        // A migration only ever makes a supergroup.
        "UPDATE OR REPLACE chats SET chat_id = :to, type = 'supergroup' WHERE chat_id = :from",
    ]) {
        await db.run(stmt, { ":to": toId, ":from": fromId });
    }
    // What waits for the old chat goes to the new one.
    await moveLane(String(fromId), String(toId));
}

const movedKey = (chatId) => `moved:${chatId}`;

/** The id a chat has now; only a group upgraded to a supergroup changes. */
export async function movedTo(chatId) {
    if (!chatId) return chatId;
    return (await kv.get(movedKey(chatId))) ?? chatId;
}

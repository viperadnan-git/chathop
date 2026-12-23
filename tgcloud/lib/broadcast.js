import { api, db, kv } from "sdk";
import { classify } from "./health.js";
import { newId } from "./id.js";
import { pooled } from "./pool.js";
import { enqueue } from "./queue.js";

/** What starts the callback data of a broadcast's buttons. */
export const BROADCAST = "bc:";
/** And of the /news switch. */
export const NEWS = "news:";

// People a step, and steps are a second apart at least: under Telegram's ~30
// messages a second, with room left for forwards.
const BATCH = 25;
const TRIES = 3;

// Said of the message, not the person: everyone else would get the same.
const UNSENDABLE =
    /message to copy not found|MESSAGE_ID_INVALID|can't be copied/i;

// Who gets one, given :admin. A missing choice means yes.
const AUDIENCE = `status = 'active' AND user_id != :admin
    AND json_extract(prefs, '$.announcements') IS NOT 0`;

const people = (n) => (n === 1 ? "1 person" : `${n} people`);

const totals = (sent, failed) =>
    `I sent it to <b>${people(sent)}</b>.${failed ? ` I could not reach ${failed}.` : ""}`;

const button = (text, action, id) => ({
    inline_keyboard: [[{ text, callback_data: `${BROADCAST}${action}:${id}` }]],
});

export async function audience(admin) {
    const [{ n }] = await db.all(
        `SELECT count(*) AS n FROM users WHERE ${AUDIENCE}`,
        { ":admin": admin },
    );
    return n;
}

export async function isSending() {
    const rows = await db.all(
        "SELECT 1 FROM broadcasts WHERE status = 'sending' LIMIT 1",
    );
    return rows.length > 0;
}

/** Saves `message` as a draft, and returns what asks the admin to confirm. */
export async function draft(admin, message) {
    const id = newId();
    await db.run(
        `INSERT INTO broadcasts (id, created_by, from_chat_id, message_id)
         VALUES (:id, :admin, :chat, :message)`,
        {
            ":id": id,
            ":admin": admin,
            ":chat": message.chat.id,
            ":message": message.message_id,
        },
    );
    return {
        text: `Send this to <b>${people(await audience(admin))}</b>?`,
        reply_markup: {
            inline_keyboard: [
                [
                    { text: "Send", callback_data: `${BROADCAST}send:${id}` },
                    {
                        text: "Cancel",
                        callback_data: `${BROADCAST}cancel:${id}`,
                    },
                ],
            ],
        },
    };
}

// A run killed in the middle of a batch has saved nothing of it, so each copy
// that went out is marked, and the run that repeats the batch skips those.
// Seconds: a killed step is run again within a minute or two.
const MARK_TTL = 900;
const reachedKey = (id, userId) => `bc:${id}:${userId}`;
const toldKey = (id) => `bc:${id}:told`;

/** Draft to sending, unless another is going out: two at once would send
 * twice as fast as BATCH allows. One statement, so of two presses one wins. */
async function start(id) {
    const { rows } = await db.run(
        `UPDATE broadcasts SET status = 'sending'
         WHERE id = :id AND status = 'draft'
           AND NOT EXISTS (SELECT 1 FROM broadcasts WHERE status = 'sending')
         RETURNING created_by AS admin`,
        { ":id": id },
    );
    return rows[0];
}

/** Guarded by `from`, so of two presses, or a press and a step, one wins. */
async function move(id, from, to) {
    const { rows } = await db.run(
        `UPDATE broadcasts
         SET status = :to,
             finished_at = CASE WHEN :to NOT IN ('draft', 'sending')
                                THEN unixepoch() END
         WHERE id = :id AND status = :from
         RETURNING created_by AS admin, sent, failed`,
        { ":id": id, ":from": from, ":to": to },
    );
    return rows[0];
}

/**
 * A button press, as `<action>:<id>`. `panel`: the message the button is on.
 * Returns `{ toast, html?, reply_markup? }`: what to answer, and what the
 * message becomes.
 */
export async function pressed(data, panel) {
    const [action, id] = data.split(":");
    const stale = { toast: "That one is already over." };
    if (!id) return stale;

    if (action === "send") {
        const row = await start(id);
        if (!row)
            return (await isSending())
                ? {
                      toast: "Another one is still going out. Send this after it.",
                  }
                : stale;
        try {
            await enqueue("broadcast", [{ id, panel }], { priority: 1 });
        } catch (error) {
            console.warn(`could not start a broadcast: ${error?.message}`);
            await move(id, "sending", "draft");
            return { toast: "I could not start it. Tap Send again." };
        }
        return {
            toast: "Sending.",
            html: `Sending to <b>${people(await audience(row.admin))}</b>…`,
            reply_markup: button("Stop", "stop", id),
        };
    }
    if (action === "cancel")
        return (await move(id, "draft", "cancelled"))
            ? { toast: "Cancelled.", html: "Cancelled. I sent nothing." }
            : stale;
    // The step that finds it stopped gives the totals.
    if (action === "stop")
        return (await move(id, "sending", "cancelled"))
            ? { toast: "Stopping.", html: "Stopping…" }
            : stale;
    return stale;
}

/** The outcome, as a new message so it notifies. Told once: a step that is
 * run again after it has nothing to add. */
async function tell(id, admin, panel, html) {
    if (await kv.get(toldKey(id))) return;
    if (panel)
        await api
            .editMessageReplyMarkup({ chat_id: admin, message_id: panel })
            .catch(() => {});
    await api.sendMessage({ chat_id: admin, text: html, parse_mode: "HTML" });
    await kv.set(toldKey(id), 1, { ttl: 86_400 }).catch(() => {});
}

// What a step says of a broadcast it finds over.
const OVER = {
    done: "Done.",
    cancelled: "Stopped.",
    failed: "I can no longer copy that message, so I stopped.",
};

/**
 * One step of the `broadcast` job: up to BATCH people, those to retry first,
 * then the next after `cursor`. A killed run repeats its batch, less whoever
 * it had reached.
 */
export async function sendBatch({
    id,
    panel,
    cursor = 0,
    retry = [],
    sent = 0,
    failed = 0,
}) {
    const [b] = await db.all(
        `SELECT status, created_by AS admin, from_chat_id AS chat,
                message_id AS message, sent, failed
         FROM broadcasts WHERE id = :id`,
        { ":id": id },
    );
    if (b?.status !== "sending") {
        // Stopped by a press, or ended by a run of this step that could not
        // say so: Telegram refused the message, or the run was killed.
        if (OVER[b?.status])
            await tell(
                id,
                b.admin,
                panel,
                `${OVER[b.status]} ${totals(b.sent, b.failed)}`,
            );
        return;
    }

    const room = BATCH - retry.length;
    const fresh = await db.all(
        `SELECT user_id AS id FROM users
         WHERE user_id > :cursor AND ${AUDIENCE}
         ORDER BY user_id LIMIT :room`,
        { ":cursor": cursor, ":admin": b.admin, ":room": room },
    );

    const batch = [
        ...retry,
        ...fresh.map((user) => ({ id: user.id, tries: 0 })),
    ];
    const marks = batch.length
        ? await kv.getMany(batch.map((person) => reachedKey(id, person.id)))
        : [];
    const reached = new Set(batch.filter((_, i) => marks[i]).map((p) => p.id));

    const again = [];
    let wait = 1;
    let unsendable = false;
    await pooled(
        batch,
        async (person) => {
            if (reached.has(person.id)) {
                sent++;
                return;
            }
            try {
                await api.copyMessage({
                    chat_id: person.id,
                    from_chat_id: b.chat,
                    message_id: b.message,
                });
                sent++;
                await kv
                    .set(reachedKey(id, person.id), 1, { ttl: MARK_TTL })
                    .catch(() => {});
            } catch (error) {
                const { kind, status, retryAfter } = classify(error);
                if (UNSENDABLE.test(error?.description)) unsendable = true;
                else if (kind === "permanent") {
                    failed++;
                    await db.run(
                        "UPDATE users SET status = :status WHERE user_id = :id",
                        { ":status": status, ":id": person.id },
                    );
                } else if (retryAfter) {
                    // Flood control is not their fault, so it costs no try.
                    wait = Math.max(wait, retryAfter);
                    again.push(person);
                } else if (person.tries + 1 < TRIES)
                    again.push({ id: person.id, tries: person.tries + 1 });
                else failed++;
            }
        },
        BATCH,
    );

    await db.run(
        "UPDATE broadcasts SET sent = :sent, failed = :failed WHERE id = :id",
        { ":id": id, ":sent": sent, ":failed": failed },
    );
    if (unsendable) {
        if (await move(id, "sending", "failed"))
            await tell(
                id,
                b.admin,
                panel,
                `${OVER.failed} ${totals(sent, failed)}`,
            );
        return;
    }
    if (again.length > 0 || fresh.length === room)
        return {
            next: {
                id,
                panel,
                cursor: fresh.at(-1)?.id ?? cursor,
                retry: again,
                sent,
                failed,
            },
            delay: wait,
        };
    // Not moved: Stop was pressed during the last batch.
    const done = await move(id, "sending", "done");
    await tell(
        id,
        b.admin,
        panel,
        `${done ? OVER.done : OVER.cancelled} ${totals(sent, failed)}`,
    );
}

/** The queue dropped the job, so nothing will finish the broadcast. */
export async function gaveUp({ id, panel }) {
    const b = await move(id, "sending", "failed");
    if (b)
        await tell(
            id,
            b.admin,
            panel,
            `Something went wrong, so I stopped. ${totals(b.sent, b.failed)}`,
        );
}

/** What /news answers and its button leaves behind: the state, and the way
 * to the other one. */
export const newsPanel = (on) => ({
    text: on
        ? "<b>News is on.</b>\nI send you an occasional message. Not often, and you can turn it off any time."
        : "<b>News is off.</b>\nI will not send you news. Your forwards carry on as before.",
    reply_markup: {
        inline_keyboard: [
            [
                {
                    text: on ? "Turn news off" : "Turn news on",
                    callback_data: `${NEWS}${on ? "off" : "on"}`,
                },
            ],
        ],
    },
});

/** `on`: true, false, or undefined to only read. Returns what holds now.
 * Stored as `announcements`, the command's first name. */
export async function news(userId, on) {
    if (on !== undefined)
        // json_patch drops a key given as null, and missing means on.
        await db.run(
            `INSERT INTO users (user_id, prefs) VALUES (:id, json(:patch))
             ON CONFLICT (user_id) DO UPDATE
             SET prefs = json_patch(prefs, excluded.prefs)`,
            {
                ":id": userId,
                ":patch": JSON.stringify({ announcements: on ? null : false }),
            },
        );
    const rows = await db.all(
        `SELECT 1 FROM users WHERE user_id = :id
         AND json_extract(prefs, '$.announcements') = 0`,
        { ":id": userId },
    );
    return rows.length === 0;
}

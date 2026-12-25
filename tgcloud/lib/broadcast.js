import { api, db, kv } from "sdk";
import { confirm } from "./confirm.js";
import { newId } from "./id.js";
import { pooled } from "./pool.js";
import { enqueue } from "./queue.js";
import { classify } from "./shared/health.js";
import { withHint } from "./shared/text.js";

export const STOP = "bc:stop:";
export const NEWS = "news:";

// People per step, at most one step a second: under Telegram's ~30 messages a
// second, with room for forwards.
const BATCH = 25;
const TRIES = 3;

// Errors about the message, not the person: everyone else would get the same.
const UNSENDABLE =
    /message to copy not found|MESSAGE_ID_INVALID|can't be copied/i;

// A missing choice means yes. In the words of idx_users_audience, or it is not
// used.
const AUDIENCE = `status = 'active' AND user_id != :admin
    AND json_extract(prefs, '$.announcements') IS NOT 0`;

const people = (n) => (n === 1 ? "1 person" : `${n} people`);

const missed = (failed) =>
    failed
        ? `I could not reach <b>${failed}</b>. They may have blocked me.`
        : "";

// What the admin is told at the end, by why it ended.
const OVER = {
    done: "Done.",
    cancelled: "Stopped.",
    failed: "I can no longer copy that message, so I stopped.",
    broken: "Something went wrong, so I stopped.",
};

function ended(why, sent, failed) {
    const reached = `<b>${people(sent)}</b>`;
    if (why === "failed" || why === "broken")
        return withHint(
            OVER[why],
            `It went to ${reached} before that. ${missed(failed)}`.trim(),
        );
    const text = `${OVER[why]} I sent it to ${reached}.`;
    return failed ? withHint(text, missed(failed)) : text;
}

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
    return confirm(
        withHint(
            `Send this to <b>${people(await audience(admin))}</b>?`,
            "You can stop it part way, but not take back what was sent.",
        ),
        "Send",
        "broadcast",
        id,
    );
}

// A killed batch saves no progress, so each copy sent is marked and the rerun
// skips it. In seconds: a rerun comes within a minute or two.
const MARK_TTL = 900;
const reachedKey = (id, userId) => `bc:${id}:${userId}`;
const toldKey = (id) => `bc:${id}:told`;

/** Refused while another is sending: two would double the rate. One
 * statement, so of two presses one wins. */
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

const STALE = { toast: "That one is already over." };

/** The answer to `draft`. `panel`: the message the button is on. */
export async function sendAnswered(yes, id, panel) {
    if (!yes)
        return (await move(id, "draft", "cancelled"))
            ? { toast: "Cancelled.", text: "Cancelled. I sent nothing." }
            : STALE;

    const row = await start(id);
    if (!row)
        return (await isSending())
            ? { toast: "Another one is still going out. Send this after it." }
            : STALE;
    try {
        await enqueue("broadcast", [{ id, panel }], { priority: 1 });
    } catch (error) {
        console.warn(`could not start a broadcast: ${error?.message}`);
        await move(id, "sending", "draft");
        return { toast: "I could not start it. Tap Send again." };
    }
    return {
        toast: "Sending.",
        text: withHint(
            `Sending to <b>${people(await audience(row.admin))}</b>…`,
            "I will tell you when it is done.",
        ),
        reply_markup: {
            inline_keyboard: [
                [{ text: "Stop", callback_data: `${STOP}${id}` }],
            ],
        },
    };
}

export const stopPressed = async (id) =>
    (await move(id, "sending", "cancelled"))
        ? { toast: "Stopping.", text: "Stopping…" }
        : STALE;

/** A new message, so it notifies. Told once, even if the step is run again. */
async function tell(id, admin, panel, html) {
    if (await kv.get(toldKey(id))) return;
    if (panel)
        await api
            .editMessageReplyMarkup({ chat_id: admin, message_id: panel })
            .catch(() => {});
    await api.sendMessage({ chat_id: admin, text: html, parse_mode: "HTML" });
    await kv.set(toldKey(id), 1, { ttl: 86_400 }).catch(() => {});
}

/** One step of the `broadcast` job: up to BATCH people, retries first, then
 * the next after `cursor`. */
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
        // Stopped by a press, or ended by a run that was killed or refused
        // before it could say so.
        if (OVER[b?.status])
            await tell(id, b.admin, panel, ended(b.status, b.sent, b.failed));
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
            await tell(id, b.admin, panel, ended("failed", sent, failed));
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
    const done = await move(id, "sending", "done");
    await tell(
        id,
        b.admin,
        panel,
        ended(done ? "done" : "cancelled", sent, failed),
    );
}

export async function gaveUp({ id, panel }) {
    const b = await move(id, "sending", "failed");
    if (b) await tell(id, b.admin, panel, ended("broken", b.sent, b.failed));
}

export const newsPanel = (on) => ({
    text: on
        ? withHint(
              "News is <b>on</b>.",
              "I send you an occasional message. You can turn it off any time.",
          )
        : withHint("News is <b>off</b>.", "Your forwards carry on as before."),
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

/** `on`: undefined only reads. Returns what holds now. Stored as
 * `announcements`, the command's first name. */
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

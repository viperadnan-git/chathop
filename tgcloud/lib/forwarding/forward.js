import { api, tasks } from "sdk";
import { judge } from "../access.js";
import { hasCaptionTransform, parseConfig, regexRules } from "../config.js";
import { stopRoutes } from "../notify.js";
import { clearLane, enqueueInLanes } from "../queue.js";
import * as store from "../store.js";
import { mediaKind, passes } from "./filters.js";
import { cost, newWork } from "./regex.js";
import { captionRules, rewrite } from "./transforms.js";

// The kinds Telegram lets a caption ride on. A sticker, poll or dice has no
// caption to transform, and sending the field with one is refused.
const CAPTIONABLE = new Set([
    "photo",
    "video",
    "animation",
    "audio",
    "document",
    "voice",
    "paid_media",
]);

const contentOf = (msg) => ({
    text: msg.text ?? msg.caption ?? "",
    entities: msg.entities ?? msg.caption_entities ?? [],
});

const transformed = (config, msg, isText, work) =>
    rewrite(config.caption, contentOf(msg), isText, work);

const commonOf = (config) => ({
    protect_content: config.protectContent,
    disable_notification: config.silent,
});

/** The call that sends `msg` on, without its chat, or undefined when the rules
 * leave nothing to send. */
function callFor(config, sourceChatId, msg, work) {
    const ref = {
        ...commonOf(config),
        from_chat_id: sourceChatId,
        message_id: msg.message_id,
    };
    if (config.mode === "forward")
        return { method: "forwardMessage", params: ref };

    const reply_markup = config.removeButtons ? undefined : msg.reply_markup;
    const isText = msg.text !== undefined;
    const caption = captionRules(config.caption, isText);
    const transformable = isText || CAPTIONABLE.has(mediaKind(msg));
    if (!transformable || !hasCaptionTransform({ caption }))
        return { method: "copyMessage", params: { ...ref, reply_markup } };

    const out = transformed(config, msg, isText, work);
    if (isText) {
        // copyMessage's caption is media-only, so text has to be re-sent.
        if (!out.text) return undefined;
        return {
            method: "sendMessage",
            params: {
                ...commonOf(config),
                text: out.text,
                entities: out.entities,
                reply_markup,
            },
        };
    }
    return {
        method: "copyMessage",
        params: {
            ...ref,
            caption: out.text,
            caption_entities: out.entities,
            reply_markup,
        },
    };
}

// The kinds sendMediaGroup takes, and where each keeps its file.
const fileOf = {
    photo: (m) => m.photo.at(-1).file_id,
    video: (m) => m.video.file_id,
    document: (m) => m.document.file_id,
    audio: (m) => m.audio.file_id,
};

function albumCallFor(config, sourceChatId, parts, work) {
    const common = commonOf(config);
    const ref = {
        ...common,
        from_chat_id: sourceChatId,
        message_ids: parts.map((m) => m.message_id),
    };

    if (config.mode === "forward")
        return { method: "forwardMessages", params: ref };
    if (!hasCaptionTransform(config) || config.caption.strip)
        return {
            method: "copyMessages",
            params: { ...ref, remove_caption: config.caption.strip },
        };

    // copyMessages cannot change a caption, so the album is re-sent by file id.
    // The caption that is there gets the transform; with none, the first part.
    const captioned = parts.some((m) => m.caption)
        ? (m) => m.caption
        : (m) => m === parts[0];
    const media = parts.map((m) => {
        const type = mediaKind(m);
        const out = captioned(m)
            ? transformed(config, m, false, work)
            : undefined;
        return {
            type,
            media: fileOf[type](m),
            caption: out?.text || undefined,
            caption_entities: out?.text ? out.entities : undefined,
            has_spoiler: m.has_media_spoiler,
            show_caption_above_media: m.show_caption_above_media,
        };
    });
    return { method: "sendMediaGroup", params: { ...common, media } };
}

/** The queue's handler for one saved forward. Its lane is the destination. */
export async function sendForward(forward, { lane, killed }) {
    const { route, method, params } = forward;
    const count = (params.message_ids ?? params.media)?.length ?? 1;
    const dest = Number(lane);
    // It is out by now: a throw here would have the queue send it again.
    const sent = () =>
        store
            .countForwarded(route, count)
            .catch((e) => console.warn(`route ${route}: not counted`, e));
    // Telegram may have posted it all the same, and twice is worse.
    if (killed) return sent();
    if (!(await store.stillFires(route, dest))) return;
    try {
        await api[method]({ chat_id: dest, ...params });
    } catch (error) {
        return onFailure(forward, dest, error);
    }
    await sent();
}

/** Acts on what the error says about the chat. One it does not explain is
 * thrown back for the queue, which retries what may pass. */
async function onFailure(forward, dest, error) {
    const { route, source } = forward;
    const verdict = await judge(error, dest);

    if (verdict.kind === "permanent") {
        // Recorded against the chat it was posting into: a status alone
        // cannot say which end to go and fix. Every route into it is as dead,
        // and stopping them together is one notice, not one per source.
        await Promise.all([
            stopRoutes(dest, verdict.status, "destination"),
            store.notePostRights(dest, { ok: false, status: verdict.status }),
            clearLane(String(dest)),
        ]);
        return;
    }

    if (verdict.kind !== "migrate") throw error;

    // The error names the new id but not which end moved, and the send touched
    // both. When getChat cannot say either, only a destination that would not
    // resolve can be it — guessing rewrites a live chat.
    const asked = await whichMoved(source, dest);
    const moved = asked.from
        ? asked
        : asked.unresolved.length === 1 && asked.unresolved[0] === dest
          ? { from: dest, to: verdict.toChatId }
          : undefined;
    if (!moved) {
        console.warn(
            `route ${route}: a chat moved to ${verdict.toChatId}, but which end is unclear`,
        );
        return;
    }

    await store.migrateChat(moved.from, moved.to);
    // Its lane moved with it. A moved source is not retried: this update
    // belongs to the old chat, and the new one delivers its own.
    if (moved.from === dest) return { next: forward };
}

async function whichMoved(sourceChatId, destChatId) {
    const unresolved = [];
    for (const id of [destChatId, sourceChatId]) {
        try {
            const chat = await api.getChat({ chat_id: id });
            if (chat.id !== id) return { from: id, to: chat.id };
        } catch {
            // Which end this was matters: only an id getChat cannot resolve
            // can be the one that moved.
            unresolved.push(id);
        }
    }
    return { unresolved };
}

// Joins, leaves, pins, renames and the rest. Telegram cannot copy or forward
// them, so they would only ever be a failed call per destination.
const SERVICE_FIELDS = [
    "migrate_to_chat_id",
    "migrate_from_chat_id",
    "new_chat_members",
    "left_chat_member",
    "new_chat_title",
    "new_chat_photo",
    "delete_chat_photo",
    "group_chat_created",
    "supergroup_chat_created",
    "channel_chat_created",
    "message_auto_delete_timer_changed",
    "pinned_message",
    "successful_payment",
    "users_shared",
    "chat_shared",
    "proximity_alert_triggered",
    "forum_topic_created",
    "forum_topic_edited",
    "forum_topic_closed",
    "forum_topic_reopened",
    "general_forum_topic_hidden",
    "general_forum_topic_unhidden",
    "write_access_allowed",
    "passport_data",
    "refunded_payment",
    "video_chat_scheduled",
    "video_chat_started",
    "video_chat_ended",
    "video_chat_participants_invited",
    "web_app_data",
    "boost_added",
    "chat_background_set",
    "giveaway_created",
    "giveaway_completed",
];

// A forward still waiting after this long is dropped.
const TTL = 24 * 60 * 60;

const isServiceMessage = (msg) => SERVICE_FIELDS.some((field) => field in msg);

export async function fanOut(msg) {
    if (isServiceMessage(msg)) return;
    // The bot never sees its own messages, so the only way its output can come
    // back as an update is Telegram echoing a channel post into the linked
    // discussion group. Dropping that echo makes a forwarding loop impossible.
    // ponytail: blunt — it also drops echoes a group route might legitimately
    // want. Route the channel itself instead; narrow this to cycle detection
    // only if someone actually needs the echo.
    if (msg.is_automatic_forward) return;

    const routes = await store.activeRoutes(msg.chat.id);
    if (routes.length === 0) return;
    if (
        msg.media_group_id &&
        routes.some((r) => !parseConfig(r.config).splitAlbums)
    )
        return holdAlbumPart(msg);
    await sendParts(routes, msg.chat.id, [msg]);
}

// --- albums ------------------------------------------------------------------
// Each part of an album is its own update. The parts are held in store, and
// the first queues a flush that sends the group once no part has arrived for
// QUIET seconds. A flush empties the group, so parts arriving after it
// collect into a second group the same way.

const QUIET = 1.5;
const MAX_CHECKS = 10;

async function holdAlbumPart(msg) {
    const key = await store.holdAlbumPart(msg);
    if (key) await tasks.enqueue("forwardAlbum", { key }, { delay: QUIET * 2 });
}

/** Run by tasks/forwardAlbum. */
export async function flushAlbum(key, checks = 0) {
    const state = await store.albumState(key);
    if (!state?.ids?.length) return;
    // Still arriving: look again rather than split the album in two.
    const quietFor = (Date.now() - state.at) / 1000;
    if (quietFor < QUIET && checks < MAX_CHECKS) {
        await tasks.enqueue(
            "forwardAlbum",
            { key, checks: checks + 1 },
            { delay: Math.ceil(QUIET - quietFor) },
        );
        return;
    }
    const parts = await store.takeAlbum(key, state);
    if (parts.length === 0) return;
    const sourceChatId = parts[0].chat.id;
    const routes = await store.activeRoutes(sourceChatId);
    await sendParts(routes, sourceChatId, parts);
}

// A text rule judges the album by its caption, which sits on one part only.
function withAlbumCaption(parts) {
    const lead = parts.find((m) => m.caption);
    return parts.map((m) =>
        lead && !m.caption
            ? {
                  ...m,
                  caption: lead.caption,
                  caption_entities: lead.caption_entities,
              }
            : m,
    );
}

/** A route that cannot be worked out goes without this post; the rest go on. */
function safely(route, fn) {
    try {
        return fn();
    } catch (error) {
        console.error(`route ${route.id}: ${error?.message}`);
        return [];
    }
}

const weightOf = (config) =>
    regexRules(config).reduce(
        (sum, r) => sum + cost(r.pattern, r.caseSensitive),
        0,
    );

/** Sorts posts by time, then by id. Handlers run at once, so the order in which
 * they save is not the order of the posts. */
const placeOf = (msg) => msg.date * 1e6 + (msg.message_id % 1e6);

/** Saves a forward per destination for the worker to send. Not sent from here:
 * Telegram slows a busy chat by holding the call, which outlives a handler. */
async function sendParts(routes, sourceChatId, parts) {
    const judged = withAlbumCaption(parts);
    // One budget for the whole post, lightest route first: when someone's
    // patterns use it up, it is their own routes that go without.
    const work = newWork();
    const weighed = routes
        .map((route) => {
            const config = parseConfig(route.config);
            return { route, config, weight: weightOf(config) };
        })
        .sort((a, b) => a.weight - b.weight);

    const jobs = weighed.flatMap(({ route, config }) =>
        safely(route, () => {
            const passing = parts.filter((_, i) =>
                passes(config, judged[i], work),
            );
            const calls =
                passing.length > 1 && !config.splitAlbums
                    ? [albumCallFor(config, sourceChatId, passing, work)]
                    : passing
                          .map((m) => callFor(config, sourceChatId, m, work))
                          .filter(Boolean);
            return calls.map((call) => ({
                lane: String(route.destChatId),
                seq: placeOf(parts[0]),
                input: { route: route.id, source: sourceChatId, ...call },
            }));
        }),
    );
    await enqueueInLanes("forward", jobs, { ttl: TTL });
}

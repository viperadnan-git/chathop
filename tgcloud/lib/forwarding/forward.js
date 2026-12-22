import { api, tasks } from "sdk";
import { canBotPost, describe } from "../access.js";
import { hasCaptionTransform, parseConfig } from "../config.js";
import { classify } from "../health.js";
import { notifyStopped } from "../notify.js";
import { pooled } from "../pool.js";
import * as store from "../store.js";
import { mediaKind, passes } from "./filters.js";
import { applyCaption, clamp } from "./transforms.js";

const TEXT_LIMIT = 4096;
const CAPTION_LIMIT = 1024;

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

const transformed = (config, msg, limit) =>
    clamp(applyCaption(config.caption, contentOf(msg)), limit);

async function deliver(config, destChatId, sourceChatId, msg) {
    const common = {
        chat_id: destChatId,
        protect_content: config.protectContent,
        disable_notification: config.silent,
    };

    if (config.mode === "forward") {
        await api.forwardMessage({
            ...common,
            from_chat_id: sourceChatId,
            message_id: msg.message_id,
        });
        return true;
    }

    const copy = {
        ...common,
        from_chat_id: sourceChatId,
        message_id: msg.message_id,
    };
    const reply_markup = config.removeButtons ? undefined : msg.reply_markup;

    const isText = msg.text !== undefined;
    // "Remove caption" is about media: a text message has no caption, and
    // stripping it would drop the message rather than send it.
    const effective =
        isText && config.caption.strip
            ? { ...config, caption: { ...config.caption, strip: false } }
            : config;

    const transformable = isText || CAPTIONABLE.has(mediaKind(msg));
    if (!transformable || !hasCaptionTransform(effective)) {
        await api.copyMessage({ ...copy, reply_markup });
        return true;
    }

    if (isText) {
        // copyMessage's caption is media-only, so text has to be re-sent.
        const out = transformed(effective, msg, TEXT_LIMIT);
        if (!out.text) return false; // nothing left to send
        await api.sendMessage({
            ...common,
            text: out.text,
            entities: out.entities,
            reply_markup,
        });
        return true;
    }

    const out = transformed(effective, msg, CAPTION_LIMIT);
    await api.copyMessage({
        ...copy,
        caption: out.text,
        caption_entities: out.entities,
        reply_markup,
    });
    return true;
}

// The kinds sendMediaGroup takes, and where each keeps its file.
const fileOf = {
    photo: (m) => m.photo.at(-1).file_id,
    video: (m) => m.video.file_id,
    document: (m) => m.document.file_id,
    audio: (m) => m.audio.file_id,
};

async function deliverAlbum(config, destChatId, sourceChatId, parts) {
    const common = {
        chat_id: destChatId,
        protect_content: config.protectContent,
        disable_notification: config.silent,
    };
    const ref = {
        from_chat_id: sourceChatId,
        message_ids: parts.map((m) => m.message_id),
    };

    if (config.mode === "forward") {
        await api.forwardMessages({ ...common, ...ref });
        return parts.length;
    }
    if (!hasCaptionTransform(config) || config.caption.strip) {
        await api.copyMessages({
            ...common,
            ...ref,
            remove_caption: config.caption.strip,
        });
        return parts.length;
    }

    // copyMessages cannot change a caption, so the album is re-sent by file id.
    // The caption that is there gets the transform; with none, the first part.
    const captioned = parts.some((m) => m.caption)
        ? (m) => m.caption
        : (m) => m === parts[0];
    await api.sendMediaGroup({
        ...common,
        media: parts.map((m) => {
            const type = mediaKind(m);
            const out = captioned(m)
                ? transformed(config, m, CAPTION_LIMIT)
                : undefined;
            return {
                type,
                media: fileOf[type](m),
                caption: out?.text || undefined,
                caption_entities: out?.text ? out.entities : undefined,
                has_spoiler: m.has_media_spoiler,
                show_caption_above_media: m.show_caption_above_media,
            };
        }),
    });
    return parts.length;
}

/** `classify`, checking the chat when the error alone cannot tell. */
async function judge(error, destChatId) {
    const verdict = classify(error);
    // Only a send proves anything about a person, whose ids are positive.
    if (!verdict.askChat || destChatId > 0) return verdict;
    const chat = await describe(destChatId);
    const post = chat && (await canBotPost(chat));
    return post && !post.ok && post.status !== "unprovable"
        ? { kind: "permanent", status: post.status }
        : verdict;
}

async function onFailure(route, sourceChatId, error, send) {
    const verdict = await judge(error, route.destChatId);

    if (verdict.kind === "permanent") {
        // Recorded against the chat it was posting into: a status alone
        // cannot say which end to go and fix. Every route into it is as dead,
        // and stopping them together is one notice, not one per source.
        const [routes] = await Promise.all([
            store.stopRoutesForChat(
                route.destChatId,
                verdict.status,
                "destination",
            ),
            store.notePostRights(route.destChatId, {
                ok: false,
                status: verdict.status,
            }),
        ]);
        console.warn(
            `chat ${route.destChatId} ${verdict.status}: ${routes.length} stopped`,
        );
        await notifyStopped({
            chatId: route.destChatId,
            status: verdict.status,
            routes,
        });
        return;
    }

    // shortcut: a transient failure loses the message. Upgrade: re-enqueue the
    // send as a task with `delay: retryAfter` (feature idea 7).
    if (verdict.kind === "transient") {
        if (verdict.retryAfter)
            console.warn(
                `route ${route.id}: flood control, retry after ${verdict.retryAfter}s`,
            );
        return;
    }

    if (verdict.kind === "migrate") {
        // The error names the new id but not which end moved, and the send
        // touched both. When getChat cannot say either, only a destination
        // that would not resolve can be it — guessing rewrites a live chat.
        const asked = await whichMoved(sourceChatId, route.destChatId);
        const moved = asked.from
            ? asked
            : asked.unresolved.length === 1 &&
                asked.unresolved[0] === route.destChatId
              ? { from: route.destChatId, to: verdict.toChatId }
              : undefined;
        if (!moved) {
            console.warn(
                `route ${route.id}: a chat moved to ${verdict.toChatId}, but which end is unclear`,
            );
            return;
        }

        await store.migrateChat(moved.from, moved.to);
        // A moved source is not retried: this update belongs to the old chat,
        // and the new one delivers its own.
        if (moved.from === route.destChatId) return send(moved.to);
    }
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

async function sendParts(routes, sourceChatId, parts) {
    const judged = withAlbumCaption(parts);

    await pooled(routes, async (route) => {
        const config = parseConfig(route.config);
        const passing = parts.filter((_, i) => passes(config, judged[i]));
        if (passing.length === 0) return;
        const send = async (destChatId) => {
            if (passing.length > 1 && !config.splitAlbums)
                return deliverAlbum(config, destChatId, sourceChatId, passing);
            let sent = 0;
            for (const m of passing)
                if (await deliver(config, destChatId, sourceChatId, m)) sent++;
            return sent;
        };

        let sent = 0;
        try {
            sent = await send(route.destChatId);
        } catch (error) {
            console.warn(
                `forward ${sourceChatId}:${passing[0].message_id} -> ${route.destChatId} failed: ` +
                    (error?.description ?? error?.message),
            );
            sent = await onFailure(route, sourceChatId, error, send).catch(
                (err) =>
                    console.error(`could not act on failure: ${err.message}`),
            );
        }
        if (sent) await store.countForwarded(route.id, sent);
    });
}

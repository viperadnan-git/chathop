import { bold, chatTitle, usage, withHint } from "./shared/text.js";

const KINDS = {
    channel: "Channel",
    supergroup: "Group",
    group: "Group",
    private: "User",
};
// A User has no type, only `is_bot`.
const kindOf = (chat) =>
    chat.is_bot ? "Bot" : (KINDS[chat.type] ?? KINDS.private);

export const idCard = (chat) =>
    [
        bold(chatTitle(chat)),
        [kindOf(chat), chat.username && `@${chat.username}`]
            .filter(Boolean)
            .join(" · "),
        `<code>${chat.id}</code>`,
    ].join("\n");

const ownId = (userId) =>
    [
        "<b>Your ID</b>",
        `<code>${userId}</code>`,
        "",
        "<b>Get another ID</b>",
        usage("id (username/link)"),
        "<i>Or reply</i> <code>/id</code> <i>to a forwarded message.</i>",
    ].join("\n");

// In a forum, a message that replies to nothing still points at the one that
// opened its topic.
const repliedTo = (msg) =>
    msg.reply_to_message?.forum_topic_created
        ? undefined
        : msg.reply_to_message;

/** The answer to a bare /id: the chat it was sent in, who sent it or the
 * message it replies to, and where that one was forwarded from. */
export function idsIn(msg) {
    const here = repliedTo(msg);
    const elsewhere = msg.external_reply;
    const inPrivate = msg.chat.type === "private";
    if (inPrivate && !here && !elsewhere) return ownId(msg.from.id);

    const origin = elsewhere ? elsewhere.origin : here?.forward_origin;
    const about = here ?? (elsewhere ? undefined : msg);
    const found = [
        !inPrivate && msg.chat,
        elsewhere?.chat,
        // In private, whoever forwarded it is only the one asking.
        !(inPrivate && origin) && (about?.sender_chat ?? about?.from),
        origin?.sender_user ?? origin?.sender_chat ?? origin?.chat,
    ].filter(Boolean);
    const chats = [...new Map(found.map((chat) => [chat.id, chat])).values()];
    const hidden = origin?.sender_user_name;
    return [
        ...chats.map(idCard),
        ...(hidden
            ? [
                  withHint(
                      `${bold(hidden)} hides their account, so I can't see their ID.`,
                      "Ask them to send me /id.",
                  ),
              ]
            : []),
    ].join("\n\n");
}

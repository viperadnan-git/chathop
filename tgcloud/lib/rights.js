export function isPresent(member) {
    switch (member?.status) {
        case "creator":
        case "administrator":
        case "member":
            return true;
        case "restricted":
            return member.is_member === true;
        default:
            return false;
    }
}

// Text, photos, files and the rest are separate rights. A group that takes any
// of them still takes some posts, so a refusal there is about one message.
// Stickers and polls do not count: Telegram Web leaves stickers on in a group
// closed to text and media.
const POSTS = /^can_send_(?!other_messages|polls)/;
const canSendAny = (rights) =>
    Object.entries(rights).some(([right, held]) => POSTS.test(right) && held);

/** A sure no: `undefined` only means Telegram would not say. */
export const cannotPost = (verdict) => verdict?.ok === false;

/**
 * The same answer read for posting.
 *
 * `undefined` means unsettled: only a send proves anything about a private chat.
 */
export function postVerdict(chatType, member, chat) {
    if (chatType === "private") return undefined;

    switch (member?.status) {
        case "creator":
            return { ok: true };
        case "administrator":
            // Only a channel distinguishes posting from the other admin rights.
            return chatType === "channel" && !member.can_post_messages
                ? { ok: false, status: "no_rights" }
                : { ok: true };
        case "member":
            if (chatType === "channel")
                return { ok: false, status: "not_admin" };
            // A group's own defaults decide for a plain member, when a full
            // getChat brought them.
            return chat?.permissions && !canSendAny(chat.permissions)
                ? { ok: false, status: "no_rights" }
                : { ok: true };
        case "restricted":
            return canSendAny(member)
                ? { ok: true }
                : { ok: false, status: "no_rights" };
        default:
            return { ok: false, status: "removed" };
    }
}

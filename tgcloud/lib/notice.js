import { escapeHtml } from "./text.js";

// What happened to a chat, how its forwards start again, and the button for it.
// The button opens the forward, where the app adds the bot back or swaps the
// chat.
const NOTICES = {
    removed: [
        (chat) => `I was removed from ${chat}`,
        "Add me back and it starts again.",
        "Add me back",
    ],
    blocked: [
        (chat) => `${chat} blocked me`,
        "It starts again if they unblock me, or you can choose another chat.",
        "Choose another chat",
    ],
    no_rights: [
        (chat) => `I'm not allowed to post in ${chat}`,
        "Let me post and it starts again.",
        "Let me post",
    ],
    not_admin: [
        (chat) => `I'm not an admin in ${chat}`,
        "Make me one and it starts again.",
        "Make me an admin",
    ],
    gone: [
        (chat) => `I can't find ${chat} any more`,
        "Add me back if it still exists, or choose another chat.",
        "Add me back",
    ],
    never_messaged: [
        (chat) => `${chat} has never messaged me`,
        "Choose another chat to start again.",
        "Choose another chat",
    ],
    deactivated: [
        (chat) => `${chat} deleted their account`,
        "Choose another chat to start again.",
        "Choose another chat",
    ],
    is_bot: [
        (chat) => `${chat} is a bot and I can't message bots`,
        "Choose another chat to start again.",
        "Choose another chat",
    ],
};

/** Why a chat stopped a forward and what starts it again, as plain text. */
export function stopReason(status, chat) {
    const [happened, next] = NOTICES[status];
    return { happened: `${happened(chat)}.`, next };
}

/**
 * What an owner is told when a chat stops their forwards: the message, as HTML,
 * and its button's label. `to` and `from`: the ids at the other end of the
 * forwards it was the source and the destination of. `name`: an id's name.
 */
export function stoppedNotice({ chatId, status, to, from, name }) {
    const bold = (text) => `<b>${escapeHtml(text)}</b>`;
    const some = (ids) =>
        bold(ids.length === 1 ? name(ids[0]) : `${ids.length} chats`);
    const [happened, next, button] = NOTICES[status];
    const stopped = [
        to.length && `from there to ${some(to)}`,
        from.length && `there from ${some(from)}`,
    ].filter(Boolean);
    return {
        text: `${happened(bold(name(chatId)))}, so I stopped forwarding ${stopped.join(", and ")}.\n\n${next}`,
        button,
    };
}

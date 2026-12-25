import { canPostTo, canReadFrom } from "./access.js";
import { resolveChat } from "./chatref.js";
import { capturePhoto } from "./photos.js";

import * as store from "./store.js";

// Whoever runs the bot is entitled to whatever it can reach. What the bot
// itself may read and post to stays Telegram's to enforce.
const CHECK = { source: canReadFrom, destination: canPostTo };

/** Whether the user may use these ends of a route, or why not. */
async function vet(userId, ends) {
    if (userId === (await store.getAdmin())) return null;
    const verdicts = await Promise.all(
        ends.map(([end, chat]) => CHECK[end](userId, chat)),
    );
    const at = verdicts.findIndex((v) => !v.ok);
    return at < 0
        ? null
        : {
              ok: false,
              code: "FORBIDDEN",
              end: ends[at][0],
              why: verdicts[at].error,
          };
}

/**
 * The chat someone typed, if they may know it: a public one, or one they are
 * in. Otherwise typing an id would name any chat I am in. Asks Telegram.
 */
export async function lookUpChat(userId, input) {
    const found = await resolveChat(input);
    if (!found.ok) return found;
    if (
        userId !== (await store.getAdmin()) &&
        !(await canReadFrom(userId, found.chat)).ok
    )
        return {
            ok: false,
            error: "I only look up chats you are in. Join it, then try again.",
        };
    return found;
}

/** lookUpChat, for a chat about to be used: saves what it finds. */
export async function findChat(userId, input) {
    const found = await lookUpChat(userId, input);
    if (found.ok)
        await capturePhoto(found.chat, await store.saveChat(found.chat));
    return found;
}

/** Forwards one user may have. Whoever runs the bot is not held to it. */
export const MAX_ROUTES = 100;

export const SAME_CHAT = [
    "A chat can't forward to itself.",
    "Choose two different chats.",
];

const REFUSAL = {
    SAME_CHAT: SAME_CHAT.join(" "),
    UNCHANGED: "That is the chat it uses now. Choose a different one.",
    DUPLICATE: "You already forward between those two. Choose another chat.",
    TOO_MANY: `You have ${MAX_ROUTES} forwards, the most I run for one account.`,
    CONFLICT:
        "This forward was changed somewhere else, so I did not change it here. Check it and try again.",
    NOT_FOUND:
        "That forward no longer exists. Go back to see the ones you have.",
};

/** A refused forward in words, as the app shows it. */
export function refusalText({ code, end, why }) {
    if (!why) return REFUSAL[code];
    return `I can't forward ${end === "source" ? "from" : "into"} that chat. ${why}`;
}

const atCap = async (userId) =>
    userId !== (await store.getAdmin()) &&
    (await store.countRoutes(userId)) >= MAX_ROUTES;

// The two chats as they are now, or why they cannot start a forward, from
// what is stored alone. `existing`: the forward is there already.
async function addTarget(userId, sourceChatId, destChatId) {
    const [source, dest] = await Promise.all([
        store.movedTo(sourceChatId),
        store.movedTo(destChatId),
    ]);
    if (source === dest) return { code: "SAME_CHAT" };
    const existing = await store.findRoute(userId, source, dest);
    if (existing) return { code: "DUPLICATE", existing };
    return (await atCap(userId)) ? { code: "TOO_MANY" } : { source, dest };
}

/** The code of why those two cannot start a forward, or null. An endpoint
 * asks this before it queues the rest. */
export const forwardIssue = async (userId, sourceChatId, destChatId) =>
    (await addTarget(userId, sourceChatId, destChatId)).code ?? null;

/** Asks Telegram, so not for an endpoint. A forward that is there already is
 * returned with `created: false`: asking twice is not an error. */
export async function createForward(userId, source, dest) {
    const to = await addTarget(userId, source.id, dest.id);
    if (to.existing) return { ok: true, created: false, route: to.existing };
    if (to.code) return { ok: false, code: to.code };

    const refused = await vet(userId, [
        ["source", { ...source, id: to.source }],
        ["destination", { ...dest, id: to.dest }],
    ]);
    if (refused) return refused;

    return {
        ...(await store.createRoute(userId, to.source, to.dest)),
        ok: true,
    };
}

// Where a swap would leave the route, or the code of why it cannot be made.
async function swapTarget(userId, route, end, chatId) {
    const id = await store.movedTo(chatId);
    const current = end === "source" ? route.sourceChatId : route.destChatId;
    if (id === current) return { code: "UNCHANGED" };

    const sourceChatId = end === "source" ? id : route.sourceChatId;
    const destChatId = end === "destination" ? id : route.destChatId;
    if (sourceChatId === destChatId) return { code: "SAME_CHAT" };
    if (await store.findRoute(userId, sourceChatId, destChatId))
        return { code: "DUPLICATE" };
    return { id, sourceChatId, destChatId };
}

/** As forwardIssue, for a swap. */
export const swapIssue = async (userId, route, end, chatId) =>
    (await swapTarget(userId, route, end, chatId)).code ?? null;

/**
 * Points one end of a route at another chat. Settings, counts and the route's
 * id stay; a stop reason goes, since it was about the chat being replaced.
 * A pause was the user's and stays. `version`: the route's, as the user saw it.
 * Asks Telegram, so not for an endpoint.
 */
export async function swapForward(userId, route, end, chat, version) {
    const to = await swapTarget(userId, route, end, chat.id);
    if (to.code) return { ok: false, code: to.code };
    const refused = await vet(userId, [[end, { ...chat, id: to.id }]]);
    if (refused) return refused;

    const updated = await store.updateRoute(
        route.id,
        {
            sourceChatId: to.sourceChatId,
            destChatId: to.destChatId,
            status: route.status === "paused" ? "paused" : "active",
        },
        version,
    );
    return updated
        ? { ok: true, route: updated }
        : { ok: false, code: "CONFLICT" };
}

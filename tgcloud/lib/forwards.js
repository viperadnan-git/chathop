import { canPostTo, canReadFrom } from "./access.js";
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

export async function createForward(userId, source, dest) {
    source = { ...source, id: await store.movedTo(source.id) };
    dest = { ...dest, id: await store.movedTo(dest.id) };
    if (source.id === dest.id) return { ok: false, code: "SAME_CHAT" };

    // One lookup; no use asking Telegram about a forward that is there.
    const existing = await store.findRoute(userId, source.id, dest.id);
    if (existing) return { ok: true, created: false, route: existing };

    const refused = await vet(userId, [
        ["source", source],
        ["destination", dest],
    ]);
    if (refused) return refused;

    return {
        ...(await store.createRoute(userId, source.id, dest.id)),
        ok: true,
    };
}

/**
 * Points one end of a route at another chat. Settings, counts and the route's
 * id stay; a stop reason goes, since it was about the chat being replaced.
 * A pause was the user's and stays.
 */
export async function swapForward(userId, route, end, chat) {
    const id = await store.movedTo(chat.id);
    const current = end === "source" ? route.sourceChatId : route.destChatId;
    if (id === current) return { ok: false, code: "UNCHANGED" };

    const sourceChatId = end === "source" ? id : route.sourceChatId;
    const destChatId = end === "destination" ? id : route.destChatId;
    if (sourceChatId === destChatId) return { ok: false, code: "SAME_CHAT" };

    // The duplicate check is one lookup; no use asking Telegram first.
    if (await store.findRoute(userId, sourceChatId, destChatId))
        return { ok: false, code: "DUPLICATE" };
    const refused = await vet(userId, [[end, { ...chat, id }]]);
    if (refused) return refused;

    const updated = await store.updateRoute(route.id, {
        sourceChatId,
        destChatId,
        status: route.status === "paused" ? "paused" : "active",
    });
    return { ok: true, route: updated };
}

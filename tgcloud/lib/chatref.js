import { api } from "sdk";
import { parseChatRef } from "./chatparse.js";
import * as store from "./store.js";

/** A user by username, which getChat finds only by id: so only one who has used
 * me. Telegram confirms the name is still theirs. */
export async function findUser(username) {
    const id = await store.userIdOf(username);
    if (!id) return undefined;
    try {
        const chat = await api.getChat({ chat_id: id });
        const names = chat.active_usernames ?? [chat.username ?? ""];
        return names.some((n) => n.toLowerCase() === username.toLowerCase())
            ? chat
            : undefined;
    } catch {
        return undefined;
    }
}

/**
 * The id alone, without asking Telegram: /rm and /get must keep working once
 * the bot is kicked, which is exactly when getChat starts failing.
 */
export async function resolveChatId(input) {
    const parsed = parseChatRef(input);
    if (!parsed.ok) return parsed;
    if (parsed.ref.kind === "id") return { ok: true, id: parsed.ref.id };

    const resolved = await resolveChat(input);
    return resolved.ok ? { ok: true, id: resolved.chat.id } : resolved;
}

export async function resolveChat(input) {
    const parsed = parseChatRef(input);
    if (!parsed.ok) return parsed;

    const target =
        parsed.ref.kind === "id" ? parsed.ref.id : `@${parsed.ref.username}`;

    try {
        return { ok: true, chat: await api.getChat({ chat_id: target }) };
    } catch (error) {
        const description = error?.description ?? error?.message ?? "";
        if (/not found/i.test(description)) {
            return {
                ok: false,
                missing: true,
                error: "I can't find that chat. Add me to it first, then try again.",
            };
        }
        return {
            ok: false,
            error: description || "I could not read that chat.",
        };
    }
}

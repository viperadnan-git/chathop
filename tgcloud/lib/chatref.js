import { api } from "sdk";
import { parseChatRef } from "./chatparse.js";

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
                error: "Chat not found. Add the bot to that chat first.",
            };
        }
        return { ok: false, error: description || "Could not read that chat" };
    }
}

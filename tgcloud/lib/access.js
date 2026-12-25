import { api } from "sdk";
import { botId } from "./app.js";
import { stopRoutes } from "./notify.js";
import { cannotPost, isPresent, postVerdict } from "./rights.js";
import { ABSENT, classify } from "./shared/health.js";
import * as store from "./store.js";

const NOT_IN = "You are not in that chat. Join it, then try again.";

const whyNot = (error) => {
    const description = error?.description ?? error?.message ?? "";
    // "user not found" from getChatMember means not a member, not no account.
    return /user not found|PARTICIPANT_ID_INVALID/i.test(description)
        ? NOT_IN
        : description
          ? `Telegram said: ${description}.`
          : "I could not check that chat.";
};

async function membership(userId, chatId) {
    try {
        return {
            ok: true,
            member: await api.getChatMember({
                chat_id: chatId,
                user_id: userId,
            }),
        };
    } catch (error) {
        return { ok: false, error: whyNot(error) };
    }
}

export async function canReadFrom(userId, chat) {
    if (chat.id === userId) return { ok: true };

    // Anyone can read a public group or channel. A bare id says nothing, and a
    // stored username can be stale — the chat may have been made private
    // since — so what it is now comes from Telegram.
    const live = chat.type ? chat : await describe(chat.id);
    if (live?.username && live.type !== "private") return { ok: true };

    const found = await membership(userId, chat.id);
    if (!found.ok) return found;
    return isPresent(found.member)
        ? { ok: true }
        : { ok: false, error: NOT_IN };
}

/** `undefined` when Telegram will not say. */
async function describe(chatId) {
    try {
        return await api.getChat({ chat_id: chatId });
    } catch {
        return undefined;
    }
}

export async function canPostTo(userId, chat) {
    if (chat.id === userId) return { ok: true };

    const found = await membership(userId, chat.id);
    if (!found.ok) return found;
    const { status } = found.member;
    return status === "creator" || status === "administrator"
        ? { ok: true }
        : { ok: false, error: "You need to be an admin of that chat." };
}

/** `undefined` when Telegram will not say. */
export async function canBotPost(chat) {
    if (chat.type === "private") return undefined;

    let member;
    try {
        member = await api.getChatMember({
            chat_id: chat.id,
            user_id: await botId(),
        });
    } catch (error) {
        // A 429 or a 5xx is not proof of removal: reconcileChat would stop
        // every route through this chat on a failure that says nothing.
        const verdict = classify(error);
        return verdict.kind === "permanent"
            ? { ok: false, status: verdict.status }
            : undefined;
    }
    return postVerdict(chat.type, member, chat);
}

/** `classify`, checking the chat when the error alone cannot tell. */
export async function judge(error, destChatId) {
    const verdict = classify(error);
    // Only a send proves anything about a person, whose ids are positive.
    if (!verdict.askChat || destChatId > 0) return verdict;
    const chat = await describe(destChatId);
    const post = chat && (await canBotPost(chat));
    return cannotPost(post)
        ? { kind: "permanent", status: post.status }
        : verdict;
}

/**
 * `undefined` when the answer proves nothing — a 429 or a 5xx must never read
 * as "gone", or a flood of them stops every route through the chat.
 */
export async function botPresence(chatId) {
    try {
        return isPresent(
            await api.getChatMember({
                chat_id: chatId,
                user_id: await botId(),
            }),
        );
    } catch (error) {
        return classify(error).kind === "permanent" ? false : undefined;
    }
}

export async function reconcileChat(chat, verdict) {
    await store.notePostRights(chat.id, verdict);

    const blocked = cannotPost(verdict);
    const gone = blocked && ABSENT.includes(verdict.status);

    if (blocked) {
        // Gone from the chat breaks both ends; present but unable to post
        // breaks only the routes that post into it.
        const routes = await stopRoutes(
            chat.id,
            verdict.status,
            gone ? "any" : "destination",
        );
        if (gone) return -routes.length;
    }

    // Posting and reading are different rights. An admin that cannot post
    // still sees every message, so a source is readable again — except in a
    // channel the bot is only a member of, where it sees nothing.
    let revived =
        blocked && verdict.status === "not_admin"
            ? 0
            : await store.reviveRoutesForChat(chat.id, { scope: "source" });
    if (!blocked) {
        revived += await store.reviveRoutesForChat(chat.id, {
            scope: "destination",
        });
    }
    if (revived) console.info(`chat ${chat.id} is back: ${revived} resumed`);
    return revived;
}

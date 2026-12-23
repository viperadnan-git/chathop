import { api } from "sdk";
import * as store from "./store.js";

let memo;

// The promise, not the value: concurrent callers would each buy their own
// getMe before the first had anything to memoise.
function facts() {
    memo ??= resolve().catch((error) => {
        memo = undefined;
        throw error;
    });
    return memo;
}

// Whatever its age: an app launch must not wait on Telegram. tasks/setup
// reads it again after each deploy.
async function resolve() {
    const stored = await store.botFacts();
    return stored?.id && stored.username ? stored : refreshBotFacts();
}

export async function refreshBotFacts() {
    const me = await api.getMe();
    const fresh = { id: me.id, username: me.username };
    await store.saveBotFacts(fresh);
    memo = undefined;
    return fresh;
}

export async function botUsername() {
    return (await facts()).username;
}

export async function botId() {
    return (await facts()).id;
}

export async function miniAppUrl() {
    return `https://app${(await facts()).id}.tgcloud.ai/`;
}

/** `path`: the screen of the app it opens. */
export async function settingsButton(text = "Open settings", path = "") {
    const url = (await miniAppUrl()) + path;
    return { inline_keyboard: [[{ text, web_app: { url } }]] };
}

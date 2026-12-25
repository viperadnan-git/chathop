import { settingsButton } from "./app.js";
import { enqueue } from "./queue.js";
import { stoppedNotice } from "./shared/notice.js";
import * as store from "./store.js";

/** Stops the active routes a broken chat breaks, and tells their owners.
 * `scope` as in `store.stopRoutesForChat`. Returns the routes it stopped. */
export async function stopRoutes(chatId, status, scope) {
    const routes = await store.stopRoutesForChat(chatId, status, scope);
    if (routes.length) {
        console.info(`chat ${chatId} ${status}: ${routes.length} stopped`);
        await notifyStopped({ chatId, status, routes });
    }
    return routes;
}

/** Never throws: the stop is saved, and the app shows it. */
async function notifyStopped(stop) {
    try {
        await enqueue("call", await noticesFor(stop));
    } catch (error) {
        console.warn(`could not save stop notices: ${error?.message}`);
    }
}

/** One message per owner. */
async function noticesFor({ chatId, status, routes }) {
    const byOwner = new Map();
    for (const route of routes) {
        // Their own chat with the bot is what broke, or the bot is closed to
        // them.
        if (route.userId === chatId) continue;
        if (await store.isShutOut(route.userId)) continue;
        const ends = byOwner.get(route.userId) ?? {
            to: [],
            from: [],
            // Any route will do: repairing the chat restarts them all.
            path: `route/${route.id}`,
        };
        if (route.sourceChatId === chatId) ends.to.push(route.destChatId);
        else ends.from.push(route.sourceChatId);
        byOwner.set(route.userId, ends);
    }
    if (byOwner.size === 0) return [];

    // Several are only counted, so only a lone one needs its name.
    const name = await store.chatNames([
        chatId,
        ...[...byOwner.values()].flatMap(({ to, from }) =>
            [to, from].filter((ids) => ids.length === 1).flat(),
        ),
    ]);
    return Promise.all(
        [...byOwner].map(async ([userId, { path, ...ends }]) => {
            const { text, button } = stoppedNotice({
                chatId,
                status,
                ...ends,
                name,
            });
            return {
                method: "sendMessage",
                params: {
                    chat_id: userId,
                    text,
                    parse_mode: "HTML",
                    // A chat's name may read as a link.
                    link_preview_options: { is_disabled: true },
                    reply_markup: await settingsButton(button, path),
                },
            };
        }),
    );
}

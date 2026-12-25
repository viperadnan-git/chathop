import { api } from "sdk";
import {
    NEWS,
    news,
    newsPanel,
    STOP,
    sendAnswered,
    stopPressed,
} from "../lib/broadcast.js";
import { answered, CONFIRM } from "../lib/confirm.js";
import {
    ACCESS,
    accessAnswered,
    askAccess,
    transferAnswered,
} from "../lib/ownership.js";
import * as store from "../lib/store.js";

export default async function (query) {
    const data = query.data ?? "";
    const userId = query.from?.id;
    const mine = [NEWS, ACCESS, STOP, CONFIRM].some((p) => data.startsWith(p));
    if (!mine || !userId) return;

    // A stale query cannot be answered, and must not abort the action.
    const answer = (text) =>
        api
            .answerCallbackQuery({ callback_query_id: query.id, text })
            .catch(() => {});
    const settle = async (html, reply_markup) => {
        const message = query.message;
        if (!message) return;
        await api
            .editMessageText({
                chat_id: message.chat.id,
                message_id: message.message_id,
                text: html,
                parse_mode: "HTML",
                reply_markup,
            })
            .catch(() => {});
    };

    if (data.startsWith(NEWS)) {
        const want = data.slice(NEWS.length);
        if (want !== "on" && want !== "off") return;
        if (await store.isShutOut(userId)) {
            await answer("This bot is private.");
            return;
        }
        const on = await news(userId, want === "on");
        const panel = newsPanel(on);
        await answer(on ? "News is on." : "News is off.");
        await settle(panel.text, panel.reply_markup);
        return;
    }

    if ((await store.getAdmin()) !== userId) {
        await answer("Only whoever runs this bot can do that.");
        return;
    }

    const { toast, text, reply_markup } = await pressed(
        data,
        query.message?.message_id,
    );
    await answer(toast);
    if (text) await settle(text, reply_markup);
}

// What each question asked with `confirm` does with its answer. All of them
// are the admin's.
const ON_ANSWER = {
    access: accessAnswered,
    transfer: transferAnswered,
    broadcast: sendAnswered,
};

/** What a press does: `{ toast, text?, reply_markup? }`. */
async function pressed(data, panel) {
    if (data.startsWith(STOP)) return stopPressed(data.slice(STOP.length));
    if (data.startsWith(ACCESS))
        return askAccess(data.slice(ACCESS.length)) ?? UNKNOWN;
    const { yes, action, arg } = answered(data);
    return Object.hasOwn(ON_ANSWER, action)
        ? ON_ANSWER[action](yes, arg, panel)
        : UNKNOWN;
}

const UNKNOWN = { toast: "That button no longer works." };

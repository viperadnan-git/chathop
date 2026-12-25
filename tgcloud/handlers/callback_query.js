import { api } from "sdk";
import { BROADCAST, NEWS, news, newsPanel, pressed } from "../lib/broadcast.js";
import { describeUser, HAND_OVER } from "../lib/ownership.js";
import { escapeHtml } from "../lib/shared/text.js";
import * as store from "../lib/store.js";

export default async function (query) {
    const data = query.data ?? "";
    const userId = query.from?.id;
    const mine = [HAND_OVER, BROADCAST, NEWS].some((p) => data.startsWith(p));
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

    if (data.startsWith(BROADCAST)) {
        const { toast, html, reply_markup } = await pressed(
            data.slice(BROADCAST.length),
            query.message?.message_id,
        );
        await answer(toast);
        if (html) await settle(html, reply_markup);
        return;
    }

    const target = data.slice(HAND_OVER.length);
    if (target === "cancel") {
        await answer("Kept.");
        await settle("Kept. You still run this bot.");
        return;
    }

    const id = Number(target);
    if (!Number.isSafeInteger(id) || id <= 0) {
        await answer("That id is not usable.");
        return;
    }

    await store.setAdmin(id);
    const who = await describeUser(id);
    await answer("Handed over.");
    await settle(
        `<b>${escapeHtml(who.name)}</b> (<code>${id}</code>) runs this bot now.\n\n` +
            "<i>To take it back, send /claim with this bot's token from @BotFather.</i>",
    );

    // May fail: they may have no chat with the bot.
    await api
        .sendMessage({
            chat_id: id,
            text: "You run <b>this bot</b> now. Send /help to see what that adds.",
            parse_mode: "HTML",
        })
        .catch(() => {});
}

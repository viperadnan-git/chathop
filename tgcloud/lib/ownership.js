import { api, fetch } from "sdk";
import { botId } from "./app.js";
import { confirm } from "./confirm.js";
import { enqueue } from "./queue.js";
import { bold, chatTitle, withHint } from "./shared/text.js";
import * as store from "./store.js";

/**
 * `<bot id>:<secret>`, matched loosely — Telegram is the real authority. No
 * trailing `\b`: a token ending in `-` is no word boundary, so the match would
 * give that character back and the real token would be refused.
 */
const TOKEN = /\b\d{5,}:[A-Za-z0-9_-]{20,}(?![A-Za-z0-9_-])/;

export const findToken = (text) => String(text ?? "").match(TOKEN)?.[0];

/**
 * True when this is our own token. Never logs it, and never reports why — a
 * wrong token and an unreachable Telegram must look the same from outside.
 */
export async function isOurToken(token) {
    let res;
    try {
        res = await fetch(`https://api.telegram.org/bot${token}/getMe`);
    } catch {
        return false;
    }

    const body = await res.json().catch(() => undefined);
    return body?.ok === true && body.result?.id === (await botId());
}

/** Their name, or undefined for someone I do not know. */
async function nameOf(userId) {
    try {
        const chat = await api.getChat({ chat_id: userId });
        return chatTitle(
            chat,
            chat.username ? `@${chat.username}` : String(userId),
        );
    } catch {
        return undefined;
    }
}

/** A wrong id would leave the bot with nobody to run it. */
const UNKNOWN_USER = withHint(
    "I do not know that user.",
    "Ask them to send me /start, then try again.",
);

/** For whoever has just become the admin. `how`: what made them so. */
export const youRunIt = (how = "You run this bot now.") =>
    withHint(how, "Send /help to see what that adds.");

/** The question before the bot changes hands, or a refusal. */
export async function askTransfer(id) {
    const name = await nameOf(id);
    if (!name) return { text: UNKNOWN_USER };
    return confirm(
        withHint(
            `Hand this bot over to ${bold(name)} (<code>${id}</code>)?`,
            "You lose /access and /transfer. You can take it back with /claim and this bot's token from @BotFather.",
        ),
        "Hand over",
        "transfer",
        id,
    );
}

export async function transferAnswered(yes, arg) {
    if (!yes) return { toast: "Kept.", text: "Kept. You still run this bot." };

    const id = Number(arg);
    if (!Number.isSafeInteger(id) || id <= 0)
        return { toast: "That ID is not usable." };
    // Asked again: the question may be days old.
    const name = await nameOf(id);
    if (!name) return { toast: "I do not know that user.", text: UNKNOWN_USER };

    await store.setAdmin(id);
    // The bot is theirs already, told or not.
    await enqueue("call", [
        {
            method: "sendMessage",
            params: { chat_id: id, text: youRunIt(), parse_mode: "HTML" },
        },
    ]).catch(() => {});
    return {
        toast: "Handed over.",
        text: withHint(
            `${bold(name)} (<code>${id}</code>) runs this bot now.`,
            "To take it back, send /claim with this bot's token from @BotFather.",
        ),
    };
}

export const ACCESS = "access:";

/** `locked`: only the admin may use the bot. */
export const accessPanel = (locked) => ({
    text: locked
        ? withHint(
              "This bot is <b>private</b>.",
              "Only you can use it. Everyone else's forwards are paused until you open it again.",
          )
        : withHint(
              "This bot is open to <b>everyone</b>.",
              "Anyone can use it for their own forwards.",
          ),
    reply_markup: {
        inline_keyboard: [
            [
                {
                    text: locked ? "Open to everyone" : "Make it private",
                    callback_data: `${ACCESS}${locked ? "open" : "private"}`,
                },
            ],
        ],
    },
});

/** The question before that changes, or undefined for no such choice. */
export function askAccess(to) {
    if (to === "private")
        return confirm(
            withHint(
                "Make this bot <b>private</b>?",
                "Nobody else can use it, and their forwards pause until you open it again.",
            ),
            "Make it private",
            "access",
            to,
        );
    if (to === "open")
        return confirm(
            withHint(
                "Open this bot to <b>everyone</b>?",
                "Anyone can use it, and forwards that were paused start again.",
            ),
            "Open to everyone",
            "access",
            to,
        );
}

export async function accessAnswered(yes, to) {
    if (yes && (to === "private" || to === "open"))
        await store.setPrivate(to === "private");
    const locked = await store.isPrivate();
    const now = locked
        ? "This bot is private."
        : "This bot is open to everyone.";
    return { toast: yes ? now : "Nothing changed.", ...accessPanel(locked) };
}

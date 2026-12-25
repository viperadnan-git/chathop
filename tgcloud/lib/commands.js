import { api } from "sdk";
import { botUsername, settingsButton } from "./app.js";
import * as broadcast from "./broadcast.js";
import { parseChatRef } from "./chatparse.js";
import { findUser, resolveChat, resolveChatId } from "./chatref.js";
import { idCard, idsIn } from "./ids.js";
import { overLimit, release, TOO_OFTEN } from "./limit.js";
import {
    accessPanel,
    askAccess,
    askTransfer,
    findToken,
    isOurToken,
    youRunIt,
} from "./ownership.js";
import { enqueue } from "./queue.js";
import { refreshFor } from "./refresh.js";
import {
    createForward,
    findChat,
    lookUpChat,
    MAX_ROUTES,
    SAME_CHAT,
} from "./routes.js";
import { NAME, REPO, SHORT } from "./shared/about.js";
import { statusLabel } from "./shared/health.js";
import {
    bold,
    chatTitle,
    escapeHtml,
    usage,
    WENT_WRONG,
    withHint,
} from "./shared/text.js";
import * as store from "./store.js";

const send = (chat_id, text, extra = {}) =>
    api.sendMessage({
        chat_id,
        text,
        parse_mode: "HTML",
        link_preview_options: { is_disabled: true },
        ...extra,
    });

/** A message with its buttons, as `confirm` and the panels build it. */
const sendPanel = (chatId, { text, ...extra }) => send(chatId, text, extra);

const OWN_COPY = `<a href="${REPO}">${NAME}</a>`;

function welcome(unclaimed) {
    return [
        `<b>${NAME}</b>`,
        SHORT,
        "",
        "<i>Tap below to set up your first forward, or send /help for the commands.</i>",
        ...(unclaimed
            ? [
                  "",
                  "<i>Nobody runs this bot yet. Send /claim to take charge of it.</i>",
              ]
            : []),
    ].join("\n");
}

function help(isAdmin) {
    const sections = [
        ["", [`<b>${NAME}</b>`, SHORT]],
        ["What you can do", listed(false)],
        [
            "Naming a chat",
            [
                "<i>An ID, an @username, or a link to one of its messages. I have to be in both chats, and you have to be an admin of the one I send into.</i>",
            ],
        ],
    ];

    if (isAdmin) {
        sections.push([
            "You run this bot",
            [
                ...listed(true),
                "",
                "<i>Take it back any time with /claim and this bot's token from @BotFather.</i>",
            ],
        ]);
    }

    return sections
        .map(
            ([title, lines]) =>
                (title ? `<b>${title}</b>\n` : "") + lines.join("\n"),
        )
        .join("\n\n");
}

/** `found`: the refusal from looking `raw` up. */
const cannotUse = (raw, { missing, error }) =>
    missing
        ? withHint(
              `I can't find <code>${escapeHtml(raw)}</code>.`,
              "Add me to that chat first, then try again.",
          )
        : withHint(
              `I can't use <code>${escapeHtml(raw)}</code>.`,
              escapeHtml(error),
          );

async function claimChat(userId, raw) {
    const resolved = await findChat(userId, raw);
    return resolved.ok
        ? resolved
        : { ok: false, error: cannotUse(raw, resolved) };
}

async function cmdSet({ userId, chatId, args }) {
    const [from, to] = args.split(/\s+/, 2);

    if (!from || !to) {
        await send(
            chatId,
            [
                from
                    ? "I need two chats."
                    : "Name the chat to forward from, then the one to forward to.",
                usage("set (source) (destination)"),
                "<i>Each can be an ID, an @username or a t.me link. Or tap below to choose both from a list.</i>",
            ].join("\n"),
            { reply_markup: await settingsButton("Choose from a list") },
        );
        return;
    }

    if (await overLimit(userId, "addRoute"))
        return send(chatId, withHint(...TOO_OFTEN));

    await enqueue("command", [{ name: "set", userId, chatId, from, to }]);
}

async function addForward({ userId, from, to }) {
    const [source, dest] = await Promise.all([
        claimChat(userId, from),
        claimChat(userId, to),
    ]);
    if (!source.ok) return source.error;
    if (!dest.ok) return dest.error;

    const made = await createForward(userId, source.chat, dest.chat);
    return forwardReply(made, source.chat, dest.chat);
}

function forwardReply(made, source, dest) {
    const from = bold(chatTitle(source));
    const to = bold(chatTitle(dest));

    if (made.ok) {
        return made.created
            ? withHint(
                  `Forwarding ${from} → ${to}.`,
                  "Add filters or change captions in the app with /settings.",
              )
            : withHint(
                  `You already forward ${from} → ${to}.`,
                  "Change how it works in the app with /settings.",
              );
    }
    if (made.code === "SAME_CHAT") return withHint(...SAME_CHAT);
    if (made.code === "TOO_MANY")
        return withHint(
            `You have <b>${MAX_ROUTES} forwards</b>, the most I run for one account.`,
            `Remove one with /rm, or run your own ${OWN_COPY} for more.`,
        );
    return withHint(
        `I can't forward ${made.end === "source" ? `from ${from}` : `into ${to}`}.`,
        escapeHtml(made.why),
    );
}

async function cmdCancel({ userId, chatId }) {
    const dropped = await store.clearPick(userId);
    await send(
        chatId,
        dropped
            ? withHint(
                  "Cancelled. I forgot the chats you had chosen.",
                  "Start again with /set.",
              )
            : "There is nothing to cancel.",
    );
}

// Telegram refuses a message over 4096 characters. The rest is for the hint.
const LIST = 3800;

async function cmdGet({ userId, chatId, args }) {
    let sourceId;
    if (args) {
        const source = await resolveChatId(args);
        if (!source.ok) return send(chatId, cannotUse(args, source));
        sourceId = source.id;
    }

    const all = await store.listRoutesWithNames(userId);
    const routes = sourceId
        ? all.filter((r) => r.sourceChatId === sourceId)
        : all;
    if (routes.length === 0) {
        return send(
            chatId,
            args
                ? withHint(
                      "Nothing is forwarded from that chat.",
                      "Send /get to see all your forwards.",
                  )
                : withHint("You have no forwards yet.", "Add one with /set."),
        );
    }

    let list = "";
    let shown = 0;
    let current;
    for (const route of routes) {
        const heading =
            route.sourceChatId === current
                ? ""
                : `\n${bold(route.sourceName)}\n`;
        current = route.sourceChatId;
        const state =
            route.status === "active"
                ? ""
                : ` — <i>${escapeHtml(statusLabel(route.status))}</i>`;
        const line = `${heading}  → ${escapeHtml(route.destName)} (${route.forwarded})${state}\n`;
        if (list.length + line.length > LIST) break;
        list += line;
        shown++;
    }
    list = list.trim();
    if (shown < routes.length)
        list += `\n\nAnd ${routes.length - shown} more. See them all in the app with /settings.`;

    // Only the stops /reload can lift.
    const stuck = routes.some((r) => store.CHECKABLE_STOPS.includes(r.status));
    await send(
        chatId,
        stuck
            ? withHint(list, "Send /reload to retry what has stopped.")
            : list,
    );
}

async function cmdRm({ userId, chatId, args }) {
    const [from, to] = args.split(/\s+/, 2);
    if (!from) {
        await send(
            chatId,
            `Which forward should I remove?\n${usage("rm (source) (destination)")}\n<i>Leave out the destination to remove every forward from that source.</i>`,
        );
        return;
    }

    // No rights check, and no getChat for a plain id: the chat may be gone.
    const source = await resolveChatId(from);
    if (!source.ok) return send(chatId, cannotUse(from, source));

    let destId;
    if (to) {
        const dest = await resolveChatId(to);
        if (!dest.ok) return send(chatId, cannotUse(to, dest));
        destId = dest.id;
    }

    const gone = await store.deleteRoutesFrom(userId, source.id, destId);
    if (gone.length === 0)
        return send(
            chatId,
            withHint(
                "You have no such forward.",
                "Send /get to see the ones you have.",
            ),
        );
    const [{ sourceChatId, destChatId }] = gone;
    const name = await store.chatNames([sourceChatId, destChatId]);
    const origin = bold(name(sourceChatId));
    await send(
        chatId,
        gone.length === 1
            ? `Removed ${origin} → ${bold(name(destChatId))}.`
            : `Removed <b>${gone.length} forwards</b> from ${origin}.`,
    );
}

async function cmdReload({ userId, chatId }) {
    const routes = await store.listRoutes(userId);
    if (routes.length === 0)
        return send(
            chatId,
            withHint("You have no forwards to refresh.", "Add one with /set."),
        );

    if (await overLimit(userId, "refreshChats"))
        return send(chatId, withHint(...TOO_OFTEN));

    const job = {
        name: "reload",
        userId,
        chatId,
        left: reloadSteps(routes),
        checked: [],
        unreachable: [],
        revived: 0,
    };
    try {
        await enqueue("command", [job]);
    } catch (error) {
        await release(userId, "refreshChats");
        throw error;
    }
}

// Chats in a step: a call Telegram never answers costs only its own step.
const RELOAD = 20;
// Unreachable chats named: Telegram refuses a message over 4096 characters.
const NAMED = 10;

/** The routes' ids, in steps. Cut by chat, not by forward, or a chat that many
 * share is asked about in every step. */
function reloadSteps(routes) {
    const steps = [];
    let chats = new Set();
    for (const { id, sourceChatId, destChatId } of routes) {
        chats.add(sourceChatId).add(destChatId);
        if (!steps.length || chats.size > RELOAD) {
            steps.push([]);
            chats = new Set([sourceChatId, destChatId]);
        }
        steps.at(-1).push(id);
    }
    return steps;
}

async function reload(job) {
    const [ids, ...left] = job.left;
    const now = await refreshFor(job.userId, ids);
    // By id: forwards share chats, and one chat counts once.
    const checked = [...new Set([...job.checked, ...now.ids])];
    const unreachable = [...new Set([...job.unreachable, ...now.unreachable])];
    const revived = job.revived + now.revived;
    if (left.length)
        return { next: { ...job, left, checked, unreachable, revived } };

    const total = checked.length;
    let text = `Refreshed <b>${total - unreachable.length} of ${total}</b> chats.`;
    if (revived)
        text +=
            revived === 1
                ? " One stopped forward is back <b>on</b>."
                : ` ${revived} stopped forwards are back <b>on</b>.`;
    if (unreachable.length) {
        const shown = unreachable.slice(0, NAMED);
        const name = await store.chatNames(shown);
        const more = unreachable.length - shown.length;
        const lost =
            shown.map((id) => bold(name(id))).join(", ") +
            (more ? ` and ${more} more` : "");
        text = withHint(
            text,
            `I could not reach ${lost}. Check that I am still in ${unreachable.length === 1 ? "it" : "them"}.`,
        );
    }
    return text;
}

// The commands that ask Telegram about several chats: a handler has 3 s. Each
// returns its reply, or `{ next }` to go on.
const QUEUED = { set: addForward, reload };

/** The queue's handler for one of them. */
export async function runCommand(job) {
    if (job.text) return send(job.chatId, job.text);
    const done = await QUEUED[job.name](job);
    // Saved before it is sent: run again after a send that never ended, the
    // command would find its own work done and answer something else.
    return typeof done === "string" ? { next: { ...job, text: done } } : done;
}

/** The queue gave up on it. */
export async function lostCommand({ name, userId, chatId }) {
    if (name === "reload") await release(userId, "refreshChats");
    await send(chatId, WENT_WRONG);
}

async function idAnswer(userId, msg, args) {
    if (!args) return idsIn(msg);
    const parsed = parseChatRef(args);
    if (!parsed.ok) return cannotUse(args, parsed);
    const { ref } = parsed;

    if (ref.kind === "id") {
        // Named only to someone in it. The id they have already.
        const found = userId && (await lookUpChat(userId, args));
        if (found?.ok) return idCard(found.chat);
        const id = `<code>${ref.id}</code>`;
        return ref.id < 0
            ? withHint(
                  id,
                  "I can show its name only when you and I are both in it.",
              )
            : id;
    }

    const found = await resolveChat(args);
    // The only private chats getChat finds by username are bots.
    const chat = found.ok
        ? { ...found.chat, is_bot: found.chat.type === "private" }
        : await findUser(ref.username);
    if (chat) return idCard(chat);
    if (!found.missing) return cannotUse(args, found);
    return withHint(
        `I can't find <code>@${ref.username}</code>.`,
        "If it is a user, reply /id to a message forwarded from them.",
    );
}

async function cmdId({ userId, chatId, args, msg }) {
    if (await overLimit(userId, "resolveChat"))
        return send(chatId, withHint(...TOO_OFTEN));
    await send(chatId, await idAnswer(userId, msg, args));
}

/** Nothing for a text that is no command: groups send every message here. */
function parseCommand(text) {
    if (!text?.startsWith("/")) return {};
    const [word, ...rest] = text.split(/\s+/);
    const [name, bot] = word.slice(1).toLowerCase().split("@");
    return { name, bot, args: rest.join(" ").trim() };
}

/** /id in a group or a channel, the one command that works there. True when
 * it was for me. */
export async function handleIdHere(msg) {
    const { name, bot, args } = parseCommand(msg.text);
    // Forwarded, it is what somebody else asked.
    if (name !== "id" || msg.forward_origin) return false;
    if (bot && bot !== (await botUsername()).toLowerCase()) return false;
    // A channel or an anonymous admin has no user to check.
    const userId = msg.sender_chat ? undefined : msg.from?.id;
    if (userId && (await store.isShutOut(userId))) return false;
    // Silent, so that nobody can make me flood a group.
    if (await overLimit(userId ?? msg.chat.id, "resolveChat")) return true;

    try {
        await send(msg.chat.id, await idAnswer(userId, msg, args), {
            message_thread_id: msg.is_topic_message
                ? msg.message_thread_id
                : undefined,
            reply_parameters: {
                message_id: msg.message_id,
                allow_sending_without_reply: true,
            },
        });
    } catch (error) {
        // I may not be allowed to post here.
        console.warn(`/id not answered: ${error?.description}`);
    }
    return true;
}

async function cmdAccess({ chatId }) {
    await sendPanel(chatId, accessPanel(await store.isPrivate()));
}

/** The former name of /access, which took its answer typed. */
async function cmdPrivate(ctx) {
    const asked = { on: "private", off: "open" }[ctx.args.toLowerCase()];
    const question = askAccess(asked);
    if (!question || (await store.isPrivate()) === (asked === "private"))
        return cmdAccess(ctx);
    await sendPanel(ctx.chatId, question);
}

async function cmdBroadcast({ userId, chatId, msg }) {
    const original = msg.reply_to_message;
    if (!original)
        return send(
            chatId,
            withHint(
                "Which message should I send?",
                "Send it to me, then reply to it with /broadcast. I show you a preview and ask before anything goes out.",
            ),
        );
    if (await store.isPrivate())
        return send(
            chatId,
            withHint(
                "This bot is <b>private</b>, so there is nobody to send to.",
                "Open it first with /access.",
            ),
        );
    if (await broadcast.isSending())
        return send(
            chatId,
            withHint(
                "A broadcast is still going out.",
                "Stop it, or wait for it to finish, then try again.",
            ),
        );

    // The preview also proves it can be copied.
    try {
        await api.copyMessage({
            chat_id: chatId,
            from_chat_id: original.chat.id,
            message_id: original.message_id,
        });
    } catch (error) {
        console.warn(`broadcast preview failed: ${error?.description}`);
        return send(
            chatId,
            withHint(
                "I can't copy that message, so I can't send it.",
                "Write it to me as a new message, then reply to that with /broadcast.",
            ),
        );
    }
    await sendPanel(chatId, await broadcast.draft(userId, original));
}

async function cmdNews({ userId, chatId, args }) {
    const arg = args.trim().toLowerCase();
    const on = await broadcast.news(
        userId,
        arg === "on" || arg === "off" ? arg === "on" : undefined,
    );
    await sendPanel(chatId, broadcast.newsPanel(on));
}

async function cmdTransfer({ userId, chatId, args }) {
    const id = Number(args.trim());
    if (!Number.isSafeInteger(id) || id <= 0) {
        await send(
            chatId,
            `Who should run this bot?\n${usage("transfer 123456789")}\n<i>Send their user ID. They can get it by sending me /id.</i>`,
        );
        return;
    }
    if (id === userId) {
        await send(chatId, "You already run this bot.");
        return;
    }

    await sendPanel(chatId, await askTransfer(id));
}

async function cmdClaim({ userId, chatId, args, msg }) {
    const token = findToken(args);

    if (token) {
        // A live credential in the chat history.
        await api
            .deleteMessage({ chat_id: chatId, message_id: msg.message_id })
            .catch(() => {});

        if (!(await isOurToken(token))) {
            await send(
                chatId,
                withHint(
                    "That is not my token.",
                    "In @BotFather, choose this bot and copy its token, then try again.",
                ),
            );
            return;
        }
        await store.setAdmin(userId);
        await send(chatId, youRunIt());
        return;
    }

    if (args.trim()) {
        await send(
            chatId,
            withHint(
                "That does not look like a bot token.",
                "Copy it from @BotFather. It reads like 123456789:AA-Hh…",
            ),
        );
        return;
    }

    if (await store.claimAdmin(userId)) {
        await send(
            chatId,
            youRunIt("Nobody was running this bot, so you do now."),
        );
        return;
    }
    if ((await store.getAdmin()) === userId) {
        await send(chatId, "You already run this bot.");
        return;
    }

    await send(
        chatId,
        withHint(
            "Someone else runs this bot.",
            "If it is yours, send /claim followed by its token from @BotFather — holding the token is the proof. I delete the message straight away.",
        ),
    );
}

async function cmdStart({ chatId }) {
    const unclaimed = (await store.getAdmin()) === undefined;
    await send(chatId, welcome(unclaimed), {
        reply_markup: await settingsButton(),
    });
}

async function cmdHelp({ chatId, isAdmin }) {
    await send(chatId, help(isAdmin), { reply_markup: await settingsButton() });
}

async function cmdSettings({ chatId }) {
    await send(chatId, "Set up and change your forwards in the app.", {
        reply_markup: await settingsButton(),
    });
}

/**
 * The only list of commands: /help and the Telegram menu are read off it.
 *
 *   describe   the menu line; absent means not listed
 *   help       the forms to document, `[args, what]`; defaults to describe
 *   admin      only whoever runs the bot
 *   always     runs even when the bot is private and the caller is not admin
 */
const COMMANDS = {
    settings: { run: cmdSettings, describe: "Open the app" },
    set: {
        run: cmdSet,
        describe: "Add a forward",
        help: [
            ["", "pick the two chats from a list"],
            ["(source) (destination)", "add one without the picker"],
        ],
    },
    get: {
        run: cmdGet,
        describe: "List your forwards",
        help: [["(source)", "list your destinations, or /get for all of them"]],
    },
    rm: {
        run: cmdRm,
        describe: "Remove a forward",
        help: [
            ["(source) (destination)", "remove one, or /rm (source) for all"],
        ],
    },
    reload: {
        run: cmdReload,
        describe: "Refresh names, and retry anything stopped",
    },
    id: { run: cmdId, describe: "Get the ID of a chat or user" },
    cancel: { run: cmdCancel, describe: "Stop a half-finished /set" },
    news: {
        run: cmdNews,
        describe: "Turn news on or off",
        help: [["on|off", "choose whether I send you news"]],
    },
    help: { run: cmdHelp, describe: "How it works" },
    start: { run: cmdStart },
    access: {
        run: cmdAccess,
        admin: true,
        help: [["", "choose who can use this bot"]],
    },
    private: { run: cmdPrivate, admin: true },
    broadcast: {
        run: cmdBroadcast,
        admin: true,
        help: [["", "as a reply to a message, send it to everyone"]],
    },
    transfer: {
        run: cmdTransfer,
        admin: true,
        help: [["(user ID)", "hand it over, after confirming"]],
    },
    // Open to all, even in private mode: this is how someone becomes the admin.
    claim: { run: cmdClaim, always: true },
};

export const menuCommands = () =>
    Object.entries(COMMANDS)
        .filter(([, spec]) => spec.describe)
        .map(([command, spec]) => ({ command, description: spec.describe }));

const forms = (name, spec) =>
    (
        spec.help ?? [["", spec.describe.replace(/^./, (c) => c.toLowerCase())]]
    ).map(([args, what]) => `/${name}${args ? ` ${args}` : ""} — ${what}`);

const listed = (admin) =>
    Object.entries(COMMANDS)
        .filter(
            ([, spec]) =>
                !!spec.admin === admin && (spec.describe || spec.help),
        )
        .flatMap(([name, spec]) => forms(name, spec));

export async function handleCommand(msg) {
    const { name, args } = parseCommand(msg.text);
    // hasOwn: `/constructor` would otherwise resolve to an inherited property.
    const spec = Object.hasOwn(COMMANDS, name) ? COMMANDS[name] : undefined;
    if (!spec) return false;

    const userId = msg.from?.id;
    if (!userId) return false;
    const chatId = msg.chat.id;

    const admin = await store.getAdmin();
    const isAdmin = userId === admin;

    if (!spec.always && (await store.isShutOut(userId))) {
        await send(
            chatId,
            withHint(
                "This bot is <b>private</b>.",
                `Only its owner can use it. You can run your own ${OWN_COPY}.`,
            ),
        );
        return true;
    }
    if (spec.admin && !isAdmin) {
        await send(chatId, "Only whoever runs this bot can do that.");
        return true;
    }

    await spec.run({
        userId,
        chatId,
        args,
        msg,
        isAdmin,
    });
    return true;
}

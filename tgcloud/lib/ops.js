import { kv } from "sdk";
import { newId } from "./id.js";
import { release } from "./limit.js";
import { prepare } from "./picker.js";
import { enqueue } from "./queue.js";
import { refreshFor } from "./refresh.js";
import { createForward, findChat, refusalText, swapForward } from "./routes.js";
import { chatTitle, WENT_WRONG } from "./shared/text.js";
import * as store from "./store.js";

// An endpoint has 3 s and Telegram may hold one call for longer, so whatever
// asks Telegram is an op: the endpoint queues it and answers with its id, a
// job does the work, and the app asks endpoints/getOp how it went.

// Seconds. Far longer than the app waits; a job run after it does nothing.
const TTL = 600;
const key = (userId, id) => `op:${userId}:${id}`;

const refused = (why) => ({
    refused: { message: refusalText(why), code: why.code },
});

// Each returns what getOp answers with: `routeId` for the route it made or
// changed, `all` when the whole list may have, `result`, or `refused`.
// Each may run twice, so the second run has to end as the first did.
const OPS = {
    async add(userId, { sourceChatId, destChatId }) {
        const made = await createForward(
            userId,
            { id: sourceChatId },
            { id: destChatId },
        );
        return made.ok ? { routeId: made.route.id } : refused(made);
    },
    async swap(userId, { routeId, end, chatId, version }) {
        const route = await store.getUserRoute(userId, routeId);
        if (!route) return refused({ code: "NOT_FOUND" });
        const swapped = await swapForward(
            userId,
            route,
            end,
            { id: chatId },
            version,
        );
        // Unchanged: the first run made the swap.
        return swapped.ok || swapped.code === "UNCHANGED"
            ? { routeId }
            : refused(swapped);
    },
    async refresh(userId, { routeId }) {
        const { updated, failed, revived, stopped } = await refreshFor(
            userId,
            routeId && [routeId],
        );
        return { all: true, result: { updated, failed, revived, stopped } };
    },
    async pick(userId, { role }) {
        return { result: await prepare(userId, role) };
    },
    async resolve(userId, { input }) {
        const found = await findChat(userId, input);
        if (!found.ok)
            return { refused: { message: found.error, code: "UNRESOLVED" } };
        const { id, username, type } = found.chat;
        return {
            result: {
                chatId: id,
                title: chatTitle(found.chat),
                username,
                type,
            },
        };
    },
};

const FAILED = {
    refused: {
        message: WENT_WRONG,
        code: "FAILED",
    },
};

/** Queues the work and returns the id to ask about. `limited`: the once-a-minute
 * limit it used up, given back if it fails. */
export async function startOp(userId, kind, input, limited) {
    const id = newId();
    try {
        await kv.set(key(userId, id), { done: false }, { ttl: TTL });
        await enqueue("op", [{ id, userId, kind, input, limited }]);
    } catch (error) {
        if (limited) await release(userId, limited);
        throw error;
    }
    return id;
}

// Consistent: written by another run a moment ago.
export const readOp = (userId, id) =>
    kv.get(key(userId, id), { consistent: true });

const endOp = (userId, id, outcome) =>
    kv.set(key(userId, id), { done: true, ...outcome }, { ttl: TTL });

/** Also the queue's, when it gave up on one: its runs kept being killed. */
export async function lostOp({ id, userId, limited }) {
    if (limited) await release(userId, limited);
    await endOp(userId, id, FAILED);
}

/** The queue's handler. Never throws: nobody waits long enough for a retry. */
export async function runOp(op) {
    const { id, userId, kind, input } = op;
    // Done by a run that was then killed, or too old for anyone to ask about.
    if ((await readOp(userId, id))?.done !== false) return;
    let outcome;
    try {
        outcome = await OPS[kind](userId, input);
    } catch (error) {
        console.warn(
            `op ${kind} failed: ${error?.description ?? error?.message}`,
        );
        return lostOp(op);
    }
    await endOp(userId, id, outcome);
}

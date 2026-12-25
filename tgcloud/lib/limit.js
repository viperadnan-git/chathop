import { cache } from "sdk";

/** What happened, then what to do: the chat sets the second in italics. */
export const TOO_OFTEN = [
    "You are doing that too often.",
    "Wait a minute, then try again.",
];

// Times a minute, for one user. An endpoint and the command that does the
// same thing share a name, and so a count.
const LIMITS = {
    addRoute: 20,
    swapChat: 20,
    resolveChat: 20,
    refreshChats: 1,
    recheckChats: 6,
    pickButtons: 30,
};

const onceKey = (userId, what) => `limit:${what}:${userId}`;

/** Once a minute, counted from the last time and not by the clock's minute. A
 * refused try does not start the minute again. */
async function tooSoon(key) {
    const last = await cache.get(key);
    const now = Date.now();
    if (last !== null && now - last < 60_000) return true;
    // Two at once: one of them wins.
    return !(await cache.compareAndSwap(key, last, now, { ttl: 120 })).ok;
}

/**
 * True once one user has done `what` more often than LIMITS allows this
 * minute. For whatever ends in a call to Telegram, from the app or from the
 * chat: its limits are the whole bot's, so one user must not spend them.
 */
export async function overLimit(userId, what) {
    try {
        if (LIMITS[what] === 1) return await tooSoon(onceKey(userId, what));
        const calls = await cache.incr(
            `limit:${what}:${userId}:${Math.floor(Date.now() / 60_000)}`,
            1,
            { ttl: 120 },
        );
        return calls > LIMITS[what];
    } catch (error) {
        // The counter being down must not close the bot.
        console.warn(`could not count a ${what}: ${error?.message}`);
        return false;
    }
}

/** Lets a user do a once-a-minute `what` again at once: the last one failed,
 * and they were told to try again. */
export async function release(userId, what) {
    try {
        await cache.delete(onceKey(userId, what));
    } catch (error) {
        console.warn(`could not release a ${what}: ${error?.message}`);
    }
}

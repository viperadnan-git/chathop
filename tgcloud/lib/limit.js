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
    refreshChats: 6,
    pickButtons: 30,
};

/**
 * True once one user has done `what` more often than LIMITS allows this
 * minute. For whatever ends in a call to Telegram, from the app or from the
 * chat: its limits are the whole bot's, so one user must not spend them.
 */
export async function overLimit(userId, what) {
    try {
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

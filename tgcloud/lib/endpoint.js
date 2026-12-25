import { EndpointError } from "sdk";
import { botUsername } from "./app.js";
import { overLimit, TOO_OFTEN } from "./limit.js";
import { refusalText } from "./routes.js";
import { parseConfig } from "./shared/config.js";
import { statusLabel } from "./shared/health.js";
import * as store from "./store.js";

export async function caller(ctx, { admin: mustAdmin = false } = {}) {
    const user = ctx.initData?.user;
    if (!user)
        throw new EndpointError("Open this app from the bot in Telegram.", {
            code: "NO_USER",
        });

    if (await store.isShutOut(user.id)) {
        throw new EndpointError("This bot is private.", { code: "PRIVATE" });
    }
    if (mustAdmin && user.id !== (await store.getAdmin())) {
        throw new EndpointError("Only whoever runs this bot can do that.", {
            code: "NOT_ADMIN",
        });
    }
    return user;
}

/**
 * A Date does not survive the bridge — it arrives as `{}` — so every timestamp
 * leaves here as an ISO string, which is what the app's types say anyway.
 */
const iso = (value) => {
    if (value instanceof Date) return value.toISOString();
    if (typeof value === "number") return new Date(value * 1000).toISOString();
    return undefined;
};

const forApp = (route) => ({
    ...route,
    createdAt: iso(route.createdAt),
    updatedAt: iso(route.updatedAt),
    lastForwardedAt: iso(route.lastForwardedAt),
    config: parseConfig(route.config),
    statusLabel: statusLabel(route.status),
});

export async function ownedRoute(userId, id) {
    const route = await store.getUserRoute(userId, String(id ?? ""));
    if (!route) throw refusal({ code: "NOT_FOUND" });
    return route;
}

/** A chat id from a request: a nonzero integer, as a number or its digits.
 * Number() alone would let null, "", false and [] through as chat 0. */
export function chatIdOf(value, message) {
    const id =
        typeof value === "number" ||
        (typeof value === "string" && /^-?\d+$/.test(value))
            ? Number(value)
            : Number.NaN;
    if (!Number.isSafeInteger(id) || id === 0)
        throw new EndpointError(message, { code: "BAD_INPUT" });
    return id;
}

/** A refusal from lib/routes.js, as the app shows it. */
export const refusal = (why) =>
    new EndpointError(refusalText(why), { code: why.code });

/** The version of `route` the app says it is editing, refused if it is no
 * longer the one stored. */
export function versionOf(value, route) {
    if (!Number.isInteger(value) || value < 0)
        throw new EndpointError(
            "This screen is out of date. Close the app and open it again.",
            { code: "BAD_INPUT" },
        );
    if (value !== route.version) throw refusal({ code: "CONFLICT" });
    return value;
}

/** Refuses a user who is over the limit for `what`: see lib/limit.js. */
export async function limit(userId, what) {
    if (await overLimit(userId, what))
        throw new EndpointError(TOO_OFTEN.join(" "), { code: "RATE_LIMITED" });
}

export const routeList = async (userId) =>
    (await store.listRoutesWithNames(userId)).map(forApp);

/** One route as the list carries it, or undefined. */
export async function routeFor(userId, id) {
    const route = await store.getRouteWithNames(userId, id);
    return route && forApp(route);
}

export async function settingsFor(userId) {
    const { private: locked, admin } = await store.access();
    return {
        isAdmin: userId === admin,
        private: locked,
        bot: { username: await botUsername() },
    };
}

import type { StatsDoc } from "$stats";
import type { Route, RouteConfig } from "./types";

/**
 * Endpoints go through Telegram, not HTTP: the platform sends the init data
 * and verifies it before the endpoint runs, so there is no auth header here.
 */
export class ApiError extends Error {
    constructor(
        message: string,
        readonly code?: string,
        readonly parameters: Record<string, unknown> = {},
    ) {
        super(message);
    }
}

type Serverless = {
    call(
        name: string,
        input: unknown,
        cb: (
            error: {
                message: string;
                type: string;
                parameters?: Record<string, unknown>;
            } | null,
            result: unknown,
        ) => void,
    ): void;
};

const serverless = (
    globalThis as { Telegram?: { WebApp?: { Serverless?: Serverless } } }
).Telegram?.WebApp?.Serverless;

function call<T>(
    name: string,
    input: Record<string, unknown> = {},
): Promise<T> {
    if (!serverless) {
        return Promise.reject(
            new ApiError("Open this page from inside Telegram.", "NO_BRIDGE"),
        );
    }
    return new Promise((resolve, reject) => {
        serverless.call(name, input, (error, result) => {
            if (error) {
                const params = error.parameters ?? {};
                reject(
                    new ApiError(
                        error.message || "Something went wrong.",
                        params.code as string | undefined,
                        params,
                    ),
                );
            } else {
                resolve(result as T);
            }
        });
    });
}

export type ResolvedChat = {
    chatId: number;
    title?: string;
    username?: string;
    type: string;
};

export const resolveChat = (input: string) =>
    call<ResolvedChat>("resolveChat", { input });

/**
 * Asking Telegram about both chats can outlast the endpoint's 3 s, and the
 * call then fails with no code. It is made once more, and a forward the first
 * try did make counts as made.
 */
export async function createRoute(sourceChatId: number, destChatId: number) {
    const add = () =>
        call<{ route: Route; routes: Route[] }>("addRoute", {
            sourceChatId,
            destChatId,
        });
    try {
        return await add();
    } catch (first) {
        if ((first as ApiError).code) throw first;
    }
    try {
        return await add();
    } catch (second) {
        if ((second as ApiError).code !== "DUPLICATE") throw second;
        const all = await listRoutes();
        const route = all.find(
            (r) =>
                r.sourceChatId === sourceChatId && r.destChatId === destChatId,
        );
        if (!route) throw second;
        return { route, routes: all };
    }
}

/** Points one end of a route at another chat, keeping its settings. */
export const swapChat = (
    routeId: string,
    end: "source" | "destination",
    chatId: number,
) =>
    call<{ route: Route; routes: Route[] }>("swapChat", {
        routeId,
        end,
        chatId,
    });

export const listRoutes = () =>
    call<{ routes: Route[] }>("getRoutes").then((r) => r.routes);

export const refreshChatNames = (routeId?: string) =>
    call<{
        updated: number;
        failed: number;
        revived: number;
        stopped: number;
        routes: Route[];
    }>("refreshChats", { routeId });

export const updateRoute = (
    id: string,
    patch: { config?: RouteConfig; status?: string },
) => call<{ route: Route }>("saveRoute", { id, ...patch }).then((r) => r.route);

export const deleteRoute = (id: string) =>
    call<{ removed: boolean }>("removeRoute", { id }).then(() => undefined);

export const chatPhotos = (known: Record<string, string>, chatIds: number[]) =>
    call<{
        photos: Record<number, { id: string; uri: string }>;
        drop: string[];
        more: number[];
    }>("getChatPhotos", { known, chatIds });

export type PickButtons = { channel: string; group: string };

export const pickButtons = (role: "source" | "destination" | "fix") =>
    call<PickButtons>("pickButtons", { role });

export type PickedChat = { chatId: number; name?: string };
export type PickState = {
    source: PickedChat | null;
    dest: PickedChat | null;
    error: string | null;
};

export const pickState = () => call<PickState>("pickState");

export const clearPicker = () => call<{ cleared: boolean }>("clearPicker");

export const bootstrap = () =>
    call<{ routes: Route[]; settings: Settings }>("bootstrap");

export type Settings = {
    isAdmin: boolean;
    private: boolean;
    bot: { username: string };
};

export const setPrivate = (on: boolean) =>
    call<{ private: boolean }>("setPrivate", { private: on });

export type Stats = { stats: StatsDoc; hour: number };
export type BotStats = Stats & {
    users: { total: number; recent: number; unreachable: number };
    forwards: { active: number; paused: number; stopped: number };
    waiting: number;
};

export const routeStats = (route: string) => stats<Stats>({ route });
/** The whole bot's: only whoever runs it may ask. */
export const botStats = () => stats<BotStats>();

// The document crosses the bridge as JSON text: see endpoints/getStats.js.
const stats = <T extends Stats>(input?: Record<string, unknown>) =>
    call<Omit<T, "stats"> & { stats: string }>("getStats", input).then(
        (answer) => ({ ...answer, stats: JSON.parse(answer.stats) }) as T,
    );

export const message = (error: unknown) =>
    error instanceof Error ? error.message : String(error);

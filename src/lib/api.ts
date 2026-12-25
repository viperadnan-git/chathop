import type { StatsDoc } from "$shared/stats.js";
import type { Route, RouteConfig } from "./types";

/** Endpoints go through Telegram, which sends and verifies the init data. */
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
            new ApiError(
                "Open this app from the bot in Telegram.",
                "NO_BRIDGE",
            ),
        );
    }
    return new Promise((resolve, reject) => {
        serverless.call(name, input, (error, result) => {
            if (error) {
                const params = error.parameters ?? {};
                reject(
                    new ApiError(
                        error.message || "Something went wrong. Try again.",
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

// How long to poll getOp for a queued op (tgcloud/lib/ops.js): about 18 s.
const ASKS = 30;

// Ops that outlived their wait, by what was asked. Asking again resumes the
// wait, where a second op would be refused.
const running = new Map<string, string>();

type Settled<R> = { route?: Route; routes?: Route[]; result?: R };

async function settled<R = undefined>(
    name: string,
    input: Record<string, unknown>,
): Promise<Settled<R>> {
    const asked = name + JSON.stringify(input);
    let op = running.get(asked);
    if (!op) {
        op = (await call<{ op: string }>(name, input)).op;
        running.set(asked, op);
    }
    for (let i = 0; i < ASKS; i++) {
        await new Promise((r) =>
            setTimeout(r, i === 0 ? 150 : i < 3 ? 200 : 400),
        );
        let state: { done: boolean } & Settled<R>;
        try {
            state = await call("getOp", { id: op });
        } catch (e) {
            // No code: the call was cut off, which says nothing about the op.
            if (!(e as ApiError).code) continue;
            running.delete(asked);
            throw e;
        }
        if (state.done) {
            running.delete(asked);
            return state;
        }
    }
    throw new ApiError(
        "That is taking longer than usual. Give it a moment and try again.",
        "SLOW",
    );
}

export type ResolvedChat = {
    chatId: number;
    title?: string;
    username?: string;
    type: string;
};

export const resolveChat = (input: string) =>
    settled<ResolvedChat>("resolveChat", { input }).then(
        (r) => r.result as ResolvedChat,
    );

export const createRoute = (sourceChatId: number, destChatId: number) =>
    settled("addRoute", { sourceChatId, destChatId }).then(
        (r) => r.route as Route,
    );

export const swapChat = (
    route: Pick<Route, "id" | "version">,
    end: "source" | "destination",
    chatId: number,
) =>
    settled("swapChat", {
        routeId: route.id,
        version: route.version,
        end,
        chatId,
    }).then((r) => r.route as Route);

export const listRoutes = () =>
    call<{ routes: Route[] }>("getRoutes").then((r) => r.routes);

export const getRoute = (id: string) =>
    call<{ route: Route }>("getRoute", { id }).then((r) => r.route);

type Refreshed = {
    updated: number;
    failed: number;
    revived: number;
    stopped: number;
};

/** Returns the whole list: other routes through the same chats may change. */
export const refreshChatNames = (routeId?: string, recheck = false) =>
    settled<Refreshed>("refreshChats", { routeId, recheck }).then((r) => ({
        ...(r.result as Refreshed),
        routes: r.routes as Route[],
    }));

/** `version`: the route's, as loaded. A stale one is refused as CONFLICT. */
export const updateRoute = (
    id: string,
    patch: { version: number; config?: RouteConfig; status?: string },
) => call<{ route: Route }>("saveRoute", { id, ...patch }).then((r) => r.route);

export const deleteRoute = (id: string) =>
    call<{ removed: boolean }>("removeRoute", { id }).then(() => undefined);

export const chatPhotos = (known: Record<string, string>, chatIds: number[]) =>
    call<{
        photos: { chatId: number; id: string; uri: string }[];
        drop: string[];
        more: number[];
    }>("getChatPhotos", { known, chatIds }).then((r) => ({
        ...r,
        photos: Object.fromEntries(
            r.photos.map(({ chatId, id, uri }) => [chatId, { id, uri }]),
        ) as Record<number, { id: string; uri: string }>,
    }));

export type PickButtons = { channel: string; group: string };

export const pickButtons = (role: "source" | "destination" | "fix") =>
    settled<PickButtons>("pickButtons", { role }).then(
        (r) => r.result as PickButtons,
    );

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
/** Admin only. */
export const botStats = () => stats<BotStats>();

// JSON text: see endpoints/getStats.js.
const stats = <T extends Stats>(input?: Record<string, unknown>) =>
    call<Omit<T, "stats"> & { stats: string }>("getStats", input).then(
        (answer) => ({ ...answer, stats: JSON.parse(answer.stats) }) as T,
    );

export const message = (error: unknown) =>
    error instanceof Error ? error.message : String(error);

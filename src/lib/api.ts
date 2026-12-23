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

// Whatever asks Telegram is queued (tgcloud/lib/ops.js): its endpoint answers
// with an op, and getOp says how it went. About 18 s of asking: a job starts
// within a tenth of a second, and is seldom held longer than a few.
const ASKS = 30;

// Ops still running when the wait for them ended, by what was asked. Asking
// for the same thing again goes on waiting for that op, where a second one
// would be refused for what the first is doing.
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
        // Most are done by the first ask; one that is not, soon after.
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

/** Points one end of a route at another chat, keeping its settings. */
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

/** What it finds is about the chats, so other routes through them may change
 * too: the whole list comes back. */
export const refreshChatNames = (routeId?: string) =>
    settled<Refreshed>("refreshChats", { routeId }).then((r) => ({
        ...(r.result as Refreshed),
        routes: r.routes as Route[],
    }));

/** `version`: the route's, as loaded. A save over a newer one is refused with
 * the code CONFLICT. */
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

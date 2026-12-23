import { caller, limit } from "../lib/endpoint.js";
import { startOp } from "../lib/ops.js";

/** Answers `{ op }`: see lib/ops.js. Its result counts what the check found. */
export default async function (input, ctx) {
    const user = await caller(ctx);
    await limit(user.id, "refreshChats");

    return {
        op: await startOp(user.id, "refresh", {
            routeId: input?.routeId ? String(input.routeId) : undefined,
        }),
    };
}

import { caller, limit } from "../lib/endpoint.js";
import { startOp } from "../lib/ops.js";

/** Answers `{ op }`: see lib/ops.js. Its result counts what the check found.
 * `recheck`: the app's own look at a forward just reconnected, which must not
 * use up the refresh a person may ask for. */
export default async function (input, ctx) {
    const user = await caller(ctx);
    const routeId = String(input?.routeId ?? "");
    const recheck = input?.recheck === true && routeId !== "";
    await limit(user.id, recheck ? "recheckChats" : "refreshChats");

    return {
        op: await startOp(
            user.id,
            "refresh",
            { routeId },
            recheck ? undefined : "refreshChats",
        ),
    };
}

import { EndpointError } from "sdk";
import { caller, routeFor, routeList } from "../lib/endpoint.js";
import { readOp } from "../lib/ops.js";

/** How an op went: `{ done: false }` while it runs, then its route, list or
 * result. A refused op is refused here, as its endpoint would have. */
export default async function (input, ctx) {
    const user = await caller(ctx);

    const id = String(input?.id ?? "");
    const op = /^[a-z0-9]{1,32}$/.test(id) ? await readOp(user.id, id) : null;
    if (!op)
        throw new EndpointError("That took too long. Try again.", {
            code: "NOT_FOUND",
        });
    if (!op.done) return { done: false };
    if (op.refused)
        throw new EndpointError(op.refused.message, { code: op.refused.code });

    const answer = { done: true };
    if (op.result) answer.result = op.result;
    if (op.routeId) answer.route = await routeFor(user.id, op.routeId);
    if (op.all) answer.routes = await routeList(user.id);
    return answer;
}

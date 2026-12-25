import { EndpointError } from "sdk";
import { caller, limit } from "../lib/endpoint.js";
import { startOp } from "../lib/ops.js";
import * as store from "../lib/store.js";

const ROLES = ["source", "destination", "fix"];

/** Answers `{ op }`: see lib/ops.js. Its result is a button id for each kind
 * of chat. */
export default async function (input, ctx) {
    const { role } = input;
    if (!ROLES.includes(role)) {
        throw new EndpointError("Which end of the forward?", {
            code: "BAD_INPUT",
        });
    }
    const user = await caller(ctx);
    await limit(user.id, "pickButtons");

    // Forgotten first, so the app knows the tap landed when the end fills
    // again — re-picking the same chat changes nothing otherwise.
    if (role !== "fix") await store.clearRole(user.id, role);
    return { op: await startOp(user.id, "pick", { role }) };
}

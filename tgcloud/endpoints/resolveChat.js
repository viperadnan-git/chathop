import { EndpointError } from "sdk";
import { parseChatRef } from "../lib/chatparse.js";
import { caller, limit } from "../lib/endpoint.js";
import { startOp } from "../lib/ops.js";

/** Answers `{ op }`: see lib/ops.js. Its result is the chat found. */
export default async function (input, ctx) {
    const user = await caller(ctx);
    await limit(user.id, "resolveChat");

    const text = String(input?.input ?? "").slice(0, 256);
    const parsed = parseChatRef(text);
    if (!parsed.ok)
        throw new EndpointError(parsed.error, { code: "UNRESOLVED" });

    return { op: await startOp(user.id, "resolve", { input: text }) };
}

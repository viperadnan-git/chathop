import { EndpointError } from "sdk";
import {
    caller,
    chatIdOf,
    limit,
    ownedRoute,
    refusal,
    versionOf,
} from "../lib/endpoint.js";
import { swapIssue } from "../lib/forwards.js";
import { startOp } from "../lib/ops.js";

/** Answers `{ op }`: see lib/ops.js. */
export default async function (input, ctx) {
    const user = await caller(ctx);
    await limit(user.id, "swapChat");

    const end = input.end;
    if (end !== "source" && end !== "destination")
        throw new EndpointError("Find the chat first.", { code: "BAD_INPUT" });
    const chatId = chatIdOf(input.chatId, "Find the chat first.");
    const route = await ownedRoute(user.id, input.routeId);
    const version = versionOf(input.version, route);

    const code = await swapIssue(user.id, route, end, chatId);
    if (code) throw refusal({ code });

    return {
        op: await startOp(user.id, "swap", {
            routeId: route.id,
            end,
            chatId,
            version,
        }),
    };
}

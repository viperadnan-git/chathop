import { caller, chatIdOf, limit, refusal } from "../lib/endpoint.js";
import { forwardIssue } from "../lib/forwards.js";
import { startOp } from "../lib/ops.js";

/** Answers `{ op }`: see lib/ops.js. */
export default async function (input, ctx) {
    const user = await caller(ctx);
    await limit(user.id, "addRoute");

    const sourceChatId = chatIdOf(input.sourceChatId, "Find both chats first.");
    const destChatId = chatIdOf(input.destChatId, "Find both chats first.");

    const code = await forwardIssue(user.id, sourceChatId, destChatId);
    if (code) throw refusal({ code });

    return { op: await startOp(user.id, "add", { sourceChatId, destChatId }) };
}

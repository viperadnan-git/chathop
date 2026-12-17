import {
    caller,
    chatIdOf,
    forApp,
    refusal,
    routeList,
} from "../lib/endpoint.js";
import { createForward } from "../lib/forwards.js";

export default async function (input, ctx) {
    const user = await caller(ctx);

    const sourceChatId = chatIdOf(input.sourceChatId, "Find both chats first.");
    const destChatId = chatIdOf(input.destChatId, "Find both chats first.");

    const made = await createForward(
        user.id,
        { id: sourceChatId },
        { id: destChatId },
    );
    if (!made.ok) throw refusal(made);
    if (!made.created) throw refusal({ code: "DUPLICATE" });

    return { route: forApp(made.route), routes: await routeList(user.id) };
}

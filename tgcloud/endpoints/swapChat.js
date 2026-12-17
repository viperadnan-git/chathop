import { EndpointError } from "sdk";
import {
    caller,
    chatIdOf,
    forApp,
    ownedRoute,
    refusal,
    routeList,
} from "../lib/endpoint.js";
import { swapForward } from "../lib/forwards.js";

export default async function (input, ctx) {
    const user = await caller(ctx);

    const end = input.end;
    if (end !== "source" && end !== "destination")
        throw new EndpointError("Find the chat first.", { code: "BAD_INPUT" });
    const chatId = chatIdOf(input.chatId, "Find the chat first.");
    const route = await ownedRoute(user.id, input.routeId);

    const swapped = await swapForward(user.id, route, end, { id: chatId });
    if (!swapped.ok) throw refusal(swapped);

    return { route: forApp(swapped.route), routes: await routeList(user.id) };
}

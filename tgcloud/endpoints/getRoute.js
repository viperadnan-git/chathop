import { caller, refusal, routeFor } from "../lib/endpoint.js";

export default async function (input, ctx) {
    const user = await caller(ctx);
    const route = await routeFor(user.id, String(input?.id ?? ""));
    if (!route) throw refusal({ code: "NOT_FOUND" });
    return { route };
}

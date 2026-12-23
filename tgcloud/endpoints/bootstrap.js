import { caller, routeList, settingsFor } from "../lib/endpoint.js";
import { saveUser } from "../lib/store.js";

export default async function (_input, ctx) {
    const user = await caller(ctx);

    const [routes, settings] = await Promise.all([
        routeList(user.id),
        settingsFor(user.id),
        saveUser(user, {
            status: user.allows_write_to_pm ? "active" : undefined,
        }),
    ]);
    return { routes, settings };
}

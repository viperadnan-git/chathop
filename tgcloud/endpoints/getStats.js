import { caller, ownedRoute } from "../lib/endpoint.js";
import { hourOf } from "../lib/shared/stats.js";
import * as store from "../lib/store.js";

/** `{ route }`: that forward's stats, without what the errors said. Without it: the whole bot's, for whoever
 * runs it. `hour` is the server's, so the app's clock cannot shift the bars.
 * `stats` leaves as JSON text: the bridge refuses an object with number keys
 * ("v8::Object key is not a string"), and the document is keyed by hour. */
export default async function (input, ctx) {
    const hour = hourOf();
    if (input?.route !== undefined) {
        const user = await caller(ctx);
        const route = await ownedRoute(user.id, input.route);
        const stats = await store.routeStats(route.id);
        // What an unknown error said is for whoever runs the bot.
        if (stats) delete stats.e;
        return { stats: JSON.stringify(stats), hour };
    }
    await caller(ctx, { admin: true });
    const [stats, counts] = await Promise.all([
        store.botStats(),
        store.botCounts(),
    ]);
    return { stats: JSON.stringify(stats), hour, ...counts };
}

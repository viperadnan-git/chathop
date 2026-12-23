import { refreshBotFacts } from "../lib/app.js";
import { applyProfile } from "../lib/profile.js";
import { backfillUsers } from "../lib/store.js";

/** Applies the bot's public face and adds missing users. Run by `bun run setup` after each deploy. */
export default async function () {
    await refreshBotFacts();
    return { ...(await applyProfile()), usersAdded: await backfillUsers() };
}

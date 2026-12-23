import { applyProfile } from "../lib/profile.js";
import { backfillUsers } from "../lib/store.js";

/** Applies the bot's public face and adds missing users. Run by `bun run setup` after each deploy. */
export default async function () {
    return { ...(await applyProfile()), usersAdded: await backfillUsers() };
}

import { applyProfile } from "../lib/profile.js";

/** Applies the bot's public face. Run by `bun run setup` after each deploy. */
export default async function () {
    return applyProfile();
}

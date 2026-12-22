import { reconcileChat } from "../lib/access.js";
import { postVerdict } from "../lib/rights.js";
import * as store from "../lib/store.js";

export default async function (update) {
    const { chat, new_chat_member: member } = update;
    await store.saveChat(chat);

    const verdict =
        chat.type === "private"
            ? member.status === "kicked"
                ? { ok: false, status: "blocked" }
                : { ok: true }
            : postVerdict(chat.type, member);

    await reconcileChat(chat, verdict);
}

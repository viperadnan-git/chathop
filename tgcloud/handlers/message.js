import { api } from "sdk";
import { handleCommand, handleIdHere } from "../lib/commands.js";
import { fanOut } from "../lib/forwarding/forward.js";
import { recapture } from "../lib/photos.js";
import { handleShared } from "../lib/picker.js";
import * as store from "../lib/store.js";

export default async function (message) {
    try {
        await handle(message);
    } finally {
        // Last, so the reply never waits for it.
        if (message.chat.type === "private")
            await store.saveUser(message.from, { status: "active" });
    }
}

async function handle(message) {
    // A supergroup migration is announced in the old chat; rewrite before anything
    // else, or this message forwards from an id that no longer receives updates.
    if (message.migrate_to_chat_id) {
        await store.migrateChat(message.chat.id, message.migrate_to_chat_id);
        return;
    }
    // The new supergroup's side, for when the old group's message was missed.
    // Running both is harmless: the second finds nothing under the old id.
    if (message.migrate_from_chat_id) {
        await store.migrateChat(message.migrate_from_chat_id, message.chat.id);
        await store.saveChat(message.chat);
        return;
    }

    if (message.new_chat_title) {
        await store.saveChat(message.chat);
        return;
    }

    if (message.new_chat_photo || message.delete_chat_photo) {
        await recapture(message.chat.id);
        return;
    }

    if (message.chat_shared) {
        const reply = await handleShared(message);
        if (reply)
            await api.sendMessage({
                chat_id: message.chat.id,
                parse_mode: "HTML",
                ...reply,
            });
        return;
    }

    // Only /id is a command outside a private chat — a group source may well
    // carry text starting with a slash that is meant to be forwarded.
    const command =
        message.chat.type === "private" ? handleCommand : handleIdHere;
    if (await command(message)) return;

    await fanOut(message);
}

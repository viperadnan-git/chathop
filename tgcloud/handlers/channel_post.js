import { handleIdHere } from "../lib/commands.js";
import { fanOut } from "../lib/forwarding/forward.js";
import { recapture } from "../lib/photos.js";
import * as store from "../lib/store.js";

export default async function (post) {
    if (post.new_chat_title) {
        await store.saveChat(post.chat);
        return;
    }

    if (post.new_chat_photo || post.delete_chat_photo) {
        await recapture(post.chat.id);
        return;
    }

    if (await handleIdHere(post)) return;

    await fanOut(post);
}

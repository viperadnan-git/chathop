import { flushAlbum } from "../lib/forwarding/forward.js";

export default async function ({ key, checks }) {
    await flushAlbum(key, checks);
}

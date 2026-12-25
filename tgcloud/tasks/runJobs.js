import { api } from "sdk";
import { gaveUp, sendBatch } from "../lib/broadcast.js";
import { lostCommand, runCommand } from "../lib/commands.js";
import {
    flushAlbum,
    holdForAlbum,
    lostAlbum,
    lostForward,
    sendForward,
} from "../lib/forwarding/forward.js";
import { lostOp, runOp } from "../lib/ops.js";
import { runJobs } from "../lib/queue.js";

// Return: done, or `{ next, delay }` to go on. Throw: retried, unless Telegram
// refused it for good.
const handlers = {
    // Returns nothing: Telegram's answer is not a next step.
    call: async ({ method, params }) => {
        await api[method](params);
    },
    forward: sendForward,
    album: flushAlbum,
    hold: holdForAlbum,
    broadcast: sendBatch,
    op: runOp,
    command: runCommand,
};
const dropped = {
    broadcast: gaveUp,
    forward: lostForward,
    album: lostAlbum,
    op: lostOp,
    command: lostCommand,
};

export default (_input, ctx) =>
    runJobs(handlers, { sweep: Boolean(ctx?.task?.schedule), dropped });

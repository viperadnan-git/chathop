import { api } from "sdk";
import { runJobs } from "../lib/queue.js";

// Return: done, or `{ next, delay }` to go on. Throw: retried, unless Telegram
// refused it for good.
const handlers = {
    // Returns nothing: Telegram's answer is not a next step.
    call: async ({ method, params }) => {
        await api[method](params);
    },
};

export default () => runJobs(handlers);

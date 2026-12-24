import { safely, webApp } from "$ui/telegram";

export * from "$ui/telegram";

export const close = () => webApp?.close();

/** Both events fire on a return; whichever lands first wins. Returns the
 * unsubscribe. */
export function onReturn(run: () => void) {
    const back = () => {
        if (!document.hidden) run();
    };
    addEventListener("focus", back);
    document.addEventListener("visibilitychange", back);
    return () => {
        removeEventListener("focus", back);
        document.removeEventListener("visibilitychange", back);
    };
}

/** `unknown`: the sheet closed but Telegram never said how — a dismissal, or a
 * pick whose callback was late. The caller must re-read, not report either. */
/** The two kinds request_chat makes you choose between: chat_is_channel is
 * required, so one prepared button cannot offer both. */
export const CHAT_KINDS = [
    { value: "channel", label: "Channel", icon: "channel" },
    { value: "group", label: "Group", icon: "group" },
] as const;

export type PickResult = "picked" | "cancelled" | "unsupported" | "unknown";

// A picker is open: its own return is not the user coming back to the app, and
// reloading then would race the caller's own poll.
let picking = 0;
export const isPicking = () => picking > 0;

// Telegram does not always call back when the picker closes. Focus returning
// ends the wait, after a moment in case the answer is still on its way.
const SETTLE_MS = 700;

export const requestChat = (requestId: string) =>
    new Promise<PickResult>((resolve) => {
        if (!webApp?.requestChat) return resolve("unsupported");

        picking += 1;
        let settled = false;
        let timer: ReturnType<typeof setTimeout>;
        let stop = () => {};
        const settle = (result: PickResult) => {
            if (settled) return;
            settled = true;
            picking -= 1;
            clearTimeout(timer);
            stop();
            resolve(result);
        };
        stop = onReturn(() => {
            clearTimeout(timer);
            timer = setTimeout(() => settle("unknown"), SETTLE_MS);
        });

        try {
            webApp.requestChat(requestId, (ok) =>
                settle(ok ? "picked" : "cancelled"),
            );
        } catch {
            settle("unsupported");
        }
    });

let asked = false;

/** Lets the bot say when a forward stops. The answer is not needed: the bot
 * tries either way. Once per launch, since the launch data never updates. */
export function askToMessage() {
    if (asked || webApp?.initDataUnsafe?.user?.allows_write_to_pm) return;
    asked = true;
    safely(() => webApp?.requestWriteAccess?.());
}

export const TOO_OLD =
    "This version of Telegram cannot open the chat list. Update it, or enter the chats yourself.";

import { safely, webApp } from "$ui/telegram";

export * from "$ui/telegram";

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

/** request_chat requires chat_is_channel, so one button cannot offer both. */
export const CHAT_KINDS = [
    { value: "channel", label: "Channel", icon: "channel" },
    { value: "group", label: "Group", icon: "group" },
] as const;

/** `unknown`: dismissed, or the callback was late. The caller must re-read. */
export type PickResult = "picked" | "cancelled" | "unsupported" | "unknown";

// A picker's own return is not the user coming back: reloading then would race
// the caller's poll.
let picking = 0;
export const isPicking = () => picking > 0;

// Telegram does not always call back when the picker closes. Focus returning
// ends the wait, after a moment for a late answer.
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

/** Lets the bot say when a forward stops. Once per launch, since the launch
 * data never updates. */
export function askToMessage() {
    if (asked || webApp?.initDataUnsafe?.user?.allows_write_to_pm) return;
    asked = true;
    safely(() => webApp?.requestWriteAccess?.());
}

export const TOO_OLD =
    "This version of Telegram cannot open the chat list. Update it, or enter the chats yourself.";

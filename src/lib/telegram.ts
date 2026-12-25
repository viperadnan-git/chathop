import { safely, webApp } from "$ui/telegram";

export * from "$ui/telegram";

let asked = false;

/** Lets the bot say when a forward stops. Once per launch, since the launch
 * data never updates. */
export function askToMessage() {
    if (asked || webApp?.initDataUnsafe?.user?.allows_write_to_pm) return;
    asked = true;
    safely(() => webApp?.requestWriteAccess?.());
}

export const TOO_OLD =
    "This version of Telegram can't open the chat list. Update it, or";
export const STUCK =
    "Telegram is still waiting on the last chat list. Close this app and open it again, or";

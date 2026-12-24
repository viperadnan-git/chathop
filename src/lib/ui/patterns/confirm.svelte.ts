import { popup } from "../telegram";

/** Set `native` to false to always draw the kit's Dialog. */
export const dialogs = { native: true };

type Request = {
    title: string;
    body: string[];
    confirmLabel?: string;
    destructive: boolean;
    cancellable: boolean;
    settle: (ok: boolean) => void;
};

export const dialog = $state<{ current: Request | null }>({ current: null });

// Telegram's own popup where it can show this one, the Dialog where not.
function open(req: Omit<Request, "settle">): Promise<boolean> {
    const shown =
        dialogs.native &&
        popup({
            title: req.title,
            message: req.body.join("\n\n"),
            buttons: req.cancellable
                ? [
                      req.confirmLabel
                          ? {
                                id: "ok",
                                type: req.destructive
                                    ? "destructive"
                                    : "default",
                                text: req.confirmLabel,
                            }
                          : { id: "ok", type: "ok" },
                      { type: "cancel" },
                  ]
                : [{ type: "close" }],
        });
    if (shown) return shown.then((id) => id === "ok");
    return draw(req);
}

function draw(req: Omit<Request, "settle">): Promise<boolean> {
    // A second request would strand the first caller's promise for ever.
    dialog.current?.settle(false);

    return new Promise((resolve) => {
        dialog.current = {
            ...req,
            settle: (ok) => {
                dialog.current = null;
                resolve(ok);
            },
        };
    });
}

export const ask = (
    title: string,
    body: string | string[],
    confirmLabel?: string,
    destructive = true,
): Promise<boolean> =>
    open({
        title,
        body: Array.isArray(body) ? body : [body],
        confirmLabel,
        destructive,
        cancellable: true,
    });

export const alert = (title: string, body: string | string[]): Promise<void> =>
    open({
        title,
        body: Array.isArray(body) ? body : [body],
        destructive: false,
        cancellable: false,
    }).then(() => {});

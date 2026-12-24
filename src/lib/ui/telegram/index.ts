type NativeButton = {
    setParams(params: {
        text?: string;
        is_active?: boolean;
        is_visible?: boolean;
        color?: string;
        text_color?: string;
        position?: Position;
        /** Bot API 7.10. */
        has_shine_effect?: boolean;
        /** Bot API 9.5. */
        icon_custom_emoji_id?: string;
    }): void;
    showProgress(leaveActive?: boolean): void;
    hideProgress(): void;
    onClick(cb: () => void): void;
    offClick(cb: () => void): void;
};

/** Where the secondary button stands, against the main one. */
export type Position = "left" | "right" | "top" | "bottom";

type WebApp = {
    initData: string;
    Serverless?: unknown;
    initDataUnsafe?: { user?: { id: number; allows_write_to_pm?: boolean } };
    ready(): void;
    expand(): void;
    close(): void;
    platform?: string;
    themeParams?: { hint_color?: string; button_color?: string };
    MainButton?: NativeButton;
    /** Bot API 7.10. */
    SecondaryButton?: NativeButton;
    isExpanded?: boolean;
    disableVerticalSwipes?(): void;
    // Colour keys, not hex, so they keep following the user's theme.
    setHeaderColor?(color: string): void;
    setBackgroundColor?(color: string): void;
    setBottomBarColor?(color: string): void;
    openLink?(url: string): void;
    openTelegramLink?(url: string): void;
    isVersionAtLeast?(version: string): boolean;
    requestWriteAccess?(cb?: (allowed: boolean) => void): void;
    requestChat?(requestId: string, cb?: (ok: boolean) => void): void;
    HapticFeedback?: {
        notificationOccurred(t: "error" | "success" | "warning"): void;
        impactOccurred(
            style: "light" | "medium" | "heavy" | "rigid" | "soft",
        ): void;
        selectionChanged(): void;
    };
    BackButton?: {
        show(): void;
        hide(): void;
        onClick(cb: () => void): void;
    };
    /** Bot API 7.0. */
    SettingsButton?: {
        show(): void;
        hide(): void;
        onClick(cb: () => void): void;
    };
    /** Bot API 6.2. */
    showPopup?(
        params: { title?: string; message: string; buttons?: PopupButton[] },
        cb?: (id: string | null) => void,
    ): void;
    enableClosingConfirmation?(): void;
    disableClosingConfirmation?(): void;
    /** Bot API 9.1. */
    hideKeyboard?(): void;
};

export type PopupButton = {
    id?: string;
    /** ok, close and cancel carry Telegram's own, translated text. */
    type?: "default" | "ok" | "close" | "cancel" | "destructive";
    text?: string;
};

type WithTelegram = { Telegram?: { WebApp?: WebApp } };

export const webApp = (globalThis as WithTelegram).Telegram?.WebApp;

/**
 * Version-gated methods exist on the object whatever the client's version and
 * *throw* when too old, so optional chaining is no protection.
 */
export function safely(call: () => void) {
    try {
        call();
    } catch {}
}

export function init() {
    if (!webApp) return;
    const app = webApp;

    app.ready();
    app.expand();

    safely(() => app.disableVerticalSwipes?.());

    // Pages sit on the grouped-list background; the header and the area behind
    // the webview default to bg_color, which shows as a seam in most themes.
    safely(() => app.setHeaderColor?.("secondary_bg_color"));
    safely(() => app.setBackgroundColor?.("secondary_bg_color"));
    safely(() => app.setBottomBarColor?.("secondary_bg_color"));
}

export function backButton(visible: boolean) {
    safely(() =>
        visible ? webApp?.BackButton?.show() : webApp?.BackButton?.hide(),
    );
}

export const onBackButton = (cb: () => void) =>
    safely(() => webApp?.BackButton?.onClick(cb));

/** The Settings item in the Mini App's menu. Call once; show it with
 * `settingsButton`. */
export const onSettingsButton = (cb: () => void) =>
    safely(() => webApp?.SettingsButton?.onClick(cb));

export function settingsButton(visible: boolean) {
    safely(() =>
        visible
            ? webApp?.SettingsButton?.show()
            : webApp?.SettingsButton?.hide(),
    );
}

/** Whether Telegram asks before the app is closed. */
export function closingConfirmation(on: boolean, app = webApp) {
    safely(() =>
        on
            ? app?.enableClosingConfirmation?.()
            : app?.disableClosingConfirmation?.(),
    );
}

/** The native bottom button is outside the page, so a tap on it leaves the
 * keyboard up. */
export const hideKeyboard = (app = webApp) =>
    safely(() => app?.hideKeyboard?.());

/**
 * Telegram's own popup. Resolves with the id of the button pressed, or null
 * when it is dismissed. Null when it cannot be shown: no Telegram, text over
 * Telegram's limits, or another popup open. Draw your own then.
 */
export function popup(
    params: { title?: string; message: string; buttons: PopupButton[] },
    app = webApp,
): Promise<string | null> | null {
    if (!app?.showPopup || app.platform === "unknown") return null;
    if (app.isVersionAtLeast?.("6.2") === false) return null;
    const { title = "", message, buttons } = params;
    if (title.length > 64 || !message || message.length > 256) return null;
    if (!buttons.length || buttons.length > 3) return null;
    if (buttons.some((b) => (b.text ?? "").length > 64)) return null;
    let settle: (id: string | null) => void = () => {};
    const pressed = new Promise<string | null>((resolve) => {
        settle = resolve;
    });
    try {
        // Throws while another popup is open.
        app.showPopup(params, (id) => settle(id ?? null));
    } catch {
        return null;
    }
    return pressed;
}

export const openLink = (url: string) => {
    if (webApp?.openLink) safely(() => webApp.openLink?.(url));
    else globalThis.open(url, "_blank");
};

export const openTelegramLink = (url: string) => {
    if (webApp?.openTelegramLink) webApp.openTelegramLink(url);
    else globalThis.open(url, "_blank");
};

export async function copyText(text: string): Promise<boolean> {
    try {
        await navigator.clipboard.writeText(text);
        return true;
    } catch {
        return false;
    }
}

type BottomState = {
    label: string;
    disabled?: boolean;
    busy?: boolean;
    /** The secondary button only. */
    position?: Position;
    /** A shimmer across it, to draw the eye. */
    shine?: boolean;
    /** A custom emoji's id, shown before the label. */
    emoji?: string;
    onclick: () => void;
};

function driver(which: "MainButton" | "SecondaryButton") {
    const main = which === "MainButton";
    let tap: (() => void) | undefined;
    let holder: object | undefined;
    let extras = false;

    return (
        state: BottomState | null,
        app = webApp,
        owner?: object,
    ): boolean => {
        const button = app?.[which];
        // The script defines both in a plain browser too, drawing nothing.
        if (!button || app.platform === "unknown") return false;
        // With no isVersionAtLeast it is not the real script: let it through.
        if (!main && app.isVersionAtLeast?.("7.10") === false) return false;

        if (!state && owner && holder && holder !== owner) return true;
        holder = state ? owner : undefined;

        if (tap) button.offClick(tap);
        tap = state?.onclick;
        if (!state) {
            button.hideProgress();
            button.setParams({ is_visible: false });
            return true;
        }
        button.onClick(state.onclick);

        // Before setParams: hideProgress re-enables an inactive button.
        if (state.busy) button.showProgress();
        else button.hideProgress();
        // Clients do not dim an inactive button themselves. The main one is
        // a fill, the secondary one is text on the bar.
        const theme = app.themeParams ?? {};
        const color = state.disabled ? theme.hint_color : theme.button_color;
        // setParams throws on an empty label, and on one over 64.
        const text = state.label.trim().slice(0, 64);
        button.setParams({
            ...(text && { text }),
            is_active: !state.disabled && !state.busy,
            is_visible: true,
            ...(color && (main ? { color } : { text_color: color })),
            ...(!main && { position: state.position ?? "left" }),
        });
        // Apart, and only once asked for: an older client may refuse them.
        if (state.shine || state.emoji || extras) {
            extras = !!(state.shine || state.emoji);
            safely(() =>
                button.setParams({
                    has_shine_effect: !!state.shine,
                    icon_custom_emoji_id: state.emoji ?? "",
                }),
            );
        }
        return true;
    };
}

/** Shows, updates or (null) hides Telegram's bottom button. False when there is
 * none to drive. An owner's null leaves a button that another owner holds. */
export const bottomButton = driver("MainButton");
/** The same, for the second button beside or over it. */
export const secondaryButton = driver("SecondaryButton");

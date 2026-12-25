import { afterEach, beforeEach, expect, jest, test } from "bun:test";
import {
    bareId,
    bottomButton,
    closingConfirmation,
    headerColor,
    hideKeyboard,
    init,
    onReturn,
    popup,
    requestChat,
    secondaryButton,
} from "../src/lib/ui/telegram/index.ts";

let app;
beforeEach(() => {
    const fake = { params: {}, handlers: [], progress: false };
    // showProgress and hideProgress also flip is_active, as telegram-web-app.js does.
    fake.MainButton = {
        setParams: (params) => {
            const { text } = params;
            if (text !== undefined && (!text.trim() || text.trim().length > 64))
                throw Error("WebAppBottomButtonParamInvalid");
            Object.assign(fake.params, params);
        },
        showProgress: () => {
            fake.progress = true;
            fake.params.is_active = false;
        },
        hideProgress: () => {
            fake.progress = false;
            fake.params.is_active = true;
        },
        onClick: (cb) => fake.handlers.push(cb),
        offClick: (cb) => {
            fake.handlers = fake.handlers.filter((h) => h !== cb);
        },
    };
    fake.second = {};
    fake.SecondaryButton = {
        ...fake.MainButton,
        setParams: (params) => Object.assign(fake.second, params),
        showProgress() {},
        hideProgress() {},
    };
    app = fake;
});

test("no Telegram: nothing to drive", () => {
    expect(bottomButton({ label: "Save", onclick() {} }, undefined)).toBe(
        false,
    );
});
test("a plain browser with the script loaded has none either", () => {
    app.platform = "unknown";
    expect(bottomButton({ label: "Save", onclick() {} }, app)).toBe(false);
});
test("shows with the label, enabled", () => {
    expect(bottomButton({ label: "Save", onclick() {} }, app)).toBe(true);
    expect(app.params).toEqual({
        text: "Save",
        is_active: true,
        is_visible: true,
    });
});
test("disabled stays disabled", () => {
    bottomButton({ label: "Save", disabled: true, onclick() {} }, app);
    expect(app.params.is_active).toBe(false);
});
test("disabled is dimmed, and enabled again takes the button colour", () => {
    app.themeParams = { hint_color: "#888888", button_color: "#248bda" };
    bottomButton({ label: "Save", disabled: true, onclick() {} }, app);
    expect(app.params.color).toBe("#888888");
    bottomButton({ label: "Save", onclick() {} }, app);
    expect(app.params.color).toBe("#248bda");
});
test("a theme changed under an open app repaints both buttons", () => {
    let changed;
    app.onEvent = (event, cb) => {
        const before = changed;
        if (event === "themeChanged")
            changed = () => {
                before?.();
                cb();
            };
    };
    app.themeParams = { hint_color: "#888888", button_color: "#248bda" };
    bottomButton({ label: "Save", onclick() {} }, app);
    secondaryButton({ label: "Skip", disabled: true, onclick() {} }, app);
    app.themeParams = { hint_color: "#999999", button_color: "#aa0000" };
    changed();
    expect(app.params.color).toBe("#aa0000");
    expect(app.second.text_color).toBe("#999999");
    expect(app.handlers.length).toBe(2);
    bottomButton(null, app);
    changed();
    expect(app.params.is_visible).toBe(false);
});
test("a new state replaces the old handler", () => {
    const a = () => {};
    const b = () => {};
    bottomButton({ label: "Save", onclick: a }, app);
    bottomButton({ label: "Done", onclick: b }, app);
    expect(app.handlers).toEqual([b]);
});
test("null hides it and removes the handler", () => {
    bottomButton({ label: "Save", onclick() {} }, app);
    bottomButton(null, app);
    expect(app.params.is_visible).toBe(false);
    expect(app.handlers).toEqual([]);
});
test("busy shows progress and blocks taps", () => {
    bottomButton({ label: "Save", busy: true, onclick() {} }, app);
    expect(app.progress).toBe(true);
    expect(app.params.is_active).toBe(false);
});
test("an owner's release leaves another owner's button alone", () => {
    const [a, b] = [{}, {}];
    const done = () => {};
    bottomButton({ label: "Save", onclick() {} }, app, a);
    bottomButton({ label: "Done", onclick: done }, app, b);
    bottomButton(null, app, a);
    expect(app.params.is_visible).toBe(true);
    expect(app.params.text).toBe("Done");
    expect(app.handlers).toEqual([done]);

    bottomButton(null, app, b);
    expect(app.params.is_visible).toBe(false);
    expect(app.handlers).toEqual([]);
});
test("a release with nobody holding the button keeps it hidden", () => {
    const a = {};
    bottomButton({ label: "Save", onclick() {} }, app, a);
    bottomButton(null, app, a);
    expect(() => bottomButton(null, app, a)).not.toThrow();
    expect(app.params.is_visible).toBe(false);
    expect(app.handlers).toEqual([]);
});
test("a label Telegram refuses does not throw", () => {
    const onclick = () => {};
    bottomButton({ label: "Save", onclick() {} }, app);
    bottomButton({ label: " ", disabled: true, onclick }, app);
    expect(app.params).toEqual({
        text: "Save",
        is_active: false,
        is_visible: true,
    });
    expect(app.handlers).toEqual([onclick]);
    bottomButton({ label: ` ${"x".repeat(80)}`, onclick }, app);
    expect(app.params.text).toBe("x".repeat(64));
});

test("the secondary button is text on the bar, at its side", () => {
    app.themeParams = { hint_color: "#888888", button_color: "#248bda" };
    const state = { label: "Cancel", onclick() {} };
    expect(secondaryButton({ ...state, position: "top" }, app)).toBe(true);
    expect(app.second).toEqual({
        text: "Cancel",
        is_active: true,
        is_visible: true,
        text_color: "#248bda",
        position: "top",
    });
    secondaryButton({ ...state, disabled: true }, app);
    expect(app.second.text_color).toBe("#888888");
    expect(app.second.position).toBe("left");
    expect(app.params).toEqual({});
    secondaryButton(null, app);
    expect(app.second.is_visible).toBe(false);
});
test("a client before 7.10 has no secondary button", () => {
    app.isVersionAtLeast = () => false;
    expect(secondaryButton({ label: "Cancel", onclick() {} }, app)).toBe(false);
    expect(bottomButton({ label: "Save", onclick() {} }, app)).toBe(true);
});

test("shine and emoji are sent apart, and cleared for the next owner", () => {
    const sent = [];
    const set = app.MainButton.setParams;
    app.MainButton.setParams = (p) => {
        sent.push(p);
        set(p);
    };
    bottomButton({ label: "Save", onclick() {} }, app);
    expect(sent.length).toBe(1);
    bottomButton({ label: "Buy", shine: true, emoji: "5", onclick() {} }, app);
    expect(sent.at(-1)).toEqual({
        has_shine_effect: true,
        icon_custom_emoji_id: "5",
    });
    bottomButton({ label: "Save", onclick() {} }, app);
    expect(sent.at(-1)).toEqual({
        has_shine_effect: false,
        icon_custom_emoji_id: "",
    });
    bottomButton({ label: "Save", onclick() {} }, app);
    expect(sent.at(-1).text).toBe("Save");
});
test("a client that refuses the extras still shows the button", () => {
    const set = app.MainButton.setParams;
    app.MainButton.setParams = (p) => {
        if ("has_shine_effect" in p) throw Error("WebAppMethodUnsupported");
        set(p);
    };
    bottomButton({ label: "Buy", shine: true, onclick() {} }, app);
    expect(app.params.is_visible).toBe(true);
});
test("popup resolves with the button pressed, null when dismissed", async () => {
    let asked;
    let press;
    app.showPopup = (params, cb) => {
        asked = params;
        press = cb;
    };
    const buttons = [{ id: "ok", type: "destructive", text: "Delete" }];
    const first = popup({ title: "Delete?", message: "Gone.", buttons }, app);
    expect(asked.title).toBe("Delete?");
    press("ok");
    expect(await first).toBe("ok");
    const second = popup({ message: "Gone.", buttons }, app);
    press(undefined);
    expect(await second).toBe(null);
});
test("popup declines what Telegram would refuse", () => {
    app.showPopup = () => {
        throw Error("WebAppPopupOpened");
    };
    const buttons = [{ type: "close" }];
    expect(popup({ message: "Hi", buttons }, app)).toBe(null);
    app.showPopup = () => {};
    const no = (params) => expect(popup(params, app)).toBe(null);
    no({ message: "x".repeat(257), buttons });
    no({ message: "", buttons });
    no({ title: "x".repeat(65), message: "Hi", buttons });
    no({ message: "Hi", buttons: [] });
    no({ message: "Hi", buttons: Array(4).fill({ type: "ok" }) });
    no({ message: "Hi", buttons: [{ text: "x".repeat(65) }] });
    expect(popup({ message: "Hi", buttons }, undefined)).toBe(null);
    app.platform = "unknown";
    no({ message: "Hi", buttons });
    app.platform = "ios";
    app.isVersionAtLeast = () => false;
    no({ message: "Hi", buttons });
});
test("closing confirmation and the keyboard survive an old client", () => {
    const calls = [];
    app.enableClosingConfirmation = () => calls.push("on");
    app.disableClosingConfirmation = () => calls.push("off");
    closingConfirmation(true, app);
    closingConfirmation(false, app);
    expect(calls).toEqual(["on", "off"]);
    app.hideKeyboard = () => {
        throw Error("WebAppMethodUnsupported");
    };
    expect(() => hideKeyboard(app)).not.toThrow();
    expect(() => closingConfirmation(true, {})).not.toThrow();
});

// --- a page around it ----------------------------------------------------------

const COLOURS = {
    "--ui-page": "#101010",
    "--ui-muted": "#202020",
    "--ui-button-bg": "#303030",
    "--ui-on-accent": "#404040",
};
let page;

/** What of a browser the kit's Telegram layer touches. */
function open(palette) {
    page = new EventTarget();
    page.hidden = false;
    page.documentElement = { dataset: { uiPalette: palette } };
    globalThis.document = page;
    globalThis.addEventListener = (type, run) =>
        page.addEventListener(`window:${type}`, run);
    globalThis.removeEventListener = (type, run) =>
        page.removeEventListener(`window:${type}`, run);
    page.createElement = () => ({ style: {}, remove() {} });
    page.documentElement.append = () => {};
    globalThis.getComputedStyle = ({ style }) => ({
        color: COLOURS[style.color.slice(4, -1)],
    });
}
const browser = [
    "document",
    "addEventListener",
    "removeEventListener",
    "getComputedStyle",
].map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)]);
afterEach(() => {
    jest.useRealTimers();
    for (const [name, was] of browser)
        if (was) Object.defineProperty(globalThis, name, was);
        else delete globalThis[name];
});
const focus = () => page.dispatchEvent(new Event("window:focus"));

test("the page's own palette reaches what Telegram draws", () => {
    const seen = {};
    let changed;
    Object.assign(app, {
        ready() {},
        expand() {},
        setHeaderColor: (c) => (seen.header = c),
        setBackgroundColor: (c) => (seen.background = c),
        setBottomBarColor: (c) => (seen.bar = c),
        onEvent: (_, run) => (changed = run),
        themeParams: { hint_color: "#888888", button_color: "#248bda" },
        showPopup() {},
    });
    const ask = () =>
        popup({ message: "Hi", buttons: [{ type: "close" }] }, app);
    const state = { label: "Save", onclick() {} };

    open(undefined);
    init(app);
    expect(new Set(Object.values(seen))).toEqual(
        new Set(["secondary_bg_color"]),
    );
    expect(ask()).not.toBe(null);

    open(""); // <html data-ui-palette>, with no name
    init(app);
    expect(seen).toEqual({
        header: "#101010",
        background: "#101010",
        bar: "#101010",
    });
    expect(ask()).toBe(null);
    headerColor("--ui-muted", app);
    expect(seen).toMatchObject({ header: "#202020", bar: "#101010" });
    init(app);
    changed();
    expect(seen.header).toBe("#202020");
    headerColor(undefined, app);
    expect(seen.header).toBe("#101010");
    bottomButton(state, app);
    expect(app.params).toMatchObject({
        color: "#303030",
        text_color: "#404040",
    });
    bottomButton({ ...state, disabled: true }, app);
    expect(app.params.color).toBe("#202020");
    secondaryButton(state, app);
    expect(app.second).toMatchObject({
        color: "#101010",
        text_color: "#303030",
    });
});

test("requestChat says how the list ended", async () => {
    jest.useFakeTimers();
    open();
    expect(await requestChat("1", {})).toBe("unsupported");
    const old = () => {
        throw Error("WebAppMethodUnsupported");
    };
    expect(await requestChat("1", { requestChat: old })).toBe("unsupported");
    const opened = () => {
        throw Error("WebAppRequestChatOpened");
    };
    expect(await requestChat("1", { requestChat: opened })).toBe("stuck");
    for (const [ok, result] of [
        [true, "picked"],
        [false, "cancelled"],
    ]) {
        const list = { requestChat: (_, done) => done(ok) };
        expect(await requestChat("1", list)).toBe(result);
    }
    // A closed list counts as open for a moment.
    jest.advanceTimersByTime(700);
});

test("a list that closes in silence ends the wait, and is no return", async () => {
    jest.useFakeTimers();
    open();
    let back = 0;
    const stop = onReturn(() => back++);
    focus();
    expect(back).toBe(1);

    const ended = requestChat("1", { requestChat() {} });
    focus();
    jest.advanceTimersByTime(700);
    expect(await ended).toBe("unknown");
    focus();
    expect(back).toBe(1);
    jest.advanceTimersByTime(700);
    focus();
    expect(back).toBe(2);
    stop();
    focus();
    expect(back).toBe(2);
});

test("a chat's bare id", () => {
    expect(bareId(42)).toBe(42);
    expect(bareId(-1005880278033)).toBe(5880278033);
    // A small group, not a channel, though it starts with -100 too.
    expect(bareId(-1001234567)).toBe(1001234567);
});

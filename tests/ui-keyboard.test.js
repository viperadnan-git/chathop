import { expect, test } from "bun:test";
import { cornerIcon, labelParts } from "../src/lib/ui/patterns/keyboard.ts";

test("a button's corner says where it leads", () => {
    for (const [button, icon] of [
        [{ callback_data: "x" }, undefined],
        [{ callback_game: {} }, undefined],
        [{ url: "https://example.com/t.me/" }, "arrow-up-right"],
        [{ url: "https://t.me/durov" }, undefined],
        [{ url: "tg://user?id=1" }, undefined],
        [{ url: "https://t.me/bot?startapp=x" }, "apps"],
        [{ login_url: { url: "https://example.com" } }, "arrow-up-right"],
        [{ web_app: { url: "https://example.com" } }, "apps"],
        [{ copy_text: { text: "x" } }, "copy"],
        [{ pay: true }, "card"],
        [{ switch_inline_query: "" }, "forward"],
        [{ switch_inline_query_current_chat: "" }, "forward"],
        [{ switch_inline_query_chosen_chat: {} }, "forward"],
    ])
        expect(cornerIcon({ text: "x", ...button })).toBe(icon);
});

test("only a Pay button has stars drawn in its label", () => {
    expect(labelParts({ text: "Pay ⭐️5", pay: true })).toEqual([
        "Pay ",
        "⭐️",
        "5",
    ]);
    expect(labelParts({ text: "5 XTR" })).toEqual(["5 XTR"]);
});

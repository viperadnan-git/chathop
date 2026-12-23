// The Mini App's calls to the endpoints.

import { beforeEach, expect, test } from "bun:test";

const answers = [];
const asked = [];
globalThis.Telegram = {
    WebApp: {
        Serverless: {
            call(name, _input, cb) {
                asked.push(name);
                const [error, result] = answers.shift();
                cb(error, result);
            },
        },
    },
};
const api = await import("../src/lib/api.ts");

const killed = [{ message: "Internal error", type: "error" }, null];
const refusal = (code) => [
    { message: "no", type: "endpoint", parameters: { code } },
    null,
];
const route = { id: "r", sourceChatId: -1, destChatId: -2 };

beforeEach(() => {
    asked.length = answers.length = 0;
});

test("a forward whose making was cut off is made on a second try", async () => {
    answers.push(killed, [null, { route, routes: [route] }]);
    expect((await api.createRoute(-1, -2)).route).toEqual(route);
});

test("a forward the cut-off try did make counts as made", async () => {
    answers.push(killed, refusal("DUPLICATE"), [null, { routes: [route] }]);
    expect((await api.createRoute(-1, -2)).route).toEqual(route);
    expect(asked).toEqual(["addRoute", "addRoute", "getRoutes"]);
});

test("a refusal is not asked twice", async () => {
    answers.push(refusal("DUPLICATE"));
    await expect(api.createRoute(-1, -2)).rejects.toMatchObject({
        code: "DUPLICATE",
    });
    expect(asked).toEqual(["addRoute"]);
});

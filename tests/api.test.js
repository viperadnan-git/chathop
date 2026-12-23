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

const refusal = (code) => [
    { message: "no", type: "endpoint", parameters: { code } },
    null,
];
const route = { id: "r", sourceChatId: -1, destChatId: -2, version: 0 };
const op = [null, { op: "o" }];

beforeEach(() => {
    asked.length = answers.length = 0;
});

test("a forward is made by an op, asked about until it is done", async () => {
    answers.push(op, [null, { done: false }], [null, { done: true, route }]);
    expect(await api.createRoute(-1, -2)).toEqual(route);
    expect(asked).toEqual(["addRoute", "getOp", "getOp"]);
});

test("a refusal before the op is not asked about", async () => {
    answers.push(refusal("DUPLICATE"));
    await expect(api.createRoute(-1, -2)).rejects.toMatchObject({
        code: "DUPLICATE",
    });
    expect(asked).toEqual(["addRoute"]);
});

test("what the op was refused for reaches the caller", async () => {
    answers.push(op, refusal("FORBIDDEN"));
    await expect(api.swapChat(route, "source", -3)).rejects.toMatchObject({
        code: "FORBIDDEN",
    });
});

test("a refresh answers with its counts and the list", async () => {
    const result = { updated: 2, failed: 0, revived: 1, stopped: 0 };
    answers.push(op, [null, { done: true, result, routes: [route] }]);
    expect(await api.refreshChatNames("r")).toEqual({
        ...result,
        routes: [route],
    });
});

test("an ask that was cut off is asked again", async () => {
    const cut = [{ message: "Internal error", type: "error" }, null];
    answers.push(op, cut, [null, { done: true, route }]);
    expect(await api.createRoute(-1, -2)).toEqual(route);
    expect(asked).toEqual(["addRoute", "getOp", "getOp"]);
});

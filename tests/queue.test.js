// The job queue: what is sent, how often, and in which order.

import { beforeEach, test } from "bun:test";
import assert from "node:assert/strict";
import { drain, isDue, jobs, runJobs } from "./helpers/jobs.js";
import {
    enqueued,
    platform,
    refuse,
    respond,
    run,
    setup,
    sqlite,
} from "./helpers/sdk.js";

const { enqueue, runJobs: work } = await import("../tgcloud/lib/queue.js");

setup();

let refusals; // chat id -> the error a message to it throws
let messages; // what got through

const recipients = () => new Set(messages.map((m) => m.chat_id)).size;
const job = (chat_id) => ({
    method: "sendMessage",
    params: { chat_id, text: "x" },
});

beforeEach(() => {
    refusals = {};
    messages = [];
    respond("sendMessage", (params) => {
        if (refusals[params.chat_id]) throw refusals[params.chat_id];
        messages.push(params);
    });
});

test("two workers at once send everything, nobody twice", async () => {
    await enqueue(
        "call",
        Array.from({ length: 200 }, (_, i) => job(i + 1)),
    );
    await runJobs();
    assert.equal(messages.length, 5, "a batch at a time");
    assert.equal(enqueued.length, 2, "a full batch wakes the next run");
    await Promise.all([drain(), drain()]);
    assert.equal(messages.length, 200);
    assert.equal(recipients(), 200);
    assert.equal(jobs().length, 0);
});

test("a notice goes ahead of a broadcast already waiting", async () => {
    await enqueue(
        "call",
        Array.from({ length: 20 }, (_, i) => job(i + 1)),
        { priority: 1 },
    );
    sqlite.run("UPDATE jobs SET due_at = due_at - 60");
    await enqueue("call", [job(99)]);
    await runJobs();
    assert.ok(messages.some((m) => m.chat_id === 99));
    await drain();
    assert.equal(recipients(), 21);
});

test("flood control waits as told and costs no try; a refusal is final", async () => {
    refusals[1] = refuse(429, "Too Many Requests", { retry_after: 700 });
    refusals[2] = refuse(403, "Forbidden: bot was blocked by the user");
    await enqueue("call", [job(1), job(2)]);
    await runJobs();
    const [left, ...rest] = jobs();
    assert.equal(rest.length, 0);
    assert.equal(left.input.params.chat_id, 1);
    assert.equal(left.tries, 0);
    assert.ok(left.wait > 690);
});

test("a passing fault is retried, but not for ever", async () => {
    for (const fault of [refuse(502, "Bad Gateway"), new Error("network")]) {
        messages = [];
        refusals = { 5: fault };
        await enqueue("call", [job(5)]);
        for (let tries = 1; tries <= 4; tries++) {
            await runJobs();
            assert.equal(jobs()[0].tries, tries);
            assert.ok(jobs()[0].wait > 50, "not before the lease ends");
            isDue();
        }
        refusals = {};
        await runJobs();
        assert.equal(jobs().length, 0);
        assert.equal(messages.length, 0);

        refusals = { 5: fault };
        await enqueue("call", [job(5)]);
        await runJobs();
        refusals = {};
        isDue();
        await runJobs();
        assert.equal(messages.length, 1);
    }
});

test("a job waits for its delay, and survives a refused task", async () => {
    platform.tasksDown = true;
    await enqueue("call", [job(1)], { delay: 200_000 });
    await runJobs();
    assert.equal(messages.length, 0);
    isDue();
    await runJobs();
    assert.equal(messages.length, 1);
});

test("a job goes on from the step it last saved", async () => {
    const steps = [];
    let fault;
    const walk = ({ cursor }) => {
        steps.push(cursor);
        if (fault) throw fault;
        if (cursor < 3) return { next: { cursor: cursor + 1 }, delay: 30 };
    };
    const step = () => run(() => work({ walk }));

    await enqueue("walk", [{ cursor: 1 }]);
    fault = new Error("network");
    await step();
    fault = undefined;
    isDue();
    await step();
    const [job] = jobs();
    assert.deepEqual(job.input, { cursor: 2 });
    assert.equal(job.tries, 0, "a finished step clears the tries");
    assert.ok(job.wait > 25 && job.wait <= 30);
    assert.equal(enqueued.at(-1).delay, 30);

    fault = new Error("network");
    isDue();
    await step();
    fault = undefined;
    isDue();
    await step();
    isDue();
    await step();
    assert.deepEqual(steps, [1, 1, 2, 2, 3]);
    assert.equal(jobs().length, 0);
});

test("several jobs going on wake the worker once, for the soonest", async () => {
    await enqueue("walk", [{ delay: 40 }, { delay: 10 }, { delay: 20 }]);
    const before = enqueued.length;
    await run(() =>
        work({ walk: ({ delay }) => ({ next: { delay }, delay }) }),
    );
    assert.equal(enqueued.length, before + 1);
    assert.equal(enqueued.at(-1).delay, 10);
});

test("what Telegram answers a call is not a next step", async () => {
    respond("sendMessage", () => ({ next: { method: "sendMessage" } }));
    await enqueue("call", [job(1)]);
    await runJobs();
    assert.equal(jobs().length, 0);
});

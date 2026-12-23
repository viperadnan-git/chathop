// The job queue: what is sent, how often, and in which order.

import { beforeEach, test } from "bun:test";
import assert from "node:assert/strict";
import { drain, isDue, jobs, runJobs, sweep } from "./helpers/jobs.js";
import {
    enqueued,
    platform,
    refuse,
    respond,
    run,
    setup,
    sqlite,
} from "./helpers/sdk.js";

const {
    enqueue,
    enqueueInLanes,
    runJobs: work,
} = await import("../tgcloud/lib/queue.js");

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
    assert.equal(messages.length, 8, "a batch at a time");
    assert.equal(enqueued[1].delay, 0, "a full batch wakes the next run");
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
        for (const [tries, wait] of [
            [1, 5],
            [2, 20],
            [3, 80],
        ]) {
            await runJobs();
            assert.equal(jobs()[0].tries, tries);
            assert.ok(Math.abs(jobs()[0].wait - wait) <= 1);
            isDue();
        }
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
    assert.ok(enqueued.at(-1).delay <= 30, "someone looks by then");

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

test("jobs going on wake the worker for the soonest", async () => {
    await enqueue("walk", [{ delay: 40 }, { delay: 10 }, { delay: 20 }]);
    enqueued.length = 0;
    await run(() =>
        work({ walk: ({ delay }) => ({ next: { delay }, delay }) }),
    );
    const [first, ...rest] = enqueued.map((t) => t.delay);
    assert.equal(first, 35, "in case this run dies");
    assert.deepEqual([...new Set(rest)], [10]);
});

test("what Telegram answers a call is not a next step", async () => {
    respond("sendMessage", () => ({ next: { method: "sendMessage" } }));
    await enqueue("call", [job(1)]);
    await runJobs();
    assert.equal(jobs().length, 0);
});

// --- lanes -------------------------------------------------------------------

const DAY = 86_400;
const inLane = (lane, ...names) =>
    names.map((name) => ({ lane, seq: 0, input: { name } }));

/** Sends jobs through lanes, noting what ran and what overlapped. */
function recorder() {
    const ran = [];
    const busy = new Set();
    const overlaps = [];
    const lane = async ({ name }, job) => {
        if (busy.has(job.lane)) overlaps.push(name);
        busy.add(job.lane);
        await Bun.sleep(1);
        busy.delete(job.lane);
        ran.push(name);
    };
    const save = (jobs) =>
        run(() => enqueueInLanes("lane", jobs, { ttl: DAY }));
    const next = (options) => run(() => work({ lane }, options));
    return { ran, overlaps, save, next };
}

test("a free lane wakes the worker, a busy one has it already", async () => {
    const { ran, save, next } = recorder();
    await save([...inLane("a", 1, 2), ...inLane("b", 3)]);
    assert.deepEqual(
        enqueued.map((t) => t.delay),
        [0],
    );
    await save(inLane("a", 4));
    assert.equal(enqueued.length, 1);
    await next();
    assert.deepEqual(ran, [1, 3, 2, 4]);
    assert.equal(jobs().length, 0);
});

test("a lane keeps its order, one at a time, whoever runs it", async () => {
    const { ran, overlaps, save, next } = recorder();
    const names = Array.from({ length: 40 }, (_, i) => i);
    await Promise.all([
        ...names.map((n) => save(inLane("a", n))),
        ...names.map(() => next()),
    ]);
    for (let i = 0; i < 60 && jobs().length; i++) {
        isDue();
        await Promise.all([next(), next()]);
    }
    assert.deepEqual(ran, names);
    assert.deepEqual(overlaps, []);
});

test("a line goes by place, not by who saved first", async () => {
    const { ran, save, next } = recorder();
    const at = (seq) => save([{ lane: "a", seq, input: { name: seq } }]);
    await Promise.all([5, 3, 9, 1, 7].map(at));
    await next();
    assert.deepEqual(ran, [5, 1, 3, 7, 9], "5 was up before the rest came");
});

test("a stuck lane does not hold up another", async () => {
    const { ran, save, next } = recorder();
    await save(inLane("stuck", "s1"));
    await run(() =>
        work({
            lane: () => {
                throw refuse(429, "Too Many Requests", { retry_after: 500 });
            },
        }),
    );
    await save([...inLane("stuck", "s2"), ...inLane("b", "b1")]);
    await next();
    assert.deepEqual(ran, ["b1"]);
    isDue();
    await next();
    assert.deepEqual(ran, ["b1", "s1", "s2"]);
});

test("a job whose run was killed runs again, and its lane goes on", async () => {
    const { save } = recorder();
    const seen = [];
    const handlers = {
        lane: ({ name }) => void seen.push(name),
    };
    await save(inLane("a", 1));
    run(() => work({ lane: () => new Promise(() => {}) })); // killed here
    await Bun.sleep(5);
    await save(inLane("a", 2));
    await run(() => work(handlers));
    assert.deepEqual(seen, [], "it may still be running");
    assert.ok(enqueued.at(-1).delay >= 34, "someone will look again");
    isDue();
    await run(() => work(handlers));
    assert.deepEqual(seen, [1, 2]);
});

test("a run killed between two jobs of a lane does not stop it", async () => {
    const { ran, next } = recorder();
    sqlite.run(
        `INSERT INTO jobs (kind, lane, input) VALUES ('lane', 'a', '{"name":1}')`,
    );
    await next();
    assert.deepEqual(ran, []);
    await next({ sweep: true });
    assert.deepEqual(ran, [1]);
});

test("many lanes at once: each run takes a batch and wakes the next", async () => {
    const { ran, save, next } = recorder();
    await save(Array.from({ length: 95 }, (_, i) => inLane(`l${i}`, i)[0]));
    for (let runs = 0; enqueued.shift()?.delay === 0; runs++) {
        assert.ok(runs < 30, "runs keep waking each other");
        await next();
    }
    assert.equal(new Set(ran).size, 95);
    assert.equal(ran.length, 95);
});

test("what waited too long is dropped, and the lane goes on", async () => {
    const { ran, save, next } = recorder();
    for (let i = 0; i < 6; i++)
        sqlite.run(
            `INSERT INTO jobs (kind, lane, input, due_at, expires_at)
             VALUES ('lane', 'a', '{"name":"old"}', ${i ? "NULL" : "unixepoch()"}, unixepoch() - 1)`,
        );
    await save(inLane("a", "new"));
    await next({ sweep: true });
    assert.deepEqual(ran, ["new"]);
    assert.equal(jobs().length, 0);
});

test("a retry that comes due too late is dropped too", async () => {
    const { ran, next } = recorder();
    sqlite.run(
        `INSERT INTO jobs (kind, lane, input, due_at, expires_at)
         VALUES ('lane', 'a', '{"name":"old"}', unixepoch(), unixepoch() - 1)`,
    );
    await next();
    assert.deepEqual(ran, []);
    assert.equal(jobs().length, 0);
});

test("wake-ups do not multiply while lanes wait", async () => {
    const { save, next } = recorder();
    for (let l = 0; l < 5; l++)
        await save(inLane(`l${l}`, ...Array.from({ length: 12 }, (_, i) => i)));
    enqueued.length = 0;
    for (let i = 0; i < 20; i++) await next();
    assert.ok(enqueued.length <= 3, `${enqueued.length} for 20 idle runs`);
});

test("a killed run does not use up a try", async () => {
    await enqueue("slow", [{}]);
    for (let i = 0; i < 5; i++) {
        run(() => work({ slow: () => new Promise(() => {}) })); // killed here
        await Bun.sleep(5);
        isDue();
    }
    assert.equal(jobs()[0].tries, 1);
    let ran = 0;
    await run(() => work({ slow: () => void ran++ }));
    assert.equal(ran, 1);
    assert.equal(jobs().length, 0);
});

test("a run killed on the last try is run again too", async () => {
    await enqueue("slow", [{}]);
    sqlite.run("UPDATE jobs SET tries = 3");
    run(() => work({ slow: () => new Promise(() => {}) })); // killed here
    await Bun.sleep(5);
    isDue();
    let ran = 0;
    await run(() => work({ slow: () => void ran++ }));
    assert.equal(ran, 1);
    assert.equal(jobs().length, 0);
});

test("a call killed every time is given up on", async () => {
    await enqueue("call", [job(1)]);
    sqlite.run("UPDATE jobs SET tries = 1, started = 10");
    await runJobs();
    assert.equal(messages.length, 0);
    await sweep();
    assert.equal(jobs().length, 0);
});

test("a job's feature is told when the job is given up on", async () => {
    const told = [];
    const dropped = { doomed: (input) => told.push(input) };
    const handlers = {
        doomed: () => {
            throw refuse(400, "Bad Request");
        },
        fine: () => {},
    };
    await enqueue("doomed", [{ n: 1 }]);
    await enqueue("fine", [{ n: 2 }]);
    await run(() => work(handlers, { dropped }));
    assert.deepEqual(told, [{ n: 1 }]);

    // Killed every time: only the sweep can notice.
    await enqueue("doomed", [{ n: 3 }]);
    sqlite.run("UPDATE jobs SET tries = 4");
    await run(() => work(handlers, { sweep: true, dropped }));
    assert.deepEqual(told, [{ n: 1 }, { n: 3 }]);
    assert.equal(jobs().length, 0);
});

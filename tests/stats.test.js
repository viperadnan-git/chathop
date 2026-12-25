// A route's counts: what is kept, how it is drawn, and what lands where.

import { beforeEach, test } from "bun:test";
import assert from "node:assert/strict";
import { addRoute, message } from "./helpers/data.js";
import { runJobs } from "./helpers/jobs.js";
import { refuse, respond, run, setup, sqlite } from "./helpers/sdk.js";

const {
    bars,
    bump,
    hourOf,
    KEEP_DAYS,
    KEEP_ERRORS,
    KEEP_HOURS,
    merge,
    reasons,
    total,
} = await import("../tgcloud/lib/shared/stats.js");
const { FAILURES, failureOf } = await import("../tgcloud/lib/shared/health.js");
const { fanOut } = await import("../tgcloud/lib/forwarding/forward.js");
const store = await import("../tgcloud/lib/store.js");
const { default: getStats } = await import("../tgcloud/endpoints/getStats.js");

setup();

beforeEach(() => respond("copyMessage", {}));

const post = async (msg) => {
    await run(() => fanOut(msg));
    await runJobs();
};
/** What a route counted, all told: `{ outcome: n }`. */
const counted = async (id) => {
    const { why, ...sums } = total(
        bars(await store.routeStats(id), "24h", hourOf()),
    );
    return Object.fromEntries(
        Object.entries({ ...sums, ...why }).filter(([, n]) => n),
    );
};

test("a count drops what is too old, so the document cannot grow", () => {
    const hour = 500_000;
    let doc = null;
    for (let h = hour - 24 * 200; h <= hour; h++) doc = bump(doc, "sent", 1, h);
    assert.equal(Object.keys(doc.h).length, KEEP_HOURS);
    assert.equal(Object.keys(doc.d).length, KEEP_DAYS);
    assert.equal(doc.h[hour].sent, 1);
});

test("each period draws its own bars, the last one holding now", () => {
    const hour = 500_000 * 24 + 5; // five hours into a day
    let doc = bump(null, "sent", 3, hour);
    doc = bump(doc, "skipped", 2, hour - 1);
    doc = bump(doc, "expired", 1, hour - 30); // two days back
    doc = bump(doc, "sent", 4, hour - 24 * 8); // last week

    const sizes = { "24h": 24, "7d": 7, "30d": 30, "90d": 13 };
    for (const [period, n] of Object.entries(sizes))
        assert.equal(bars(doc, period, hour).length, n, period);

    const day = bars(doc, "24h", hour);
    assert.deepEqual(
        [day.at(-1).sent, day.at(-2).skipped, total(day).failed],
        [3, 2, 0],
    );
    const week = bars(doc, "7d", hour);
    assert.deepEqual(week.at(-3).why, { expired: 1 });
    assert.deepEqual(total(week), {
        sent: 3,
        skipped: 2,
        failed: 1,
        why: { expired: 1 },
    });
    // Eight days back is in last week's bar.
    assert.equal(bars(doc, "90d", hour).at(-2).sent, 4);
});

test("reasons go most often first, the unknown ones last", () => {
    const why = { other: 9, too_long: 2, expired: 5 };
    assert.deepEqual(reasons({ why }), [
        ["expired", 5],
        ["too_long", 2],
        ["other", 9],
    ]);
    assert.deepEqual(reasons(null), []);
});

test("documents add up", () => {
    const a = bump(null, "sent", 2, 100);
    const b = bump(bump(null, "sent", 3, 100), "other", 1, 101);
    assert.deepEqual(merge([a, null, b]).h, {
        100: { sent: 5 },
        101: { other: 1 },
    });
});

test("Telegram's wording becomes one of our codes", () => {
    const code = (description) => failureOf(refuse(400, description));
    assert.equal(
        code("Bad Request: not enough rights to send photos"),
        "not_allowed",
    );
    assert.equal(code("Bad Request: message is too long"), "too_long");
    assert.equal(code("Bad Request: message to copy not found"), "source_gone");
    assert.equal(code("Bad Request: message can't be copied"), "protected");
    assert.equal(code("Bad Request: file is too big"), "bad_file");
    assert.equal(code("Bad Request: a thing nobody has seen"), "other");
    assert.equal(failureOf(undefined), "other");
    for (const c of ["expired", "too_slow", "stopped"]) assert.ok(FAILURES[c]);
});

test("what arrives, what the rules leave out and what is refused are counted", async () => {
    addRoute("fine", 1, -1, -2);
    addRoute("picky", 1, -1, -3, {
        config: {
            filters: { blacklist: [{ type: "keyword", value: "hello" }] },
        },
    });
    addRoute("shut", 1, -1, -4);
    respond("copyMessage", ({ chat_id }) =>
        chat_id === -4
            ? refuse(400, "Bad Request: not enough rights to send photos")
            : {},
    );
    await post(message(-1));

    assert.deepEqual(await counted("fine"), { sent: 1 });
    assert.deepEqual(await counted("picky"), { skipped: 1 });
    assert.deepEqual(await counted("shut"), { failed: 1, not_allowed: 1 });
    // A known error has its code; what it said is not kept.
    assert.equal((await store.routeStats("shut")).e, undefined);
});

test("what each unknown error said is kept, the newest few, no older than the counts", () => {
    let doc = bump(null, "other", 1, 1000, "first");
    doc = bump(doc, "other", 1, 1001, "x".repeat(500));
    doc = bump(doc, "other", 1, 1002, "first");
    doc = bump(doc, "too_long", 1, 1003, "caption too long");
    assert.deepEqual(doc.e, { first: 1002, ["x".repeat(200)]: 1001 });
    assert.equal(bump(doc, "sent", 1, 1002 + 92 * 24).e, undefined);

    for (let i = 0; i < 30; i++) doc = bump(doc, "other", 1, 2000 + i, `e${i}`);
    assert.equal(Object.keys(doc.e).length, KEEP_ERRORS);
    assert.equal(doc.e.e29, 2029);
    assert.equal(doc.e.first, undefined);

    const both = merge([{ e: { a: 5, b: 7 } }, { e: { a: 9, c: 1 } }]);
    assert.deepEqual(both.e, { a: 9, b: 7, c: 1 });
});

test("a post that waited too long is counted as that", async () => {
    addRoute("slow", 1, -1, -2);
    await run(() => fanOut(message(-1)));
    sqlite.run("UPDATE jobs SET expires_at = unixepoch() - 1");
    await runJobs();
    assert.deepEqual(await counted("slow"), { failed: 1, expired: 1 });
});

test("a stopped destination counts the post and what waited behind it", async () => {
    addRoute("gone", 1, -1, -2);
    respond(
        "copyMessage",
        refuse(403, "Forbidden: bot was kicked from the supergroup chat"),
    );
    respond("sendMessage", {});
    respond("getChat", refuse(400, "Bad Request: chat not found"));
    respond("getChatMember", refuse(400, "Bad Request: chat not found"));
    await run(() => fanOut(message(-1)));
    await run(() => fanOut(message(-1)));
    await runJobs();
    assert.deepEqual(await counted("gone"), { failed: 2, stopped: 2 });
});

test("a removed forward takes its counts with it", async () => {
    addRoute("r", 1, -1, -2);
    await store.countStat("r", "sent", 2);
    await store.deleteRoutesFrom(1, -1, -2);
    assert.equal(await store.routeStats("r"), null);
});

test("stats are the owner's, and the bot's are the admin's", async () => {
    const as = (id) => ({ initData: { user: { id } } });
    const refused = (promise, code) =>
        assert.rejects(promise, (e) => e.parameters?.code === code);
    await store.setAdmin(1);
    addRoute("mine", 1, -1, -2);
    addRoute("theirs", 2, -1, -3);
    await store.countStat("mine", "sent", 2);
    await store.countStat("theirs", "skipped", 5);

    // What the platform's bridge refuses: a key that reads as a number.
    const crosses = (value) =>
        typeof value !== "object" ||
        value === null ||
        Object.entries(value).every(
            ([key, inner]) =>
                (Array.isArray(value) || !/^\d+$/.test(key)) && crosses(inner),
        );
    const read = async (input, ctx) => {
        const answer = await getStats(input, ctx);
        assert.ok(crosses(answer), "the answer cannot cross the bridge");
        return { ...answer, stats: JSON.parse(answer.stats) };
    };

    const own = await read({ route: "mine" }, as(1));
    assert.equal(total(bars(own.stats, "7d", own.hour)).sent, 2);
    await refused(getStats({ route: "theirs" }, as(1)), "NOT_FOUND");
    await refused(getStats({}, as(2)), "NOT_ADMIN");

    // What an unknown error said is for whoever runs the bot.
    await store.countStat("theirs", "other", 1, "Bad Request: B");
    const users = await read({ route: "theirs" }, as(2));
    assert.equal(users.stats.e, undefined);
    assert.equal(total(bars(users.stats, "7d", users.hour)).failed, 1);
    assert.equal((await read({ route: "mine" }, as(1))).stats.e, undefined);

    const all = await read({}, as(1));
    const sums = total(bars(all.stats, "7d", all.hour));
    assert.deepEqual([sums.sent, sums.skipped], [2, 5]);
    assert.deepEqual(all.stats.e, { "Bad Request: B": all.hour });
    assert.deepEqual(all.forwards, { active: 2, paused: 0, stopped: 0 });
});

test("posts waiting are counted as messages, so an album is its parts", async () => {
    await store.setAdmin(1);
    const wait = (kind, params) =>
        sqlite
            .query(
                "INSERT INTO jobs (kind, lane, input, expires_at) VALUES (?, 'a', ?, unixepoch() + 60)",
            )
            .run(kind, JSON.stringify({ route: "r", params }));
    wait("forward", { message_id: 1 });
    wait("forward", { message_ids: [1, 2, 3] });
    wait("forward", { media: [{}, {}] });
    wait("call", { message_ids: [1, 2] });
    const all = await getStats({}, { initData: { user: { id: 1 } } });
    assert.equal(all.waiting, 6);
});

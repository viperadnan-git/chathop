// The platform's `sdk`, faked: the tables of tgcloud/schema.js in SQLite, `kv`
// and `cache` in Maps, and `api` and `tasks` recorded. It refuses what the docs say the
// platform refuses. Import this before anything from tgcloud/ that uses `sdk`.

import { Database } from "bun:sqlite";
import { afterEach, beforeEach, mock } from "bun:test";
import assert from "node:assert/strict";
import { AsyncLocalStorage } from "node:async_hooks";
import { existsSync } from "node:fs";
import * as orm from "drizzle-orm";
import { drizzle } from "drizzle-orm/bun-sqlite";
import * as core from "drizzle-orm/sqlite-core";

export const BOT = { id: 9, username: "bot" };

/** Every Bot API call and `fetch`, in order: `{ method, params }`. */
export const calls = [];
/** Every task put on the platform's queue: `{ name, input, delay }`. */
export const enqueued = [];
/** Set `tasksDown` and the platform refuses every task. */
export const platform = { tasksDown: false };

const answers = new Map();
const unexpected = [];

/** What `api[method]` answers: a value, an Error to throw, or a function of
 * the params. A call to a method without an answer fails the test. */
export const respond = (method, answer) => answers.set(method, answer);

export const sent = (method) =>
    calls.filter((c) => c.method === method).map((c) => c.params);

class BotApiError extends Error {}
class EndpointError extends Error {
    constructor(description, parameters = {}) {
        super(description);
        this.parameters = parameters;
    }
}
class KvError extends Error {}
class TaskError extends Error {}

/** The error Telegram's refusal is thrown as. */
export const refuse = (code, description, parameters) =>
    Object.assign(new BotApiError(description), {
        code,
        description,
        parameters,
    });

async function call(method, params) {
    calls.push({ method, params });
    if (!answers.has(method)) {
        unexpected.push(method);
        throw new Error(`No answer set for ${method}`);
    }
    const answer = answers.get(method);
    const value = typeof answer === "function" ? await answer(params) : answer;
    if (value instanceof Error) throw value;
    return value;
}

// --- one run of a module -----------------------------------------------------

const runs = new AsyncLocalStorage();

/** Runs `fn` as one invocation, which may enqueue ten tasks at most. */
export const run = (fn) => runs.run({ enqueues: 0 }, fn);

const tasks = {
    async enqueue(name, input = {}, { delay = 0 } = {}) {
        const file = new URL(`../../tgcloud/tasks/${name}.js`, import.meta.url);
        assert.ok(existsSync(file), `no task called ${name}`);
        assert.ok(Number.isInteger(delay) && delay >= 0, `delay ${delay}`);
        assert.ok(delay <= 86_400, "24 hours ahead at most");
        const current = runs.getStore();
        if (platform.tasksDown || (current && ++current.enqueues > 10))
            throw new TaskError("LIMIT_EXCEEDED");
        enqueued.push({ name, input, delay });
    },
};

// --- kv and cache -----------------------------------------------------------

const checkKey = (key) => {
    if (!/^[\w\-.:/]{1,128}$/.test(key)) throw new KvError(`bad key ${key}`);
};

/** One store: `kv` and `cache` have the same methods and separate keys. */
function keyValue() {
    const stored = new Map(); // key -> { json, until }
    const readKey = (key) => {
        checkKey(key);
        const row = stored.get(key);
        return row && row.until > Date.now() ? JSON.parse(row.json) : null;
    };
    const writeKey = (key, value, { ttl } = {}) => {
        checkKey(key);
        const json = JSON.stringify(value);
        if (json === undefined || json === "null")
            throw new TypeError("no value");
        if (Buffer.byteLength(json) > 65_536)
            throw new KvError("LIMIT_EXCEEDED");
        if (ttl !== undefined && !(Number.isInteger(ttl) && ttl > 0))
            throw new TypeError(`ttl ${ttl}`);
        const until = ttl ? Date.now() + ttl * 1000 : Number.POSITIVE_INFINITY;
        stored.set(key, { json, until });
    };
    return {
        clear: () => stored.clear(),
        get: async (key) => readKey(key),
        async getMany(keys) {
            if (keys.length > 100) throw new KvError("LIMIT_EXCEEDED");
            return keys.map(readKey);
        },
        async set(key, value, options) {
            writeKey(key, value, options);
            return true;
        },
        async delete(key) {
            const had = readKey(key) !== null;
            stored.delete(key);
            return had;
        },
        async incr(key, delta = 1, options) {
            const next = (readKey(key) ?? 0) + delta;
            writeKey(key, next, options);
            return next;
        },
        async compareAndSwap(key, expected, value, options) {
            const current = readKey(key);
            if (JSON.stringify(current) !== JSON.stringify(expected))
                return { ok: false, value: current };
            writeKey(key, value, options);
            return { ok: true, value };
        },
    };
}

const kv = keyValue();
const cache = keyValue();

// --- db ----------------------------------------------------------------------

/** The database itself, for a test to arrange or inspect. */
export const sqlite = new Database(":memory:");
const builder = drizzle(sqlite);

const affected = () => sqlite.query("SELECT changes() AS n").get().n;

// Where the platform's answers differ from drizzle's.
const TERMINALS = {
    all: (query) => query.all(),
    get: (query) => query.get() ?? null,
    run(query) {
        if (query.config?.returning) return query.all();
        query.run();
        return { rowsAffected: affected(), rows: [] };
    },
};
const chain = (query) =>
    new Proxy(query, {
        get: (_, step) =>
            Object.hasOwn(TERMINALS, step)
                ? async () => TERMINALS[step](query)
                : (...args) => chain(query[step](...args)),
    });

/** The SQL of every `db.all`, with its parameters, for a test to EXPLAIN. */
export const queries = [];

const db = {
    async all(text, params = {}) {
        queries.push([text, params]);
        return sqlite.query(text).all(params);
    },
    async run(text, params = {}) {
        const rows = sqlite.query(text).all(params);
        return { rows, rowsAffected: affected() };
    },
};
for (const verb of ["select", "insert", "update", "delete"])
    db[verb] = (...args) => chain(builder[verb](...args));

mock.module("sdk", () => ({
    db,
    kv,
    cache,
    tasks,
    api: new Proxy(
        {},
        { get: (_, method) => (params) => call(method, params) },
    ),
    fetch: (url) => call("fetch", url),
    BotApiError,
    EndpointError,
}));
mock.module("sdk/db", () => ({
    and: orm.and,
    eq: orm.eq,
    inArray: orm.inArray,
    sql: orm.sql,
    index: core.index,
    uniqueIndex: core.uniqueIndex,
    table: core.sqliteTable,
    integer: core.integer,
    text: core.text,
    json: (name) => core.text(name, { mode: "json" }),
    blob: (name) => core.blob(name, { mode: "buffer" }),
}));

const tables = Object.values(await import("../../tgcloud/schema.js")).map(
    core.getTableConfig,
);
const toSql = (part) => new core.SQLiteSyncDialect().sqlToQuery(part).sql;
const defaultOf = (column) => {
    if (column.default === undefined) return "";
    const value = orm.is(column.default, orm.SQL)
        ? toSql(column.default)
        : `'${column.mapToDriverValue(column.default)}'`;
    return `DEFAULT ${value}`;
};
for (const { name, columns, indexes } of tables) {
    const fields = columns.map((c) =>
        [
            c.name,
            c.getSQLType(),
            c.primary ? "PRIMARY KEY" : "",
            c.notNull ? "NOT NULL" : "",
            defaultOf(c),
        ].join(" "),
    );
    sqlite.run(`CREATE TABLE ${name} (${fields})`);
    for (const { config } of indexes)
        sqlite.run(
            `CREATE ${config.unique ? "UNIQUE" : ""} INDEX ${config.name}
             ON ${name} (${config.columns.map((c) => c.name)})
             ${config.where ? `WHERE ${toSql(config.where)}` : ""}`,
        );
}

const { saveBotFacts } = await import("../../tgcloud/lib/store.js");

async function reset() {
    for (const { name } of tables) sqlite.run(`DELETE FROM ${name}`);
    kv.clear();
    cache.clear();
    answers.clear();
    calls.length = 0;
    enqueued.length = 0;
    queries.length = 0;
    unexpected.length = 0;
    platform.tasksDown = false;
    // A run starts with nothing remembered; saving a setting forgets the rest.
    await saveBotFacts(BOT);
}

/** Call once at the top of a test file. */
export function setup() {
    const { info, warn } = console;
    beforeEach(async () => {
        console.info = console.warn = () => {};
        await reset();
    });
    afterEach(() => {
        Object.assign(console, { info, warn });
        assert.deepEqual(unexpected, [], "Bot API calls nobody expected");
    });
}

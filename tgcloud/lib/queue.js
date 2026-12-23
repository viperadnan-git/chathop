import { db, kv, tasks } from "sdk";
import { pooled } from "./pool.js";

// Jobs a run starts at once. Each may end in a wake-up, and a run gets ten.
const BATCH = 8;
const TRIES = 4;
// Runs of one try that may be killed before the job is given up on. A killed
// run is not a failed try: about 1 send in 60 is never answered
// (docs/forwarding-under-load.md).
const KILLS = 10;
// Not spent: may still be claimed. A try that was started and killed is run
// again even when it is the last.
const LIVE = `((tries < ${TRIES} OR started > 0) AND started < ${KILLS})`;
// Measured: a task is killed after 30 s, a handler after 3 s. LEASE (seconds)
// outlasts a run. KEEP (ms) is how long one goes on taking jobs: short, because
// Telegram may hold a call for many seconds, and one cut off is lost.
const LEASE = 35;
const KEEP = 5000;

const JOB = `id, kind, lane, input, tries, started,
             expires_at <= unixepoch() AS expired`;

/**
 * Saves one job per input, then wakes the worker. Throws if not saved.
 * `priority`: lowest first, so give bulk work such as a broadcast 1 or more.
 */
export async function enqueue(kind, inputs, { delay = 0, priority = 0 } = {}) {
    if (inputs.length === 0) return;
    await db.run(
        `INSERT INTO jobs (kind, input, due_at, priority)
         SELECT :kind, value, unixepoch() + :delay, :priority
         FROM json_each(:inputs)`,
        {
            ":kind": kind,
            ":delay": delay,
            ":priority": priority,
            ":inputs": JSON.stringify(inputs),
        },
    );
    await wake(delay);
}

/**
 * Saves `jobs`, each `{ lane, seq, input }`. A lane runs one job at a time,
 * lowest `seq` first, and lanes do not wait for each other.
 * `ttl`: seconds after which a job still waiting is dropped.
 */
export async function enqueueInLanes(kind, jobs, { ttl }) {
    if (jobs.length === 0) return;
    const { rows } = await db.run(
        `INSERT INTO jobs (kind, lane, seq, input, due_at, expires_at)
         SELECT :kind, lane, seq, input,
                CASE WHEN row_number() OVER (PARTITION BY lane ORDER BY seq, key) = 1
                      AND NOT EXISTS (SELECT 1 FROM jobs WHERE jobs.lane = new.lane)
                     THEN unixepoch() END,
                unixepoch() + :ttl
         FROM (SELECT key,
                      json_extract(value, '$.lane') AS lane,
                      json_extract(value, '$.seq') AS seq,
                      json_extract(value, '$.input') AS input
               FROM json_each(:jobs)) AS new
         ORDER BY key
         RETURNING due_at`,
        { ":kind": kind, ":ttl": ttl, ":jobs": JSON.stringify(jobs) },
    );
    // A busy lane has a worker already.
    if (rows.some((job) => job.due_at !== null)) await wake();
}

/** What is in lane `from` goes on in lane `to`. */
export const moveLane = (from, to) =>
    db.run("UPDATE jobs SET lane = :to WHERE lane = :from", {
        ":to": to,
        ":from": from,
    });

/** Drops what waits in a lane, and returns those jobs as `{ kind, input }`.
 * The job running in it is left to finish. */
export async function clearLane(lane) {
    const { rows } = await db.run(
        "DELETE FROM jobs WHERE lane = :lane AND due_at IS NULL RETURNING kind, input",
        { ":lane": lane },
    );
    return rows.map(({ kind, input }) => ({ kind, input: JSON.parse(input) }));
}

/**
 * Run by tasks/runJobs. A step may run twice if its run is killed.
 * A handler gets the input and `{ lane }`. It returns nothing when the job is
 * done, or
 * `{ next, delay }` to run again in `delay` seconds with `next` as its input:
 * a cursor, say. A step that throws is retried from the last `next` saved.
 * `dropped[kind]` gets the input of a job given up on, and why: `"expired"`,
 * the error that ended it, or nothing when its runs kept being killed.
 */
export async function runJobs(handlers, { sweep = false, dropped = {} } = {}) {
    const until = Date.now() + KEEP;
    if (sweep) await tidy(dropped);
    // Claiming pushes the job into the future: if this run dies, it simply
    // comes due again.
    const { rows: jobs } = await db.run(
        `UPDATE jobs SET started = started + 1, tries = tries + (started = 0),
                         due_at = unixepoch() + ${LEASE}
         WHERE id IN (SELECT id FROM jobs
                      WHERE due_at <= unixepoch() AND ${LIVE}
                      ORDER BY priority, due_at, id LIMIT ${BATCH})
         RETURNING ${JOB}`,
    );
    // Before the work as well as after: this run may not live to do the second.
    await Promise.all([
        wakeForNext(),
        // Each on its own: one lane's slow call must not hold up the others.
        pooled(
            jobs,
            async (job) => {
                if (await work(job, handlers, dropped, until))
                    await wakeForNext();
            },
            BATCH,
        ),
    ]);
}

/** Runs a job, then its lane until `until`. True if it left one for later. */
async function work(job, handlers, dropped, until) {
    for (;;) {
        if (!(await step(job, handlers, dropped))) return true;
        if (job.lane === null) return false;
        const go = Date.now() < until;
        const { rows } = await db.run(
            `UPDATE jobs SET started = :go, tries = :go,
                             due_at = unixepoch() + :wait
             WHERE id = (SELECT id FROM jobs
                         WHERE lane = :lane AND due_at IS NULL
                         ORDER BY seq, id LIMIT 1)
               AND NOT EXISTS (SELECT 1 FROM jobs
                               WHERE lane = :lane AND due_at IS NOT NULL)
             RETURNING ${JOB}`,
            {
                ":lane": job.lane,
                ":go": go ? 1 : 0,
                ":wait": go ? LEASE : 0,
            },
        );
        if (!go || rows.length === 0) return rows.length > 0;
        job = rows[0];
    }
}

/** True once the job is over, false if it runs again later. */
async function step({ id, kind, lane, input, ...job }, handlers, dropped) {
    const again = async (delay, tries, next) => {
        await db.run(
            `UPDATE jobs SET started = 0, tries = :tries, input = :input,
                             due_at = unixepoch() + :delay
             WHERE id = :id`,
            { ":id": id, ":tries": tries, ":input": next, ":delay": delay },
        );
        return false;
    };
    const drop = async () => {
        await db.run("DELETE FROM jobs WHERE id = :id", { ":id": id });
        return true;
    };
    if (job.expired) {
        console.warn(`job ${id} (${kind}) waited too long`);
        await Promise.all([giveUp(dropped, kind, input, "expired"), drop()]);
        return true;
    }
    try {
        const result = await handlers[kind](JSON.parse(input), { lane });
        if (result?.next)
            return await again(
                result.delay ?? 0,
                0,
                JSON.stringify(result.next),
            );
    } catch (error) {
        const wait = error?.parameters?.retry_after;
        // Flood control is not the job's fault, so it costs no try.
        if (wait) return again(wait, job.tries - 1, input);
        console.warn(
            `job ${id} (${kind}) failed: ${error?.description ?? error?.message}`,
        );
        // No code: a network fault, or a bug a deploy may fix.
        if (!(error?.code < 500) && job.tries < TRIES)
            return again(5 * 4 ** (job.tries - 1), job.tries, input);
        await giveUp(dropped, kind, input, error);
    }
    return drop();
}

/** Drops what is spent or too old, and restarts a lane whose run was killed
 * between two jobs. */
async function tidy(dropped) {
    const { rows } = await db.run(
        `DELETE FROM jobs
         WHERE (NOT (${LIVE}) OR expires_at <= unixepoch())
           AND coalesce(due_at, 0) <= unixepoch()
         RETURNING kind, input, expires_at <= unixepoch() AS expired`,
    );
    if (rows.length)
        console.warn(
            `dropped ${rows.length} jobs, spent or too old: ${[...new Set(rows.map((r) => r.kind))].join(", ")}`,
        );
    for (const { kind, input, expired } of rows)
        await giveUp(dropped, kind, input, expired ? "expired" : undefined);
    await db.run(
        `UPDATE jobs SET due_at = unixepoch()
         WHERE id IN (SELECT id FROM (SELECT id, min(seq) FROM jobs
                                      WHERE lane IS NOT NULL
                                      GROUP BY lane HAVING count(due_at) = 0))`,
    );
}

/** Tells the job's feature it was dropped, so it is not left half done. */
async function giveUp(dropped, kind, input, why) {
    if (!dropped[kind]) return;
    try {
        await dropped[kind](JSON.parse(input), why);
    } catch (error) {
        console.warn(`could not report a dropped ${kind}: ${error?.message}`);
    }
}

// The jobs are saved, so a refusal here only means waiting for the schedule.
async function wake(delay = 0) {
    try {
        await tasks.enqueue("runJobs", {}, { delay });
    } catch (error) {
        console.warn(`could not wake the worker: ${error?.message}`);
    }
}

const PLANNED = "jobs:wake"; // when the next delayed wake-up is, unix seconds

/** Wakes the worker when a job next comes due. One delayed wake-up is planned at
 * a time, or they multiply. */
async function wakeForNext() {
    try {
        const [{ wait }] = await db.all(
            `SELECT min(due_at) - unixepoch() AS wait FROM jobs
             WHERE due_at IS NOT NULL AND ${LIVE}`,
        );
        if (wait === null) return;
        const delay = Math.min(Math.max(wait, 0), 3600);
        if (delay > 0) {
            const now = Math.floor(Date.now() / 1000);
            const planned = await kv.get(PLANNED);
            if (planned > now && planned <= now + delay) return;
            await kv.set(PLANNED, now + delay, { ttl: delay + 60 });
        }
        await wake(delay);
    } catch (error) {
        console.warn(`could not plan a wake-up: ${error?.message}`);
    }
}

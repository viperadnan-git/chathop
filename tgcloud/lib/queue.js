import { db, tasks } from "sdk";
import { pooled } from "./pool.js";

const BATCH = 5; // one round of `pooled`
const TRIES = 4;
const LEASE = 60; // seconds; must outlast a run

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

// The jobs are saved, so a refusal here only means waiting for the schedule.
async function wake(delay = 0) {
    try {
        await tasks.enqueue("runJobs", {}, { delay });
    } catch (error) {
        console.warn(`could not wake the worker: ${error?.message}`);
    }
}

/**
 * Run by tasks/runJobs. A step may run twice if its run is killed.
 * A handler returns nothing when the job is done, or `{ next, delay }` to run
 * again in `delay` seconds with `next` as its input: a cursor, say. A step
 * that throws is retried from the last `next` saved.
 */
export async function runJobs(handlers) {
    const { rows: dropped } = await db.run(
        `DELETE FROM jobs WHERE tries >= ${TRIES} AND due_at <= unixepoch()
         RETURNING id, kind`,
    );
    for (const { id, kind } of dropped)
        console.warn(`job ${id} (${kind}) dropped after ${TRIES} tries`);

    // Claiming pushes the job into the future: if this run dies, or the job
    // fails in a way that may pass, it simply comes due again.
    const { rows: jobs } = await db.run(
        `UPDATE jobs SET tries = tries + 1, due_at = unixepoch() + ${LEASE}
         WHERE id IN (SELECT id FROM jobs
                      WHERE due_at <= unixepoch() AND tries < ${TRIES}
                      ORDER BY priority, due_at, id LIMIT ${BATCH})
         RETURNING id, kind, input`,
    );
    if (jobs.length === BATCH) await wake();

    const delays = []; // of the jobs going on
    await pooled(jobs, async ({ id, kind, input }) => {
        let step;
        try {
            step = await handlers[kind](JSON.parse(input));
        } catch (error) {
            const wait = error?.parameters?.retry_after;
            // Flood control is not the job's fault, so it costs no try.
            if (wait)
                return db.run(
                    `UPDATE jobs SET tries = tries - 1, due_at = unixepoch() + :wait
                     WHERE id = :id`,
                    { ":id": id, ":wait": wait },
                );
            console.warn(
                `job ${id} (${kind}) failed: ${error?.description ?? error?.message}`,
            );
            // No code: a network fault, or a bug a deploy may fix.
            if (!(error?.code < 500)) return;
        }
        if (step?.next) {
            const { next, delay = 0 } = step;
            await db.run(
                `UPDATE jobs SET input = :input, tries = 0,
                                 due_at = unixepoch() + :delay
                 WHERE id = :id`,
                {
                    ":id": id,
                    ":input": JSON.stringify(next),
                    ":delay": delay,
                },
            );
            delays.push(delay);
            return;
        }
        await db.run("DELETE FROM jobs WHERE id = :id", { ":id": id });
    });
    // Once for them all: a run may enqueue only a handful of tasks.
    if (delays.length) await wake(Math.min(...delays));
}

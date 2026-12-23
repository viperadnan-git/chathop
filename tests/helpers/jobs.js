// The job queue, for the tests that use ./sdk.js.

import { run, sqlite } from "./sdk.js";

const { default: task } = await import("../../tgcloud/tasks/runJobs.js");

export const runJobs = () => run(() => task({}, {}));

/** The run the schedule starts every minute, which also tidies up. */
export const sweep = () => run(() => task({}, { task: { schedule: {} } }));

/** The jobs waiting, with the seconds each still has to wait. */
export const jobs = () =>
    sqlite
        .query(
            "SELECT id, kind, lane, input, tries, started, due_at - unixepoch() AS wait FROM jobs ORDER BY id",
        )
        .all()
        .map((job) => ({ ...job, input: JSON.parse(job.input) }));

/** Time passes: whatever is not waiting for its turn comes due. */
export const isDue = () =>
    sqlite.run("UPDATE jobs SET due_at = unixepoch() WHERE due_at IS NOT NULL");

/** Runs the worker until nothing is due. */
export async function drain() {
    for (
        let i = 0;
        i < 1000 && jobs().some((j) => j.wait !== null && j.wait <= 0);
        i++
    )
        await runJobs();
}

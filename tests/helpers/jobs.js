// The job queue, for the tests that use ./sdk.js.

import { run, sqlite } from "./sdk.js";

const { default: task } = await import("../../tgcloud/tasks/runJobs.js");

export const runJobs = () => run(task);

/** The jobs waiting, with the seconds each still has to wait. */
export const jobs = () =>
    sqlite
        .query(
            "SELECT id, input, tries, due_at - unixepoch() AS wait FROM jobs ORDER BY id",
        )
        .all()
        .map((job) => ({ ...job, input: JSON.parse(job.input) }));

export const isDue = () => sqlite.run("UPDATE jobs SET due_at = unixepoch()");

/** Runs the worker until nothing is due. */
export async function drain() {
    for (let i = 0; i < 1000 && jobs().some((j) => j.wait <= 0); i++)
        await runJobs();
}

import { expect, test } from "bun:test";
import { tally } from "../src/lib/tally.ts";

const labels = (...routes) => tally(routes).map((t) => t.label);

test("counts each state once, worst first, and leaves out the empty ones", () => {
    expect(labels()).toEqual([]);
    expect(labels({ status: "active" })).toEqual(["1 running"]);
    expect(
        labels(
            { status: "paused", broken: [{ end: "destination" }] },
            { status: "active" },
            { status: "no_rights" },
            { status: "removed" },
        ),
    ).toEqual(["2 to fix", "1 running", "1 paused"]);
});

import { expect, test } from "bun:test";
import { check } from "../scripts/check-ui.js";

const at = (name) =>
    new URL(`./fixtures/check-ui/${name}/`, import.meta.url).pathname;

test("a clean tree passes", () => {
    expect(check(["ui", "src"], at("ok"))).toEqual([]);
});

test("each rule reports its file", () => {
    const out = check(["ui", "src"], at("bad"));
    expect(out).toContainEqual(
        expect.stringMatching(/^src\/Hex\.svelte:\d+ colour$/),
    );
    expect(out).toContainEqual(
        expect.stringMatching(/^src\/Theme\.svelte:\d+ theme-var$/),
    );
    expect(out).toContainEqual(
        expect.stringMatching(/^src\/Global\.svelte:\d+ global-ui$/),
    );
    expect(out).toContainEqual(
        expect.stringMatching(
            /^ui\/primitives\/Leaky\.svelte:\d+ import-leaves-ui$/,
        ),
    );
    expect(out).toContainEqual(
        expect.stringMatching(/^ui\/primitives\/Orphan\.svelte:\d+ unlisted$/),
    );
    expect(out).toHaveLength(5);
});

test("only the roots given are scanned", () => {
    expect(check(["ui"], at("bad")).some((v) => v.startsWith("src/"))).toBe(
        false,
    );
});

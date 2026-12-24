import { expect, test } from "bun:test";
import { check } from "../scripts/check-ui.js";

const at = (name) =>
    new URL(`./fixtures/check-ui/${name}/`, import.meta.url).pathname;

test("a clean tree passes", () => {
    expect(check(["src"], at("ok"))).toEqual([]);
});

test("each rule reports its file", () => {
    const out = check(["src"], at("bad"));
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
            /^src\/lib\/ui\/primitives\/Leaky\.svelte:\d+ import-leaves-ui$/,
        ),
    );
    expect(out).toContainEqual(
        expect.stringMatching(
            /^src\/lib\/ui\/primitives\/Orphan\.svelte:\d+ unlisted$/,
        ),
    );
    expect(out).toContainEqual(
        expect.stringMatching(/^src\/GlobalInner\.svelte:4 global-ui$/),
    );
    expect(out).toContainEqual(
        expect.stringMatching(/^src\/GlobalBlock\.svelte:8 global-ui$/),
    );
    expect(out).toContainEqual(
        expect.stringMatching(/^src\/Path\.svelte:2 kit-by-path$/),
    );
    expect(out).toHaveLength(8);
});

test("only the roots given are scanned", () => {
    const out = check(["src/lib/ui"], at("bad"));
    expect(out.some((v) => !v.startsWith("src/lib/ui/"))).toBe(false);
});

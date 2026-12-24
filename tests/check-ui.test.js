import { expect, test } from "bun:test";
import { check } from "../scripts/check-ui.js";

const at = (name) =>
    new URL(`./fixtures/check-ui/${name}/`, import.meta.url).pathname;

test("a clean tree passes", () => {
    expect(check(["src"], at("ok"))).toEqual([]);
});

test("each rule reports its file and line", () => {
    const TOKEN =
        "kit-token: --ui-* is set only in src/lib/ui/tokens.css, use a name of your own";
    const found = {
        "src/Absolute.svelte": { "kit-by-path": [2] },
        "src/Attr.svelte": { "global-ui": [4, 7, 10] },
        "src/Global.svelte": { "global-ui": [4] },
        "src/GlobalBlock.svelte": { "global-ui": [8] },
        "src/GlobalInner.svelte": { "global-ui": [4] },
        "src/Hex.svelte": { colour: [5] },
        "src/Inline.svelte": { colour: [5, 6, 7, 8, 9] },
        "src/Path.svelte": { "kit-by-path": [2] },
        "src/Plain.svelte": { "global-ui": [4, 5] },
        "src/Theme.svelte": { "theme-var": [5] },
        "src/Token.svelte": { [TOKEN]: [2, 6, 7, 11] },
        "src/app.css": { "global-ui": [3], "kit-by-path": [1] },
        "src/colours.css": {
            colour: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
        },
        "src/colours.ts": { colour: [1, 2, 3, 4, 5] },
        "src/lib/ui/primitives/Leaky.svelte": { "import-leaves-ui": [2] },
        "src/lib/ui/primitives/Named.svelte": { colour: [5] },
        "src/lib/ui/primitives/Orphan.svelte": { unlisted: [1] },
    };
    const expected = Object.entries(found).flatMap(([path, rules]) =>
        Object.entries(rules).flatMap(([rule, lines]) =>
            lines.map((line) => `${path}:${line} ${rule}`),
        ),
    );
    expect(check(["src"], at("bad")).sort()).toEqual(expected.sort());
});

test("only the roots given are scanned", () => {
    const out = check(["src/lib/ui"], at("bad"));
    expect(out.some((v) => !v.startsWith("src/lib/ui/"))).toBe(false);
});

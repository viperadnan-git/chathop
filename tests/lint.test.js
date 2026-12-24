import { afterAll, expect, test } from "bun:test";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";

// The kit's lint rules run on Biome's experimental Svelte support: this fails
// if an upgrade ever makes them skip a <style> block in silence.
const dir = "tests/lint-canary";
afterAll(() => rmSync(dir, { recursive: true, force: true }));

test("the kit's rules still fire inside a Svelte <style>", () => {
    mkdirSync(dir, { recursive: true });
    writeFileSync(
        `${dir}/Bad.svelte`,
        '<div class="x"></div>\n<style>\n.x :global(.ui-row) { color: #fff; --ui-text: inherit; }\n</style>\n',
    );
    const { stdout, stderr } = Bun.spawnSync(
        ["bunx", "biome", "lint", "--colors=off", dir],
        { env: { ...process.env, NO_COLOR: "1" } },
    );
    const out = `${stdout}${stderr}`;
    expect(out).toContain("Don't restyle a kit component from outside");
    expect(out).toContain("Use a --ui-* token");
    expect(out).toContain("--ui-* tokens are set only in the kit");
});

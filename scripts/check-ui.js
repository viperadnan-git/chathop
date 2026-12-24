// Fails when code goes around the kit. Usage: bun scripts/check-ui.js <root…>
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve, sep } from "node:path";

const KIT = "src/lib/ui";
const COLOUR =
    /(?<!&)#(?:[\da-f]{8}|[\da-f]{6}|[\da-f]{3})\b|\b(?:rgba?|hsl)\(/gi;
const THEME = /--tg-theme-/g;
// Anywhere inside the brackets, or after a bare :global up to its block.
const GLOBAL =
    /:global\((?:[^()]|\([^()]*\)|\()*?\.ui-|:global(?=\s)[^{}]*\.ui-/g;
const GLOBAL_BLOCK = /:global\s*\{/g;
const IMPORT = /(?:\bfrom\s+|\bimport\s*\(?\s*)["']([^"'\n]+)["']/g;

/** Where each `.ui-` inside a `:global { … }` block starts. */
function* inGlobalBlocks(text) {
    for (const { index, 0: head } of text.matchAll(GLOBAL_BLOCK)) {
        const start = index + head.length;
        let end = start;
        for (let depth = 1; depth && end < text.length; end++)
            depth += { "{": 1, "}": -1 }[text[end]] ?? 0;
        for (const match of text.slice(start, end).matchAll(/\.ui-/g))
            yield start + match.index;
    }
}

export function check(roots, cwd = process.cwd()) {
    const out = new Set();
    const ui = resolve(cwd, KIT) + sep;
    const files = roots.flatMap((root) =>
        readdirSync(resolve(cwd, root), { recursive: true })
            .map((name) => join(root, name).replaceAll(sep, "/"))
            .filter((path) => /\.(svelte|css|ts|js)$/.test(path)),
    );
    const read = (path) => {
        const full = resolve(cwd, path);
        return existsSync(full) ? readFileSync(full, "utf8") : "";
    };
    const imported = new Set();
    const components = [];

    for (const path of files) {
        const text = read(path);
        const inUi = path.startsWith(`${KIT}/`);
        const docs = path.startsWith(`${KIT}/docs/`);
        const report = (index, rule) => {
            const line = text.slice(0, index).split("\n").length;
            out.add(`${path}:${line} ${rule}`);
        };
        const scan = (regex, rule) => {
            for (const match of text.matchAll(regex)) report(match.index, rule);
        };

        if (path !== `${KIT}/tokens.css` && !docs) {
            if (/\.(svelte|css)$/.test(path)) scan(COLOUR, "colour");
            scan(THEME, "theme-var");
        }
        if (!inUi) {
            scan(GLOBAL, "global-ui");
            for (const index of inGlobalBlocks(text))
                report(index, "global-ui");
            for (const match of text.matchAll(IMPORT)) {
                const target = resolve(cwd, dirname(path), match[1]) + sep;
                if (match[1].startsWith(".") && target.startsWith(ui))
                    report(match.index, "kit-by-path");
            }
            continue;
        }

        for (const match of text.matchAll(IMPORT)) {
            const spec = match[1];
            const target = resolve(cwd, dirname(path), spec);
            if (docs) imported.add(target);
            if (spec === "svelte" || spec.startsWith("svelte/")) continue;
            if (!/^\.\.?(\/|$)/.test(spec) || !target.startsWith(ui))
                report(match.index, "import-leaves-ui");
        }
        if (inUi && /\/ui\/(primitives|patterns)\/[^/]+\.svelte$/.test(path))
            components.push(path);
    }

    const registry = JSON.parse(read(`${KIT}/registry.json`) || '{"items":[]}');
    const readme = read(`${KIT}/README.md`);
    for (const path of components) {
        const name = path.slice(path.lastIndexOf("/") + 1, -".svelte".length);
        const listed =
            registry.items.some((item) => item.name === name) &&
            new RegExp(`^\\|\\s*${name}\\s*\\|`, "m").test(readme) &&
            imported.has(resolve(cwd, path));
        if (!listed) out.add(`${path}:1 unlisted`);
    }
    return [...out];
}

if (import.meta.main) {
    const violations = check(process.argv.slice(2));
    for (const violation of violations) console.error(violation);
    if (violations.length) process.exit(1);
}

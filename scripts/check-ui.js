// Fails when code goes around the kit. Usage: bun scripts/check-ui.js <root…>
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve, sep } from "node:path";

const KIT = "src/lib/ui";
const HEX = String.raw`#(?:[\da-f]{8}|[\da-f]{6}|[\da-f]{3,4})(?![\w-])`;
const FUNCTION = String.raw`(?<![\w.$-])(?:(?:rgba?|hsla?|hwb|(?:ok)?lab|(?:ok)?lch)\(|color\(\s*(?:from|srgb|display-p3|a98-rgb|prophoto-rgb|rec2020|xyz|--))`;
const NAMES =
    "aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown burlywood cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod darkgray darkgreen darkgrey darkkhaki darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue dimgray dimgrey dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite gold goldenrod gray green greenyellow grey honeydew hotpink indianred indigo ivory khaki lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime limegreen linen magenta maroon mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen mediumslateblue mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream mistyrose moccasin navajowhite navy oldlace olive olivedrab orange orangered orchid palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru pink plum powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown seagreen seashell sienna silver skyblue slateblue slategray slategrey snow springgreen steelblue tan teal thistle tomato turquoise violet wheat white whitesmoke yellow yellowgreen";
const COLOUR = new RegExp(`${HEX}|${FUNCTION}`, "gi");
const NAMED = new RegExp(
    `(?<![\\w.-])(?:${NAMES.replaceAll(" ", "|")})(?![\\w-])`,
    "gi",
);
// The properties a word can be a colour in, custom ones included.
const TAKES_COLOUR =
    /^--|color|background|border|outline|fill|stroke|shadow|decoration|filter|rule|emphasis/;
// In code a hex must be a string of its own, or stand where only a colour can:
// "#123" is an issue too, and "#add" an id.
const CODE_COLOUR = new RegExp(
    `(?<!href=|(?:querySelector(?:All)?|closest|matches)\\()(["'\`])${HEX}\\1|(?<=["'\`][^"'\`\\n]*(?:gradient\\([^"'\`\\n]*|(?:solid|dashed|dotted|px|color:|background:)\\s*))${HEX}|${FUNCTION}`,
    "gi",
);
const DECLARATION = /([\w-]+)\s*:\s*([^;{}]*)(?=[;}])/g;
const INLINE_DECLARATION = /([\w-]+)\s*:\s*([^;]*)/g;
const ATTRIBUTE =
    /(?<=\s)(?:style:([\w-]+)|(style|fill|stroke|stop-color|flood-color))=("[^"]*"|'[^']*'|\{[^}]*\})/g;

const THEME = /--tg-theme-/g;
const KIT_CLASS = /\.ui-|\[\s*class\s*[~|^$*]?=[^\]]*\bui\b/g;
const TOKEN_SET =
    /(?<![\w-])--ui-[\w-]+(?=\s*[:=])|setProperty\(\s*["'`]--ui-/g;
const TOKEN_RULE = `kit-token: --ui-* is set only in ${KIT}/tokens.css, use a name of your own`;
const IMPORT = /(?:\bfrom\s+|\bimport\s*(?:\(|url\()?\s*)["']([^"'\n]+)["']/g;

/** Every match as spaces, so what is left keeps its line. */
const blank = (text, regex) =>
    text.replace(regex, (match) => match.replace(/[^\n]/g, " "));

/** The text without its comments, then its styles alone and the rest alone. */
function split(path, source) {
    // "image/*", "/*" and "./*" open no comment.
    let text = blank(source, /(?<![\w*"'`./])\/\*[\s\S]*?\*\//g);
    if (path.endsWith(".css")) return { text, css: text, code: "" };
    text = blank(text, /<!--[\s\S]*?-->|(?<=^|\s)\/\/.*/gm);
    if (!path.endsWith(".svelte")) return { text, css: "", code: text };
    const outside = /(?<=^|<\/style>)(?:(?!<style)[\s\S])*(?:<style[^>]*>)?/g;
    const inside = /(?<=<style[^>]*>)[\s\S]*?(?=<\/style>)/g;
    return { text, css: blank(text, outside), code: blank(text, inside) };
}

/** Where a declaration, or an attribute that is one, names a colour. */
function* coloursIn(match, property, value) {
    const at = match.index + match[0].lastIndexOf(value);
    for (const { index } of value.matchAll(COLOUR)) yield at + index;
    if (TAKES_COLOUR.test(property))
        for (const { index } of value.matchAll(NAMED)) yield at + index;
}

function* colours({ css, code }) {
    const bare = blank(css, /"[^"\n]*"|'[^'\n]*'|url\([^)]*\)/g);
    for (const match of bare.matchAll(DECLARATION))
        yield* coloursIn(match, match[1], match[2]);

    for (const { index } of code.matchAll(CODE_COLOUR)) yield index;
    // Of an expression in a value, only the strings.
    const markup = code.replace(ATTRIBUTE, (attribute) =>
        attribute.replace(/\{[^}]*\}/g, (expression) =>
            expression.replace(
                /("[^"]*"|'[^']*'|`[^`]*`)|[^\n{}]/g,
                (_, string) => string ?? " ",
            ),
        ),
    );
    for (const attribute of markup.matchAll(ATTRIBUTE)) {
        const [, directive, name, value] = attribute;
        if (name !== "style") {
            yield* coloursIn(attribute, directive ?? name, value);
            continue;
        }
        const at = attribute.index + attribute[0].lastIndexOf(value);
        for (const match of value.matchAll(INLINE_DECLARATION))
            for (const index of coloursIn(match, match[1], match[2]))
                yield at + index;
    }
}

export function check(roots, cwd = process.cwd()) {
    const out = new Set();
    const ui = resolve(cwd, KIT) + sep;
    const files = roots.flatMap((root) =>
        readdirSync(resolve(cwd, root), { recursive: true })
            .map((name) => join(root, name).replaceAll(sep, "/"))
            .filter((path) => /(?<!\.test)\.(svelte|css|ts|js)$/.test(path)),
    );
    const read = (path) => {
        const full = resolve(cwd, path);
        return existsSync(full) ? readFileSync(full, "utf8") : "";
    };
    const components = [];

    for (const path of files) {
        const parts = split(path, read(path));
        const { text } = parts;
        const inUi = path.startsWith(`${KIT}/`);
        const report = (index, rule) => {
            const line = text.slice(0, index).split("\n").length;
            out.add(`${path}:${line} ${rule}`);
        };
        const scan = (regex, rule) => {
            for (const match of text.matchAll(regex)) report(match.index, rule);
        };

        if (path !== `${KIT}/tokens.css`) {
            for (const index of colours(parts)) report(index, "colour");
            scan(THEME, "theme-var");
        }
        if (!inUi) {
            for (const { index } of parts.css.matchAll(KIT_CLASS))
                report(index, "global-ui");
            scan(TOKEN_SET, TOKEN_RULE);
            for (const match of text.matchAll(IMPORT)) {
                const spec = match[1];
                // Vite serves the project from its root.
                const from = spec.startsWith("/") ? "." : dirname(path);
                const target = resolve(cwd, from, spec.replace(/^\//, ""));
                if (/^[./]/.test(spec) && target.startsWith(ui))
                    report(match.index, "kit-by-path");
            }
            continue;
        }

        for (const match of text.matchAll(IMPORT)) {
            const spec = match[1];
            const target = resolve(cwd, dirname(path), spec);
            if (spec === "svelte" || spec.startsWith("svelte/")) continue;
            if (!/^\.\.?(\/|$)/.test(spec) || !target.startsWith(ui))
                report(match.index, "import-leaves-ui");
        }
        if (inUi && /\/ui\/(primitives|patterns)\/[^/]+\.svelte$/.test(path))
            components.push(path);
    }

    const readme = read(`${KIT}/README.md`);
    for (const path of components) {
        const name = path.slice(path.lastIndexOf("/") + 1, -".svelte".length);
        if (!new RegExp(`^\\|\\s*${name}\\s*\\|`, "m").test(readme))
            out.add(`${path}:1 unlisted`);
    }
    return [...out];
}

if (import.meta.main) {
    const violations = check(process.argv.slice(2));
    for (const violation of violations) console.error(violation);
    if (violations.length) process.exit(1);
}

import { expect, test } from "bun:test";
import {
    onClose,
    onOpen,
    openerOf,
    tap,
} from "../src/lib/ui/patterns/focus.ts";

/** An element as far as focus.ts looks at one. */
const el = ({ holds = [], autofocus = null, inert = false, gone } = {}) => {
    const self = {
        isConnected: !gone,
        contains: (other) => other === self || holds.includes(other),
        querySelector: () => autofocus,
        closest: () => (inert ? self : null),
    };
    return self;
};
const body = el();

test("open: the layer, or the field in it that asks", () => {
    const field = el();
    const plain = el();
    expect(onOpen(plain, body)).toBe(plain);
    expect(onOpen(plain, null)).toBe(plain);
    expect(onOpen(el({ autofocus: field }), body)).toBe(field);
});
test("open: what has the focus in there keeps it", () => {
    const at = el();
    expect(onOpen(el({ holds: [at], autofocus: el() }), at)).toBeNull();
});

test("the opener is what had the focus", () => {
    const button = el();
    expect(openerOf(button)).toBe(button);
    expect(openerOf(null)).toBeNull();
});
test("Safari: the opener is the tapped button, not what holds it", () => {
    const button = el();
    const sheet = el({ holds: [button] });
    tap(button);
    expect(openerOf(sheet)).toBe(button);
    // A second layer from the same tap: the first has the focus by then.
    const first = el();
    expect(openerOf(first)).toBe(first);
});
test("a tap that opened nothing is no opener later", async () => {
    const button = el();
    const sheet = el({ holds: [button] });
    tap(button);
    await new Promise((done) => setTimeout(done));
    expect(openerOf(sheet)).toBe(sheet);
});

test("close: a focus the user moved stays", () => {
    expect(onClose(el(), body, el(), [el()])).toEqual([]);
});
test("close: the opener first, then the layer on top", () => {
    const opener = el();
    const [low, top] = [el(), el()];
    const covered = el({ inert: true });
    const targets = onClose(body, body, opener, [low, top, covered]);
    expect(targets).toHaveLength(2);
    expect(targets[0]).toBe(opener);
    expect(targets[1]).toBe(top);
});
test("close: without its opener, the layer on top", () => {
    const top = el();
    for (const opener of [null, el({ gone: true })]) {
        const targets = onClose(null, body, opener, [top]);
        expect(targets).toHaveLength(1);
        expect(targets[0]).toBe(top);
    }
});
test("close: nothing left to take it", () => {
    expect(onClose(body, body, null, [el({ inert: true })])).toEqual([]);
});

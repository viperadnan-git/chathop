import { getContext, setContext } from "svelte";

const KEY = Symbol("covered");

/** Whether the layer this sits in has another on top. */
export const getCovered = (): (() => boolean) =>
    getContext(KEY) ?? (() => false);

/** For what is inside the caller. A covered layer covers those within it. */
export function setCovered(covered: () => boolean) {
    const outer = getCovered();
    setContext(KEY, () => covered() || outer());
}

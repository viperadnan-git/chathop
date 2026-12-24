import { getContext, setContext } from "svelte";
import { dialog } from "./confirm.svelte";

const KEY = Symbol("covered");

/** Whether the layer this sits in has another, or a Dialog, on top. */
export function getCovered(): () => boolean {
    const layer: (() => boolean) | undefined = getContext(KEY);
    return () => !!dialog.current || !!layer?.();
}

/** For what is inside the caller. A covered layer covers those within it. */
export function setCovered(covered: () => boolean) {
    const outer = getCovered();
    setContext(KEY, () => covered() || outer());
}

// Where the focus goes. No DOM globals but in focusOnMount: tests/ui-focus.test.js
// runs the rest on plain objects.

let tapped: HTMLElement | null = null;

/** Notes what a click landed on, for a layer opened within that click. */
export function tap(button: HTMLElement | null) {
    tapped = button;
    setTimeout(() => (tapped = null));
}

/** What opened a layer. Safari does not focus a button that is tapped: it
 * focuses what holds it. */
export const openerOf = (at: HTMLElement | null) =>
    at?.contains(tapped) ? tapped : at;

/** What takes the focus when a layer opens, if it is not in there already. */
export function onOpen(layer: HTMLElement, at: HTMLElement | null) {
    if (layer.contains(at)) return null;
    // Not a first field: that would bring the keyboard up.
    const asks = "[autofocus], [data-ui-autofocus]";
    return layer.querySelector<HTMLElement>(asks) ?? layer;
}

/** What to give the focus back to, best first: the opener, then the layer
 * that is now on top. Nothing if the user has moved it. */
export function onClose(
    at: Element | null,
    body: HTMLElement,
    opener: HTMLElement | null,
    layers: HTMLElement[],
) {
    if (at && at !== body) return [];
    const top = layers.findLast((layer) => !layer.closest("[inert]"));
    return [opener, top].filter((to) => !!to?.isConnected) as HTMLElement[];
}

/** Focuses a field with `data-ui-autofocus`, whatever has the focus. The
 * browser's own `autofocus`, and Svelte's, give way to a focused control and
 * scroll. */
export function focusOnMount(field: HTMLElement) {
    if (!field.hasAttribute("data-ui-autofocus")) return;
    // Once a layer that opens with it has noted its opener.
    queueMicrotask(() => {
        const at = document.activeElement;
        // Someone is typing, or choosing. Under a layer it is inert.
        if (at?.matches(":read-write") || at?.closest('[role="menu"]')) return;
        field.focus({ preventScroll: true });
    });
}

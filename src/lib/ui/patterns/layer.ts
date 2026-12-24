import { getContext, setContext, tick } from "svelte";
import { createAttachmentKey } from "svelte/attachments";

const TITLE = Symbol("title");

/** The id for the title of the layer this sits in. */
export const titleId = () => getContext<string | undefined>(TITLE);

// Safari does not focus a button that is tapped: it focuses what holds it.
let tapped: HTMLElement | null = null;
globalThis.addEventListener?.(
    "click",
    ({ target }) => {
        tapped = target instanceof Element ? target.closest("button, a") : null;
    },
    true,
);

/** Takes the focus in when it opens, and gives it back when it closes. */
function focus(layer: HTMLElement) {
    const at = document.activeElement as HTMLElement | null;
    const opener = at?.contains(tapped) ? tapped : at;
    // Safari would ring one that was tapped.
    const focusVisible = !!opener?.matches(":focus-visible");
    const move = (to?: HTMLElement | null) =>
        to?.focus({ preventScroll: true, focusVisible });

    // Not a first field: that would bring the keyboard up.
    if (!layer.contains(at))
        move(layer.querySelector<HTMLElement>("[autofocus]") ?? layer);

    return async () => {
        // Until then what is under it is still inert.
        await tick();
        const now = document.activeElement;
        if (now && now !== document.body) return;
        move(opener);
        if (document.activeElement !== document.body) return;
        // The opener is gone: the layer that is now on top.
        const layers =
            document.querySelectorAll<HTMLElement>("[data-ui-layer]");
        move([...layers].findLast((other) => !other.closest("[inert]")));
    };
}

/** What makes an element a page over the page. What is under it must be
 * inert. Named by its Hero. */
export function openLayer(id: string) {
    setContext(TITLE, `${id}-title`);
    return {
        role: "dialog",
        tabindex: -1,
        // Not aria-modal: what is under it is inert, and a Toast must be heard.
        "data-ui-layer": "",
        "aria-labelledby": `${id}-title`,
        [createAttachmentKey()]: focus,
    } as const;
}

type Tone = "" | "success" | "danger";

export const toasts = $state<{ current: { text: string; tone: Tone } | null }>({
    current: null,
});

let timer: ReturnType<typeof setTimeout>;

/** Says how something went, for two seconds. A new one takes its place. */
export function toast(text: string, tone: Tone = "success") {
    clearTimeout(timer);
    toasts.current = { text, tone };
    timer = setTimeout(() => (toasts.current = null), 2000);
}

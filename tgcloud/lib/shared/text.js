export const escapeHtml = (s) =>
    String(s)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");

/** A name or a count that stands out, as HTML. */
export const bold = (s) => `<b>${escapeHtml(s)}</b>`;

/** A person's name, which only a private chat has. */
const personName = (chat) =>
    [chat.first_name, chat.last_name].filter(Boolean).join(" ");

/** What to call a chat. `fallback` is what to use when it has no name at all. */
export const chatTitle = (chat, fallback = String(chat.id)) =>
    chat.title || personName(chat) || fallback;

/** How to type a command. Not <pre>: apps head such a block with a language
 * they guess, like SQL. */
export const usage = (command) =>
    `<blockquote><code>/${command}</code></blockquote>`;

/** A message: what happened, then what to do about it. Both are HTML. */
export const withHint = (text, hint) => `${text}\n\n<i>${hint}</i>`;

/** For work that was given up on, in the chat and in the app. */
export const WENT_WRONG = "Something went wrong on my side. Try again.";

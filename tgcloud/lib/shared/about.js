/** The bot's one self-description. Telegram caps `short` at 120 characters
 * and `about` at 512. */

export const NAME = "chathop";

export const REPO = "https://github.com/viperadnan-git/chathop";

export const SHORT =
    "Forwards messages from one chat to others. Each destination gets its own filters and caption rules.";

export const ABOUT = [
    "I copy new messages from one chat into as many others as you like.",
    "",
    "Each destination has its own rules: which messages get through, and how their text is changed on the way.",
    "",
    "Filter by word, pattern, media type or sender. Add a line above or below, replace words, or strip links.",
    "",
    "Tap Start, then open the app to set one up.",
].join("\n");

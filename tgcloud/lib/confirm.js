export const CONFIRM = "confirm:";

/**
 * A question to answer before `action` runs, as a message. What each action
 * does with the answer is in handlers/callback_query.js. `arg`: what it is
 * about; with the action's name, 50 characters at most.
 */
export const confirm = (text, yes, action, arg) => ({
    text,
    reply_markup: {
        inline_keyboard: [
            [
                { text: yes, callback_data: `${CONFIRM}yes:${action}:${arg}` },
                {
                    text: "Cancel",
                    callback_data: `${CONFIRM}no:${action}:${arg}`,
                },
            ],
        ],
    },
});

/** The answer pressed: `{ yes, action, arg }`. */
export function answered(data) {
    const [answer, action, arg] = data.slice(CONFIRM.length).split(":");
    return { yes: answer === "yes", action, arg };
}

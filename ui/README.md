| Component | Use it for | Props |
|-----------|------------|-------|
| Icon | A glyph in the text's colour | `name: IconName; size?: number = 24; spin?: boolean` |
| Avatar | A photo, or a name's first letter on a peer colour | `name: string; src?: string; seed?: number = 0; size?: string = "var(--ui-avatar)"` |
| Badge | A short tag beside a label or a title | `label: string; variant?: "filled" \| "super" = "filled"` |
| Link | A link in running text | `href?: string; onclick?: () => void; arrow?: boolean = false; children: Snippet` |
| Button | What commits something | `label: string; tone?: "accent" \| "danger" \| "quiet" = "accent"; variant?: "filled" \| "pill" \| "inline" = "filled"; icon?: IconName; disabled?: boolean; busy?: boolean; onclick: () => void` |
| TextButton | An action beside a heading | `label: string; tone?: "accent" \| "danger" = "accent"; disabled?: boolean; onclick: () => void` |
| IconButton | A side action with no room for a label | `name: IconName; label: string; tone?: "accent" \| "danger" = "accent"; variant?: "ghost" \| "normal" = "ghost"; disabled?: boolean; onclick: () => void` |
| Toggle | A setting that is on or off | `checked?: boolean; label: string; disabled?: boolean; onchange?: (checked: boolean) => void` |
| Input | A line of text, as a row in a card | `value?: string; placeholder?: string; label: string; type?: "text" \| "url" = "text"; mono?: boolean; status?: "" \| "error" = ""; clearable?: boolean; oninput?: (value: string) => void` |
| Textarea | Text of any length, as a row in a card that grows with it | `value?: string; placeholder?: string` |
| SearchField | Filtering a list, on the page itself | `value?: string; placeholder?: string = "Search"; oninput?: (value: string) => void` |
| SecretField | A secret that is there but not shown, inside a card | `value: string; icon?: IconName = "key"` |
| Select | One of a few values, beside a heading | `value?: string; options: { value: string; label: string }[]; label: string; icon?: IconName; onchange?: (value: string) => void` |
| Dropzone | Picking one image, with a preview | `file?: File \| null; label: string; caption?: string; accept?: string = "image/*"; onchange?: (file: File \| null) => void` |
| Check | Agreeing to something, or an option in a form | `checked?: boolean; label: string` |
| Segmented | Switching between two to four views | `value: string; options: { value: string; label: string }[]; stretch?: boolean` |
| Choices | Two or three ways to go on, side by side in a card | `options: readonly { value: string; label: string; icon: IconName }[]; onpick: (value: string) => void; disabled?: boolean` |

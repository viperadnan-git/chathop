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

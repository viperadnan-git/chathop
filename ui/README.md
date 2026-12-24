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
| Input | A line of text, as a row in a card | `value?: string; placeholder?: string; label: string; type?: "text" \| "url" = "text"; name?: string; prefix?: string; describedby?: string; mono?: boolean; status?: "" \| "error" = ""; clearable?: boolean; autofocus?: boolean; oninput?: (value: string) => void` |
| Textarea | Text of any length, as a row in a card that grows with it | `value?: string; placeholder?: string; label: string` |
| SearchField | Filtering a list, or naming someone to look up, on the page itself or alone in a Section; a button clears it while it holds text | `value?: string; placeholder?: string = "Search"; label?: string; name?: string; status?: "" \| "error" = ""; describedby?: string; autofocus?: boolean; oninput?: (value: string) => void` |
| SecretField | A secret that is there but not shown, inside a card | `value: string; icon?: IconName = "key"` |
| Select | One of a few values, beside a heading | `value?: string; options: { value: string; label: string }[]; label: string; icon?: IconName; onchange?: (value: string) => void` |
| Dropzone | Picking one image, with a preview, as a row in a card: brings its own padding and separator | `file?: File \| null; label: string; caption?: string; action?: Snippet<[() => void]>; accept?: string = "image/*"; onchange?: (file: File \| null) => void` |
| Check | Agreeing to something, on the page under a card | `checked?: boolean; label: string` |
| Segmented | Switching between two to four views | `value: string; options: { value: string; label: string }[]; label: string; stretch?: boolean` |
| Choices | Two or three ways to go on, side by side in a card | `options: readonly { value: string; label: string; icon: IconName }[]; onpick: (value: string) => void; disabled?: boolean` |
| Screen | The page: its column, gutters and safe areas | `covered?: boolean = false; children: Snippet` |
| Hero | What a page opens with: picture, title, a line or two | `title?: string; tag?: string; subtitle?: string; media?: Snippet; lede?: Snippet; action?: Snippet` |
| Section | A card of rows, under a heading | `title?: string; trailing?: Snippet; tight?: boolean; compact?: boolean; children: Snippet; note?: Snippet` |
| Footnote | Text under a card, in a Section's `note` | `tone?: "" \| "danger" = ""; id?: string; children: Snippet` |
| Row | A line in a card: a setting, a name, an action | `label: string; badge?: string; aside?: Snippet; description?: string; detail?: Snippet; value?: string; valueTone?: "" \| "plain" \| "danger" \| "accent" = ""; strong?: boolean; chevron?: boolean; tone?: "" \| "accent" \| "danger" = ""; disabled?: boolean; leading?: Snippet; trailing?: Snippet; onclick?: () => void` |
| ButtonPair | Two Buttons of equal width, in a card | `children: Snippet` |
| BottomBar | What the page is for, last in a Screen: Telegram's bottom button, drawn where there is none | `label: string; disabled?: boolean; busy?: boolean; onclick: () => void` |
| EmptyState | A Hero in the middle of an empty page | `children: Snippet` |
| PageFooter | Centred small print at the end of a page | `children: Snippet` |
| Alert | What a page has to say before anything else | `tone?: "danger" \| "info" = "danger"; children: Snippet` |
| Dialog | A question or a message; mount one, then call `ask` or `alert` from `confirm.svelte.ts` | none |
| Sheet | A page over the page; back is Telegram's button | `covered?: boolean = false; children: Snippet` |
| Shimmer | Standing in for text that is loading | `width?: string = "100%"; height?: string; radius?: string = "6px"` |
| StableText | Text that changes without moving what is around it | `options: Record<string, string>; active: string` |

## Alignment

- Text starts 14px from a card's edge, 54px after an icon, 56px after an
  avatar. Icons and controls are centred on the whole row; in prose (Alert,
  Check) they stay on the first line.
- A chevron or a value alone ends 12px from the right edge, a toggle 9px, and
  text beside a chevron 24px.
- All of it is in `tokens.css`. Fix alignment there or in a component's
  layout, not with an offset.

## Font and colours

The page loads Google Sans; without it the kit falls back to the system font:

```html
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Google+Sans:wght@400..700&display=swap" />
```

Colours and the font are changed in `tokens.css`.

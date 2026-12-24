## Use it in another app

1. Copy `tokens.css` and `base.css`, and import `base.css` once.
2. Copy each component you want, plus every file it imports. Imports are
   relative, so keep the folder layout.
3. Copy `telegram/` when a component imports it.
4. Add the three Google Sans tags under [Font and colours](#font-and-colours)
   to the page, or it falls back to the system font.
5. Change colours or the font in `tokens.css`.
6. Wire the page to Telegram, as below. The kit draws no header: back is
   Telegram's own button, and only your router knows where it leads.

```html
<script src="https://telegram.org/js/telegram-web-app.js"></script>
```

In your root component:

```ts
import { backButton, init, onBackButton } from "$ui/telegram"; // your path to it

init(); // once, at startup
onBackButton(() => history.back()); // or pop your own stack
$effect(() => backButton(depth > 0)); // shown past the first page
```

`BottomBar` drives Telegram's bottom button by itself and needs no wiring.

## Components

| Component | Use it for | Props |
|-----------|------------|-------|
| Icon | A glyph in the text's colour | `name: IconName; size?: number = 24; spin?: boolean` |
| Chevron | Says a tap opens something, in a positioned line that is not a Row and ends in `--ui-row-text-end` of padding | `accent?: boolean = false` |
| Avatar | A photo, or a name's first letter on a peer colour | `name: string; src?: string; seed?: number = 0; size?: string = "var(--ui-avatar)"` |
| Badge | A short tag beside a label or a title | `label: string; variant?: "filled" \| "super" = "filled"` |
| Link | A link in running text | `href?: string; onclick?: () => void; arrow?: boolean = false; children: Snippet` |
| Button | What commits something | `label: string; tone?: "accent" \| "danger" \| "quiet" = "accent"; variant?: "filled" \| "pill" \| "inline" = "filled"; icon?: IconName; disabled?: boolean; busy?: boolean; onclick: () => void` |
| TextButton | An action beside a heading | `label: string; tone?: "accent" \| "danger" = "accent"; disabled?: boolean; onclick: () => void` |
| IconButton | A side action with no room for a label | `name: IconName; label: string; tone?: "accent" \| "danger" = "accent"; variant?: "ghost" \| "normal" = "ghost"; disabled?: boolean; onclick: () => void` |
| Toggle | A setting that is on or off | `checked?: boolean; label: string; disabled?: boolean; onchange?: (checked: boolean) => void` |
| Input | A line of text, as a row in a card | `value?: string; placeholder?: string; label: string; type?: "text" \| "url" = "text"; name?: string; prefix?: string; describedby?: string; mono?: boolean; maxlength?: number; status?: "" \| "error" = ""; clearable?: boolean; readonly?: boolean; autofocus?: boolean; oninput?: (value: string) => void` |
| Textarea | Text of any length, as a row in a card that grows with it | `value?: string; placeholder?: string; label: string; maxlength?: number; autofocus?: boolean` |
| SearchField | Filtering a list, or naming someone to look up, on the page itself or alone in a Section; a button clears it while it holds text. `focus()` puts the caret in it, for one shown by a tap | `value?: string; placeholder?: string = "Search"; label?: string; name?: string; status?: "" \| "error" \| "busy" = ""; describedby?: string; autofocus?: boolean; found?: Snippet; oninput?: (value: string) => void` |
| SecretField | A secret that is there but not shown, inside a card; with `oncopy`, a tap shows it and the next copies it | `value: string; icon?: IconName = "key"; oncopy?: () => void` |
| Menu | A list that opens from its trigger: a button that toggles `open`, with `aria-haspopup="menu"`, `aria-expanded` and this `id` as its `aria-controls` | `id: string; open?: boolean; items: { label: string; checked?: boolean; tone?: "" \| "accent"; onclick: () => void }[]; label: string; align?: "start" \| "end" = "start"; maxHeight?: string` |
| Select | One of a few values: beside a heading, or as a `row` in a card. Opens a Menu | `value?: string; options: { value: string; label: string }[]; label: string; icon?: IconName; row?: boolean = false; action?: { label: string; onclick: () => void }; onchange?: (value: string) => void` |
| Dropzone | Picking one image, with a preview whose tap opens a Menu, as a row in a card: brings its own padding and separator. Hands a file that is not an image, or that `accept` does not name, to `onreject` and shows nothing: [say so](#a-refused-file) | `file?: File \| null; label: string; caption?: string; action?: Snippet<[() => void]>; accept?: string = "image/*"; busy?: boolean = false; onchange?: (file: File \| null) => void; onreject?: (reason: "type", file: File) => void` |
| Check | Agreeing to something, on the page under a card; or, as a `row`, one of a list to tick | `checked?: boolean; label: string; row?: boolean = false; onchange?: (checked: boolean) => void` |
| Segmented | Switching between two to four views | `value: string; options: { value: string; label: string }[]; label: string; stretch?: boolean` |
| Choices | Two or three ways to go on, side by side in a card; with a `value`, a picture for each and one of them chosen | `options: readonly { value: string; label: string; icon: IconName }[]; value?: string; label?: string; onpick: (value: string) => void; disabled?: boolean` |
| Screen | The page: its column, gutters and safe areas | `covered?: boolean = false; children: Snippet` |
| Hero | What a page opens with: picture, title, a line or two | `title?: string; tag?: string; subtitle?: string; media?: Snippet; lede?: Snippet; action?: Snippet` |
| Section | A card of rows, under a heading | `title?: string; trailing?: Snippet; tight?: boolean; compact?: boolean; children: Snippet; note?: Snippet` |
| Footnote | Text under a card, in a Section's `note` | `tone?: "" \| "danger" \| "success" = ""; busy?: boolean = false; id?: string; children: Snippet` |
| Row | A line in a card: a setting, a name, an action | `label: string; badge?: string; aside?: Snippet; description?: string; detail?: Snippet; value?: string; valueTone?: "" \| "plain" \| "danger" \| "accent" = ""; strong?: boolean; chevron?: boolean; tone?: "" \| "accent" \| "danger" = ""; disabled?: boolean; leading?: Snippet; trailing?: Snippet; onclick?: () => void; aria-expanded?: boolean; aria-controls?: string; aria-haspopup?: "menu"` |
| Item | Card content that is not a Row: draws the separator a Row would, and leaves the padding to what it holds | `children: Snippet` |
| Expand | Rows that open under a Row, whose `aria-expanded` says so and turns the caret in its `aside` | `id?: string; open: boolean; children: Snippet` |
| ButtonPair | Two Buttons of equal width, in a card | `children: Snippet` |
| BottomBar | What the page is for, last in a Screen: Telegram's bottom button, drawn where there is none | `label: string; disabled?: boolean; busy?: boolean; onclick: () => void` |
| EmptyState | A Hero in the middle of an empty page | `children: Snippet` |
| PageFooter | Centred small print at the end of a page | `children: Snippet` |
| Alert | What a page has to say before anything else | `tone?: "danger" \| "info" = "danger"; children: Snippet` |
| Dialog | A question or a message; mount one, then call `ask` or `alert` from `confirm.svelte.ts` | none |
| Toast | How something went; mount one, at the root (two would both be read out), then call `toast(text, tone)` from `notice.svelte.ts` | none |
| Sheet | A page over the page; back is Telegram's button. A modal dialog, named by its Hero's title or by `label`: it takes the focus when it opens (an `autofocus` in it wins) and gives it back when it closes. Make what is under it `inert`, as `covered` does | `covered?: boolean = false; label?: string; children: Snippet` |
| Shimmer | Standing in for text that is loading | `width?: string = "100%"; height?: string; radius?: string = "6px"` |
| StableText | Text that changes without moving what is around it | `options: Record<string, string>; active: string` |

While a Dialog asks, BottomBar steps aside and open Menus close.

A `ui-pressed` class on a wrapper shows the Button, IconButton, TextButton,
Link and Row in it as pressed, for a page that documents them.

A layer of your own spreads `openLayer(id)` from `patterns/layer.ts` on its
element for the focus and semantics of a Sheet.

An `autofocus` field takes the focus when it mounts, even late in an open
layer, but not from a field being typed in or an open Menu.

`primitives/` holds controls and `patterns/` layout. A control that is also a
line in a card (Select, Check) is built on Row, so it cannot drift from one;
Row imports neither.

### A refused file

With a Toast mounted, which is also read out:

```svelte
<Dropzone label="Picture" onreject={() =>
    toast("That file isn't a supported image. Pick another one.", "danger")} />
```

## Alignment

- Text starts 14px from a card's edge, 54px after an icon, 56px after an
  avatar. Icons and controls are centred on the whole row; in prose (Alert,
  Check) they stay on the first line.
- A chevron or a value alone ends 12px from the right edge, a toggle 9px, and
  text beside a chevron 24px.
- All of it is in `tokens.css`. Fix alignment there or in a component's
  layout, not with an offset.

## Font and colours

The page loads Google Sans:

```html
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Google+Sans:wght@400..700&display=swap" media="print" onload="this.media='all'" />
```

Fields are 14px, which makes iOS zoom in on focus: add `maximum-scale=1` to the
page's viewport meta. The cost: Android web views lose pinch zoom.

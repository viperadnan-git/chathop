# Telegram Mini App UI kit

Svelte 5 components that look and behave like Telegram's own Mini Apps. There
is no package to install and no runtime dependency: copy the files into your
app and they are yours to change. Sizes, colours and timings are tokens in
`tokens.css`, which wrap the user's Telegram theme.

## What belongs here

Treat this folder as its own repository: it must work copied alone into an
app that has nothing in common with the one beside it.

**Never add anything that belongs to one app**: no component, prop, variant,
token, class, icon name or line of copy.

- **Name things for what they are**, never for what an app uses them for: a
  `Row`, a `--ui-separator`, a `plus` glyph. A name from a product's subject
  is the sign that the thing is not the kit's.
- **Import nothing from outside this folder.**
- **Compose before you add.** Build the screen from what is here. Extend the
  kit only for a need any Mini App could have, not one screen's.
- **The app keeps its own.** Its components, sizes and colours live in the
  app, under the app's names, built from these tokens. The `ui-` class prefix
  and the `--ui-` token prefix are the kit's alone.
- **A blocked lint is not a reason to add here.** When a rule refuses a
  `--ui-*` value or a `ui-` selector outside the kit, rename it in the app.

The test for every addition: would a different Mini App copy this file
unchanged? If not, it is the app's.

## The reference

Telegram's own BotFather Mini App is the source of truth. A component here
should be indistinguishable from BotFather's beside it: the same size,
spacing, radius, type, motion and haptics, in every state.

- **Start from BotFather's own markup and CSS.** Inspect the live app, and
  keep its nesting, layout method, paddings and timings as close as you can.
- **Measure, do not eyeball.** Compare computed sizes and positions against
  BotFather's, in light and dark, and in each state: rest, pressed, focused,
  disabled, busy. Do not invent a value BotFather already has.
- **Closeness is the aim, not a law.** Where the kit has to differ, it
  differs in how it is written, and what the user sees stays the same.

The kit matched BotFather as of December 2026. BotFather is one app and this
is a kit, so these stay different as it grows:

- **Tokens, not values**, and the user's theme, not BotFather's palette. A
  component holds no size, colour or timing of its own.
- **Props, not copies.** What varies between two uses is a prop or a variant
  of one component.
- **Accessible, even where BotFather is not.** A label, a role, keyboard
  focus and reduced motion are the kit's own floor.
- **A component stands alone.** It shows its own value and carries its own
  way to be used, by touch and by keyboard. BotFather can lean on a preview
  or an edit mode elsewhere on its page.
- **One answer where BotFather has two.** When it is inconsistent with
  itself, pick one and use it everywhere.
- **Lucide's icons, Google Sans from Google's CDN, and native controls as the
  platform draws them** (an input's caret, for one). Do not redraw these to
  match.

Do not "fix" any of these back, and record any new deliberate difference
here. A component BotFather has no equivalent of follows the nearest thing
it does have.

## Use it in another app

1. Copy `tokens.css` and `base.css`, and import `base.css` once.
2. Copy each component you want, plus every file it imports. Imports are
   relative, so keep the folder layout.
3. Copy `telegram/` when a component imports it.
4. Add the three Google Sans tags under [Font and colours](#font-and-colours)
   to the page, or it falls back to the system font.
5. Wire the page to Telegram, as below. The kit draws no header: back is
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

`MainButton` drives Telegram's bottom button by itself and needs no wiring.

A page is a `Screen` of `Section`s, each a card of `Row`s:

```svelte
<Screen>
    <Hero title="Settings" />
    <Section title="Notifications">
        <Toggle row bind:checked={muted} label="Mute" />
    </Section>
    <MainButton label="Save" onclick={save} />
</Screen>
```

Also in `telegram/`, each a no-op where Telegram has none:

- `onSettingsButton(cb)` and `settingsButton(visible)`: the Settings item in
  the Mini App's menu.
- `closingConfirmation(on)`: Telegram asks before the app is closed. Turn it
  on while there is something unsaved.
- `popup({ title, message, buttons })`: Telegram's own popup. It answers
  `null` when it cannot show one, so draw your own then.
- `hideKeyboard()`: `MainButton` calls it on a tap.

## Components

Each name links to its file, and the props are typed at the top of it. A new
component needs its tokens in `tokens.css` and a row here.

### Controls (`primitives/`)

| Component                                    | Use it for                                                                                                                                                                                                                                           |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Icon](primitives/Icon.svelte)               | A glyph in the text's colour                                                                                                                                                                                                                         |
| [Chevron](primitives/Chevron.svelte)         | Says a tap opens something, in a positioned line that is not a Row and ends in `--ui-row-text-end` of padding                                                                                                                                        |
| [Avatar](primitives/Avatar.svelte)           | A photo, or a name's first letter on a peer colour                                                                                                                                                                                                   |
| [Badge](primitives/Badge.svelte)             | A short tag beside a label or a title                                                                                                                                                                                                                |
| [Chip](primitives/Chip.svelte)               | One of a few picked things, in a line that wraps: a person, a tag. With `onremove`, a button takes it away                                                                                                                                           |
| [Link](primitives/Link.svelte)               | A link in running text                                                                                                                                                                                                                               |
| [Button](primitives/Button.svelte)           | What commits something                                                                                                                                                                                                                               |
| [TextButton](primitives/TextButton.svelte)   | An action beside a heading                                                                                                                                                                                                                           |
| [IconButton](primitives/IconButton.svelte)   | A side action with no room for a label                                                                                                                                                                                                               |
| [Toggle](primitives/Toggle.svelte)           | A setting that is on or off: as a `row`, a line in a card with its label                                                                                                                                                                             |
| [Input](primitives/Input.svelte)             | A line of text, as a row in a card                                                                                                                                                                                                                   |
| [Textarea](primitives/Textarea.svelte)       | Text of any length, as a row in a card that grows with it                                                                                                                                                                                            |
| [SearchField](primitives/SearchField.svelte) | Filtering a list, or naming someone to look up, on the page itself or alone in a Section; a button clears it while it holds text. `focus()` puts the caret in it, for one shown by a tap                                                             |
| [SecretField](primitives/SecretField.svelte) | A secret that is there but not shown, inside a card; with `oncopy`, a tap shows it and the next copies it                                                                                                                                            |
| [ColorField](primitives/ColorField.svelte)   | A colour, as a row in a card: a tap opens the platform's own picker. Nothing chosen shows `placeholder`                                                                                                                                              |
| [Menu](primitives/Menu.svelte)               | A list that opens from its trigger: a button that toggles `open`, with `aria-haspopup="menu"`, `aria-expanded` and this `id` as its `aria-controls`                                                                                                  |
| [Select](primitives/Select.svelte)           | One of a few values: beside a heading, or as a `row` in a card. Opens a Menu                                                                                                                                                                         |
| [Dropzone](primitives/Dropzone.svelte)       | Picking one image, with a preview whose tap opens a Menu, as a row in a card: brings its own padding and separator. Hands a file that is not an image, or that `accept` does not name, to `onreject` and shows nothing: say so there, with a `toast` |
| [Check](primitives/Check.svelte)             | Agreeing to something, on the page under a card; or, as a `row`, one of a list to tick                                                                                                                                                               |
| [Segmented](primitives/Segmented.svelte)     | Switching between two to four views                                                                                                                                                                                                                  |
| [Choices](primitives/Choices.svelte)         | Two or three ways to go on, side by side in a card; with a `value`, a picture for each and one of them chosen                                                                                                                                        |

### Layout (`patterns/`)

| Component                                | Use it for                                                                                                                                                                                                                                                                                                                        |
| ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Screen](patterns/Screen.svelte)         | The page: its column, gutters and safe areas                                                                                                                                                                                                                                                                                      |
| [Hero](patterns/Hero.svelte)             | What a page opens with: picture, title, a line or two                                                                                                                                                                                                                                                                             |
| [Section](patterns/Section.svelte)       | A card of rows, under a heading                                                                                                                                                                                                                                                                                                   |
| [Footnote](patterns/Footnote.svelte)     | Text under a card, in a Section's `note`                                                                                                                                                                                                                                                                                          |
| [Row](patterns/Row.svelte)               | A line in a card: a setting, a name, an action                                                                                                                                                                                                                                                                                    |
| [Item](patterns/Item.svelte)             | Card content that is not a Row: draws the separator a Row would, and leaves the padding to what it holds                                                                                                                                                                                                                          |
| [Expand](patterns/Expand.svelte)         | Rows that open under a Row, whose `aria-expanded` says so and turns the caret in its `aside`                                                                                                                                                                                                                                      |
| [Reorder](patterns/Reorder.svelte)       | Rows the user puts in order. It hands each row a `handle` for its `trailing`: drag it, or focus it and press the arrow keys                                                                                                                                                                                                       |
| [ButtonPair](patterns/ButtonPair.svelte) | Two Buttons of equal width, in a card                                                                                                                                                                                                                                                                                             |
| [MainButton](patterns/MainButton.svelte) | What the page is for, last in a Screen: Telegram's bottom button, drawn where there is none. `secondary` is a quieter action beside or over it: Telegram's secondary button. `shine` and `emoji` (a custom emoji's id) reach Telegram's buttons only                                                                              |
| [EmptyState](patterns/EmptyState.svelte) | A Hero in the middle of an empty page                                                                                                                                                                                                                                                                                             |
| [PageFooter](patterns/PageFooter.svelte) | Centred small print at the end of a page                                                                                                                                                                                                                                                                                          |
| [Alert](patterns/Alert.svelte)           | What a page has to say before anything else                                                                                                                                                                                                                                                                                       |
| [Dialog](patterns/Dialog.svelte)         | A question or a message; mount one, then call `ask` or `alert` from `confirm.svelte.ts`. They show Telegram's own popup where it can (64 characters of title, 256 of message) and this one where not; `dialogs.native = false` always draws this one, and a last argument of `{ native: false }` (or `true`) decides for one call |
| [Toast](patterns/Toast.svelte)           | How something went; mount one, at the root (two would both be read out), then call `toast(text, tone)` from `notice.svelte.ts`                                                                                                                                                                                                    |
| [Sheet](patterns/Sheet.svelte)           | A page over the page; back is Telegram's button. A modal dialog, named by its Hero's title or by `label`: it takes the focus when it opens (an `autofocus` in it wins) and gives it back when it closes. Make what is under it `inert`, as `covered` does                                                                         |
| [Shimmer](patterns/Shimmer.svelte)       | Standing in for text that is loading                                                                                                                                                                                                                                                                                              |
| [StableText](patterns/StableText.svelte) | Text that changes without moving what is around it                                                                                                                                                                                                                                                                                |

### How they work together

- While a Dialog asks, MainButton steps aside and open Menus close.
- A control that is also a line in a card (Select, Check, Toggle) is built on
  Row, so it cannot drift from one; Row imports none of them.
- An `autofocus` field takes the focus when it mounts, even late in an open
  layer, but not from a field being typed in or an open Menu.
- A layer of your own spreads `openLayer(id)` from `patterns/layer.ts` on its
  element for the focus and semantics of a Sheet.
- A `ui-pressed` class on a wrapper shows the Button, IconButton, TextButton,
  Link and Row in it as pressed, for a page that documents them.
- Haptics: a control that moves is felt, an outcome is reported, and a tap
  that only goes somewhere is silent. The verbs are in `telegram/haptics.ts`.

## Alignment

- Icons and controls are centred on the whole row; in prose (Alert, Check)
  they stay on the first line.
- Every inset and edge is a token in `tokens.css`. Fix alignment there or in
  a component's layout, never with an offset.

## Font and colours

The page loads Google Sans:

```html
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Google+Sans:wght@400..700&display=swap" media="print" onload="this.media='all'" />
```

Fields are 14px, which makes iOS zoom in on focus: add `maximum-scale=1` to the
page's viewport meta. The cost: Android web views lose pinch zoom.

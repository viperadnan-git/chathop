<div align="center">

<img src="public/botpic.svg" width="112" height="112" alt="">

<h3>chathop</h3>

<p><b>A Telegram bot that forwards messages from one chat to others.</b><br>
Each destination gets its own filters, caption edits and delivery options,<br>
all set up in a Mini App.</p>

<p>
  <a href="https://t.me/chathopbot"><img src="https://img.shields.io/badge/try_it-%40chathopbot-0496fc?style=flat-square&labelColor=30404d&logo=telegram&logoColor=white" alt="Try @chathopbot on Telegram"></a>
  <a href="https://github.com/viperadnan-git/chathop/actions/workflows/deploy.yml"><img src="https://img.shields.io/github/actions/workflow/status/viperadnan-git/chathop/deploy.yml?branch=main&label=deploy&style=flat-square&labelColor=30404d&logo=githubactions&logoColor=white" alt="Deploy status"></a>
  <a href="https://core.telegram.org/bots/serverless"><img src="https://img.shields.io/github/package-json/dependency-version/viperadnan-git/chathop/dev/@tgcloud/cli?label=Telegram%20Serverless&style=flat-square&labelColor=30404d&color=0496fc&logo=telegram&logoColor=white" alt="Telegram Serverless CLI version"></a>
  <img src="https://img.shields.io/github/package-json/dependency-version/viperadnan-git/chathop/dev/svelte?style=flat-square&labelColor=30404d&color=ff3e00&logo=svelte&logoColor=white" alt="Svelte version">
</p>

</div>

Runs on [Telegram Serverless](https://core.telegram.org/bots/serverless) — no
host, no database to rent, nothing to keep alive.

## What it does

Pick a source chat and a destination, and every new message in the source
is sent on. One source can feed many destinations, and each destination has
its own settings:

- **Copy or forward.** A copy looks like the destination's own post; a
  forward keeps the "Forwarded from" line.
- **Filters.** _Allow only_ and _Never forward_ lists, matching a word, a
  regex, a media type, a sender, or a file name.
- **Caption edits.** Find and replace, remove links or @mentions, remove the
  caption, or add text above or below it. Formatting survives every edit.
- **Delivery.** Send silently, restrict saving, drop the buttons under the
  original, or split albums into single messages. Albums otherwise arrive as
  one album.
- **Health.** A destination the bot can no longer post to stops on its own
  and says why, which end broke, and how to fix it. The bot messages you when
  that happens, if you let it.

## The Mini App

Everything happens in the Mini App. Open it with `/settings`, or with the
menu button in your chat with the bot.

To add a forward, pick the two chats from Telegram's chat picker, or type
them in if the picker doesn't show one. Each destination then has its own
screen for filters, caption edits and delivery options, where you can try
your rules on a sample message before saving.

The basics — adding, listing and removing forwards — also work as commands.

## Commands

Send `/help` to the bot for the full list of commands and what each does.

### Running the bot

Whoever claims the bot administers it, and gets two more commands:

|                       |                                                   |
| --------------------- | ------------------------------------------------- |
| `/access`             | Choose who can use the bot: everyone, or only you |
| `/transfer (user ID)` | Hand the bot over, after confirming on a button   |

Nobody runs a fresh bot until someone says so: **`/claim`** takes charge of
it while it is unclaimed, and **`/claim (bot token)`** takes it back at any
time — holding the token from [@BotFather](https://t.me/BotFather) _is_ the
proof of ownership, so there is no secret to configure and no way to lock
yourself out by mistyping an ID in `/transfer`. The message carrying the
token is deleted on sight.

## Who can use it

Anyone can use it, and everyone's forwards are their own. You must
administer the **destination** — posting into a chat is what needs
authority. For a **source**, you have to be in the chat yourself unless it is
public, and the bot has to be in it too — an administrator, in a channel — to
see the messages at all.

## Naming a chat

Anywhere a chat is expected you can pass a chat ID, an `@username` or a t.me
link — including a message link, which yields the chat it belongs to. Invite
links carry no ID and are rejected.

## Deploying your own

```sh
bun install
bunx tgcloud login     # paste the CLI token from @BotFather → your bot → Serverless
bun run deploy         # build the Mini App, push it and the bot's code
bunx tgcloud migrate   # create the tables
```

`push` prints the Mini App's address — `https://app<your bot ID>.tgcloud.ai/`.
The bot ID is the app ID, so nothing needs configuring.

`deploy` ends by running `tasks/setup`, which tells Telegram the bot's
command list, its description, and the menu button that opens the Mini App.
There is nothing to set by hand in @BotFather, and nothing to remember after
changing a command — it is applied on the next deploy, and skipped when
nothing changed.

To work on the code, start with [AGENTS.md](AGENTS.md): the layout, the
platform's rules and the commands.

## Known limits

- **Albums arrive a few seconds late.** The bot waits until every item is in
  (usually about 3 seconds) and sends them as one album; an item that comes
  later goes out as a second album. Posts made after an album wait for it, so
  the order stays. **Split albums** sends each item on its own.
- **Patterns run on native `RegExp`**, not RE2. A pattern with a repeated group
  inside a repeated group is refused at save time; that is a heuristic, not the
  linear-time guarantee RE2 gave.
- **Commands work in a private chat with the bot**, not in groups. Only `/id`
  works everywhere.
- **Chat names and avatars are stored, not looked up.** They refresh when a
  chat announces itself — the bot added or removed, a rename — and on
  `/reload`.

## Licence

GPL-3.0-or-later. The UI kit in `src/lib/ui/` is [MIT](src/lib/ui/LICENSE).

The icons are other people's work: the outline glyphs are
[Lucide](https://lucide.dev) (ISC, parts MIT), the bot's own mark is "send" by
Keval from the [Noun Project](https://thenounproject.com/) (CC BY), and
GitHub's mark comes from [Simple Icons](https://simpleicons.org) (CC0).

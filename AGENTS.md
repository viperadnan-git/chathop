# AGENTS.md

Orientation for AI coding assistants (and humans). Keep it short and true: a
rule that is no longer followed gets fixed or deleted, not worked around.

- https://core.telegram.org/bots/serverless.md — the platform, machine-readable
- https://core.telegram.org/bots/serverless — same page, with section anchors
- `node_modules/@tgcloud/cli/src/templates/docs/tgcloud-sdk.md` — the SDK
  reference for the installed CLI version, offline
- [docs/platform-limits.md](docs/platform-limits.md) — limits the platform
  docs leave out, measured
- [docs/forwarding-under-load.md](docs/forwarding-under-load.md) — how
  forwarding behaves under load, and why the queue is built as it is

## What this is

A Telegram bot on Telegram's serverless platform, with a Svelte Mini App.
Everything the platform runs lives in **`tgcloud/`** and runs in a V8 isolate;
the `tgcloud` CLI syncs it with the cloud. The rest of the root is ours.

| Path                 | What it is                                                                                      |
| -------------------- | ----------------------------------------------------------------------------------------------- |
| `tgcloud/schema.js`  | Database tables, as named exports. One file.                                                    |
| `tgcloud/lib/`       | Shared modules. The only folder that may have subfolders.                                       |
| `tgcloud/handlers/`  | One file per Bot API update type (`message.js`, …). Flat.                                       |
| `tgcloud/endpoints/` | Functions the Mini App calls: `POST /api/<name>`. Flat.                                         |
| `tgcloud/tasks/`     | Background jobs (`tasks.enqueue`, a schedule, or `tgcloud run`). Flat.                          |
| `src/`               | The Mini App (Svelte 5 + Vite), built to `dist/`.                                               |
| `src/lib/ui/`        | The UI kit: tokens, base, Telegram layer, primitives, patterns. Copied by hand into other apps. |
| `tgcloud.jsonc`      | Project config; `"static"` names the build folder to host.                                      |
| `tests/`             | Offline `bun test` checks. `helpers/sdk.js` fakes the platform.                                 |
| `docs/`              | Reference that outlives a task. Checked in.                                                     |
| `.local/`            | Your notes, plans and scratch. Git-ignored: never commit it.                                    |
| `.tgcloud/`          | CLI state. **Never read or edit.**                                                              |

Only `.js` files in those `tgcloud/` folders deploy, plus `dist/` as the Mini
App at `https://app<app_id>.tgcloud.ai/`.

## Module rules that bite

- Relative imports end in `.js`; the SDK is imported by name:
  `import { db, api, fetch, kv, tasks } from 'sdk'`, `import { eq } from 'sdk/db'`.
- **No npm packages, no filesystem**, and nothing outside `tgcloud/` is
  reachable at runtime. Validation and helpers are hand-written in `lib/`.
- No timers (`setTimeout`), no Node `Buffer`, no `structuredClone` — use
  `tasks`, `Uint8Array` and a JSON round trip.
- A handler's default export gets the update's payload (`update.message` for
  `handlers/message`); the full `Update` is `ctx.update`.
- `api.<method>()` returns the unwrapped result and throws `BotApiError`
  (`.code`, `.description`, `.parameters`).
- A run is killed at about 1 s of CPU, or at 3 s of wall time (30 s for a
  task). Before writing code that loops, waits or stores, read
  [docs/platform-limits.md](docs/platform-limits.md).

## Endpoints

- `export default async function (input, ctx)`: `input` is the JSON body, the
  return value goes back as JSON. The caller is `ctx.initData.user`, verified
  by the platform (bad init data never reaches the code).
- Refuse with `throw new EndpointError(message, { code })`; any other exception
  reaches the app as a generic error. Shared helpers in `lib/endpoint.js`:
  `caller`, `ownedRoute`, `chatIdOf`, `versionOf`, `limit`, `refusal`.
- **An endpoint never calls Telegram** (`pickButtons` is the one exception):
  it has 3 s and Telegram may hold a call for longer. It checks what the
  database can answer, then `startOp` (`lib/ops.js`) queues the rest and it
  returns `{ op }`. The app asks `getOp` until it is done; `settled()` in
  `src/lib/api.ts` does that. An op may run twice.
- An endpoint that queues an op calls `limit(user.id, name, perMinute)` first.
- An edit to a route sends the `version` it loaded; `store.updateRoute`
  refuses a stale one and the endpoint answers `CONFLICT`.
- A route leaves an endpoint as `{ route }`, shaped by `routeFor`; only
  `getRoutes`, `bootstrap` and a refresh answer with the list.
- The app calls them through `src/lib/api.ts`
  (`Telegram.WebApp.Serverless.call`). Never hand-roll `fetch` + init data.

## Database

- Every call is async: always `await`.
- No foreign keys: `.references()`/`foreignKey()` throw at declaration.
  Keep integrity in code.
- Drop things with `.deprecated('reason')`; deleting a declaration drops
  nothing. Type changes are manual (`db.run`).
- Raw SQL results are not converted (booleans come back as `0`/`1`).

## Shared code with the front end

What both sides use (route config, status labels, the filters) lives in
`tgcloud/lib/shared/`, which `src/` imports as `$shared/<name>.js`, with types
in `src/lib/shared.d.ts`. A shared module imports only its siblings, never
`sdk`; Biome enforces it.

## Tests

- A test of code that imports `sdk` calls `setup()` from `tests/helpers/sdk.js`
  and loads that code with `await import()`. The fake builds its tables from
  `schema.js`. Give each Bot API method an answer with `respond()`; a call to
  any other fails the test.
- The fake cannot prove how the platform behaves: use `tgcloud run` for that.
- A user's regex runs only through `lib/shared/regex.js`, which bounds its
  work.

## Front-end rules

- **`src/lib/ui/` is a separate library that happens to live in this repo.**
  Read [src/lib/ui/README.md](src/lib/ui/README.md) before building a screen
  or touching the folder: it says what belongs in the kit, lists every
  component, and its rules are binding here. Never add anything specific to
  this app to the kit.
- Import the kit through `$ui`. What only this app needs lives in
  `src/lib/components/` and `src/app.css`, under names without the `ui-` or
  `--ui-` prefix.
- A component or helper only one screen uses sits in that screen's folder,
  `src/lib/screens/<screen>/`. `src/lib/components/` is for what several use.
- Back is Telegram's own button, never one on the page. A page's main action
  is `MainButton`, except on home, where "Add a forward" is on the page.
- **Colours come from the theme.** Use the `--ui-*` tokens; never hard-code a
  colour, opacity or size that has one. Don't restyle a kit component from
  outside with `:global(.ui-…)`; give it a prop or variant.
- Biome enforces this (`biome.jsonc`, plugins in `scripts/lint/`). When it
  refuses a `--ui-*` value or a `ui-` selector outside the kit, rename it in
  the app; moving it into the kit to pass is the mistake.
- Google Sans loads from tags in `index.html`; without them the kit falls back
  to the system font.
- **Copy:** sentence case; the bot speaks as "I". An error says what is wrong
  and how to fix it. An action keeps one name through a flow ("Start
  forwarding" everywhere).

## Workflow

```sh
bun install
bun run dev      # Mini App in a browser; endpoint calls fail without a bot
bun run check    # biome + svelte-check + tsc + bun test
bun run deploy   # build, push, then run tasks/setup
bunx tgcloud status    # local vs cloud, incl. schema and webhook drift
bunx tgcloud migrate   # apply schema.js changes (push never touches the DB)
bunx tgcloud webhook sync   # repair the webhook if status flags it
```

- Use `bun` and `bunx`, never `npm` or `npx` (the platform docs write `npx`).
- Run `bun run check` before calling a change done. It is what CI runs.
- **A push to `main` deploys to production** (`.github/workflows/deploy.yml`):
  check, build, `tgcloud push`, `migrate --safe`, setup. Locally the CLI
  deploys to whichever bot `tgcloud login` linked, so link a test bot.
- Commits follow Conventional Commits, as `git log` shows:
  `fix(forwards): queue each chat's forwards so none are lost`.
- **Build before pushing**: `push` uploads `dist/` as it is.
- `tgcloud run` hits the **real** database and Bot API, and a task it enqueues
  is real. It allows 3 s, a task included. Test handlers and endpoints there
  without deploying:

```sh
bunx tgcloud run handlers/message '{ chat: { id: 1, type: "private" }, text: "/help", from: { id: 1 } }'
bunx tgcloud run endpoints/getRoutes '{}' --ctx '{ initData: { user: { id: 1 } } }'
```

- Tasks run at most once, with no retries; delays are in seconds.
- For work that must survive a killed run or be retried, `enqueue` a job
  (`lib/queue.js`) with a handler in `tasks/runJobs.js`. It may run twice.
  A long one works in steps: return `{ next, delay }` to go on from `next`.
- Forwards go through `enqueueInLanes` in the same queue: one lane per
  destination, so each chat gets its posts one at a time, in order. Never send
  one from a handler: Telegram slows a busy chat by holding the call with no
  error, the handler is killed at 3 s, and the post is lost.
- Don't add `X-Frame-Options` or a restrictive `frame-ancestors`: Telegram Web
  opens the Mini App in an iframe.

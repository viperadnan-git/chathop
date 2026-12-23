# Platform limits, measured

What Telegram's serverless platform allows a run, where its
[docs](https://core.telegram.org/bots/serverless) say nothing. Measured on a
deployed bot on 23 Dec 2026 with `@tgcloud/cli` 0.3.
These are observations, not promises: measure again before leaning on a number,
and update this page when one changes.

## Run time

| Run | CPU time | Wall time |
|---|---|---|
| Handler, called by a real webhook update | about 1 s | 3 s |
| Task, started by `tasks.enqueue` | about 1 s | 30 s |
| `tgcloud run` (any module, a task too) | about 1 s | 3 s |
| Endpoint, called from the Mini App | not measured | not measured |

- There are two timers. `tgcloud run` names them when it kills a run:
  `Terminated: CPU timer exceeded` and `Terminated: Wall timer exceeded`.
- CPU time is summed over the whole run, not per stretch between awaits: a
  run of 16 ms bursts with an await after each died at the same total as one
  of 330 ms bursts.
- Time spent waiting (a `fetch`, a `kv` or `db` call) costs wall time only: a
  task doing nothing but 11,327 `kv.get` calls lived the full 30 s.
- So a task's 30 s is waiting room, not computing room. It has the same 1 s
  of CPU as a handler.
- A killed handler was not delivered again: each test message gave one run.
- A killed run skips its `finally`.

### How it was measured

- A run burned fixed units of work (100,000 `Math.sqrt` calls each) and saved
  its count to `kv` after every slice, until the platform killed it. The last
  count saved is how far it got.
- Units were tied to time through `tgcloud run`, which prints the elapsed
  time of a kill: an almost pure CPU run died at 1,012–1,016 ms
  (`CPU timer exceeded`), and such a run does 6,100–6,200 units.
- Deployed runs, which report nothing when killed:

| Run | Units before the kill | Runs |
|---|---|---|
| `tgcloud run` | 6,100, 6,200, 6,100 | 3 |
| Handler (webhook) | 5,800, 5,900, 6,100 | 3 |
| Task (enqueued) | 5,900, 5,900, 5,600 | 3 |

- Wall time, from the clock saved before the kill:

| Run | Waiting on `fetch` (about 1.2 s a call) | Waiting on `kv.get` only |
|---|---|---|
| `tgcloud run` | 2,520 ms, killed at 3,002 | 2,998 ms, killed at 3,001 |
| Handler (webhook) | 2,522 ms | 2,995 ms |
| Task (enqueued) | 28,889 ms | 29,996 ms |

- The CPU figure is a ratio of work done, so it assumes deployed runs and
  `tgcloud run` use like hardware. It is "about 1 s", not a figure to the ms.
- The handler was reached by sending the bot a message, the task by
  `tasks.enqueue`. Both ran deployed code, removed afterwards.

### The clock

- `Date.now()` stands still while code computes and moves on at an await. A
  loop that waits for the clock never ends, and CPU work cannot be timed from
  inside a run: count work instead.
- `performance.now` was not tried. `structuredClone` does not exist.

## Database

- A query can fail with `Sqlite query rows_read limit exceeded`: a recursive
  CTE of 30,000 steps did, 20,000 passed. A plain scan of 39,000 table rows
  passed, so the ceiling for a table scan is above that and unknown.
- A write takes 16–18 ms, a point read 2–4 ms. Two writes sent together take
  19 ms, one after the other 34 ms.
- Raw DDL works through `db.run`, as does `INSERT … ON CONFLICT … DO UPDATE`.

## kv

- `ttl` over 30 days is refused: `LIMIT_EXCEEDED {"limit":"ttl","max":2592000}`
  (this one is documented).
- Expiry runs late: keys with a 180 s `ttl` were still read and listed some
  minutes after. A 5 s `ttl` was gone within 20 s.
- Storage quota not reached at 38,300 small keys plus 36 MB of values.
- `incr`, `get`, `delete` and `set` take 1–2 ms; `getMany` of 100 keys 2 ms.
- `getMany` takes at most 100 keys (`LIMIT_EXCEEDED`), and two of 100 at once
  are refused with `RATE_LIMITED: retry after 1`.

## Mini App

- An endpoint call takes about 223 ms from Telegram Web whatever the endpoint
  does, so the round trip is the cost, not the server's work.

## Sending to a busy chat

- A group takes about 17 to 19 messages a minute from the bot, then answers
  `Too Many Requests: retry after N`, with N up to about 45 s.
- Held: about one send in ten is answered late with no error, 4 s or more,
  the longest 8.5 s.
- Never answered: about 1 send in 60 gets no answer, and its run waits until
  it is killed. The message is not posted; sent again, it goes through.

How these were measured, and what the bot does about them:
[forwarding-under-load.md](forwarding-under-load.md).

## What follows for this project

- Count work, never time it. `lib/forwarding/regex.js` bounds a route's
  patterns by steps for this reason. Not checked: whether a post that spends
  the whole budget (`2 * MAX_COMPLEXITY * MAX_INPUT` steps) fits in 1 s.
- A task is for waiting, not for computing. Heavy work has to be cut into
  steps (`{ next, delay }` in `lib/queue.js`), each under 1 s of CPU.
- Send two database writes together, not in turn.
- A Mini App screen should not wait for a second endpoint call: fold the data
  into the call it already makes, or load it after the screen is up.
- A bench that creates anything must clean up in a run of its own, since a
  killed run skips its `finally`.

## Measuring again

`tgcloud run` shows the two timers by name and takes no deploy:

```sh
bunx tgcloud run tasks/<bench> '{ mode: "cpu" }'   # ✗ Terminated: CPU timer exceeded
```

For a real handler or task the bench has to be deployed to a bot that is not
production, triggered by a message or `tasks.enqueue`, and removed again. Have
it save its progress to `kv` after every slice of work: a killed run reports
nothing.

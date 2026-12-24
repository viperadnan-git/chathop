# Forwarding under load

Measured on 23 Dec 2026 against a test bot: one source into five groups, each
forward with different settings (copy, forward, edited caption, split albums,
protected, silent, a block rule). The limits themselves are in
[platform-limits.md](platform-limits.md); this is how they were found and what
the bot does because of them.

Keep this page current. When a test finds something new, change the finding
it replaces: the page says what is known now, not how it came to be known. A
number that was measured again is replaced, not kept beside the new one.

## Summary

- After the fixes below, no round lost a message.
- Telegram sets the speed: a group takes about 17 to 19 messages a minute from
  the bot, whatever the bot does.
- About 1 send in 60 gets no answer at all and is not posted. It is sent again
  35 s later. This, not a long hold by Telegram, is what a "cut-off" is.
- A resend can duplicate: seen once in about 3,300 sends.

## Rounds

Source for rounds 1 to 4 was a private chat, for the rest a channel.
"Injected" rounds fed updates in with `tgcloud run`; "real" rounds were posts
typed into the source through a Telegram client.

| #   | Load, into five groups unless noted     | Input    | Lost | Duplicated | Order                                         |
| --- | --------------------------------------- | -------- | ---- | ---------- | --------------------------------------------- |
| 1   | 100 texts, two groups                   | injected | 1    | 0          | kept                                          |
| 2   | 100 texts                               | injected | 2    | 0          | kept                                          |
| 3   | 150 texts                               | injected | 0    | 0          | kept                                          |
| 4   | 40 texts                                | real     | 0    | 0          | kept                                          |
| 5   | 8 albums, 2 photos, 1 document, 2 texts | real     | 0    | 0          | texts overtook albums                         |
| 6   | 250 texts, sent as fast as allowed      | injected | 0    | 0          | a few swaps at the start                      |
| 7   | 250 texts, 18 a minute per group        | injected | 0    | 1          | same                                          |
| 8   | 171 texts, two sends at a time          | injected | 0    | 0          | same                                          |
| 9   | 10 albums, 9 texts, 1 photo, 1 document | real     | 0    | 0          | as the source                                 |
| 10  | 10 albums, each followed by 2 texts     | real     | 0    | 0          | as the source                                 |
| 11  | 215 texts, 5 albums, posted in 40 s     | real     | 0    | 0          | as the source, one adjacent swap in one group |
| 12  | 425 texts, with timing probes           | real     | 0    | 0          | not compared                                  |

Rounds 1 and 2 ran the old code, which took a cut-off send as delivered.
Rounds 9 to 12 ran the album change. In round 12 one group was read back only
in part.

## Findings

### 1. A send taken as delivered when its run was cut off lost the message

`sendForward` returned "sent" when the queue said an earlier run of the job had
been killed. The three messages lost in rounds 1 and 2 were all such sends.
Sending again instead lost nothing in any later round.

### 2. What a cut-off is

Timing every send and every worker run in round 12 (2,230 sends) showed two
separate things:

- **Held.** Telegram answers late, with no error. About one send in ten took
  4 s or more; the longest took 8.5 s. All of them completed.
- **Never answered.** 38 sends got no answer, and their run waited until it was
  killed. They were spread evenly over the round and did not follow a refusal
  or a held send. Some were the only call their run made, started about 30 ms
  in, so the run's CPU and its other work are ruled out. None of the 31 in the
  four groups read back in full had been posted. Each was answered in about
  150 ms when sent again.

Whether the request is lost before Telegram or dropped by it cannot be told
from inside the bot. The probes add writes of their own and may have
raised the rate.

Each one keeps its chat's lane waiting 35 s, the lease. In round 12 that was as
much waiting as all the held sends together (1,330 s against 1,245 s).

### 3. A resend can duplicate

In round 7 one message arrived twice, about 35 s apart: a cut-off send that had
been posted after all. One in about 3,300 sends. A duplicate is rare and seen;
a loss is silent, so the resend stays.

### 4. Pacing does not help

Rounds 6, 7 and 8 compared three ways of sending the same load:

| Approach                     | Sends | Time  | Extra attempts |
| ---------------------------- | ----- | ----- | -------------- |
| As fast as allowed           | 1,200 | 848 s | 66             |
| At most 18 a minute per chat | 1,200 | 878 s | 32             |
| Two sends at a time          | 822   | 560 s | 42             |

Throughput was the same in all three (1.4 to 1.5 sends a second over five
groups), and so was the share of held sends. Pacing halved the retries and
gained no time. The queue does not pace itself.

### 5. Texts overtook albums

An album waits about 3 s for its parts, and a text posted just after it went
out first (round 5). Nothing was lost, but the order was wrong.

### 6. Two ways an album could be lost, found by reading the code

Neither was seen live.

- The flush that sends an album was a run-once task. Dropped or late past the
  120 s the parts were kept, and the album was gone with no trace.
- The flush emptied the stored parts before saving the forwards. A kill between
  the two lost the album.

### 7. kv refuses large parallel reads

`getMany` takes at most 100 keys, and two of 100 at once are refused with
`RATE_LIMITED`. The admin stats page read its pages in parallel, so it would
have failed past 100 forwards.

### 8. Creating a forward sometimes runs past 3 s

`addRoute` asks Telegram about both chats first. Twice (once alone, once in 8
timed tries) the run was killed at 3 s. Nothing was created and a second try
worked. Timed with `tgcloud run`, so the rate is rough.

### 9. About the tests themselves

- `tgcloud run` is rate-limited: in round 8 it refused 79 of 250 injections
  with "Too many requests". Use real posts for load.
- A user account posting fast is throttled too: of 300 texts and 6 albums typed
  in 40 s, the channel took 215 and 5, out of order. Compare the groups with
  the source, not with what was typed.
- Telegram Web draws one album as two blocks for a moment and can skip part of
  a long history while scrolling. Count by message id, and read again when a
  count is short.

## What the bot does about it

- `sendForward` sends a cut-off forward again (finding 1).
- An album's flush is a job in the queue, not a run-once task, and saves the
  forwards before it lets go of the parts: a kill sends the album twice at
  worst (finding 6). Parts are kept 300 s.
- The first part of an album puts a hold in each destination's lane, kept until
  the flush has saved the album there, so later posts wait behind it
  (finding 5). Checked in rounds 9 to 11.
- The admin stats page reads one page of 100 at a time (finding 7).
- A killed run does not use up one of a job's four tries. A job is given up on
  after ten killed runs of one try, so one that always kills its run cannot
  hold its lane for a day (finding 2).
- An album whose flush is given up on is counted against each of its routes,
  and the lanes held for it are let go.
- The app asks once more when making a forward fails with no reason, and takes
  "already exists" on that second try as made (finding 8).

## Left open

- An album in flight while the album change deploys is lost: its flush is
  still the old run-once task.

## Not tested

- Albums of video, audio or documents: photos only.
- Albums from a group or a private chat: a channel only.
- More than five destinations, or several sources at once.

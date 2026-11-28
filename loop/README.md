# The docs loop

`scripts/loop.mjs` turns a finished round into a draft of the next docs version: it groups what went
wrong in the graded runs, proposes one checklist item per common failure from a fixed library of
fixes, and shows the agents' own code as evidence. A person reads and edits the draft, then approves
it at a terminal; only then is the new version added and a Flagsmith experiment created (not started).

The drafting is rule-based. It proposes only what the failures call for, skips fixes the docs already
contain, and lists failures it has no fix for as "read these runs by hand".

## Replays on our own history (not approved, not run)

These two drafts were made after the fact, from the rounds' saved runs, to check the loop against what
we had done by hand. Neither was approved or run.

| Draft | From | What the loop proposed | What we wrote by hand at the time |
|---|---|---|---|
| `replay-v2` | the checklist, main experiment (54 runs) | The page still works when Flagsmith is down (47 of 54 runs broke) | v2: timeout, default value, try/catch |
| `replay-v3` | v2 (59 runs) | Check that the identifier really is stable (6 of 59 made a new one per request, reading `req.cookies` with no parser) | v3: request the page twice and confirm the same identifier |

## Drafts from the latest rounds

| Draft | From | What the loop proposed |
|---|---|---|
| `agent_ready_v4` | v3 (52 runs, 48 wired) | No item. Each of the 4 failures was too rare or already covered by the docs, so it proposed nothing. Not approved or run. |
| `official_next` | Flagsmith's own prompt with today's page (43 runs, 0 wired) | Five items: still works when Flagsmith is down (37 runs), server SDK calls only (13), never the IP address (11), never a fixed identifier (6), check the identifier is stable (3). Three match items of the hand-written checklist (Flagsmith down, fixed identifier, stable-identifier check); two are new: never the IP address, and server SDK calls only. Not approved: the hand-written checklist was already being tested on this arm. |
| `official_live_v4` | Flagsmith's own prompt with the checklist (50 runs, 33 wired) | Three items, each already in the checklist in other words. It missed the biggest failure, an events URL passed under a name the SDK ignores (self-hosted only). A person dropped the three, added that item by hand as item 7, tightened items 2 to 4, and approved it on 27 Nov: Flagsmith experiment 11. On 28 Nov it wired 40 of 51 against 34 of 51, with no-exposure failures down from 6 to 1; chance to be best 88.6%, under the registered 95%, so not shipped. |
| `official_live_v5` | v4 on Flagsmith's own prompt (51 runs, 40 wired) | Two items: still works when Flagsmith is down (5 runs) and check the identifier is stable (4). Both are already in v4, as items 6 and 1: those agents were given the advice and didn't follow it. Of the other failures, 6 have no fix in the library (4 crashed, 2 other) and 3 were too rare to propose. Drafted 28 Nov, not approved, not run: a v5 would need about 200 runs a version to show a gain this size, more than the time and budget left. |

## A small model as the drafter

`draft --agent gpt-6-luna --times 3` also gives a small model the round's runs, their diffs, the grader's results and
the SDK source, in the sandbox, and asks for up to three items with evidence. Replayed on the 50 runs v4 was drafted
from, registered first in `AGENT_REPLAY.md`:

| Draft | Runs | Found the events-URL fix | What it proposed |
|---|---|---|---|
| `replay_agent_v4` | 3 | 0 of 3 | One item, in one run: render `flag.variant`, not `flag.value`. Wrong: the SDK says the opposite. The other two runs proposed nothing. |

So a person still reads every proposal, rule-based or not, before anything reaches Flagsmith.

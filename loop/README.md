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

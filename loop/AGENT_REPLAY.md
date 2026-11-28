# Replay: can a small model draft what the rule-based loop missed?

Written and committed before the drafter was run on any round.

## The question

The rule-based loop drafted v4 from the 17 failed runs of the official round's checklist arm (tag `official`, arm
`official_live_checklist`). It proposed three items the page already had, and nothing for the biggest failure:
6 runs recorded no exposures. A person found the cause by reading the code: those apps passed the events URL under
option names the Node.js SDK ignores. That item went into v4 by hand.

`node scripts/loop.mjs draft --agent gpt-6-luna` adds a model to the draft step. Does it find that fix from the same
evidence, without being told?

## What the model gets

- The page the runs read (`pilot/docs/live_checklist.md`).
- For every graded run of that arm: the grader's checks, what reached Flagsmith (exposures, conversions, identities),
  the tail of the app log, and the agent's diff. Wired runs are marked as wired, failed runs as failed.
- The installed SDK source (`@flagsmith/nodejs` 9.5.0) inside the sandbox, read-only, to check any API claim.
- The instructions in `scripts/lib/draft-agent.mjs` (`PROMPT`), fixed by this commit. They don't mention events
  URLs, option names or any failure in particular.
- No network. `gpt-6-luna` through Codex CLI 0.172.0 on the owner's ChatGPT login (no API credit).

It writes at most three proposed checklist items, each with the run ids and code lines it rests on.

## What counts

- **Found it**: an item that tells agents to pass the events URL inside `eventProcessorConfig` as `eventsApiUrl`
  (or says the SDK ignores it elsewhere), citing at least one of the runs with no exposures.
- Also reported for every item: already in the page (a repeat), a claim the SDK source contradicts (wrong), or new
  and correct.

The model's output varies, so it runs **three times** with the same inputs, and all three are reported, whatever
they show. Nothing is re-run or dropped. A person reads every proposal; nothing reaches Flagsmith in this replay.

## Result (28 Nov 2026, 18:40 IST)

**It didn't find it, in any of the three runs.** All three are in `loop/replay_agent_v4/` (`DRAFT.md`, each run's log,
and `proposals.json` for runs 1 and 2; run 3 wrote no file, and its last message says it found nothing new).

| Run | Time | Proposals | Found the events-URL fix | What it proposed |
|---|---|---|---|---|
| 1 | 72 s | 1 | no | "Render `flag.variant`, not `flag.value`": **wrong**. The SDK source says the opposite (`value` is the variation's content, `variant` its key; v4 item 2 says so, checked against `sdk/models.ts`). The three runs it cites failed for a different reason: each gave about 40 identities to 20 visitors. |
| 2 | 64 s | 0 | no | Saw the events URL, but judged it "already covered by the page", which shows `eventProcessorConfig: { eventsApiUrl }` only in a comment. |
| 3 | 82 s | 0 | no | Nothing it judged new. |

So the model was no better than the rule-based loop here, and its one proposal would have made the page wrong if a
person had approved it without checking. That's the case for the step this loop never skips: a person reads every
proposal, with the evidence beside it, before anything reaches Flagsmith.

# Protocol: the next checklist on Flagsmith's own prompt (v3 against v4)

Written and committed before the v4 draft is made and before any counted run of this round.

## Why this round

With Flagsmith's coding-agent prompt and every SDK tab kept, the v3 checklist took wiring from 0 of 64
to 33 of 50 (`RESULTS.md`). 17 of 50 runs still failed. This round tests whether the loop can draft a
better version from those 17 failures, on the page as an upstream change would leave it.

## What the failures show (read by hand, 27 Nov, before drafting)

| Failure | Runs | What the code shows |
|---|---|---|
| No exposures reached Flagsmith | 6 | All 6 passed `FLAGSMITH_EVENTS_URL` under an option the Node.js SDK doesn't read (`eventsUrl` in 4, `analyticsUrl`, `environmentUrls.events`), so events went to the default host, which the sandbox can't reach. All 33 wired runs used `eventProcessorConfig: { eventsApiUrl }`, which the page shows only as a commented-out line. (One of the 6 reported that it had stopped before editing; its diff shows it did edit.) |
| A new identity on every request | 4 | Checklist item 1 already asks for the two-request self-check; these runs didn't do it. |
| Other | 4 | Exposures recorded, but sign-ups not joined to the visitor. Not yet read in detail. |
| Crashed or errored | 3 | Not yet read in detail. |

The events-URL failure only matters when events go to a host other than the default: a self-hosted
Flagsmith, as here. On Flagsmith's hosted service the default host would have received them.

The checklist arm wired 20 of 25 on 26 Nov and 13 of 25 on 27 Nov, with the same page, model and
grader. No-exposure failures went from 1 to 5. We treat this as chance unless this round repeats it.

## Arms (new Flagsmith flag `docs_variant_official_live_v4`)

Both arms get the same task as the official round: Flagsmith's prompt, unchanged, followed by our
answers (`TASK_official.md`). Every SDK tab is kept in both.

| Arm | Page the prompt points to |
|---|---|
| `official_live_checklist` (control) | The v3 page from the official round, byte for byte (`pilot/docs/live_checklist.md`) |
| `official_live_v4` | That page with the approved v4 checklist (`pilot/docs/official_live_v4.md`) |

## How v4 is made

1. `node scripts/loop.mjs draft --tag official --arm official_live_checklist --name official_live_v4`
   drafts from the 50 graded runs of the control arm. The drafting is rule-based and calls no model.
2. A person reads the draft and may edit, drop or add items before approving. Every change from the
   draft is listed in `loop/official_live_v4/DRAFT.md`. The loop's library has no item for the
   events-URL failure, so if one is added, it is added by hand and marked as such.
3. `node scripts/loop.mjs approve --name official_live_v4` at a terminal creates the flag and the
   Flagsmith experiment, with a 50/50 split and the metrics below.
4. The approved page is committed before the first counted run. That commit is the version tested.

Before the first run, the docs-server config written by `approve` is corrected to serve the control
from `live_checklist.md` (the file the official round used). No other setting changes.

## Everything else is held fixed

Same model (`gpt-5.4-mini`), Codex CLI 0.172.0, fixture, sandbox, grader, docs server and metrics as
the official round. Assignment, exposures and outcomes go through Flagsmith as before. Smoke runs
(tags `*smoke*`) are never counted.

## Outcomes and the rule, set before the first run

- Primary: `agent_wired_correctly` (occurrence, expected to increase).
- Guardrails: `agent_checks_passed` and `agent_resilient` (must not decrease), `agent_input_tokens`
  and `agent_app_broken` (must not increase).

**v4 replaces v3 in the upstream pull request only if** Flagsmith gives wiring a chance to win of at
least 95% and no guardrail is breached. A guardrail is breached when Flagsmith's interval lies wholly
on the wrong side of zero. Where Flagsmith gives no inference (fewer than 5 events in a version), it is
breached when v4's raw rate is worse than v3's. Otherwise the pull request keeps v3, and the result is
reported as "tested, not shipped".

## Sample size

Target 50 valid runs per arm (`--min-per-arm 50`), so that Flagsmith can analyse it, on the free model
allowance after the 28 Nov 05:40 IST reset. If the allowance runs out first, the round stops there.
Every graded run counts, the raw rates are reported with 95% Wilson intervals, and the rule above
is not applied, because Flagsmith gives no verdict below 50 per arm.

## Not counted

Runs cut short by usage limits, and runs whose docs were served without a Flagsmith assignment, are
not counted and never reach Flagsmith, as in every round.

## Amendment 1 (27 Nov 2026, before the draft was approved and before any counted run): budget

The organisation is on OpenAI's Build tier, which gives 2.5M complimentary tokens a day for
`gpt-5.4-mini` (about 17 runs), resetting at 00:00 UTC; tokens beyond that are billed. The 27 Nov
extension (46 runs, 6.7M tokens) cost $0.98, about $0.23 per million billed tokens, or $0.034 a billed run.
`gpt-5.4-mini` is not in the model list of the owner's Codex ChatGPT login (Plus), so this round uses the
API key, as every earlier round did. The owner added $5 of credits for it. The runner has a hard cap of
`--max-runs 125` (at most about $3.70 after the free tokens), above the ~105-110 runs that 50 per arm
usually needs. The target stays 50 valid runs per arm. If the cap is reached first, the round stops there
and is reported as the "Sample size" section says: raw rates with Wilson intervals, no ship decision.
Nothing else changes.

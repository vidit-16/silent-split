# Results: does it carry over? A Python app, and two more small models

Protocol: `PROTOCOL_reach.md` (Rounds A2, B2 and C, and Amendment 1), committed before the counted runs of each round.
All three rounds use Flagsmith's own coding-agent prompt, unchanged, with today's page or today's page plus the
checklist. Numbers from `site/data/numbers.json` (generated from the run files and Flagsmith's API).

## In one table

| Round | Model, app | Today's page wired | With the checklist | Reading under the protocol |
|---|---|---|---|---|
| B2, exp. 17 | `gpt-5.4-mini`, Python (Flask) | 3 of 48 (6%) | 39 of 62 (63%) | **No verdict**: the 115-run cap was reached with today's page at 48, and a capped round is reported with raw rates only |
| A2, exp. 16 | `gpt-6-luna`, Node.js | 45 of 51 (88%) | 59 of 71 (83%) | **Does not carry over** on wiring (chance to be best 20%) |
| C, exp. 18 | `gpt-reserve`, Node.js | 33 of 50 (66%) | 41 of 55 (75%) | **Does not carry over**: unclear on wiring (chance to be best 81.2%, under 95%), and the broken-apps guardrail counts against it |

Still works with Flagsmith down: 3 → 51 of 62 (Python), 7 → 65 of 71 (luna, 99.1% chance to be best),
13 → 46 of 55 (reserve, 99.7%).

**What it says.** With today's page, `gpt-5.4-mini` almost never wires the experiment, in Node.js (0 of 64, the
headline round) or Python (3 of 48), and the checklist fixes most of it. The two newer small models already wire from
today's page; for them the checklist didn't change wiring significantly. On every model, apps built from today's page
mostly break when Flagsmith is unreachable, and the checklist fixes that: Flagsmith gave it more than a 99% chance to
be best on both models where it could judge.

## Round B2: Python (Flask), `gpt-5.4-mini`, Flagsmith experiment 17

| Metric | Today's page | With the Python checklist |
|---|---|---|
| Wired correctly | 3 of 48 | 39 of 62 |
| Checks passed (mean of 6) | 1.27 | 4.39 |
| Still works with Flagsmith down | 3 of 48 | 51 of 62 |
| App broken (crashed or returned errors) | 35 of 48 | 15 of 62 |
| Input tokens (mean) | 136,960 | 139,566 |

Flagsmith returned no inference on any metric: it needs 50 per version, and the cap (115 runs, set for the $5 of API
credit left) was reached with today's page at 48: Flagsmith's 50/50 assignment gave 62 and 48, and 5 attempts
counted toward the cap without running, because the docs server answered without a Flagsmith assignment (they never
reached Flagsmith). With 3 successes, today's page
would also have been under the 5 Flagsmith needs for a verdict on wiring. By the protocol, then: raw rates and Wilson
intervals, 2–17% against 50–74%. Fisher's exact test gives p = 2.6×10⁻¹⁰, shown as a description, not a verdict.
The round was not topped up: adding runs after seeing results is optional stopping, and the credit wasn't there.

Why so many apps broke on today's page: 22 called methods the Python server SDK doesn't have (browser-SDK style,
for example `flagsmith.track`), so requests returned errors; 7 passed the events URL as a plain `dict` and crashed at
startup; 6 other errors. With the checklist, 10 of the 15 broken apps had deleted the app's own `signups = 0` line while
rewriting it.

## Round A2: `gpt-6-luna`, Node.js, Flagsmith experiment 16

| Metric | Today's page | With the checklist | Flagsmith (checklist vs today's page) |
|---|---|---|---|
| Wired correctly | 45 of 51 | 59 of 71 | −5.8% (−19.6% to +8.0%), chance to be best 20% |
| Checks passed (mean) | 5.53 | 5.38 | −2.7%, 27% |
| Still works with Flagsmith down | 7 of 51 | 65 of 71 | +567% (+101% to +1033%), 99.1% |
| App broken | 0 of 51 | 4 of 71 | no inference (too few); the raw rate is worse, so under the rule it counts against the checklist (Fisher p = 0.14) |
| Input tokens (mean) | 257,996 | 250,717 | −2.8%, not clear |

13 runs (6 and 7) stopped before editing anything, in the same way on both pages. Among runs that edited the app:
45 of 45 and 59 of 64 wired. The 4 broken apps with the checklist are listed in the run explorer.

## Round C: `gpt-reserve`, Node.js, Flagsmith experiment 18

| Metric | Today's page | With the checklist | Flagsmith |
|---|---|---|---|
| Wired correctly | 33 of 50 | 41 of 55 | +12.9% (−15.8% to +41.7%), 81.2% |
| Checks passed (mean) | 4.64 | 4.78 | +3.1%, 64% |
| Still works with Flagsmith down | 13 of 50 | 46 of 55 | +221.7% (+65.1% to +378.3%), 99.7% |
| App broken | 4 of 50 | 6 of 55 | no inference; the raw rate is worse, so it counts against the checklist |
| Input tokens (mean) | 192,824 | 210,731 | +9.3% (−5.1% to +23.7%), not clear |

Found after the round, not tested by it: 21 runs (13 and 8) stopped before editing, at a verification step that
failed in our sandbox (`curl` isn't installed, one package hides its `package.json`, or Flagsmith wasn't reachable from
the agent's shell); Flagsmith's prompt says to stop on any error. Among runs that edited the app: 33 of 37 and 41 of
47 wired. So most of this model's failures came from our sandbox, not the docs.

## The stopped first attempts (Flagsmith experiments 13 and 14)

Both were stopped early and amended before the re-runs (Amendment 1). They are published in the run explorer and
never used in a reading.

- `gpt-6-luna` (12 runs): stopped before editing in 12 of 12, on both pages, because the task's variables weren't set
  in its own shell. Fixed in A2 by setting sandbox stand-ins in the agent's shell for both pages.
- Python (12 runs): the checklist's own wording crashed 7 of 7 apps (`DefaultFlag` imported from the wrong module,
  and a `dict` passed as the events config); today's page 0 of 5. Fixed in B2 by naming those two imports exactly.
  So the Python checklist's wording changed once between attempts.

## Quick checks (4 runs each, today's page only, not counted, never sent to Flagsmith)

Run to choose a model for Round C: `gpt-5.6-luna` 4 of 4 wired, `gpt-reserve` 2 of 4, and after the round
`gpt-5.6-terra` 3 of 4. No free model on the ChatGPT login failed often enough to test the checklist's effect on
wiring again.

## Limits

- One model (`gpt-5.4-mini`) failed on wiring; three didn't. The checklist's wiring effect is shown for that model, in
  two languages. The resilience effect is shown on three models.
- The Python round has no Flagsmith verdict.
- A frontier model's 19 of 20 comes from an earlier, shorter task, not from Flagsmith's prompt.
- One agent harness (Codex CLI), one small app per language, scripted visitors, self-hosted Flagsmith.

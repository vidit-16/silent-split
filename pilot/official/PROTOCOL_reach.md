# Protocol: does it carry over? A second small model, and a Python app

Written and committed before any counted run of these two rounds.

## Why

The headline round (`PROTOCOL.md`, `RESULTS.md`) used one small model, `gpt-5.4-mini`, on one Node.js app:
with Flagsmith's own coding-agent prompt, today's page wired 0 of 64 and the page with the checklist 33 of 50.
Judges asked the obvious next questions: is that one model's quirk, and is it a Node.js thing? These two rounds
repeat the headline round with one thing changed each time.

## Round A: a second small model (`docs_variant_luna`, tag `luna`)

Exactly the headline round, with the model changed from `gpt-5.4-mini` to `gpt-6-luna`, a small model from a
newer generation ("fast and affordable model for easier tasks"), run through Codex CLI 0.172.0 with the owner's
ChatGPT login instead of the API key. Same prompt and answers (`TASK_official.md`), same two pages, byte for byte:

| Arm | Page the prompt points to |
|---|---|
| `official_control` | Today's page (`pilot/docs/control.md`) |
| `official_live_checklist` | Today's page with the v3 checklist, every SDK tab kept (`pilot/docs/live_checklist.md`) |

## Round B: a Python app (`docs_variant_py`, tag `py`)

The headline round with the app changed from Node.js (Express) to Python (Flask). The model stays
`gpt-5.4-mini` (API key).

- The app: `pilot/fixture-py/app.py`, a line-for-line Flask copy of the Launchpad app (`/`, `POST /signup`,
  `/health`), with Flagsmith's Python SDK (`flagsmith` 6.7.0) and Flask 3.1.0 preinstalled in the sandbox
  (`pilot/Dockerfile.py`). The agent has no internet.
- The task: Flagsmith's prompt, unchanged, with the same answers adjusted only where they name the app
  (`app.py`, the Python SDK, `python app.py`): `TASK_official_py.md`.
- The pages:

| Arm | Page the prompt points to |
|---|---|
| `official_control` | Today's page (`pilot/docs/control.md`), the same file as in the headline round |
| `official_live_checklist_py` | Today's page with the same six checklist items, each written with the Python SDK's calls instead of the Node.js SDK's (`pilot/docs/live_checklist_py.md`); every SDK tab kept |

The Python checklist translates each item one for one; it adds and removes nothing. The function names were
checked against the installed SDK: `get_experiment_flag`, `track_event`, `enable_events`, `close`,
`request_timeout_seconds`, `default_flag_handler`, `DefaultFlag(enabled, value)`.

- The grader is unchanged: 20 scripted visitors through a recording proxy, the same six checks and the same
  held-out "Flagsmith is down" check. The only change is how it starts the app: `python app.py` in the Python image
  when the workspace has `app.py` and no `package.json`. The Python SDK posts events to the same `v1/events`
  path, so the proxy records them the same way.

## Held fixed in both

Codex CLI version, sandbox rules, grader, metrics, docs server, and the way assignment, exposures and outcomes go
through Flagsmith. Smoke runs (tags `*smoke*`) are never counted. Runs cut short by usage limits, and runs whose docs
were served without a Flagsmith assignment, are not counted and never reach Flagsmith.

## Outcomes and the reading, set before the first run

Each round is its own Flagsmith experiment with a 50/50 split and the headline round's metrics:

- Primary: `agent_wired_correctly` (should increase).
- Secondary: `agent_checks_passed` (should increase).
- Guardrails: `agent_resilient` (must not decrease), `agent_input_tokens` and `agent_app_broken` (must not increase).

**The checklist carries over** to that model or language if Flagsmith gives wiring a chance to be best of at least
95% and no guardrail is breached (Flagsmith's interval wholly on the wrong side of zero; where Flagsmith gives no
inference, the checklist's raw rate is worse). If today's page has fewer than 5 successes, Flagsmith gives no verdict
on wiring, as in the headline round: then the reading uses the raw rates with 95% Wilson intervals and a two-sided
Fisher's exact test at 5%, and Flagsmith's verdict on checks passed, and says so. Otherwise the result is reported as
"does not carry over" or "unclear", whichever the numbers show. Either way it is reported.

## Sample size and budget

Target 50 valid runs per arm (`--min-per-arm 50`), so Flagsmith can analyse each round.

- Round A runs on the owner's ChatGPT subscription; no API credit. Cap `--max-runs 130`.
- Round B uses API credit (about $0.03 a run; $5.23 on the account). Cap `--max-runs 115`.

If a cap, the subscription's usage limit or the credit runs out first, the round stops there and is reported with
raw rates and Wilson intervals, without the rule above, because Flagsmith gives no verdict below 50 per arm.

## Amendment 1 (28 Nov 2026, 13:30 IST, after the first runs and before any run of the rounds below)

(Correction, added later: the time above is wrong. The commit is 12:53 IST; the re-runs below started at 12:55.)

Both rounds were stopped early, because neither was measuring the docs. The runs they produced are kept and
reported as they stand (Flagsmith experiments 13 and 14, tags `luna` and `py`); none is reused below.

- **Round A (gpt-6-luna) stopped before editing in 12 of 12 graded runs, on both pages.** Each run checked
  that `FLAGSMITH_API_URL`, `FLAGSMITH_EVENTS_URL` and `FLAGSMITH_ENVIRONMENT_KEY` were set in its own shell,
  found them unset (they exist only when the grader runs the app), and stopped, as Flagsmith's prompt says to
  on any error. `gpt-5.4-mini` carried on in the same situation. So the round measured the model's obedience,
  not the docs.
- **Round B's Python checklist crashed every app at startup: 7 of 7, against 0 of 5 on today's page.** Two
  imports in the checklist's own wording led agents astray: 4 runs imported `DefaultFlag` from `flagsmith`
  (it lives in `flagsmith.models`; in the Node.js SDK the top-level import is right), and 3 passed a plain dict
  as `event_processor_config`. On today's page, 0 of 5 wired.

The re-run, set before any of its runs:

- **Round A2** (`docs_variant_luna2`, tag `luna2`): Round A again, with the three variables set in the agent's
  shell for both arms (`--agent-env`): sandbox stand-ins, since the agent has no network; the grader sets the
  real ones when it runs the app, as always. Everything else as Round A.
- **Round B2** (`docs_variant_py2`, tag `py2`): Round B again, with the checklist's items 4 and 6 naming the
  exact imports (`pilot/docs/live_checklist_py2.md`): `from flagsmith import EventProcessorConfig, Flagsmith`
  (and "a plain dict crashes the app"), and `from flagsmith.models import DefaultFlag` (and "not exported from
  `flagsmith` itself"). Nothing else in the page changes. Today's page stays the control.

Smoke runs before this amendment (tags `luna2-smoke`, `py2-smoke`) checked only that the fixes run and are not
counted. Outcomes, the reading, sample size (50 per arm) and caps are as above; Round B2 is capped at
`--max-runs 115` on the remaining credit.

## Round C: a third small model, `gpt-reserve` (28 Nov 2026, set before any counted run)

Rounds A2 and B2 are finished (Flagsmith experiments 16 and 17); their results are not changed by this round.
Round A2 showed that `gpt-6-luna` already wires from today's page (45 of 51), so it could not test whether the
checklist fixes a model that fails. Two free models on the owner's ChatGPT login were then checked with 4 uncounted
runs each on today's page only (tags `luna56-smoke`, `reserve-smoke`): `gpt-5.6-luna` wired 4 of 4, `gpt-reserve`
("fast and affordable agentic coding model") wired 2 of 4. This round uses `gpt-reserve`.

- **Round C** (`docs_variant_reserve`, tag `reserve`): exactly Round A2 (Flagsmith's prompt and answers,
  `TASK_official.md`; the Node.js app; the same two pages, `control.md` and `live_checklist.md`; the three variables
  set in the agent's shell, `--agent-env`), with the model changed to `gpt-reserve` through the ChatGPT login.
- Outcomes, metrics, the reading (chance to be best ≥95% on wiring and no guardrail breached; the fallback when
  today's page has fewer than 5 successes) and the 50-per-arm target are as above. Cap: 130 valid runs. No API
  credit is used.
- **Usage limits (changed at 17:15 IST, before any counted result was looked at):** if the subscription's usage
  limit interrupts the round, it waits for the limit to reset and carries on until 50 per arm, re-launched with the
  same tag if needed (the runner counts runs already recorded). Runs cut short by the limit are not counted and never
  reach Flagsmith, as in every round. Only if 50 per arm isn't reached by 29 Nov 14:00 IST is it reported as it
  stands, with raw rates and Wilson intervals only.
- The smoke runs are never counted.

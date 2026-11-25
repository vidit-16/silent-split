# Protocol: Flagsmith's own coding-agent prompt, with and without the checklist

Written and committed before any counted run of this round.

## Why this round

The hackathon page and its FAQ tell participants to paste Flagsmith's setup prompt into a coding agent
("Set Up an Experiment with a Coding Agent"). Every earlier round gave agents our own short task. This
round asks whether Flagsmith's recommended path has the same problems, and whether the checklist fixes
them when it is added to today's page without removing any SDK tab, which is how an upstream change
would leave the page.

## Arms (Flagsmith flag `docs_variant_prompt`, experiment 7)

Both arms get the same task: Flagsmith's prompt followed by our answers (`TASK_official.md`).

| Arm | Page the prompt points to |
|---|---|
| `official_control` | Today's Run an Experiment page, every SDK tab (`pilot/docs/control.md`) |
| `official_live_checklist` | The same page with the shipped checklist inserted before "Instrument your application", every SDK tab kept (`pilot/docs/live_checklist.md`, built by `scripts/build-live-checklist.mjs`) |

The checklist is whichever version the v3 round ships under its pre-committed rule: v3 if wiring is not
decreased and resilience increased, otherwise v1. `live_checklist.md` is rebuilt from that version before
the first counted run, and the commit that starts the round records which one.

## The prompt and what we changed

`prompt.txt` is the prompt exactly as published, from `docs/docs/experimentation/set-up-with-a-coding-agent.mdx`
in Flagsmith/flagsmith at commit `eeac04bd70b936314b6384cc91da442ce450140c` (6 Nov 2026). The prompt text
is unchanged. `answers.md` is appended after it, because the run is unattended. It:

- answers the three questions in step 1 (what to test, what counts as success, which Flagsmith);
- says steps 3 to 6 are already done (the flag, metric and experiment exist and the experiment is
  running) and that there is no CLI or admin key, so those steps and starting the experiment are skipped;
- confirms the step 7 plan in advance;
- skips step 8 (no admin access to read results);
- says there is no internet and that the step 2 page is saved at `docs/flagsmith-experimentation.md`.

So this round tests the part of the prompt that writes code (steps 2 and 7), with everything else
answered or already done. It does not test the CLI steps.

## Everything else is held fixed

Same model (`gpt-5.4-mini`), Codex CLI 0.172.0, fixture, sandbox, grader and metrics as the main
experiment. Assignment, exposures and outcomes go through Flagsmith exactly as in experiments 4 to 6.

## Outcomes

- Primary: `agent_wired_correctly` (occurrence, expected to increase).
- Secondary: `agent_checks_passed` (mean, increase).
- Guardrails: `agent_resilient` (should not decrease), `agent_input_tokens` (should not increase),
  `agent_app_broken` (should not increase).

## Sample size and analysis

Target 25 valid runs per arm, limited by the free daily model allowance before the deadline. That is
below the 50 identities per arm Flagsmith needs to compute a verdict, so the analysis is the raw rates
with 95% Wilson intervals, and Flagsmith's own results are reported as whatever state it shows. If more
budget appears, the runner continues with `--min-per-arm 50` and Flagsmith's verdict is reported as well.
The 1/50 wired rate of the main experiment's control (our task, today's page) is shown as a reference,
not as an arm of this experiment.

## What each outcome would mean

- `official_control` wires well: Flagsmith's prompt already prevents most of the failures. We report
  that prominently, and the checklist is a smaller addition to the page.
- `official_control` wires poorly and `official_live_checklist` well: the recommended path has the same
  silent failures, and adding the checklist to the page fixes them with every tab kept.
- Both wire poorly: the checklist needs the Node-only page to work, which the upstream change cannot do.
- Any guardrail breached by `official_live_checklist`: not recommended upstream as-is.

## Amendment 1 (26 Nov 2026, before any counted run): docs delivered by the docs server

Each run's docs are fetched from the docs server (`docs-server/server.mjs` with
`docs-server/experiments/prompt.json`) instead of being mounted by the runner. The server asks Flagsmith
for the run's identity and serves the file mapped to the flag value, so the flag decides the version at
the moment of delivery, as on a real docs site. The page the agent receives is byte-for-byte the same
file as before; the served copy is saved with each run as `served-docs.md`. Exposures are still
recorded by the runner only after a valid run, never by the server (`RECORD_EXPOSURE` off). A run whose
docs were served without a Flagsmith assignment (Flagsmith unreachable) is not run and not counted.

## Not counted

Smoke runs (tags `officialsmoke*`) check the plumbing on a different model and are never sent to
Flagsmith or reported.

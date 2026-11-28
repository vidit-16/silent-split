# Silent Split

![Silent Split: with Flagsmith's own prompt, 0 of 64 agents wired the test from today's page, 33 of 50 with the checklist](site/assets/preview.png)

**We A/B tested the docs that teach A/B testing, using the product they document.**

Coding agents given Flagsmith's experiment docs wire A/B tests that look fine and measure nothing.
A six-item checklist added to the page takes small models most of the way. Flagsmith Experimentation
decides which docs each agent reads, gives the verdict, and the winner ships by changing a flag.

Built for Toggle Wars (Flagsmith × WeMakeDevs, November 2026): Track 01, Test Something Real, and
Track 02, through the loop that drafts each next version for a person to approve.

## How Flagsmith is used

Every round is a Flagsmith experiment. A multivariate flag decides which version of the docs each agent
run reads, each run is a Flagsmith identity, what the agent's app did is sent back as events, and
Flagsmith's analysis decides what ships. Shipping is completing the experiment, which rolls the winner
out through the flag.

| Flagsmith feature | What it does here |
|---|---|
| Multivariate flag per round (`docs_variant`, `_v2`, `_v3`, `_prompt`, `_official_live_v4`) | Picks which docs version each agent run reads |
| Identities | Every agent run is an identity, so the split is Flagsmith's |
| Docs server (`docs-server/`) | Asks Flagsmith for the run's identity and serves the matching page, as a docs site would |
| Experiments with a hypothesis, primary metric and guardrails | One per round, set before its first run |
| Events (exposures and outcomes) | Recorded per run after grading: wired correctly, checks passed (a mean), input tokens (lower is better), app broken, still renders when Flagsmith is down |
| Bayesian results | The verdict for each round, including when it withholds one (fewer than 5 successes) |
| Completing an experiment | Rolls the winning version out to everyone through the flag |
| Two referee experiments | Flagsmith judging an agent's broken app and a fixed one through 200 visitors each (`pilot/referee/`) |

## Setup: test your own version of the page

The grader is specific to this task (wiring a Flagsmith experiment into the fixture app), so this tests
versions of Flagsmith's experiment docs, not any docs.

You need Docker, Node.js 22+, and an OpenAI API key or a Codex ChatGPT login.

```sh
npm install
npm run flagsmith:up                      # self-hosted Flagsmith on http://localhost:8000
# create an organisation, a project and an admin API key in the dashboard; fill .env from .env.example
# connect the Flagsmith database as each environment's warehouse (SETUP.md explains the one setting that matters)
node scripts/setup-fixture.mjs            # the environment the agents' apps talk to; prints FIXTURE_SERVER_KEY
node scripts/setup-outer.mjs              # the outcome metrics and the rounds' flags and experiments
docker build -t toggle-agent pilot        # the sandbox each agent runs in
```

Then one turn of the loop:

```sh
# draft the next version from what failed (or write your own loop/my_version/docs.md)
node scripts/loop.mjs draft --tag official --arm official_control --name my_version
# a person approves it at a terminal: this creates the Flagsmith experiment
node scripts/loop.mjs approve --name my_version
# start the experiment in Flagsmith, then serve the docs and run the agents
node docs-server/server.mjs docs-server/experiments/my_version.json
node pilot/run.mjs --flag docs_variant_my_version --docs-server http://localhost:4100 \
  --min-per-arm 50 --expected-arms official_control,my_version --tag my_version
```

Flagsmith's experiment page shows the verdict once each version has 50 runs.

## What we found

A small coding model (`gpt-5.4-mini` through Codex CLI) was asked to add a Flagsmith experiment to a
small Express app. Each app was then run with 20 scripted visitors, and what reached Flagsmith decided
the outcome.

- **Flagsmith's own coding-agent prompt** with today's Run an Experiment page: 0 of 64 wired. With the
  checklist added and every SDK tab kept: 33 of 50. Flagsmith: checks passed +180.4% (+135.9% to
  +225.0%); no verdict on wiring, because today's page never succeeded. Pre-registered in
  `pilot/official/PROTOCOL.md` before the first run.

The first experiment, with a shorter task of our own, 50 runs on today's page:

- **Today's page: 1 of 50 wired correctly.** 29 apps looked fine and measured nothing: 17 gave every
  visitor one identity (a made-up name like the docs' `user_42`, or the IP address), 11 recorded no
  exposures, 1 made a new identity per request. 20 crashed or returned errors, 17 of them from copying
  the browser SDK into a Node server.
- **Node.js tab only: 2 of 70. Node.js only, plus the checklist's first five items: 54 of 54.**
  Flagsmith: checks passed +298.8% (+230.1% to +367.4%), input tokens −25.0%.
- **The fix broke something else.** Our guardrail, "still renders when Flagsmith is down", fell from 20
  of 50 to 7 of 54, and Flagsmith flagged it (−67.6%). Version two fixed the outage case but hurt wiring.
  Version three kept wiring (48 of 52) and every app survived the outage (52 of 52, +438.5%), so it
  shipped under a rule set before the round: the experiment was completed in Flagsmith and the third
  version rolled out to every reader.
- **A fourth version** (adds the events URL for self-hosted Flagsmith), Flagsmith experiment 11, against
  the checklist on the full page with Flagsmith's prompt, 28 Nov: 40 of 51 wired against 34 of 51. Flagsmith
  gives it an 88.6% chance to win, under the 95% the rule in `pilot/official/PROTOCOL_v4.md` set before the
  run, so it was tested, not shipped, and the experiment was completed with v3 kept
  (`pilot/official/RESULTS_v4.md`). Its new item fixed the failure it targeted (events never reaching
  Flagsmith, 6 runs to 1), while identity mistakes rose from 1 to 6. At 51 runs a version only a gain of
  about 25 points would clear 95% reliably; a proper test of v4 needs about 200 runs a version.
- **A frontier model** (`gpt-6.2-sol`) wired 19 of 20 from today's page on its own, using about twice the
  input tokens. This is mostly a small-model problem.

Every number on the site is generated from the run files and Flagsmith's API (`scripts/numbers.mjs`);
the figures above are as of 28 Nov 2026. 731 graded runs in all, each one browsable in the run explorer.

## The loop

`scripts/loop.mjs` turns a finished round into a draft of the next docs version: it groups the failed
runs, proposes one checklist item per common failure with the agents' own code as evidence, and waits
for a person to approve it at a terminal. Approving creates the Flagsmith experiment. See `loop/README.md`
for what it proposed on our own history and on the latest rounds. Its draft from v4's failures
(`loop/official_live_v5/`) only repeats items v4 already has, so it was not approved or run.

## What's in the repo

| Path | What it is |
|---|---|
| `pilot/run.mjs` | The runner: asks Flagsmith (or the docs server) which docs a run gets, runs the agent in a sandbox, grades it, records exposure and outcomes |
| `pilot/grade.mjs` | The grader: runs the agent's app, sends 20 scripted visitors, checks what reached Flagsmith, plus a held-out "Flagsmith is down" check |
| `pilot/docs/` | Every docs version the agents read |
| `pilot/RESULTS.md`, `pilot/official/` | Results and protocols per round |
| `docs-server/` | The flag-driven docs server |
| `scripts/loop.mjs` | Draft and approve the next docs version |
| `scripts/numbers.mjs` | Every number on the site, from run files and Flagsmith's API |
| `upstream/` | The checklist as a change to Flagsmith's docs, drafted as a pull request (not yet opened) |
| `site/` | The site: the story page and the run explorer |

## Built and not built

Built and used: the runner, grader, docs server, loop (draft and approve), the site, the referee
experiments, the upstream change. Not done: other agents (Gemini CLI was set up, but every run hit its
free quota and none counted) and open-weights models (no GPU, and free hosted tiers are far smaller than
one agent run).

## Limits

One task, one app, Node.js only. One small model and one frontier model, through one agent, Codex CLI.
The agents had no internet. Visitors are scripted. Runs cut short by usage limits never counted and never
reached Flagsmith.

Flagsmith docs excerpts © Flagsmith, BSD-3-Clause.

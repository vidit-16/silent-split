# Silent Split

![Silent Split: with Flagsmith's own prompt, 0 of 64 agents wired the test from today's page, 33 of 50 with the checklist](site/assets/preview.png)

**We A/B tested the docs that teach A/B testing, using the product they document.**

Site: https://silent-split-dusky.vercel.app (the story, and every graded run at [/runs](https://silent-split-dusky.vercel.app/runs)).

With Flagsmith's own coding-agent prompt and today's docs page, a small model (`gpt-5.4-mini`) wired 0 of
64 A/B tests correctly: the apps looked fine and measured nothing. A six-item checklist added to the page
took it to 33 of 50, and on a Python app from 3 of 48 to 39 of 62. Two newer small models already wire
from today's page; for them the checklist didn't help wiring and broke a few more apps, but it made apps
keep working when Flagsmith is down (7 → 65 of 71, 13 → 46 of 55). Flagsmith
Experimentation decides which docs each agent reads and gives the verdict, and the winner ships by
completing the experiment.

Built for Toggle Wars (Flagsmith × WeMakeDevs, November 2026): Track 01, Test Something Real, and
Track 02, through the loop that drafts each next version for a person to approve.

## How Flagsmith is used

Every round is a Flagsmith experiment. A multivariate flag decides which version of the docs each agent
run reads, each run is a Flagsmith identity, what the agent's app did is sent back as events, and
Flagsmith's analysis decides what ships. Shipping is completing the experiment, which rolls the winner
out through the flag.

| Flagsmith feature | What it does here |
|---|---|
| Multivariate flag per round (`docs_variant`, `_v2`, `_v3`, `_prompt`, `_official_live_v4`, `_luna2`, `_py2`, `_reserve`) | Picks which docs version each agent run reads |
| Identities | Every agent run is an identity, so the split is Flagsmith's |
| Docs server (`docs-server/`) | Asks Flagsmith for the run's identity and serves the matching page, as a docs site would |
| Experiments with a hypothesis, primary metric and guardrails | One per round, set before its first run |
| Events (exposures and outcomes) | Recorded per run after grading: wired correctly, checks passed (a mean), input tokens (lower is better), app broken, still renders when Flagsmith is down |
| Bayesian results | The verdict for each round, including when it withholds one (fewer than 5 successes) |
| Completing an experiment | Rolls the winning version out to everyone through the flag |
| Flagsmith CLI (`@flagsmith/cli`) | The loop creates, starts, reads and completes experiments with `flagsmith feature create`, `feature variant add` and `flagsmith api`, printing each command |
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

A coding agent (Codex CLI) was asked to add a Flagsmith experiment to a small app. Each app was then run
with 20 scripted visitors, and what reached Flagsmith decided the outcome.

| Round (Flagsmith experiment) | Model, app | Today's page | With the checklist | Reading |
|---|---|---|---|---|
| Flagsmith's prompt (7) | `gpt-5.4-mini`, Node.js | 0 of 64 | 33 of 50 | No verdict on wiring (0 successes); checks passed +180.4% |
| Flagsmith's prompt, Python (17) | `gpt-5.4-mini`, Flask | 3 of 48 | 39 of 62 | No verdict: the run cap stopped today's page at 48 |
| Flagsmith's prompt (16) | `gpt-6-luna`, Node.js | 45 of 51 | 59 of 71 | Wiring: no significant change (20%). Still works with Flagsmith down: 7 → 65 (99.1%) |
| Flagsmith's prompt (18) | `gpt-reserve`, Node.js | 33 of 50 | 41 of 55 | Wiring: 81.2%, under 95%. Still works with Flagsmith down: 13 → 46 (99.7%) |
| First experiment (4) | `gpt-5.4-mini`, Node.js, shorter task | 1 of 50 | 54 of 54 (Node.js part only, plus five items) | Node.js part only, no checklist: 2 of 70 |

Percentages are Flagsmith's chance to be best for the checklist.

- **Flagsmith's own coding-agent prompt** with today's Run an Experiment page: 0 of 64 wired. With the
  checklist added and every SDK tab kept: 33 of 50. Flagsmith: checks passed +180.4% (+135.9% to
  +225.0%); no verdict on wiring, because today's page never succeeded. Pre-registered in
  `pilot/official/PROTOCOL.md` before the first run.
- **The same round on a Python app** (Flask, Python SDK, the checklist written for it): 3 of 48 against 39
  of 62. Flagsmith gives no verdict: the 115-run cap was reached with today's page at 48 (5 attempts were
  served the docs without a Flagsmith assignment, never ran, but counted toward the cap). Still works with Flagsmith
  down: 3 → 51. The Python checklist's wording was fixed once, after a first attempt crashed every app on
  two imports (`pilot/official/PROTOCOL_reach.md`, Amendment 1).
- **On two newer small models**, today's page already works: `gpt-6-luna` 45 of 51, `gpt-reserve` 33 of
  50. The checklist didn't change wiring significantly (59 of 71, 41 of 55), and it broke a few more apps
  (0 → 4, 4 → 6), which counts against it under our rule. But apps built from today's page mostly fell over
  when Flagsmith was unreachable, and the checklist fixed that: 7 → 65 of 71 and 13 → 46 of 55, with
  Flagsmith giving it 99.1% and 99.7% (`pilot/official/RESULTS_reach.md`).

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
  gives it an 88.6% chance to be best, under the 95% the rule in `pilot/official/PROTOCOL_v4.md` set before the
  run, so it was tested, not shipped, and the experiment was completed with v3 kept
  (`pilot/official/RESULTS_v4.md`). Its new item fixed the failure it targeted (events never reaching
  Flagsmith, 6 runs to 1), while identity mistakes rose from 1 to 6. At 51 runs a version only a gain of
  about 25 points would clear 95% reliably; a proper test of v4 needs about 200 runs a version.
- **A frontier model** (`gpt-6.2-sol`) wired 19 of 20 from today's page on its own, on the shorter task,
  using about twice the input tokens.

Every number on the site is generated from the run files and Flagsmith's API (`scripts/numbers.mjs`);
the figures above are as of 28 Nov 2026. 1,092 graded runs in all, each one browsable in the run explorer;
24 of them are from two first attempts that were stopped and are never used in a result.

## The loop

`scripts/loop.mjs` turns a finished round into a draft of the next docs version, and every change it
makes in Flagsmith waits for a person to type the version name at a terminal.

| Step | What it does | Flagsmith CLI it runs |
|---|---|---|
| `draft` | Groups the failed runs by cause and proposes one checklist item per common failure, with the agents' own code as evidence | none |
| `approve` | A person types the name; creates the flag, its variant and the experiment | `flagsmith feature create`, `flagsmith feature variant add`, `flagsmith api …/experiments/ -X POST` |
| `start` | A person types the name; starts it | `flagsmith api …/experiments/<id>/start/ -X POST` |
| `ship` | Reads Flagsmith's results, applies the rule set before the round (chance to be best ≥95%, no guardrail worse); a person types the name; completes it | `flagsmith api …/results/`, `flagsmith api …/complete/ -X POST` |

What it saves is the sorting: v4's 17 failed runs, grouped with their code, in under a second. It didn't
write v4: a person dropped its three proposals as repeats and added the biggest fix by hand (the events
URL), between the draft commit at 15:36 and approval at 20:54 on 27 Nov. Its v5 draft only repeats v4, so
it was not approved or run.

We also tested whether a small model could do the drafting (`draft --agent gpt-6-luna`), registered first
in `loop/AGENT_REPLAY.md`. Given v4's runs, their code and the SDK source, it didn't find the events-URL
fix in any of three runs, and its one proposal (render `flag.variant`) contradicts the SDK. That's why a
person reads every proposal before anything reaches Flagsmith. See `loop/README.md` for the rest.

## The skill (Track 04)

`skills/flagsmith-experiment/` is an Agent Skill that takes a coding agent through a whole experiment with the
Flagsmith CLI, in five stages: agree the test and a ship rule (the person's threshold, 95% suggested, read only once
the planned traffic is in); create the flag, variations, metric and draft experiment; wire the app with the
checklist; prove the wiring, then start; check the split, read Flagsmith's verdict, apply the rule and complete.
Every write is shown first, names its environment and needs the person's approval (approvals in the request count).
It writes only to the environment the person named, and anything that looks like production needs a fresh yes
before starting and before completing. It reaches Flagsmith only through the CLI and never prints or reads keys.

Run end to end on its final wording in the same sandbox and grader as every round (`pilot/run-skill.mjs`, each run
in an empty "Skill demo" environment, every other environment snapshotted before and after):

| Model | Runs | Created everything, proved the wiring, started it, graded wired correctly (6/6) |
|---|---|---|
| `gpt-6-luna` | 6 | 4 |
| `gpt-5.6-terra` | 3 | 2 |

The three stops: twice Codex refused an `rm` the agent put in its check and ended the run (the skill now says not
to), and once an experiment body arrived empty. No run changed another environment or put a key in its log. Demo
run (`gpt-6-luna`): 495,338 input tokens, of which 38,122 new (the rest is cached context, billed at a discount),
9,550 output, 13 CLI calls, under 5 minutes. A stage-5 run read experiment 38's results, found no verdict, kept
control as the rule says, completed it and offered to remove the flag call: 10,372 new input tokens. Tested on a
self-hosted Flagsmith with a Node.js app only. `gpt-5.4-mini` never finished in development, and in two runs it
exposed a key, which is why there is no credentials file and the skill forbids reading keys. Every run and every
fix: `pilot/official/RESULTS_skill.md`.

## What's in the repo

| Path | What it is |
|---|---|
| `pilot/run.mjs` | The runner: asks Flagsmith (or the docs server) which docs a run gets, runs the agent in a sandbox, grades it, records exposure and outcomes |
| `pilot/grade.mjs` | The grader: runs the agent's app, sends 20 scripted visitors, checks what reached Flagsmith, plus a held-out "Flagsmith is down" check |
| `pilot/docs/` | Every docs version the agents read |
| `pilot/RESULTS.md`, `pilot/official/` | Results and protocols per round (`RESULTS_reach.md`: Python and two more models) |
| `docs-server/` | The flag-driven docs server |
| `scripts/loop.mjs`, `scripts/lib/` | The loop: draft, approve, start, ship, through the Flagsmith CLI |
| `scripts/numbers.mjs` | Every number on the site, from run files and Flagsmith's API |
| `upstream/` | The checklist as a change to Flagsmith's docs, SDK-neutral with the SDK lines in each tab, opened as [Flagsmith/flagsmith#9174](https://github.com/Flagsmith/flagsmith/pull/9174) (issue [#9173](https://github.com/Flagsmith/flagsmith/issues/9173)) |
| `site/` | The site: the story page and the run explorer |

## Built and not built

Built and used: the runner, grader, docs server, loop (draft, approve, start, ship, through the Flagsmith
CLI), the model-assisted draft and its replay, a Python sandbox and grader, the site, the referee
experiments, the upstream change. Quick 4-run checks (not counted, never sent to Flagsmith): `gpt-5.6-luna`
(an older model than `gpt-6-luna`) wired 4 of 4 and `gpt-5.6-terra` 3 of 4 from today's page. Not done: other agents (Gemini CLI was set up, but every run hit its
free quota and none counted) and open-weights models (no GPU, and free hosted tiers are far smaller than
one agent run).

## Limits

One task, one small app in each of two languages. Four models through one agent, Codex CLI; one of them
failed on wiring. The Python round has no Flagsmith verdict. The frontier model ran an earlier, shorter
task. The agents had no internet, and some stopped at sandbox steps that failed (no `curl`). Visitors are scripted. Runs cut short by usage limits never counted and never
reached Flagsmith.

Flagsmith docs excerpts © Flagsmith, BSD-3-Clause.

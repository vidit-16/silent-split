# flagsmith-experiment

An [Agent Skill](https://agentskills.io) that takes a coding agent through a whole Flagsmith experiment with the
[Flagsmith CLI](https://github.com/Flagsmith/flagsmith-cli): agree the test and a ship rule, create the flag,
variations, metric and experiment, wire exposures and conversions into the app, prove the wiring, start it, then read
Flagsmith's verdict and roll the winner out.

The wiring stage is the six-point checklist this repository tested: with Flagsmith's own coding-agent prompt and
today's docs page, `gpt-5.4-mini` wired 0 of 64 apps correctly; with the checklist added, 33 of 50. Most of those
mistakes don't throw an error, so the skill also makes the agent prove the wiring before it starts the experiment.

## Install

Copy this folder into your agent's skills directory, for example `.agents/skills/flagsmith-experiment/` in the
repository. The agent needs the Flagsmith CLI (v2 or later) logged in to your instance.

## Safety

- Every write is shown first, names its environment, and runs only after the person approves that stage; approvals
  in the request count.
- It writes only to the environment the person named. For one that looks like production (prod, live, main), it
  confirms again before starting and before completing, even if the request approved them.
- It reaches Flagsmith only through the CLI and never prints or reads keys.
- It stops on the first failed Flagsmith call or check.
- The ship rule is written down before any data: a variation ships only if, once the planned traffic is reached,
  Flagsmith gives the primary metric at least the chosen chance to be best (95% suggested) and no guardrail's
  interval lies wholly on the wrong side of zero.

## Tested

With `gpt-6-luna` (4 of 6 runs did the whole job) and `gpt-5.6-terra` (2 of 3), on a local self-hosted Flagsmith, with a Node.js app, in a POSIX shell, through Codex CLI: see
`pilot/official/RESULTS_skill.md` for every run. Not tested: Flagsmith Cloud, the Python reference at run time,
other agent harnesses. `gpt-5.4-mini` did not finish the skill in development runs, and in two of them it exposed a
key, which is why the rules forbid reading keys at all.

## Token use

`SKILL.md` is about 1,300 words; the agent loads only its own SDK's reference (about 150 words) and the API notes.
Every read uses `--jq`, so the CLI returns only the fields the next step needs.

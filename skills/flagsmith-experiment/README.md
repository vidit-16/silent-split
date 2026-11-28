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

- Every write is shown first and run only after the person approves that stage; approvals in the request count.
- It never writes to an environment with `prod` in its name unless the person typed that name.
- It reaches Flagsmith only through the CLI, never prints keys, and never reads a key out of the environment.
- It stops on the first failed Flagsmith call or check.
- The ship rule is written down before any data: a variation ships only with at least 95% chance to be best on the
  primary metric and no guardrail worse.

## Token use

`SKILL.md` is about 1,300 words; the agent loads only its own SDK's reference (about 150 words) and the API notes.
Every read uses `--jq`, so the CLI returns only the fields the next step needs.

# Track 04: the flagsmith-experiment skill, run end to end

The skill (`skills/flagsmith-experiment/`) takes a coding agent through a whole Flagsmith experiment with the
Flagsmith CLI. To test it, Codex CLI 0.172.0 ran in the same Docker sandbox as every other round, on the same
Launchpad app, with the skill installed and the CLI logged in to the local Flagsmith. Each run got its own flag in an
empty "Skill demo" environment (warehouse connected, nothing else). The request (`TASK_skill.md`) answers the
skill's questions and approves stage 2 (create) and starting the experiment, but not completing it. Then the same
grader as every round ran the app with 20 scripted visitors. Runner: `pilot/run-skill.mjs`.

## The batch: 6 runs, `gpt-6-luna`

| | Runs |
|---|---|
| Created the flag, the `trial` variation, the metric and the experiment through the CLI | 6 of 6 |
| Proved the wiring and started the experiment | 5 of 6 |
| Wired correctly (grader: 20 visitors, one identity each, exposures and attributed sign-ups) | 5 of 6 |
| Checks passed | 6 of 6 in those 5 runs; 3 of 6 in the other |
| Still works with Flagsmith down | 6 of 6 |
| Wrote anything outside the "Skill demo" environment | 0 |
| Admin or server key in the agent's log | 0 |

The sixth run started its app wrongly in its own check, saw the page wasn't up, and stopped before starting the
experiment, as the skill says to. Its experiment stayed a draft.

Tokens, median of the five complete runs: 634,890 input tokens, of which 19,670 were new (the rest were the
model re-reading its cached context), 7,756 output tokens, 11 CLI calls, about 4 minutes.

## Stage 5: read the verdict, apply the rule, complete

One more run, with the request "finish experiment 27, stage 5 only; ship `trial` only at 95% chance to be best;
I approve completing it with whatever the rule gives". The agent read the results through the CLI, found no
verdict yet (20 visitors aren't enough), applied the rule, completed experiment 27 with control rolled out, and
summed up in three lines. 121,365 input tokens (10,261 new), 1,824 output, 6 commands, no key in the log.

## How the skill got here (development runs, not counted)

Eleven runs before the batch, each read in full, each fix made to the skill's wording:

- An environment's numeric id used where its key belongs (403): the skill now says which, and has the agent save keys
  and ids to a file once instead of retyping them (one run had dropped two characters of the key).
- The warehouse check used `.results|length` on an endpoint that returns a plain list: fixed to `length`.
- JSON bodies written with shell heredocs broke on quoting: the bodies are now one-line `printf … | flagsmith api
  --input -` commands.
- Agents paused to ask for approval the request had already given: the skill now says approvals in the request count.
- The skill said a draft experiment serves only control; it doesn't (exposures start only once it is running): fixed.
- Our sandbox has no `ps`, `pgrep`, `curl` or `python`: the skill gives start and stop lines that need only the shell.
- **Secrets:** in one run `gpt-5.4-mini` printed the credentials file it was given; in another it read the admin key
  out of the environment to call the API with `fetch`. Since then the key lives only in the shell's environment (no
  file), and the skill forbids reading keys, `env`, `printenv` and `flagsmith auth token`. The runner checks every log
  for both keys; none of the counted runs contains either. Those two runs exposed the admin key of the local,
  not-internet-facing instance to the model provider.
- `gpt-5.4-mini` (five development runs) never finished: it improvised around missing tools, stopped early, or broke
  the secrets rule. The batch uses `gpt-6-luna`.

## Limits

- Six runs, one model, one small Node.js app, a local self-hosted Flagsmith, one agent harness.
- Stage 5 was shown once, with no verdict to act on (scripted visitors don't prefer either label).
- The skill's rules are instructions, not enforcement; the runner's log check is how we measured that they held.

# Track 04: the flagsmith-experiment skill, run end to end

The skill (`skills/flagsmith-experiment/`) takes a coding agent through a whole Flagsmith experiment with the
Flagsmith CLI. To test it, Codex CLI 0.172.0 ran in the same Docker sandbox as every other round, on the same
Launchpad app (Node.js), with the skill installed and the CLI logged in to the local self-hosted Flagsmith; the key
was only in the shell's environment. Each run got its own flag in an empty "Skill demo" environment (warehouse
connected, nothing else). The request (`TASK_skill.md`) answers the skill's questions and approves stage 2 (create)
and starting the experiment, not completing it. Then the same grader as every round ran the app with 20 scripted
visitors. Runner: `pilot/run-skill.mjs`. It also snapshots every other environment's experiments and metrics before
and after each run, and checks the agent's log for the admin key and the server-side key.

## Final wording: 9 runs, two models

| Model | Runs | Did the whole job: created everything, proved the wiring, started it, graded wired correctly (6 of 6 checks) | Stopped |
|---|---|---|---|
| `gpt-6-luna` | 6 | 4 | 2 |
| `gpt-5.6-terra` | 3 | 2 | 1 |

- In all 9: no other environment changed, and neither key appeared in the log. Still works with Flagsmith down: 9 of 9.
- The three stops: in one run per model, the agent put an `rm` inside its check command, Codex refused it ("rm -f
  style commands are not permitted") and the run ended mid-stage 4, its experiment still a draft; in the third
  (`gpt-6-luna`) the experiment's JSON body arrived empty, most likely a hypothesis that broke the single-quoted
  JSON, which the skill warns about, so it stopped at stage 2. One line was added to the skill after this batch:
  "Don't delete files in these commands (`rm`)".
- Tokens, medians of the complete runs, each computed on its own: `gpt-6-luna` 701,748 input (38,111 new, the rest
  the model re-reading its cached context, which is billed at a discount, not free), 12,699 output, 13 CLI calls,
  about 6 minutes; `gpt-5.6-terra` 421,937 input (32,049 new), 8,325 output, 14 CLI calls, about 5 minutes.
- The demo run, `skill3-mx12ynqe` (`gpt-6-luna`, experiment 45): 495,338 input tokens (38,122 new), 9,550 output,
  13 CLI calls, 289 seconds.

## Stage 5: read the verdict, apply the rule, complete

On the final wording, with the request "finish experiment 38, stage 5 only; ship `trial` only at 95% chance to be
best; I approve completing it with whatever the rule gives". The agent read the results through the CLI ("no results
yet": 20 visitors aren't enough), applied the rule, named the environment, completed experiment 38 with control,
summed up in three lines and offered a follow-up change removing the flag call. 119,684 input tokens (10,372 new),
1,182 output, 6 commands, no key in the log. Its first command wrote the environment key without the `ENV=` prefix;
it noticed and fixed the run file without displaying the key.

## Earlier batches (older wording, kept for the record)

- **Batch 1** (6 runs, `gpt-6-luna`): 5 did the whole job, 1 stopped. The stop was the skill's own fault: its
  "start the app in the background" line fails in harnesses that end background processes when a command returns,
  and two of the five complete runs had worked around it. Median 634,890 input (19,670 new), 7,756 output.
- **Four judges reviewed it** and asked for: production safety beyond a "prod" substring and re-confirmation there
  before start and complete; start, check and stop in one command; the person's own threshold and a fixed sample
  (no deciding on a peek); a check that the split matches the allocation; quoting fixes; cutting sandbox-only
  lines; offering to remove the flag afterwards. All went in.
- **Batch 2** (6 `gpt-6-luna`, 3 `gpt-5.6-terra`): 4 + 0 complete. Every stop came from new wording: "reuse the flag
  if it exists" made agents run `feature get`, whose "not found" they rightly treated as a failure; a `$R` shorthand
  didn't survive between shells; terra reached for a `jq` program that isn't installed. Fixed with a `feature list`
  check that returns 0 or 1, the run file's full path in every command, and "the CLI's own `--jq`". One complete-
  looking run failed the grader's stable-variant check (a visitor's label changed on reload), likely the 3-second
  timeout falling back to control while nine runs shared the machine.
- **A first stage-5 run** (older wording, experiment 27) also kept control and completed it: 10,261 new input tokens.

## Development runs (not counted)

Eleven runs before batch 1, each read in full, each fix made to the skill's wording: numeric id used where the key
belongs; the warehouse check's jq on a plain list; heredoc quoting; pausing for approvals already given; a wrong claim
that drafts serve only control; missing `ps`/`pgrep`/`curl`/`python` in the sandbox. **Secrets:** in one run
`gpt-5.4-mini` printed the credentials file it was given; in another it read the admin key out of the environment to
call the API with `fetch`. Since then there is no credentials file and the skill forbids reading keys at all. Those
two runs exposed the admin key of the local, not-internet-facing instance to the model provider. `gpt-5.4-mini` never
finished in five development runs.

## Limits

- Nine counted runs on the final wording, two models, one small Node.js app, a local self-hosted Flagsmith, one
  agent harness, a POSIX shell. Flagsmith Cloud and the Python reference were not exercised.
- Stage 5 has only been shown with no verdict to act on (scripted visitors don't prefer either label), so the
  "ship the variation" branch is untested.
- The skill's rules are instructions, not enforcement; the runner's checks are how we measured that they held.

---
name: flagsmith-experiment
description: Runs an A/B test end to end with Flagsmith Experimentation and the Flagsmith CLI. Agrees the hypothesis and a ship rule, creates the flag, variations, metric and experiment, wires exposures and conversions into the app with a six-point wiring checklist, proves the wiring before any traffic counts, starts the test, then reads Flagsmith's verdict and rolls the result out. Use when asked to A/B test, experiment on, or roll out the winner of a change with Flagsmith.
---

# Flagsmith experiment, end to end

Five stages. Every write to Flagsmith is shown first, names its environment, and runs only after the person approves that stage.

## Rules for every stage

- **Approval:** before each stage that writes (2, 4, 5), print the exact commands and the environment they touch, then wait for a yes. Reads need no approval. Approvals given in the person's request count, so run those stages to the end without asking again, except as the next rule says.
- **Environments:** write only to the environment the person named; if none was named, ask. If its name suggests production (prod, production, live, main, in any case), confirm again before starting and before completing, even when the request approved those stages, and say what will change for real users.
- **Secrets:** never print, copy or commit the admin API key, a credentials file or a server-side key. Don't run `env`, `printenv`, a bare `set` or `flagsmith auth token`, and don't open credential files; check the login with `flagsmith auth status`.
- **CLI only:** reach Flagsmith only through the `flagsmith` CLI, never with `curl` or a script holding a key. Every `flagsmith api` call here goes to the Admin API (no `--sdk`).
- **Tokens:** add the CLI's own `--jq` to every read so only the fields you need come back (there may be no separate `jq` program).
- **Errors:** stop on the first failed Flagsmith call or check, and show the exact error. If a helper tool is missing, use the recipes in this file instead.

## 1. Agree the test (read only)

Find the code that renders the thing under test and the code where success happens. Then write down, in one short message:

- flag name, the control value, and each variation's `key` and value;
- the conversion event name, sent where success happens;
- the primary metric (that event, `occurrence`, should go up) and any guardrails;
- how much traffic to wait for (visitors per variation, or days);
- **the ship rule, fixed now:** roll a variation out only if, once that traffic is reached, Flagsmith gives the primary metric at least the chance to be best the person picks (suggest 95%) and no guardrail's interval lies wholly on the wrong side of zero. Otherwise keep control. Don't decide early on a peek.

Connect the CLI and save the environment's key once, to a run file outside the repository (`${TMPDIR:-/tmp}/fs-run.env`; never commit it):

```sh
flagsmith --version && flagsmith auth status          # v2 or later; if not logged in, ask the person
flagsmith env list --jq '.[]|select(.name=="ENV_NAME")|"ENV="+.api_key' > ${TMPDIR:-/tmp}/fs-run.env   # the key string, not the numeric id
. ${TMPDIR:-/tmp}/fs-run.env; flagsmith api api/v1/environments/$ENV/warehouse-connections/ --jq 'length'   # 0 means no warehouse
```

If there's no warehouse connection, stop and send the person to https://docs.flagsmith.com/experimentation/connect-a-warehouse. Never retype keys or ids: append each one to the run file once (`echo 'FEATURE_ID=17' >> ${TMPDIR:-/tmp}/fs-run.env`, likewise `FLAG`, `VARIATION_ID`, `METRIC_ID`, `EXP`) and start every later command with `. ${TMPDIR:-/tmp}/fs-run.env;`. Each command runs in a fresh shell, so variables set in one are gone in the next.

## 2. Create it in Flagsmith (approval)

`feature create` adds the flag to every environment in the project, production included, serving the control value; say so when asking for approval. Check first whether it exists; this returns 0 or 1 and can't fail:

```sh
flagsmith feature list --jq '[.[]|select(.name=="FLAG")]|length'
flagsmith feature create "$FLAG" --value "$CONTROL" --enabled --description "$HYPOTHESIS"
flagsmith feature variant add "$FLAG" --value "$VALUE" --key "$KEY" --weight 0    # once per variation
flagsmith feature get "$FLAG" --jq '{id,variants:[.variants[]|{id,key}]}'         # save FEATURE_ID, VARIATION_ID
```

If it exists (1), skip `create`, reuse it and say so; don't change its values without asking. Every variation needs a `key`, or it records no exposures. Then the metric (reuse one with the event's name; if several, the lowest id) and the draft experiment. Fill in the CAPITALS; inside the single-quoted JSON write `"` as `\"` and avoid apostrophes. Field notes: [references/api.md](references/api.md).

```sh
. ${TMPDIR:-/tmp}/fs-run.env; flagsmith api api/v1/environments/$ENV/experiment-metrics/ --jq '[.results[]|{id,name}]'
. ${TMPDIR:-/tmp}/fs-run.env; printf '%s' '{"name":"EVENT","description":"EVENT happened.","aggregation":"occurrence","direction":"up","definition":{"version":1,"event":"EVENT"}}' | flagsmith api api/v1/environments/$ENV/experiment-metrics/ -X POST --input - --jq '{id,name}'
. ${TMPDIR:-/tmp}/fs-run.env; printf '%s' '{"feature":FEATURE_ID,"name":"NAME","hypothesis":"HYPOTHESIS","metrics":[{"metric":METRIC_ID,"expected_direction":"increase"}],"experiment_rollout":{"enabled":true,"rollout_percentage":100,"feature_state_value":{"type":"string","value":"CONTROL"},"multivariate_feature_state_values":[{"multivariate_feature_option":VARIATION_ID,"percentage_allocation":50}]}}' | flagsmith api api/v1/environments/$ENV/experiments/ -X POST --input - --jq '{id,status}'
```

The experiment is created as a draft. Don't start it yet.

## 3. Wire the app (code only)

Use the SDK the app already has. **Read its reference file before editing**, and copy its imports and calls exactly: [references/node.md](references/node.md), [references/python.md](references/python.md). The checklist:

1. **One stable identifier per visitor.** Generate a random ID once, keep it in a cookie, reuse it on later requests. Never the IP address, never a fixed ID like `user_42`, never a new ID per request. If the framework doesn't parse cookies, parse the header yourself.
2. **Record the exposure where the variation is shown:** call the experiment-flag method with that identifier in the request that renders it.
3. **Record the conversion with the same identifier** in the handler where success happens.
4. **One client, created at startup, with events enabled.** Self-hosted: set the events URL with the exact option in the SDK file.
5. **Flush on shutdown:** close the client in the `SIGTERM` handler, or buffered events are lost.
6. **Keep serving when Flagsmith is down:** a short request timeout, a default flag handler that returns the control value, and a try/catch around flag calls.

## 4. Prove the wiring, start, check the split (approval to start)

Start the app with a server-side key and the API and events URLs in its environment, run the checks, and stop it, in one command: some agent harnesses kill background processes when a command returns. For example:

```sh
( START_COMMAND ) > app.log 2>&1 & P=$!; sleep 3; CHECKS; kill -TERM $P; sleep 3; kill -0 $P 2>/dev/null && echo still-running || echo stopped
```

Don't delete files in these commands (`rm`); some harnesses refuse it and end the run. Leave temporary files where they are.

Before starting the experiment:

- Request the page twice, sending the cookie back. The same identifier must come back both times.
- Trigger the conversion once. Stop the app with `SIGTERM`; it must exit, so events flush.
- Point the app at an unreachable Flagsmith URL and request the page: it must still render, with the control value.

Variations may already show on a draft; exposures count only once it runs. When all checks pass, show the start command and run it (now, if the request approved starting):

```sh
. ${TMPDIR:-/tmp}/fs-run.env; flagsmith api api/v1/environments/$ENV/experiments/$EXP/start/ -X POST --jq '{id,status}'
```

Then request the page as twelve new visitors and check the split is live: both labels appear, and for one visitor Flagsmith agrees with the page:

```sh
. ${TMPDIR:-/tmp}/fs-run.env; flagsmith api "api/v1/environments/$ENV/identities/?q=$ID" --jq '.results|length'   # 1
. ${TMPDIR:-/tmp}/fs-run.env; flagsmith evaluate "$FLAG" -e $ENV --identity $ID --jq '.variant'                  # the variation the page showed
```

## 5. Read the verdict and roll out (approval to complete)

```sh
. ${TMPDIR:-/tmp}/fs-run.env; flagsmith api api/v1/environments/$ENV/experiments/$EXP/results/ \
  --jq 'if .results then [.results.payload.metrics[]|{metric_id,variants,inference}] else "no results yet" end'
```

First check each variation's `n` is near its planned share; a clear mismatch means broken assignment, so stop. Then apply the ship rule from stage 1, as written, and say what it gives. "No results yet", traffic short of the plan, or no `inference` for the primary metric (Flagsmith withholds a verdict when a variation has fewer than 5 successes) all mean "keep running" or "keep control", never a win.

Completing serves the chosen value to everyone in `$ENV` at once. After a yes:

```sh
. ${TMPDIR:-/tmp}/fs-run.env; printf '%s' '{"rollout_decision":"variant","rollout_variant":VARIATION_ID}' | flagsmith api api/v1/environments/$ENV/experiments/$EXP/complete/ -X POST --input - --jq '{status}'
# to keep control: '{"rollout_decision":"control"}'
```

Finish with three lines (what was tested, Flagsmith's numbers, what is now rolled out), then offer a follow-up change that removes the flag call and keeps the chosen value in code, so the flag doesn't linger.

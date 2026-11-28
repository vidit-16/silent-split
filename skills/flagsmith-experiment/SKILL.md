---
name: flagsmith-experiment
description: Runs an A/B test end to end with Flagsmith Experimentation and the Flagsmith CLI. Agrees the hypothesis and a ship rule, creates the flag, variations, metric and experiment, wires exposures and conversions into the app with a six-point checklist that catches the mistakes that fail silently, proves the wiring before any traffic counts, starts the test, then reads Flagsmith's verdict and rolls the winner out. Use when asked to A/B test, experiment on, or roll out the winner of a change with Flagsmith.
---

# Flagsmith experiment, end to end

Five stages. Each write to Flagsmith is shown first and run only after the person approves that stage. **Approvals given in the person's request count: run every approved stage to the end in one go, without pausing to ask again.**

## Rules for every stage

- **Approval:** before each stage that writes (2, 4, 5), print the exact commands, then wait for a yes. Reads need no approval. If the person's request already approves a stage, that is the yes: print the commands and carry on to the end of the approved stages without stopping to ask.
- **Production:** never write to an environment whose name contains `prod` unless the person typed that environment's name in this conversation. Default to a development or staging environment.
- **Secrets:** never print, copy or commit the admin API key, a credentials file or a server-side key. Don't run `env`, `printenv`, `set` or `flagsmith auth token`, and don't open credential files; check the login with `flagsmith auth status`. Pass keys through environment variables.
- **Tokens:** add `--jq` to every read so only the fields you need come back. Don't list whole projects.
- **CLI only:** reach Flagsmith only through the `flagsmith` CLI. Never read a key out of the environment to call the API with `curl`, `fetch` or a script. Every `flagsmith api` call here is an Admin API call; never add `--sdk`. Don't install tools or switch languages; HTTP checks use the app's own runtime (for Node, `node -e` with `fetch`).
- **Errors:** stop on the first failure of a Flagsmith call or a check, and show the exact error. A missing helper tool (`ps`, `pgrep`, `curl`, `python`) is not a failure: use the recipes in this file.

## 1. Agree the test (read only)

Find the code that renders the thing under test and the code where success happens. Then write down, in one short message:

- flag name, the control value, and each variation's `key` and value;
- the conversion event name, sent where success happens;
- the primary metric (that event, `occurrence`, should go up) and any guardrails;
- **the ship rule, fixed now:** roll a variation out only if Flagsmith gives the primary metric at least 95% chance to be best and no guardrail's interval is wholly on the wrong side of zero. Otherwise keep control.

Connect the CLI and pick the environment:

```sh
flagsmith --version                     # v2 or later
flagsmith auth status                   # if this fails, ask the person to load their credentials
flagsmith env list --jq '[.[]|{name,api_key}]'
echo 'ENV=PASTE_THE_API_KEY' > /tmp/fs-run.env     # the chosen environment's api_key string, not its numeric id
. /tmp/fs-run.env; flagsmith api api/v1/environments/$ENV/warehouse-connections/ --jq 'length'   # a plain list; 0 means none
```

Never retype keys or ids: write each one to `/tmp/fs-run.env` once (`echo 'FEATURE_ID=17' >> /tmp/fs-run.env`, and so on for `VARIATION_ID`, `METRIC_ID`, `EXP`) and start every later command with `. /tmp/fs-run.env;`. A mistyped key gives a 403. If it has no warehouse connection, stop and send the person to https://docs.flagsmith.com/experimentation/connect-a-warehouse.

## 2. Create it in Flagsmith (approval)

```sh
flagsmith feature create $FLAG --value $CONTROL --enabled --description "$HYPOTHESIS"
flagsmith feature variant add $FLAG --value "$VALUE" --key $KEY --weight 0     # once per variation
flagsmith feature get $FLAG --jq '{id,variants:[.variants[]|{id,key}]}'
```

If `feature get` finds the flag already, reuse it and say so; don't change its values without asking. Every variation needs a `key`, or it records no exposures. Then the metric (reuse one with the event's name if it exists; if several do, the lowest id) and the draft experiment. Fill in the CAPITALS and run each line as its own command; the JSON goes in single quotes, no files needed (fields: [references/api.md](references/api.md)):

```sh
flagsmith api api/v1/environments/$ENV/experiment-metrics/ --jq '[.results[]|{id,name}]'
printf '%s' '{"name":"EVENT","description":"EVENT happened.","aggregation":"occurrence","direction":"up","definition":{"version":1,"event":"EVENT"}}'   | flagsmith api api/v1/environments/$ENV/experiment-metrics/ -X POST --input - --jq '{id,name}'
printf '%s' '{"feature":FEATURE_ID,"name":"NAME","hypothesis":"HYPOTHESIS","metrics":[{"metric":METRIC_ID,"expected_direction":"increase"}],"experiment_rollout":{"enabled":true,"rollout_percentage":100,"feature_state_value":{"type":"string","value":"CONTROL"},"multivariate_feature_state_values":[{"multivariate_feature_option":VARIATION_ID,"percentage_allocation":50}]}}'   | flagsmith api api/v1/environments/$ENV/experiments/ -X POST --input - --jq '{id,status}'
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

Run the app in the background with a server-side key and the API and events URLs in its environment, saving its PID; use the same two lines to stop it:

```sh
( APP_ENV_VARS PORT=4173 exec npm start ) > /tmp/app.log 2>&1 & echo $! > /tmp/app.pid   # the app's own start command
kill -TERM $(cat /tmp/app.pid); sleep 3; kill -0 $(cat /tmp/app.pid) 2>/dev/null && echo still-running || echo stopped
```

Before starting:

- Request the page twice, sending the cookie back. The same identifier must come back both times.
- Trigger the conversion once. Stop the app with `SIGTERM` and check it exits cleanly, so events flush.
- Point the app at an unreachable Flagsmith URL and request the page: it must still render, with the control value.

Labels may already differ between visitors on a draft; exposures are only recorded once it is running. The app's server-side key (`ser.…`) never equals the environment's client key; that is expected. When all of these pass, show the start command and run it (if the request approved starting, run it now):

```sh
flagsmith api api/v1/environments/$ENV/experiments/$EXP/start/ -X POST --jq '{id,status}'
```

Then, with the app running again, request the page as six new visitors and check the split is live: the labels differ between visitors, and for one of them Flagsmith agrees with the page:

```sh
. /tmp/fs-run.env; flagsmith api "api/v1/environments/$ENV/identities/?q=$ID" --jq '.results|length'   # 1
. /tmp/fs-run.env; flagsmith evaluate $FLAG -e $ENV --identity $ID --jq '.variant'                      # the variation the page showed
```

## 5. Read the verdict and roll out (approval to complete)

```sh
flagsmith api api/v1/environments/$ENV/experiments/$EXP/results/ \
  --jq '.results.payload.metrics[]|{metric_id,inference}'
```

Apply the ship rule from stage 1, as written, and say what it gives. Flagsmith withholds a verdict when a variation has fewer than 5 successes; that's "keep running" or "keep control", never a win. Then, after a yes:

```sh
printf '%s' '{"rollout_decision":"variant","rollout_variant":VARIATION_ID}'   | flagsmith api api/v1/environments/$ENV/experiments/$EXP/complete/ -X POST --input - --jq '{status}'
# to keep control: '{"rollout_decision":"control"}'
```

Finish with three lines: what was tested, Flagsmith's numbers, and what is now rolled out.

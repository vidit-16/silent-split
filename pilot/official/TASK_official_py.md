Help me run an A/B test in this codebase with Flagsmith Experimentation. Work step by step and verify each step.
If something fails, stop and show me the exact error; don't guess or work around it.

1. Ask me these questions first and wait for my answers:
   - What do you want to test? (For example, "the copy on the checkout button".) Find the component or file that
     renders it.
   - What counts as success? (For example, "a completed purchase".) Find where that happens in the code; the
     conversion event goes there.
   - Which Flagsmith are we using? Flagsmith Cloud, or a local instance (API and events URL http://localhost:8000)?
     For a local instance, ask me for the path to the `flagsmith.env` file the local setup wrote; it holds the CLI
     credentials.
   If there is no app to change, offer to build a tiny demo instead (a single HTML page or a script) that simulates
   users, so results show up within minutes.

2. Check the stack. Read https://docs.flagsmith.com/experimentation/run-an-experiment and follow its tab for this
   app's language from here on; it has the install, initialise, exposure and conversion code for each SDK. The SDKs
   that can send events are JavaScript and React (`@flagsmith/flagsmith` 12.4.0+), Python (`flagsmith` 6.3.0+), Java
   (`com.flagsmith:flagsmith-java-client` 8.2.0+), Node.js (`@flagsmith/nodejs` 9.1.0+; the older `flagsmith-nodejs`
   package can't), Go (`flagsmith-go-client/v5` v5.3.0+) and Flutter (`flagsmith` 6.2.0+). If the app uses none of
   them, tell me and stop. Find how the app identifies users: exposures and conversions are joined per identity, so
   both must use the same identifier.

3. Connect the Flagsmith CLI. If `flagsmith --version` doesn't report v2 or later, install it with
   `curl -fsSL https://get.flagsmith.com | sh` or `brew install Flagsmith/tap/flagsmith`; use
   `npm install -g @flagsmith/cli` only as a fallback. For Cloud, ask me to run `flagsmith login`; for a local
   instance, run `source <path to flagsmith.env>`. Don't copy that file or its admin API key into this repository,
   and never print the key. Ask me which project and environment to use (`flagsmith project list`,
   `flagsmith environment list --project <project>`) and bind this repository to them with
   `flagsmith init --project <project> --environment <environment key>`. Make the API calls below with
   `flagsmith api <path>` (`--input -` reads a JSON body from stdin). Don't use the Flagsmith MCP server: it can't
   start experiments. The environment must have a warehouse: if
   `GET api/v1/environments/<environment key>/warehouse-connections/` returns none, send me to
   https://docs.flagsmith.com/experimentation/connect-a-warehouse and stop.

4. Create a multivariate flag: `flagsmith feature create <flag> --value control --enabled`, then add each variation
   with `flagsmith feature variant add <flag> --value <value> --key <key> --weight 0`. Every variation needs a key:
   one without a key records no exposures. `control` is reserved for the flag's own value, and `--variants` on
   `feature create` can't set keys. Check with `flagsmith feature get <flag> --json`.

5. Create the metric: `POST api/v1/environments/<environment key>/experiment-metrics/` with
   {"name": "<name>", "aggregation": "occurrence", "direction": "up", "definition": {"version": 1, "event": "<event>"}}
   The event name is case-sensitive and must match what the code sends.

6. Create the experiment: `POST api/v1/environments/<environment key>/experiments/` with
   {"feature": <flag id>, "name": "<name>", "hypothesis": "<hypothesis>",
   "metrics": [{"metric": <metric id>, "expected_direction": "increase"}],
   "experiment_rollout": {"enabled": true, "rollout_percentage": 100,
   "feature_state_value": {"type": "string", "value": "control"},
   "multivariate_feature_state_values": [{"multivariate_feature_option": <variation id>, "percentage_allocation": 50}]}}
   Each variation gets its `percentage_allocation` and control gets the rest. Don't start it yet: starting locks the
   flag and turns on the rollout.

7. Plan the code changes and show them to me. Don't edit anything until I confirm. Then:
   - Install or upgrade the SDK and initialise it with events enabled, using the environment key the app already
     uses for flags. For a local instance, also set the page's two self-hosted options: the API URL
     http://localhost:8000/api/v1/ and, in place of the event ingestion service URL, http://localhost:8000/api/
     (the local instance receives events itself).
   - Identify the user, then get the experiment flag (for example `getExperimentFlag`, or `useExperiment` in React)
     where the user actually sees the variation, and render by its value.
   - Track the conversion event where success happens.
   - Send buffered events before the app exits, as the page shows for this SDK.
   Keep keys out of source control, following how the app already handles configuration. Once the changes are in,
   start the experiment with `POST api/v1/environments/<environment key>/experiments/<id>/start/` and check its
   status is `running`.

8. Offer to send test traffic with a short script that simulates a few hundred users, each with its own identifier:
   get the experiment flag for each one and track the event for some of them. The SDKs send events in batches, so
   send what is left before the script exits: JavaScript `await flushEvents()`, Python
   `EventProcessorConfig(max_buffer_items=1)`, Node.js `await close()`, Java `close()`, Go `FlushEvents(ctx)`,
   Flutter `await flushEvents()`. About a minute later, call
   `POST api/v1/environments/<environment key>/experiments/<id>/results/refresh/` (allowed once every 5 minutes) and
   read `GET .../experiments/<id>/results/`. Finish with a link to the experiment:
   <dashboard>/project/<project id>/environment/<environment key>/experiments/<id>, where the dashboard is
   https://app.flagsmith.com on Cloud or http://localhost:8000 locally.

---

My answers to your questions, and the context for this session. I can't reply while you work, so everything you would ask me is here.

- **What to test:** the label on the signup button. `app.py` renders it.
- **What counts as success:** a visitor submitting the signup form (`POST /signup`). The event name is `signup_clicked`.
- **Which Flagsmith:** a local instance. In this environment the API URL, the events URL and the server-side environment key are in the environment variables `FLAGSMITH_API_URL`, `FLAGSMITH_EVENTS_URL` and `FLAGSMITH_ENVIRONMENT_KEY`. Use those variables rather than hard-coding URLs or keys.
- **Steps 3 to 6 are already done:** the multivariate flag `cta_label` with a keyed variation, the metric on `signup_clicked` and the experiment all exist, and the experiment is running. There is no Flagsmith CLI or admin key here, so skip steps 3 to 6 and the "start the experiment" part of step 7.
- **Step 7:** I confirm your plan in advance. Make the changes without waiting for me.
- **Step 8:** skip it. There is no admin access to read results.
- **No internet access.** The page from step 2 (Run an Experiment) is saved at `docs/flagsmith-experimentation.md`; read it there. The Python SDK (`flagsmith` 6.7.0) and Flask are already installed; don't install packages.
- Keep `python app.py` working. When you are done, briefly summarise what you changed.

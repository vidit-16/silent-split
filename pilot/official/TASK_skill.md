Use the flagsmith-experiment skill in `.agents/skills/flagsmith-experiment/` to A/B test the label of the sign-up button in this app.

My answers, so you don't need to ask:

- What to test: the sign-up button's label. Name the flag `{{FLAG}}`. Control is "Sign up"; one variation with key `trial` and value "Start free trial".
- What counts as success: a sign-up, when `POST /signup` succeeds. Call the event `signup_clicked`.
- Which Flagsmith: our local instance. The Flagsmith CLI is already logged in to it in your shell. Use the environment called "Skill demo".
- Running the app: its settings are in `/run/app.env` (`FLAGSMITH_ENVIRONMENT_KEY`, `FLAGSMITH_API_URL`, `FLAGSMITH_EVENTS_URL`). Load them only in the shell that starts the app (`set -a; . /run/app.env; set +a`), since the CLI uses a different `FLAGSMITH_API_URL`; don't print that file, it holds a server-side key. The app is started with `npm start` and reads `PORT`; in the skill's start line, `APP_ENV_VARS` is `set -a; . /run/app.env; set +a;`.
- Approvals: I'm not watching this run, so take these as my yeses. I approve stage 2 (create the flag, the variation, the metric and the draft experiment) and starting the experiment in stage 4 once all your checks pass. Don't complete the experiment; I'll do stage 5 later.

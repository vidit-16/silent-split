Changed `server.js` to:
- initialize `@flagsmith/nodejs` from `FLAGSMITH_ENVIRONMENT_KEY`, `FLAGSMITH_API_URL`, and `FLAGSMITH_EVENTS_URL`
- render the signup button label from the `cta_label` multivariate experiment
- record `signup_clicked` on `POST /signup`
- flush and close Flagsmith on shutdown

I also made startup resilient when the env vars are absent, so `npm start` still works.

I sanity-checked syntax and booted the app successfully.

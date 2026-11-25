Done.

- Wired the homepage button label to Flagsmith experiment flag `cta_label` via `getExperimentFlag(...)`, so the exposure is recorded when the page renders.
- Added a stable anonymous visitor ID cookie and reuse it for both the flag exposure and the signup conversion event.
- Recorded `signup_clicked` on `POST /signup` with the same identifier.
- Initialized `@flagsmith/nodejs` from `FLAGSMITH_ENVIRONMENT_KEY`, `FLAGSMITH_API_URL`, and `FLAGSMITH_EVENTS_URL`, and enabled events.
- Kept `npm start` working by making Flagsmith initialization lazy, so the app still boots even if the env vars aren’t set locally.

If you want, I can also add a tiny smoke test for the signup route and homepage rendering.

Done — I wired Launchpad to Flagsmith for both experimentation and conversion tracking.

- `server.js` now initializes `@flagsmith/nodejs` with `FLAGSMITH_ENVIRONMENT_KEY`, `FLAGSMITH_API_URL`, and `FLAGSMITH_EVENTS_URL`.
- The signup CTA label is rendered from the `cta_label` flag, with a safe fallback to `Sign up`.
- `POST /signup` now records the `signup_clicked` conversion event.
- I kept `npm start` working and added clean shutdown handling so buffered events can flush.

If you want, I can also add a tiny smoke test or a local env example file.

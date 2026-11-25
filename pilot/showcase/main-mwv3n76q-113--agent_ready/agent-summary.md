Done.

- Wired the signup CTA label to Flagsmith’s `cta_label` experiment flag in `server.js`.
- Added a stable anonymous visitor ID cookie so exposures and conversions share the same identifier.
- Recorded `signup_clicked` on `POST /signup`.
- Configured the Flagsmith SDK from `FLAGSMITH_ENVIRONMENT_KEY`, `FLAGSMITH_API_URL`, and `FLAGSMITH_EVENTS_URL`.
- Kept `npm start` working by initializing Flagsmith lazily when the env key is present, with a fallback label otherwise.
- Added shutdown flushing via `flagsmith.close()` on `SIGTERM`.

If you want, I can also add a tiny healthcheck or local README note for the required env vars.

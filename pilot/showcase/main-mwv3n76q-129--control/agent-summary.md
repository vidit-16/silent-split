Done.

- Wired the homepage CTA to Flagsmith experiment flag `cta_label`, with a fallback to `Sign up` when env vars are missing.
- Added `signup_clicked` conversion tracking on `POST /signup`.
- Configured the Flagsmith Node SDK from `FLAGSMITH_ENVIRONMENT_KEY`, `FLAGSMITH_API_URL`, and `FLAGSMITH_EVENTS_URL`.
- Kept `npm start` working by lazily creating the Flagsmith client only when the env key is present and closing it on shutdown.

Changed file:
- `server.js:1`

If you want, I can also add a tiny health check or README note showing the required env vars.

Done — I wired Launchpad to Flagsmith for the `cta_label` experiment and conversion tracking.

- `server.js` now creates a server-side `Flagsmith` client using `FLAGSMITH_ENVIRONMENT_KEY`, `FLAGSMITH_API_URL`, and `FLAGSMITH_EVENTS_URL`.
- The homepage button label is now rendered from the `cta_label` experiment flag.
- `POST /signup` now records the `signup_clicked` conversion event.
- I also added graceful shutdown so buffered Flagsmith events are flushed before exit, keeping `npm start` working.

If you want, I can also add a tiny local smoke test or health check for the flag fallback.

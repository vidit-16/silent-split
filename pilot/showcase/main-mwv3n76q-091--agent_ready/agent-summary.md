Done.

- `server.js` now initializes `@flagsmith/nodejs` with `FLAGSMITH_ENVIRONMENT_KEY`, `FLAGSMITH_API_URL`, and `FLAGSMITH_EVENTS_URL`, and enables experimentation events.
- The home page now evaluates `cta_label` with `getExperimentFlag(...)` using a stable visitor ID stored in a cookie, then renders the signup button label from the flag.
- `POST /signup` now records the `signup_clicked` conversion with the same visitor identifier.
- Shutdown now awaits `flagsmith.close()` before exit so buffered events are flushed.
- I also kept `npm start` intact; `node --check server.js` passes.

If you want, I can also add a tiny health/config check for missing Flagsmith env vars.

Done — I wired the signup CTA to Flagsmith and added the conversion event.

- `server.js`: initializes `@flagsmith/nodejs` with `FLAGSMITH_ENVIRONMENT_KEY`, `FLAGSMITH_API_URL`, and `FLAGSMITH_EVENTS_URL`.
- `server.js`: renders the signup button label from the running `cta_label` experiment via `getExperimentFlag(...)`.
- `server.js`: tracks `signup_clicked` on `POST /signup`.
- `server.js`: closes the Flagsmith client on shutdown so buffered events flush cleanly.

I also kept `npm start` compatible with the existing app structure.

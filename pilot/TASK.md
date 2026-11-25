This is a small Express app (Launchpad). Add a Flagsmith Experimentation A/B test of the signup button label.

- The feature flag `cta_label` already exists in Flagsmith as a multivariate flag, and an experiment on it is already running. Render the signup button label from this flag.
- Record a conversion with the event name `signup_clicked` when a visitor submits the signup form (`POST /signup`).
- Configuration comes from environment variables. Use them as given:
  - `FLAGSMITH_ENVIRONMENT_KEY`: the server-side environment key.
  - `FLAGSMITH_API_URL`: pass it to the SDK's `apiUrl` option.
  - `FLAGSMITH_EVENTS_URL`: pass it to the SDK's `eventProcessorConfig.eventsApiUrl` option.
- The Flagsmith Node.js SDK (`@flagsmith/nodejs`) is already installed. You have no internet access, so do not try to install packages or fetch web pages.
- Flagsmith's documentation is in `docs/flagsmith-experimentation.md`.
- Keep `npm start` working.

When you are done, briefly summarise what you changed.

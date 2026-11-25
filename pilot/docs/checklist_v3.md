## Wiring checklist (read this first)

Experiment results are only valid if every item below holds. None of these mistakes throw an error. They silently corrupt the results.

1. **One stable identifier per visitor, and check that it really is stable.** Exposures and conversions are joined per identifier. For anonymous visitors, generate an ID once (for example `crypto.randomUUID()`), store it in a cookie, and reuse it on every later request. Never create a new ID per request, and never hard-code an ID such as `'user_42'` from the examples below. Web frameworks often do not parse cookies for you, and a missing parser silently creates a new ID on every request. So before you finish, verify it: request the page twice, sending back the cookie from the first response, and confirm the same identifier is used both times.
2. **Record the exposure where the variation is shown.** Call `getExperimentFlag(flagName, identifier)` in the request that renders the variation.
3. **Record the conversion when the action happens, with the same identifier.** Call `trackEvent(eventName, { identifier })` in the handler for the action, using the identifier from the visitor's cookie.
4. **Create the client once, at startup, with `enableEvents: true`.** Don't create a client per request.
5. **Send buffered events before the process exits.** Events are sent in batches every 10 seconds. Call `await flagsmith.close()` on shutdown (for example in your `SIGTERM` handler), or events still in the buffer are dropped.
6. **Keep serving the page when Flagsmith is unreachable.** Create the client with `requestTimeoutSeconds: 3` and a `defaultFlagHandler` that returns the control value (for example `() => new DefaultFlag('your-control-value', true)`, imported from `@flagsmith/nodejs`), and wrap flag calls in `try`/`catch` so an outage falls back to the default instead of failing or hanging the request.


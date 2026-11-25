Source: https://docs.flagsmith.com/experimentation/run-an-experiment

# Run an Experiment

Beta

Experimentation is in beta.

Once an experiment is running, Flagsmith serves the variations automatically through the flag. Your application has two jobs:

1.  **Record exposures**: tell Flagsmith when an identity actually experienced a variation.
2.  **Record conversion events**: send the events your metrics aggregate.

## Wiring checklist (read this first)

Experiment results are only valid if every item below holds. None of these mistakes throw an error. They silently corrupt the results.

1. **One stable identifier per visitor.** Exposures and conversions are joined per identifier. For anonymous visitors, generate an ID once (for example `crypto.randomUUID()`), store it in a cookie, and reuse it on every later request. Never create a new ID per request, and never hard-code an ID such as `'user_42'` from the examples below.
2. **Record the exposure where the variation is shown.** Call `getExperimentFlag(flagName, identifier)` in the request that renders the variation.
3. **Record the conversion when the action happens, with the same identifier.** Call `trackEvent(eventName, { identifier })` in the handler for the action, using the identifier from the visitor's cookie.
4. **Create the client once, at startup, with `enableEvents: true`.** Don't create a client per request.
5. **Send buffered events before the process exits.** Events are sent in batches every 10 seconds. Call `await flagsmith.close()` on shutdown (for example in your `SIGTERM` handler), or events still in the buffer are dropped.
6. **Keep serving the page when Flagsmith is unreachable.** Create the client with `requestTimeoutSeconds: 3` and a `defaultFlagHandler` that returns the control value (for example `() => new DefaultFlag('your-control-value', true)`, imported from `@flagsmith/nodejs`), and wrap flag calls in `try`/`catch` so an outage falls back to the default instead of failing or hanging the request.
7. **Check that the identifier really is stable.** Request the page twice, sending back the cookie from the first response, and confirm the same identifier is used both times. Web frameworks often do not parse cookies for you (Express needs `cookie-parser` or reading `req.headers.cookie`), and a missing parser silently creates a new identifier on every request.

## Instrument your application

Users must be [identified](/flagsmith-concepts/identities). Exposures and conversion events are joined per identity, so use the same identifier for flags and events.

### SDK overview

**Node.js**

*   Experimentation support: **`@flagsmith/nodejs` 9.1.0+**. The package was called `flagsmith-nodejs` before 9.0.0.
*   Source code: [https://github.com/Flagsmith/flagsmith-nodejs-client](https://github.com/Flagsmith/flagsmith-nodejs-client)

### Install or upgrade

**Node.js**

```
npm install @flagsmith/nodejs@^9.1.0
```

### Initialise

Enable events when you create the client, with the environment key you already use for flags. Events accept the client-side key and server-side keys.

When self-hosting, also point the SDK at your Flagsmith API and your event ingestion service, as in the commented lines below. Otherwise the SDK sends events to Flagsmith Cloud. If you use the Flagsmith database, set the events URL to your Flagsmith API URL ending in `/api/` instead. See [Self-Hosting and Open Source](/experimentation/self-hosting).

The SDKs buffer events and send them in batches, by default every 10 seconds. Send what is left before your application exits, as shown in each tab.

**Node.js**

```
import { Flagsmith } from '@flagsmith/nodejs';

const flagsmith = new Flagsmith({
    environmentKey: 'YOUR_ENVIRONMENT_KEY',
    enableEvents: true,
    // Self-hosted only:
    // apiUrl: 'https://flagsmith.example.com/api/v1/',
    // eventProcessorConfig: { eventsApiUrl: 'https://events.flagsmith.example.com/' },
});

// Before your application exits
await flagsmith.close();
```

### Record exposures

An exposure is the moment an identity is served a variation; it is what enrols them in the results. Getting the experiment flag evaluates it and records the exposure in one call.

**Node.js**

```
// flagsmith: the client from Initialise
const flag = await flagsmith.getExperimentFlag('checkout_button', 'user_42');
```

The experiment flag call records the exposure as soon as it evaluates the flag, so use it where the user actually experiences the change. If you evaluate in one place and display in another, don't use it. Evaluate with the SDK's normal flag call instead, which records nothing, then record the exposure yourself at the point of display. Only record it for identities enrolled in the experiment:

**Node.js**

```
// flagsmith: the client from Initialise
// Evaluate without recording an exposure
const flag = (await flagsmith.getIdentityFlags('user_42')).getFlag('checkout_button');

// ...later, at the point of display
if (flag.experiment?.inExperiment) {
    flagsmith.trackExposureEvent('checkout_button', { identifier: 'user_42', value: flag.variant });
}
```

Exposures are deduplicated per identity: each identity is counted once, in the variation it saw first, so recording an exposure more than once is safe.

### Track conversions

Send a named event, optionally with a numeric value, traits and metadata. The name must match your metric's event name.

**Node.js**

```
// flagsmith: the client from Initialise
flagsmith.trackEvent('purchase', { identifier: 'user_42', value: 99.5 });
```

The event name is **case-sensitive** and must exactly match the metric's configured event name. Unmatched events are silently ignored. Conversions are attributed post-exposure: an identity's events only count after its first exposure.

### Troubleshooting

The SDKs skip events silently rather than throw. If the **Exposures** panel stays empty, check that:

*   The environment has a [connected warehouse](/experimentation/connect-a-warehouse). The event ingestion service rejects events for environments without one.
*   The user is identified. Exposures without an identity are skipped.
*   Every variation of the flag has a label. Exposures are attributed by label, so a variation without one, for example one created through the API without a `key`, is not counted.
*   The identity is inside the experiment's rollout. Identities outside it are not enrolled and record no exposure.
*   Buffered events were sent before your application exited. See [Initialise](#initialise).
*   Event names match your metrics exactly, including case.
*   Event timestamps are within the accepted window. Events older than 10 days or more than 24 hours in the future are rejected, and a batch over 2 MiB is rejected whole.

To see why an event was skipped, turn on your SDK's debug logging.

## While it runs

*   The flag is locked while the experiment is running.
*   Monitor enrolment on the experiment page's **Exposures** panel to confirm data is arriving.
*   You can edit the rollout from the experiment page, but changing it mid-experiment can affect the statistical validity of your results.
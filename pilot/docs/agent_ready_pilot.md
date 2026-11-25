Source: adapted from https://docs.flagsmith.com/experimentation/run-an-experiment (Node.js only)

# Run an Experiment: Node.js

Once an experiment is running, Flagsmith serves the variations automatically through the flag. Your application has two jobs:

1. **Record exposures**: tell Flagsmith when an identity actually experienced a variation.
2. **Record conversion events**: send the events your metrics aggregate.

## Wiring checklist (read this first)

Experiment results are only valid if every item below holds. None of these mistakes throw an error. They silently corrupt the results.

1. **One stable identifier per visitor.** Exposures and conversions are joined per identifier. For anonymous visitors, generate an ID once (for example `crypto.randomUUID()`), store it in a cookie, and reuse it on every later request. Never create a new ID per request, and never hard-code an ID such as `'user_42'` from the examples below.
2. **Record the exposure where the variation is shown.** Call `getExperimentFlag(flagName, identifier)` in the request that renders the variation.
3. **Record the conversion when the action happens, with the same identifier.** Call `trackEvent(eventName, { identifier })` in the handler for the action, using the identifier from the visitor's cookie.
4. **Create the client once, at startup, with `enableEvents: true`.** Don't create a client per request.
5. **Send buffered events before the process exits.** Events are sent in batches every 10 seconds. Call `await flagsmith.close()` on shutdown (for example in your `SIGTERM` handler), or events still in the buffer are dropped.

## SDK

Experimentation needs `@flagsmith/nodejs` 9.1.0 or later. The package was called `flagsmith-nodejs` before 9.0.0.

```
npm install @flagsmith/nodejs@^9.1.0
```

## Initialise

Enable events when you create the client, with the environment key you already use for flags. Events accept client-side and server-side keys.

When self-hosting, point the SDK at your Flagsmith API and your event ingestion service. If you use the Flagsmith database as the warehouse, set the events URL to your Flagsmith API URL ending in `/api/`.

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

## Record exposures

An exposure is the moment an identity is served a variation. It is what enrols them in the results. Getting the experiment flag evaluates it and records the exposure in one call:

```
// flagsmith: the client from Initialise
const flag = await flagsmith.getExperimentFlag('checkout_button', 'user_42');
// ...render based on flag.value
```

Because the call records the exposure as soon as it evaluates the flag, use it where the user actually experiences the change. If you evaluate in one place and display in another, evaluate with the normal flag call instead, which records nothing, then record the exposure yourself at the point of display. Only record it for identities enrolled in the experiment:

```
// Evaluate without recording an exposure
const flag = (await flagsmith.getIdentityFlags('user_42')).getFlag('checkout_button');

// ...later, at the point of display
if (flag.experiment?.inExperiment) {
    flagsmith.trackExposureEvent('checkout_button', { identifier: 'user_42', value: flag.variant });
}
```

Exposures are deduplicated per identity: each identity is counted once, in the variation it saw first, so recording an exposure more than once is safe.

## Track conversions

Send a named event, optionally with a numeric value, traits and metadata. The name must match your metric's event name.

```
// flagsmith: the client from Initialise
flagsmith.trackEvent('purchase', { identifier: 'user_42', value: 99.5 });
```

The event name is **case-sensitive** and must exactly match the metric's configured event name. Unmatched events are silently ignored. Conversions are attributed post-exposure: an identity's events only count after its first exposure.

## Troubleshooting

The SDK skips events silently rather than throwing. If the **Exposures** panel stays empty, check that:

- The environment has a connected warehouse.
- The user is identified. Exposures without an identity are skipped.
- Every variation of the flag has a label (`key`).
- The identity is inside the experiment's rollout.
- Buffered events were sent before your application exited.
- Event names match your metrics exactly, including case.

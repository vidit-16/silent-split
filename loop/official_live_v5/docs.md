Source: https://docs.flagsmith.com/experimentation/run-an-experiment

# Run an Experiment

Beta

Experimentation is in beta.

Once an experiment is running, Flagsmith serves the variations automatically through the flag. Your application has two jobs:

1.  **Record exposures**: tell Flagsmith when an identity actually experienced a variation.
2.  **Record conversion events**: send the events your metrics aggregate.

## Wiring checklist (read this first)

Experiment results are only valid if every item below holds. Most of these mistakes don't throw an error. They silently corrupt the results.

1. **One stable identifier per visitor, and check that it really is stable.** Exposures and conversions are joined per identifier. For anonymous visitors, generate an ID once (for example `crypto.randomUUID()`), store it in a cookie, and reuse it on every later request. Never create a new ID per request, and never hard-code an ID such as `'user_42'` from the examples below. Web frameworks often do not parse cookies for you, and a missing parser silently creates a new ID on every request. So before you finish, verify it: request the page twice, sending back the cookie from the first response, and confirm the same identifier is used both times.
2. **Record the exposure where the variation is shown.** Call `getExperimentFlag(flagName, identifier)` in the request that renders the variation. It returns a flag object: show `flag.value`, the variation's content, not `flag.variant` (the variation's key) or the object itself.
3. **Record the conversion when the action happens, with the same identifier.** Call `trackEvent(eventName, { identifier })` in the handler for the action, using the identifier from the visitor's cookie. The second argument is an object with the key `identifier`: a bare string or `{ identity }` records the conversion without a visitor.
4. **Create the client once, at startup, with `enableEvents: true`.** Don't create a client per request. Import it as `import { Flagsmith } from '@flagsmith/nodejs'`; there is no default export.
5. **Send buffered events before the process exits.** Events are sent in batches every 10 seconds. Call `await flagsmith.close()` on shutdown (for example in your `SIGTERM` handler), or events still in the buffer are dropped.
6. **Keep serving the page when Flagsmith is unreachable.** Create the client with `requestTimeoutSeconds: 3` and a `defaultFlagHandler` that returns the control value (for example `() => new DefaultFlag('your-control-value', true)`, imported from `@flagsmith/nodejs`), and wrap flag calls in `try`/`catch` so an outage falls back to the default instead of failing or hanging the request.
7. **If you run Flagsmith yourself, pass its events URL as `eventProcessorConfig: { eventsApiUrl }`.** The client doesn't read the events URL under any other name, such as `eventsUrl` or `analyticsUrl`, and sends events to Flagsmith's default host instead. Nothing throws, and nothing reaches your instance.
8. **The page still works when Flagsmith is unreachable.** Give the client a short timeout (for example `requestTimeoutSeconds: 3`) and a `defaultFlagHandler` that returns the control value, and wrap flag calls in `try`/`catch` so a failed call renders the control version instead of an error.
9. **Check that the identifier really is stable.** Request the page twice, sending back the cookie from the first response, and confirm the same identifier is used both times. Web frameworks often do not parse cookies for you (Express needs `cookie-parser` or reading `req.headers.cookie`), and a missing parser silently creates a new identifier on every request.

## Instrument your application

Users must be [identified](/flagsmith-concepts/identities). Exposures and conversion events are joined per identity, so use the same identifier for flags and events.

### SDK overview

**JavaScript**

*   Experimentation support: **`@flagsmith/flagsmith` 12.4.0+**, for browser apps and server-side rendering
*   Source code: [https://github.com/Flagsmith/flagsmith-js-client](https://github.com/Flagsmith/flagsmith-js-client)

**React**

*   Experimentation support: **`@flagsmith/flagsmith` 12.4.0+**
*   Source code: [https://github.com/Flagsmith/flagsmith-js-client](https://github.com/Flagsmith/flagsmith-js-client)

**Python**

*   Experimentation support: **`flagsmith` 6.3.0+**
*   Source code: [https://github.com/Flagsmith/flagsmith-python-client](https://github.com/Flagsmith/flagsmith-python-client)

**Java**

*   Experimentation support: **`flagsmith-java-client` 8.2.0+**
*   Source code: [https://github.com/Flagsmith/flagsmith-java-client](https://github.com/Flagsmith/flagsmith-java-client)

**Node.js**

*   Experimentation support: **`@flagsmith/nodejs` 9.1.0+**. The package was called `flagsmith-nodejs` before 9.0.0.
*   Source code: [https://github.com/Flagsmith/flagsmith-nodejs-client](https://github.com/Flagsmith/flagsmith-nodejs-client)

**Go**

*   Experimentation support: **`flagsmith-go-client/v5` 5.3.0+**
*   Source code: [https://github.com/Flagsmith/flagsmith-go-client](https://github.com/Flagsmith/flagsmith-go-client)

**Flutter**

*   Experimentation support: **`flagsmith` 6.2.0+**
*   Source code: [https://github.com/Flagsmith/flagsmith-flutter-client](https://github.com/Flagsmith/flagsmith-flutter-client)

### Install or upgrade

**JavaScript**

```
npm install @flagsmith/flagsmith@^12.4.0
```

**React**

```
npm install @flagsmith/flagsmith@^12.4.0
```

**Python**

```
pip install "flagsmith>=6.3.0"
```

**Java**

```
<dependency>
    <groupId>com.flagsmith</groupId>
    <artifactId>flagsmith-java-client</artifactId>
    <version>8.2.0</version>
</dependency>
```

**Node.js**

```
npm install @flagsmith/nodejs@^9.1.0
```

**Go**

```
go get github.com/Flagsmith/flagsmith-go-client/v5@v5.3.0
```

**Flutter**

```
flutter pub add flagsmith:^6.2.0
```

### Initialise

Enable events when you create the client, with the environment key you already use for flags. Events accept the client-side key and server-side keys.

When self-hosting, also point the SDK at your Flagsmith API and your event ingestion service, as in the commented lines below. Otherwise the SDK sends events to Flagsmith Cloud. If you use the Flagsmith database, set the events URL to your Flagsmith API URL ending in `/api/` instead. See [Self-Hosting and Open Source](/experimentation/self-hosting).

The SDKs buffer events and send them in batches, by default every 10 seconds. Send what is left before your application exits, as shown in each tab.

**JavaScript**

```
import flagsmith from '@flagsmith/flagsmith';

await flagsmith.init({
    environmentID: 'YOUR_CLIENT_SIDE_ENVIRONMENT_KEY',
    enableEvents: true,
    // Self-hosted only:
    // api: 'https://flagsmith.example.com/api/v1/',
    // eventProcessorConfig: { eventsApiUrl: 'https://events.flagsmith.example.com/' },
});
await flagsmith.identify('user_42');

// Before a server-side render responds, or before the page unloads
await flagsmith.flushEvents();
```

`eventProcessorConfig` requires `enableEvents: true`; `init` throws without it.

**React**

```
import flagsmith from '@flagsmith/flagsmith';
import { FlagsmithProvider } from '@flagsmith/flagsmith/react';

export function App({ children }) {
    return (
        <FlagsmithProvider
            flagsmith={flagsmith}
            options={{
                environmentID: 'YOUR_CLIENT_SIDE_ENVIRONMENT_KEY',
                identity: 'user_42',
                enableEvents: true,
                // Self-hosted only:
                // api: 'https://flagsmith.example.com/api/v1/',
                // eventProcessorConfig: { eventsApiUrl: 'https://events.flagsmith.example.com/' },
            }}
        >
            {children}
        </FlagsmithProvider>
    );
}
```

**Python**

```
from flagsmith import EventProcessorConfig, Flagsmith

flagsmith = Flagsmith(
    environment_key="YOUR_ENVIRONMENT_KEY",
    enable_events=True,
    # Self-hosted only:
    # api_url="https://flagsmith.example.com/api/v1/",
    # event_processor_config=EventProcessorConfig(
    #     events_api_url="https://events.flagsmith.example.com/",
    # ),
)
```

Events still buffered when the interpreter exits are dropped. In short-lived scripts and jobs, pass `max_buffer_items=1` to `EventProcessorConfig` so each event is sent as it is tracked.

**Java**

```
import com.flagsmith.FlagsmithClient;
import com.flagsmith.config.FlagsmithConfig;

FlagsmithClient flagsmith = FlagsmithClient.newBuilder()
    .setApiKey("YOUR_ENVIRONMENT_KEY")
    .withConfiguration(FlagsmithConfig.newBuilder()
        .withEnableEvents(true)
        // Self-hosted only:
        // .baseUri("https://flagsmith.example.com/api/v1/")
        // .eventsUri("https://events.flagsmith.example.com/")
        .build())
    .build();

// Before your application exits
flagsmith.close();
```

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

**Go**

```
import (
    "context"
    "log"
    "time"

    flagsmith "github.com/Flagsmith/flagsmith-go-client/v5"
)

eventsCtx, stopEvents := context.WithCancel(context.Background())

client := flagsmith.NewClient("YOUR_ENVIRONMENT_KEY",
    flagsmith.WithEvents(eventsCtx),
    // Self-hosted only:
    // flagsmith.WithBaseURL("https://flagsmith.example.com/api/v1/"),
    // flagsmith.WithEventsBaseURL("https://events.flagsmith.example.com/"),
)

// Before your application exits
flushCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
defer cancel()
if err := client.FlushEvents(flushCtx); err != nil {
    log.Print(err)
}
stopEvents()
```

**Flutter**

```
import 'package:flagsmith/flagsmith.dart';

final flagsmith = await FlagsmithClient.init(
  apiKey: 'YOUR_CLIENT_SIDE_ENVIRONMENT_KEY',
  config: const FlagsmithConfig(
    enableEvents: true,
    // Self-hosted only:
    // baseURI: 'https://flagsmith.example.com/api/v1/',
    // eventsURI: 'https://events.flagsmith.example.com/',
  ),
);

// Before the app closes, for example when it moves to the background
await flagsmith.flushEvents();
```

### Record exposures

An exposure is the moment an identity is served a variation; it is what enrols them in the results. Getting the experiment flag evaluates it and records the exposure in one call.

**JavaScript**

```
import flagsmith from '@flagsmith/flagsmith'; // the client from Initialise

const flag = flagsmith.getExperimentFlag('checkout_button');
// ...render based on flag.value
```

**React**

```
import { useExperiment, useFlagsmith } from '@flagsmith/flagsmith/react';

function CheckoutButton() {
    const flagsmith = useFlagsmith();
    const flag = useExperiment('checkout_button'); // null until flags load

    return (
        <button onClick={() => flagsmith.trackEvent('purchase', { value: 99.5 })}>
            {flag?.value === 'buy_now' ? 'Buy now' : 'Checkout'}
        </button>
    );
}
```

**Python**

```
# flagsmith: the client from Initialise
flag = flagsmith.get_experiment_flag("checkout_button", identifier="user_42")
```

**Java**

```
import com.flagsmith.models.BaseFlag;

// flagsmith: the client from Initialise
BaseFlag flag = flagsmith.getExperimentFlag("checkout_button", "user_42");
```

**Node.js**

```
// flagsmith: the client from Initialise
const flag = await flagsmith.getExperimentFlag('checkout_button', 'user_42');
```

**Go**

```
// client: the client from Initialise, with the same imports
ctx := context.Background()
ec := flagsmith.NewEvaluationContext("user_42", nil)

flag, err := client.GetExperimentFlag(ctx, "checkout_button", ec)
if err != nil {
    log.Print(err)
}
// ...render based on flag.Value
```

**Flutter**

```
import 'package:flagsmith/flagsmith.dart';

// flagsmith: the client from Initialise
final user = Identity(identifier: 'user_42');
final flag = await flagsmith.getExperimentFlag('checkout_button', user: user);
```

The experiment flag call records the exposure as soon as it evaluates the flag, so use it where the user actually experiences the change. If you evaluate in one place and display in another, don't use it. Evaluate with the SDK's normal flag call instead, which records nothing, then record the exposure yourself at the point of display. Only record it for identities enrolled in the experiment:

**JavaScript**

```
import flagsmith from '@flagsmith/flagsmith'; // the client from Initialise

// Evaluate without recording an exposure
const flag = flagsmith.getAllFlags().checkout_button;

// ...later, at the point of display
if (flag?.experiment?.inExperiment) {
    flagsmith.trackExposureEvent('checkout_button', { value: flag.variant });
}
```

**React**

`useExperiment` records the exposure when the component renders. To record it elsewhere, read the flag with `useFlags` and call `trackExposureEvent` from `useFlagsmith()`, as in the JavaScript tab.

**Python**

```
# flagsmith: the client from Initialise
# Evaluate without recording an exposure
flag = flagsmith.get_identity_flags("user_42").get_flag("checkout_button")

# ...later, at the point of display
if flag.experiment and flag.experiment.in_experiment:
    flagsmith.track_exposure_event("checkout_button", identifier="user_42", value=flag.variant)
```

**Java**

```
import com.flagsmith.models.Flag;

// flagsmith: the client from Initialise
// Evaluate without recording an exposure
Flag flag = (Flag) flagsmith.getIdentityFlags("user_42").getFlag("checkout_button");

// ...later, at the point of display
if (flag.getExperiment() != null && flag.getExperiment().getInExperiment()) {
    flagsmith.trackExposureEvent("checkout_button", "user_42", flag.getVariant());
}
```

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

**Go**

```
// client: the client from Initialise, with the same imports
ctx := context.Background()
ec := flagsmith.NewEvaluationContext("user_42", nil)

// Evaluate without recording an exposure
flags, err := client.GetFlags(ctx, &ec)
if err != nil {
    log.Print(err)
}
flag, err := flags.GetFlag("checkout_button")

// ...later, at the point of display
if flag.Experiment != nil && flag.Experiment.InExperiment {
    err = client.TrackExposureEvent("checkout_button", "user_42", flag.Variant, nil)
}
```

**Flutter**

```
import 'package:flagsmith/flagsmith.dart';

// flagsmith: the client from Initialise
final user = Identity(identifier: 'user_42');

// Evaluate without recording an exposure
final flags = await flagsmith.getFeatureFlags(user: user);
final flag = flags.firstWhere((f) => f.feature.name == 'checkout_button');

// ...later, at the point of display
if (flag.experiment?.inExperiment ?? false) {
  flagsmith.trackExposureEvent('checkout_button', user: user, value: flag.variant);
}
```

Exposures are deduplicated per identity: each identity is counted once, in the variation it saw first, so recording an exposure more than once is safe.

### Track conversions

Send a named event, optionally with a numeric value, traits and metadata. The name must match your metric's event name.

**JavaScript**

```
import flagsmith from '@flagsmith/flagsmith'; // the client from Initialise

flagsmith.trackEvent('purchase', { value: 99.5 });
```

**React**

```
import { useFlagsmith } from '@flagsmith/flagsmith/react';

function BuyButton() {
    const flagsmith = useFlagsmith();
    return <button onClick={() => flagsmith.trackEvent('purchase', { value: 99.5 })}>Buy</button>;
}
```

**Python**

```
# flagsmith: the client from Initialise
flagsmith.track_event("purchase", identifier="user_42", value=99.5)
```

**Java**

```
// flagsmith: the client from Initialise
flagsmith.trackEvent("purchase", "user_42", 99.5, null, null);
```

**Node.js**

```
// flagsmith: the client from Initialise
flagsmith.trackEvent('purchase', { identifier: 'user_42', value: 99.5 });
```

**Go**

```
// client: the client from Initialise, with the same imports
err := client.TrackEvent("purchase", &flagsmith.EventOptions{Identifier: "user_42", Value: 99.5})
if err != nil {
    log.Print(err)
}
```

**Flutter**

```
import 'package:flagsmith/flagsmith.dart';

// flagsmith: the client from Initialise
final user = Identity(identifier: 'user_42');
flagsmith.trackEvent('purchase', user: user, value: 99.5);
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
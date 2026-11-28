# Node.js (`@flagsmith/nodejs` 9.1.0 or later)

```js
import { DefaultFlag, Flagsmith } from '@flagsmith/nodejs';

// Once, at startup.
const flagsmith = new Flagsmith({
  environmentKey: process.env.FLAGSMITH_ENVIRONMENT_KEY,       // server-side key
  apiUrl: process.env.FLAGSMITH_API_URL,                       // self-hosted: http://host:8000/api/v1/
  enableEvents: true,
  eventProcessorConfig: { eventsApiUrl: process.env.FLAGSMITH_EVENTS_URL }, // self-hosted only; read from here only
  requestTimeoutSeconds: 3,
  defaultFlagHandler: (name) => (name === 'FLAG' ? new DefaultFlag('CONTROL', true) : new DefaultFlag(undefined, false)),
});
process.on('SIGTERM', async () => { await flagsmith.close(); process.exit(0); });
```

`eventProcessorConfig` without `enableEvents: true` throws. Options named `eventsUrl`, `analyticsUrl` or
`environmentUrls` are ignored silently, so events go to the default host.

Exposure, in the request that renders the variation:

```js
let label = 'CONTROL';
try { label = (await flagsmith.getExperimentFlag('FLAG', visitorId)).value ?? 'CONTROL'; } catch {}
```

`.value` is the variation's content; `.variant` is its key. Render `.value`.

Conversion, in the success handler, with the same `visitorId`:

```js
flagsmith.trackEvent('EVENT', { identifier: visitorId });
```

Identifier from a cookie without a parser:

```js
const id = /(?:^|;\s*)vid=([^;]+)/.exec(req.headers.cookie ?? '')?.[1] ?? crypto.randomUUID();
res.setHeader('Set-Cookie', `vid=${id}; Path=/; HttpOnly; SameSite=Lax`);
```

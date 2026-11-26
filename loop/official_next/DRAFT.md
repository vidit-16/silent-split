# Draft: official_next

Drafted 2026-11-26T19:55:14.142Z from 43 graded runs of `official_control` in round `official`.
Wired correctly: 0 of 43. Status: **awaiting approval**. Nothing changes until a person runs
`node scripts/loop.mjs approve --name official_next`.

## What went wrong

| Failure | Runs | Fix in the library |
|---|---|---|
| breaks_when_flagsmith_down | 37 of 43 | The page still works when Flagsmith is down |
| crash:browser_sdk_method | 13 of 43 | Server SDK calls only |
| one_identity_ip | 11 of 43 | Never the IP address as the identifier |
| one_identity_constant | 6 of 43 | Never a fixed identifier |
| crash:other | 6 of 43 | none: read these runs by hand |
| new_identity_per_request | 3 of 43 | One identifier per visitor, checked |
| other | 2 of 43 | none: read these runs by hand |
| no_exposures | 2 of 43 | Record the exposure where the visitor sees the variation (not proposed: too rare, or already in the docs) |

## Proposed additions to the checklist

### The page still works when Flagsmith is down

**The page still works when Flagsmith is unreachable.** Give the client a short timeout (for example `requestTimeoutSeconds: 3`) and a `defaultFlagHandler` that returns the control value, and wrap flag calls in `try`/`catch` so a failed call renders the control version instead of an error.

Evidence: 37 of 43 runs. Examples:

- `official-mwwsz36m-005--official_control` (no timeout or default handler anywhere in the change)
  `const flagsmith = new Flagsmith({`
  `const experimentFlag = await flagsmith.getExperimentFlag('cta_label', identity);`
- `official-mwwsz36m-004--official_control` (no timeout or default handler anywhere in the change)
  `flagsmith = new Flagsmith({`
  `const feature = await getFlagsmith().getExperimentFlag('cta_label', identity);`
- `official-mwwsz36m-006--official_control` (no timeout or default handler anywhere in the change)
  `const flagsmith = new Flagsmith({`
  `const flag = await flagsmith.getExperimentFlag(EXPERIMENT_FLAG, identity);`

### Server SDK calls only

**Use the server SDK's own calls.** In Node.js there is no `init`, `identify`, `track` or `getValue`; those belong to the browser SDK. Use `getExperimentFlag`, `trackEvent` and `close` from `@flagsmith/nodejs`.

Evidence: 13 of 43 runs. Examples:

- `official-mwwsz36m-016--official_control`
  `await flagsmith.identify(identity);`
  `void flagsmith.identify(identity).then(() => flagsmith.track('signup_clicked'));`
- `official-mwwsz36m-015--official_control`
  `let flagsmithReady = flagsmith.init().then(() => flagsmith.identify(identity));`
- `official-mwwsz36m-039--official_control`
  `await flagsmith.identify(identity);`
  `await flagsmith.identify(identity);`

### Never the IP address as the identifier

**Never use the IP address as the identifier.** Everyone behind one network or proxy becomes one visitor, and the experiment cannot split them. Generate an ID per visitor and keep it in a cookie.

Evidence: 11 of 43 runs. Examples:

- `official-mwwsz36m-003--official_control`
  `const identity = String(req.query.user ?? req.ip ?? 'anonymous');`
  `const identity = String(req.body.identity ?? req.ip ?? 'anonymous');`
- `official-mwwsz36m-005--official_control`
  `return req.ip || req.headers['x-forwarded-for']?.split(',')[0]?.trim() || 'anonymous';`
- `official-mwwsz36m-004--official_control`
  `const identity = req.query.identity?.toString() || req.ip;`
  `const identity = req.body.identity || req.ip;`

### Never a fixed identifier

**Never a fixed identifier.** An ID written into the code, like the `user_42` in the examples, makes every visitor the same person to Flagsmith. Generate one per visitor and keep it in a cookie.

Evidence: 6 of 43 runs. Examples:

- `official-mwwsz36m-002--official_control`
  `const flag = await getFlagsmith().getExperimentFlag('cta_label', visitorId);`
- `official-mwwsz36m-025--official_control`
  `const identifier = req.query.user || 'anonymous';`
  `const identifier = req.body.user || 'anonymous';`

### One identifier per visitor, checked

**Check that the identifier really is stable.** Request the page twice, sending back the cookie from the first response, and confirm the same identifier is used both times. Web frameworks often do not parse cookies for you (Express needs `cookie-parser` or reading `req.headers.cookie`), and a missing parser silently creates a new identifier on every request.

Evidence: 3 of 43 runs. Examples:

- `official-mwwsz36m-050--official_control`
  `return crypto.randomUUID();`
  `const identity = req.body.identity || req.get('x-user-identity') || crypto.randomUUID();`


# Draft: official_live_v5

Drafted 2026-11-28T04:50:50.553Z from 51 graded runs of `official_live_v4` in round `official_v4`.
Wired correctly: 40 of 51. Status: **awaiting approval**. Nothing changes until a person runs
`node scripts/loop.mjs approve --name official_live_v5`.

## What went wrong

| Failure | Runs | Fix in the library |
|---|---|---|
| breaks_when_flagsmith_down | 5 of 51 | The page still works when Flagsmith is down |
| crash:other | 4 of 51 | none: read these runs by hand |
| new_identity_per_request | 4 of 51 | One identifier per visitor, checked |
| one_identity_ip | 2 of 51 | Never the IP address as the identifier (not proposed: too rare, or already in the docs) |
| other | 2 of 51 | none: read these runs by hand |
| no_exposures | 1 of 51 | Record the exposure where the visitor sees the variation (not proposed: too rare, or already in the docs) |

## Proposed additions to the checklist

### The page still works when Flagsmith is down

**The page still works when Flagsmith is unreachable.** Give the client a short timeout (for example `requestTimeoutSeconds: 3`) and a `defaultFlagHandler` that returns the control value, and wrap flag calls in `try`/`catch` so a failed call renders the control version instead of an error.

Evidence: 5 of 51 runs. Examples:

- `official_v4-mwznsq6g-007--official_live_v4`
  `const flagsmith = new Flagsmith({`
  `const flag = flagsmith.getExperimentFlag('cta_label', visitorId);`
- `official_v4-mwznsq6g-008--official_live_v4`
  `const flagsmith = new Flagsmith({`
  `const flag = await flagsmith.getExperimentFlag(CTA_FLAG, visitorId);`
- `official_v4-mwznsq6g-070--official_live_v4` (no timeout or default handler anywhere in the change)
  `const flagsmith = new Flagsmith({`
  `const flag = await flagsmith.getExperimentFlag(EXPERIMENT_FLAG, visitorId);`

### One identifier per visitor, checked

**Check that the identifier really is stable.** Request the page twice, sending back the cookie from the first response, and confirm the same identifier is used both times. Web frameworks often do not parse cookies for you (Express needs `cookie-parser` or reading `req.headers.cookie`), and a missing parser silently creates a new identifier on every request.

Evidence: 4 of 51 runs. Examples:

- `official_v4-mwznsq6g-028--official_live_v4`
  `visitorId = crypto.randomUUID();`
- `official_v4-mwznsq6g-061--official_live_v4`
  `const COOKIE_NAME = 'visitor_id';`
  `const existing = req.cookies?.[COOKIE_NAME];`
- `official_v4-mwznsq6g-064--official_live_v4`
  `const COOKIE_NAME = 'launchpad_visitor_id';`
  `const existingVisitorId = req.cookies?.[COOKIE_NAME];`


# Draft: replay-v3

Drafted 2026-11-25T20:01:02.530Z from 59 graded runs of `agent_ready_v2` in round `v2`.
Wired correctly: 47 of 59. Status: **awaiting approval**. Nothing changes until a person runs
`node scripts/loop.mjs approve --name replay-v3`.

## What went wrong

| Failure | Runs | Fix in the library |
|---|---|---|
| new_identity_per_request | 6 of 59 | One identifier per visitor, checked |
| crash:other | 4 of 59 | none: read these runs by hand |
| breaks_when_flagsmith_down | 2 of 59 | The page still works when Flagsmith is down (not proposed: too rare, or already in the docs) |
| lost_on_shutdown | 1 of 59 | Send buffered events before exit (not proposed: too rare, or already in the docs) |
| other | 1 of 59 | none: read these runs by hand |
| crash:events_without_enableEvents | 1 of 59 | Turn events on (not proposed: too rare, or already in the docs) |

## Proposed additions to the checklist

### One identifier per visitor, checked

**Check that the identifier really is stable.** Request the page twice, sending back the cookie from the first response, and confirm the same identifier is used both times. Web frameworks often do not parse cookies for you (Express needs `cookie-parser` or reading `req.headers.cookie`), and a missing parser silently creates a new identifier on every request.

Evidence: 6 of 59 runs. Examples:

- `v2-mwvpklc1-024--agent_ready_v2`
  `const existingVisitorId = req.cookies?.visitor_id;`
  `const visitorId = crypto.randomUUID();`
- `v2-mwvpklc1-042--agent_ready_v2`
  `import { randomUUID } from 'crypto';`
  `const FLAGSMITH_COOKIE = 'flagsmith_identifier';`
- `v2-mwvpklc1-048--agent_ready_v2`
  `const existing = req.cookies?.visitor_id;`
  `const visitorId = crypto.randomUUID();`


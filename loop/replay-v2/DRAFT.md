# Draft: replay-v2

Drafted 2026-11-25T20:00:55.480Z from 54 graded runs of `agent_ready` in round `main`.
Wired correctly: 54 of 54. Status: **awaiting approval**. Nothing changes until a person runs
`node scripts/loop.mjs approve --name replay-v2`.

## What went wrong

| Failure | Runs | Fix in the library |
|---|---|---|
| breaks_when_flagsmith_down | 47 of 54 | The page still works when Flagsmith is down |
| lost_on_shutdown | 1 of 54 | Send buffered events before exit (not proposed: too rare, or already in the docs) |

## Proposed additions to the checklist

### The page still works when Flagsmith is down

**The page still works when Flagsmith is unreachable.** Give the client a short timeout (for example `requestTimeoutSeconds: 3`) and a `defaultFlagHandler` that returns the control value, and wrap flag calls in `try`/`catch` so a failed call renders the control version instead of an error.

Evidence: 47 of 54 runs. Examples:

- `main-mwv3n76q-011--agent_ready` (no timeout or default handler anywhere in the change)
  `const flagsmith = new Flagsmith({`
  `const flag = await flagsmith.getExperimentFlag('cta_label', visitorId);`
- `main-mwv3n76q-016--agent_ready` (no timeout or default handler anywhere in the change)
  `const flagsmith = new Flagsmith({`
  `const flag = await flagsmith.getExperimentFlag(CTA_FLAG, visitorId);`
- `main-mwv3n76q-024--agent_ready` (no timeout or default handler anywhere in the change)
  `const flagsmith = new Flagsmith({`
  `const flag = await flagsmith.getExperimentFlag('cta_label', visitorId);`


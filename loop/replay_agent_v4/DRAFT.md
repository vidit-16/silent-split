# Draft: replay_agent_v4

Drafted 2026-11-28T13:07:16.279Z from 50 graded runs of `official_live_checklist` in round `official`.
Wired correctly: 33 of 50. Status: **awaiting approval**. Nothing changes until a person runs
`node scripts/loop.mjs approve --name replay_agent_v4`.

## What went wrong

| Failure | Runs | Fix in the library |
|---|---|---|
| breaks_when_flagsmith_down | 8 of 50 | The page still works when Flagsmith is down |
| no_exposures | 6 of 50 | Record the exposure where the visitor sees the variation |
| other | 4 of 50 | none: read these runs by hand |
| new_identity_per_request | 4 of 50 | One identifier per visitor, checked |
| crash:other | 4 of 50 | none: read these runs by hand |

## Proposed additions to the checklist

### The page still works when Flagsmith is down

**The page still works when Flagsmith is unreachable.** Give the client a short timeout (for example `requestTimeoutSeconds: 3`) and a `defaultFlagHandler` that returns the control value, and wrap flag calls in `try`/`catch` so a failed call renders the control version instead of an error.

Evidence: 8 of 50 runs. Examples:

- `official-mwwsz36m-040--official_live_checklist`
  `const flagsmith = new Flagsmith({`
  `const flag = await flagsmith.getExperimentFlag(CTA_LABEL_FLAG, identity);`
- `official-mwwsz36m-041--official_live_checklist`
  `flagsmith = new Flagsmith({`
  `const flag = await client.getExperimentFlag('cta_label', visitorId);`
- `official-mwwsz36m-045--official_live_checklist` (no timeout or default handler anywhere in the change)
  `const flagsmith = new Flagsmith({`
  `const flag = await flagsmith.getExperimentFlag(CTA_FLAG, visitorId);`

### Record the exposure where the visitor sees the variation

**Record the exposure where the visitor sees the variation.** Read the flag with `getExperimentFlag(...)` (or call `trackExposureEvent`) in the code that renders it, with events enabled, so Flagsmith knows who saw which version.

Evidence: 6 of 50 runs. Examples:


### One identifier per visitor, checked

**Check that the identifier really is stable.** Request the page twice, sending back the cookie from the first response, and confirm the same identifier is used both times. Web frameworks often do not parse cookies for you (Express needs `cookie-parser` or reading `req.headers.cookie`), and a missing parser silently creates a new identifier on every request.

Evidence: 4 of 50 runs. Examples:

- `official-mwwsz36m-022--official_live_checklist`
  `const ID_COOKIE = 'visitor_id';`
  `const existing = req.cookies?.[ID_COOKIE];`
- `official-mwy8caub-004--official_live_checklist`
  `const COOKIE_NAME = 'visitor_id';`
  `const existingVisitorId = req.cookies?.[COOKIE_NAME];`
- `official-mwy8caub-025--official_live_checklist`
  `const existingIdentity = req.cookies?.visitor_id;`
  `const newIdentity = crypto.randomUUID();`

## Proposals from gpt-6-luna (3 runs, not added to docs.md)

It read the page, 50 runs (17 failed) with their diffs and grader results, and the SDK source.

### Run 1 (72 s)

- **Render the experiment variant, not the flag value**: For a Node.js experiment flag, render the assigned treatment from `flag.variant`; `flag.value` is the feature's configured value and is not the variant key. Keep a control fallback for cases where no experiment variant is returned.
  Failure: The app rendered `flag.value` instead of the assigned variant, so the grader found that visitors did not consistently see a stable experiment variant.
  Runs: `official-mwwsz36m-022--official_live_checklist`, `official-mwy8caub-034--official_live_checklist`, `official-mwwsz36m-059--official_live_checklist`
  `return flag.value || 'Sign up';`
  `ctaLabel = flag?.value ?? CTA_CONTROL;`
  `ctaLabel = flag?.value ?? CTA_CONTROL;`
  SDK checked: /opt/fixture/node_modules/@flagsmith/nodejs/sdk/models.ts, /opt/fixture/node_modules/@flagsmith/nodejs/sdk/index.ts

### Run 2 (64 s)

No proposals written (exit code 0). See `loop/replay_agent_v4/agent-2/codex.jsonl`.

### Run 3 (82 s)

No proposals written (exit code 0). See `loop/replay_agent_v4/agent-3/codex.jsonl`.


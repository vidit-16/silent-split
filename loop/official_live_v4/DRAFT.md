# Draft: official_live_v4

Drafted 2026-11-27T10:04:38.785Z from 50 graded runs of `official_live_checklist` in round `official`.
Wired correctly: 33 of 50. Status: **awaiting approval**. Nothing changes until a person runs
`node scripts/loop.mjs approve --name official_live_v4`.

## What went wrong

| Failure | Runs | Fix in the library |
|---|---|---|
| breaks_when_flagsmith_down | 8 of 50 | The page still works when Flagsmith is down |
| no_exposures | 6 of 50 | Record the exposure where the visitor sees the variation |
| other | 4 of 50 | none: read these runs by hand |
| new_identity_per_request | 4 of 50 | One identifier per visitor, checked |
| crash:other | 4 of 50 | none: read these runs by hand |

(Note added by hand: rows count runs out of all 50, so a run can be in more than one row, and a wired
run that broke when Flagsmith was down is counted too.)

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

(Note added by hand: the loop found no line to quote here. The code these 6 runs share is under
"Added by hand: item 7" below.)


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


## Edits by hand (suggested, for the approver to accept or change)

The loop's own output is kept as `docs.loop.md`. `docs.md` is the suggested version: the v3 page with
the changes below and nothing else.

**Dropped: all three proposals above.** Each one is already in the checklist in other words: items 6,
2 and 1. The library only skips an item when its exact text is in the page, so it missed them. The
agents in these runs had those items and didn't follow them; repeating them would make the list
longer without saying anything new.

**Added by hand: item 7, the events URL (6 of 50 runs).** The library has no fix for this. Every run
with no exposures passed `FLAGSMITH_EVENTS_URL` under an option the Node.js SDK doesn't read
(`eventsUrl` in 4, `analyticsUrl`, `environmentUrls.events`), so events went to Flagsmith's default
host (`https://events.api.flagsmith.com/` in `@flagsmith/nodejs` 9.5.0), which the sandbox can't reach. All 33 wired runs used `eventProcessorConfig: { eventsApiUrl }`, which the page shows only as a
commented-out line. This matters only when Flagsmith is self-hosted.

- `official-mwy8caub-027--official_live_checklist`: `eventsUrl: FLAGSMITH_EVENTS_URL,`
- `official-mwy8caub-039--official_live_checklist`: `analyticsUrl: process.env.FLAGSMITH_EVENTS_URL,`
- `official-mwy8caub-000--official_live_checklist`: `events: FLAGSMITH_EVENTS_URL,` (inside `environmentUrls`)

**Tightened by hand: items 2, 3 and 4, from the 8 runs the library couldn't classify.** Two runs each,
so weaker evidence. The page's Node.js example stops at `const flag = await flagsmith.getExperimentFlag(...)`
and never shows using it.

- Item 2, use `flag.value` (2 runs): one rendered `flag?.variant`, which in this SDK is the
  variation's key, not its content; one rendered the flag object itself. Neither showed visitors the
  variations' labels. All 32 wired runs that read the flag used `.value`.
  `official-mwwsz36m-000--official_live_checklist`, `official-mwwsz36m-058--official_live_checklist`.
- Item 3, the key is `identifier` (2 runs): `trackEvent('signup_clicked', visitorId)` and
  `trackEvent('signup_clicked', { identity })` sent sign-ups with no visitor.
  `official-mwy8caub-022--official_live_checklist`, `official-mwy8caub-023--official_live_checklist`.
- Item 4, the import is a named export (2 runs): `import Flagsmith from ...` and
  `import { FlagsmithClient } from ...` crashed at startup. All 33 wired runs imported `{ Flagsmith }`.
  `official-mwy8caub-018--official_live_checklist`, `official-mwy8caub-040--official_live_checklist`.

**Corrected by hand: the line above the checklist.** v3 said "None of these mistakes throw an error".
Item 4's mistake does: a default import fails at startup, as it did in the two runs above. It now says
"Most of these mistakes don't throw an error".

**Checked against the SDK** (`@flagsmith/nodejs` 9.5.0, the fixture's version): the events URL
defaults as above when `eventProcessorConfig.eventsApiUrl` is missing; `trackEvent` reads only
`opts.identifier`, so anything else sends the event with no identifier; the package exports `Flagsmith`
by name and has no default export. `analyticsUrl` belongs to the SDK's flag-analytics processor; the
client's own options don't include it, so it is ignored there too.

**Not addressed:** one run counted as crashed made one identity too many
(21 identities for 20 visitors); one run's report said it had not edited anything when it had.

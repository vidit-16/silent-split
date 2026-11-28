# Upstream PR draft (not opened)

Target: `Flagsmith/flagsmith`, branch `main`, one file: `docs/docs/experimentation/run-an-experiment.mdx`.
The changed file is `upstream/run-an-experiment.mdx` (25 lines added, nothing else touched; passes the
repo's `prettier@3.4.2 --check`). `run-an-experiment.orig.mdx` is the page as of `141b97fe8b`
(23 Nov 2026), the version every round tested against.

Placeholder to fill before opening: `{{repo}}` (public link to this repository).

---

**Title:** `docs(experimentation): Prevent silently invalid experiments with a wiring checklist`

---

- [x] I have read the [Contributing Guide](/Flagsmith/flagsmith/blob/main/CONTRIBUTING.md).
- [x] I have added information to `docs/` if required so people know about the feature.
- [x] I have filled in the "Changes" section below.
- [x] I have filled in the "How did you test this code" section below.

## Changes

When a coding agent wires up an experiment from "Run an experiment", the most common outcome is an app that
works, records exposures and conversions, and produces results that mean nothing: every visitor gets the same
identifier (`user_42` from the examples, or the server's IP), or a new one per request. Nothing throws, so
neither the agent nor the developer notices.

- Add a six-item "Wiring checklist" before "Instrument your application": a stable identifier per visitor and how
  to check it, where to record exposures and conversions, one client with events enabled, flushing on shutdown, and
  falling back to the control value when Flagsmith is unreachable.
- Every SDK tab and example is left as it is.

Review effort: 1/5 (docs only, one inserted section).

## How did you test this code?

Docs only. I A/B tested the page itself on coding agents, using Flagsmith Experimentation to assign each agent run a
version of the docs and to analyse the results. Each run: a fresh sandbox with a small Node.js app, an agent (Codex
CLI, `gpt-5.4-mini`) told to add an experiment, then a grader that sends 20 scripted visitors through the app and
checks what reached Flagsmith. "Wired correctly" means each visitor got their own stable identity with an exposure,
and conversions were attributed to the right visitor.

**With Flagsmith's own "Set up an experiment with a coding agent" prompt**, unchanged, pointing at this page:

| Page | Runs | Wired correctly | Still serves the page when Flagsmith is down |
| --- | --- | --- | --- |
| Today's page | 64 | 0 (0–6%) | 9 |
| Today's page + this checklist (this PR) | 50 | 33 (52–78%) | 42 |

Of the 39 runs on today's page that looked fine, 17 used the IP address as the identity, 11 an identifier the agent
made up, and 3 a new identity per request. 16 others called browser-SDK methods that don't exist in
`flagsmith-nodejs`. Flagsmith's analysis (experiment with these two arms): checks passed +180% (interval +136% to
+225%); "still serves the page when Flagsmith is down" +497% (+125% to +869%, chance to win 99.6%); input tokens
+2.8% (−8.9% to +14.4%), not a clear change. On the primary metric it gives no verdict, because today's page had no
successes and it needs at least five per arm.

This isn't a full fix: with every SDK tab kept, 17 of 50 runs still failed, against 4 of 52 when the page shows only
the Node.js SDK.

**The checklist itself** came out of earlier rounds with a shorter task and a Node-only cut of this page, each
analysed by Flagsmith Experimentation. The final round compared this version with the first five-item checklist: it
kept the wiring rate (48/52 vs 59/70, lift +9.5%, interval −4.6% to +23.7%) and raised "still serves the page when
Flagsmith is down" from 13/70 to 52/52 (lift +438%, chance to win 99.9%), from the self-check in item 1 and item 6.

Protocols were committed before each round, and every run's code, diff and grade is in {{repo}}.

**Not in this diff: a note for self-hosted setups.** The examples show the events URL only as a commented-out
`eventProcessorConfig: { eventsApiUrl }` line under "Self-hosted only". Against a self-hosted Flagsmith, 6 of the 50
runs with this checklist passed it under names the Node.js SDK doesn't read (`eventsUrl`, `analyticsUrl`,
`environmentUrls.events`), so events went to the default host and never arrived. A follow-up round compared this
checklist with one that adds an item naming the exact option: runs with no events went from 6 of 51 to 1 of 51. The round as a whole
(40/51 vs 34/51 wired, chance to win 88.6%) didn't clear the 95% bar we set before running it, so that item is not
part of this PR. If it's useful, a one-line note after the snippet could say that the SDK reads the events URL only
from `eventProcessorConfig.eventsApiUrl`.

**Limits worth knowing before merging:**

- Only Node.js apps and one small model were tested. A frontier model (`gpt-6.2-sol`) wired 19 of 20 correctly on
  today's page, so this mostly helps smaller models and the developers using them.
- Items 1, 4, 5 and 6 name `flagsmith-nodejs` APIs. If you'd rather have them per SDK under the existing tabs, or
  replace `user_42` in the examples instead of warning about it, I'm happy to rework it, though those versions are
  untested.

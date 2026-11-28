# Upstream PR (opened: https://github.com/Flagsmith/flagsmith/pull/9174, issue #9173)

Target: `Flagsmith/flagsmith`, branch `main`, one file: `docs/docs/experimentation/run-an-experiment.mdx`.
The changed file is `upstream/run-an-experiment.mdx` (42 lines added, 2 changed; passes `prettier@3.4.2 --check`
with the docs' Prettier settings: print width 120, prose wrap always, single quotes, tab width 4).
`run-an-experiment.orig.mdx` is the page as of `141b97fe8b` (23 Nov 2026), the version every round tested against.

---

**Title:** `docs(experimentation): Add a wiring checklist to Run an Experiment`

---

- [x] I have read the [Contributing Guide](/Flagsmith/flagsmith/blob/main/CONTRIBUTING.md).
- [x] I have added information to `docs/` if required so people know about the feature.
- [x] I have filled in the "Changes" section below.
- [x] I have filled in the "How did you test this code" section below.

## Changes

Closes #ISSUE

- Adds a six-item "Wiring checklist" before "Instrument your application", with no SDK code: one stable identifier per
  visitor, get the experiment flag for that identifier where the variation is shown, track conversions with the same
  identifier, one client created at startup with events enabled (and the events URL when self-hosting), close or flush
  on shutdown, and a timeout plus a default value so the page still renders when Flagsmith is down.
- In "Initialise", the Node.js and Python examples get a request timeout and a default flag handler that returns the
  control value. The Node.js tab notes that the events URL is only read from `eventProcessorConfig.eventsApiUrl`; the
  Python tab notes that `event_processor_config` takes an `EventProcessorConfig` (not a `dict`) and that `DefaultFlag`
  is imported from `flagsmith.models`. The Node.js shutdown comment mentions a `SIGTERM` handler.
- The other tabs and examples are unchanged.

Why: I gave Flagsmith's "Set up an experiment with a coding agent" prompt, pointing at this page, to coding agents and
ran what they built.

- With every model I tried, most apps built from today's page stopped serving when Flagsmith was unreachable. With the
  checklist, most kept serving.
- One small model, `gpt-5.4-mini`, almost never wired the experiment correctly from today's page (0 of 64 in Node.js).
  25 apps crashed or returned errors. The other 39 looked fine but measured nothing useful: 17 used the IP address as
  the identity, 11 a fixed identifier, 3 a new identity per request, and 8 had other mistakes (5 recorded no exposures). With the checklist, 33 of 50. Two newer small models
  already wired correctly from today's page, and the checklist didn't change that.

## How did you test this code?

Docs only, A/B tested on coding agents with Flagsmith Experimentation assigning each run a version of the page. Each
run: a fresh sandbox with a small web app, Codex CLI with the prompt unchanged; then a grader sends 20 scripted visitors
through the app against a self-hosted Flagsmith and checks what arrived. "Wired correctly" means each visitor got their
own stable identity with an exposure, and conversions went to the right visitor. A separate check stops Flagsmith and
requests the page again.

| Model, app | Page | Runs | Wired correctly | Still served with Flagsmith down |
| --- | --- | --- | --- | --- |
| `gpt-5.4-mini`, Node.js | Today's page | 64 | 0 | 9 |
| | + checklist | 50 | 33 | 42 |
| `gpt-5.4-mini`, Python | Today's page | 48 | 3 | 3 |
| | + checklist | 62 | 39 | 51 |
| `gpt-6-luna`, Node.js | Today's page | 51 | 45 | 7 |
| | + checklist | 71 | 59 | 65 |
| `gpt-reserve`, Node.js | Today's page | 50 | 33 | 13 |
| | + checklist | 55 | 41 | 46 |

Flagsmith's analysis: for the two newer models, the checklist had a 99.1% and 99.7% chance to be best on "still served
with Flagsmith down", and no clear effect on wiring. It gave no verdict on wiring for `gpt-5.4-mini` (today's page had
too few successes in Node.js; the Python round stopped at its run cap with 48 runs on today's page). Apps that crashed
or returned errors went from 0 to 4 and from 4 to 6 on the newer models, which counts against the checklist.

Protocols, every run's diff and grade, and the full results are in https://github.com/vidit-16/silent-split.

Limits:

- The tested checklist named the SDK calls inline. Here they are moved into each SDK's tab to keep the page
  language-neutral, and that wording has not been re-run.
- Small models only, one agent harness, one small app per language, scripted visitors, self-hosted Flagsmith. A larger
  model (`gpt-6.2-sol`) wired 19 of 20 from today's page on a shorter task.
- Even with the checklist, 17 of 50 `gpt-5.4-mini` Node.js runs still failed. On self-hosted, 6 of those 50 sent their
  events to the default host because they passed the events URL under names the SDK doesn't read; that's what the
  Node.js note is for.

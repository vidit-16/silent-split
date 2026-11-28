# Upstream PR draft (not opened)

Target: `Flagsmith/flagsmith`, branch `main`, one file: `docs/docs/experimentation/run-an-experiment.mdx`.
The changed file is `upstream/run-an-experiment.mdx` (42 lines added, 2 changed; passes `prettier@3.4.2 --check`
with the docs' Prettier settings: print width 120, prose wrap always, single quotes, tab width 4).
`run-an-experiment.orig.mdx` is the page as of `141b97fe8b` (23 Nov 2026), the version every round tested against.

Placeholder to fill before opening: `<REPO_URL>` (public link to this repository).

---

**Title:** `docs(experimentation): Add a wiring checklist to Run an Experiment`

---

- [x] I have read the [Contributing Guide](/Flagsmith/flagsmith/blob/main/CONTRIBUTING.md).
- [x] I have added information to `docs/` if required so people know about the feature.
- [x] I have filled in the "Changes" section below.
- [x] I have filled in the "How did you test this code" section below.

## Changes

- Add a six-item "Wiring checklist" before "Instrument your application". It says what to do, without SDK code: one
  stable identifier per visitor (and how to check it), get the experiment flag for that identifier where the variation
  is shown, track conversions with the same identifier, one client created at startup with events enabled (and the
  events URL when self-hosting), close or flush on shutdown, and a timeout plus a default value so the page still
  renders when Flagsmith is down.
- Under "Initialise", the Node.js and Python examples gain a request timeout and a default flag handler that returns the
  control value, with the imports they need. The Node.js tab adds one line saying the events URL is read only from
  `eventProcessorConfig.eventsApiUrl`; the Python tab adds one line saying `event_processor_config` takes an
  `EventProcessorConfig` (not a `dict`) and that `DefaultFlag` comes from `flagsmith.models`.
- Nothing else changes. The other tabs and examples are as they were.

Why: we gave Flagsmith's own coding-agent prompt, pointing at this page, to coding agents and ran what they built.
Two things came out.

- On every model we tried, most apps built from today's page stopped serving when Flagsmith was unreachable: 3 of 48,
  7 of 51 and 13 of 50 still served. With the checklist: 51 of 62, 65 of 71 and 46 of 55.
- One small model, `gpt-5.4-mini`, almost never wired the experiment correctly: 0 of 64 in Node.js, 3 of 48 in Python.
  The apps ran and sent events, but the results meant nothing: of the 39 Node.js apps that looked fine, 17 used the IP
  address as the identity, 11 a fixed identifier and 3 a new identity per request. With the checklist: 33 of 50 and
  39 of 62. Two newer small models already wired correctly from today's page, and the checklist didn't change that.

## How did you test this code?

Docs only. I A/B tested the page on coding agents, using Flagsmith Experimentation to assign each run a version of the
page and to analyse the results. Each run: a fresh sandbox with a small web app, Codex CLI with a small model, given
Flagsmith's "Set up an experiment with a coding agent" prompt unchanged and pointed at the page; then a grader sends 20
scripted visitors through the app against a self-hosted Flagsmith and checks what arrived. "Wired correctly" means each
visitor got their own stable identity with an exposure, and conversions were attributed to the right visitor. A
separate check stops Flagsmith and requests the page again.

| Model, app | Page | Runs | Wired correctly | Page still served with Flagsmith down |
| --- | --- | --- | --- | --- |
| `gpt-5.4-mini`, Node.js | Today's page | 64 | 0 | 9 |
| | + checklist (Node.js calls inline) | 50 | 33 | 42 |
| `gpt-5.4-mini`, Python (Flask) | Today's page | 48 | 3 | 3 |
| | + checklist (Python calls inline) | 62 | 39 | 51 |
| `gpt-6-luna`, Node.js | Today's page | 51 | 45 | 7 |
| | + checklist (Node.js calls inline) | 71 | 59 | 65 |
| `gpt-reserve`, Node.js | Today's page | 50 | 33 | 13 |
| | + checklist (Node.js calls inline) | 55 | 41 | 46 |

What Flagsmith's analysis says, per experiment:

- `gpt-5.4-mini`, Node.js (experiment 7): no verdict on wiring, because today's page had no successes and it needs at
  least five per arm. Checks passed +180.4%.
- `gpt-5.4-mini`, Python (experiment 17): no verdict, because the run cap was reached with the control arm at 48 runs. Fisher's
  exact test on wiring gives p = 2.6e-10; that is descriptive only.
- `gpt-6-luna` (experiment 16) and `gpt-reserve` (experiment 18) already wire from today's page. Wiring: no significant
  change for `gpt-6-luna` (20% chance to be best); 81.2% for `gpt-reserve`, below the 95% bar we set before running.
  Page still served with Flagsmith down: 99.1% and 99.7% chance to be best. Apps that crashed or returned errors to visitors
  went from 0 to 4 (`gpt-6-luna`) and from 4 to 6 (`gpt-reserve`); we count that against the checklist.

Protocols were committed before each round, and every run's code, diff and grade is in <REPO_URL>.

**Not in this diff: a stronger note for self-hosted setups.** Against a self-hosted Flagsmith, 6 of the 50 Node.js runs
with the checklist sent no events: they passed the events URL under names the Node.js SDK doesn't read (`eventsUrl` in
4, `analyticsUrl`, `environmentUrls.events`), so events went to the default host. A follow-up round added a checklist
item naming `eventProcessorConfig.eventsApiUrl`: runs with no events went from 6 of 51 to 1 of 51, but wiring overall
(40/51 vs 34/51, 88.6% chance to be best) didn't clear the 95% bar, so that item is not here. This PR only points item 4
at the SDK tab and adds the one-line note in the Node.js tab.

**Limits:**

- The tested checklist named SDK calls inline (Node.js or Python). This version is rewritten to be SDK-neutral, with the
  calls moved into each SDK's tab so the page stays language-neutral; that wording has not been re-run.
- Small models only, one agent harness (Codex CLI), one small app per language, scripted visitors, a self-hosted
  Flagsmith (so the events URL matters more than on Cloud). A frontier model (`gpt-6.2-sol`) wired 19 of 20 from
  today's page, on a shorter task than Flagsmith's prompt.
- In 4-run checks (not counted), `gpt-5.6-luna` wired 4 of 4 and `gpt-5.6-terra` 3 of 4 from today's page. Gemini CLI
  was set up, but every run hit its free quota, so none counted.
- Even with the checklist, 17 of 50 `gpt-5.4-mini` Node.js runs still failed.

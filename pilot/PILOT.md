# Pilot results (24 Nov 2026)

**Setup:** Codex CLI 0.172.0, model `gpt-5.4-mini`, 10 runs per docs version, arms interleaved, 3 runs in parallel.
- **Task:** add a Flagsmith Experimentation A/B test to the Launchpad fixture app (`pilot/TASK.md`).
- **Grading:** each app is run and checked with 20 scripted visitors against self-hosted Flagsmith (`pilot/grade.mjs`).
- **Grader validation:** before any agent run, the grader was checked against hand-written reference apps. The correct one scores 6/6. The fresh-UUID, hard-coded-ID and no-close bugs and the untouched app are each caught.

## Headline

| Docs version | Wired correctly | Avg checks (of 6) | Avg input tokens | Avg agent time |
|---|---|---|---|---|
| `control`: Flagsmith's live "Run an Experiment" page (all SDK tabs) | **0 / 10** | 1.4 | 132k | 27 s |
| `agent_ready`: Node-only + wiring checklist | **9 / 10** | 5.6 | 88k | 21 s |

- **The gap is large:** a Fisher exact test on 0/10 vs 9/10 gives p ≈ 0.0001.
- **The agent-ready docs were also cheaper:** about 34% fewer input tokens per run.
- **The held-out check went the other way.** "Page still renders when Flagsmith is down" passed 4/10 in control and only 1/10 in agent_ready. The checklist doesn't mention fallbacks, so agents following it don't add a timeout or default. This is a real tradeoff, and the guardrail story writes itself. (Many control apps "passed" this check only because their integration never worked in the first place.)

## Why control failed (from the diffs and app logs)
The dominant cause is **wrong SDK**. The live page puts a **"JavaScript"** tab (the *browser* SDK: `flagsmith.init`, `identify('user_42')`, `getValue`) right next to the **"Node.js"** tab. Agents building a Node server copied the browser API:
- `TypeError: flagsmith.init is not a function`
- `TypeError: flagsmith.identify is not a function`
- `TypeError: flagsmith.track is not a function`

Agents also mixed up signatures from other languages' tabs:
- `getExperimentFlag(identity, 'cta_label')`: the arguments swapped.
- `trackEvent('signup_clicked', SIGNUP_IDENTITY)`: the Java argument order.

Identity mistakes that "work" but silently break the experiment:
- `req.ip` as the identifier. Everyone behind one NAT or proxy becomes one visitor.
- `req.body.email` for the conversion but the IP for the exposure, so conversions never join to exposures.
- Hard-coded IDs (`'launchpad-visitor'`, `'anonymous'`), which copies the docs' `'user_42'` pattern.

The one agent_ready failure created a new `randomUUID()` per request on the page view. It produced 40 identities for 20 visitors: the exact "fresh UUID" mistake from the How-to-Win blog.

## What this changes for the main experiment
1. **There's a confound to separate.** `agent_ready` differs from control in two ways: Node-only content *and* a checklist. Add a third arm, **`node_only`** (the live page filtered to the Node.js tab, no checklist), so the results can say *which* change matters: tab structure or the checklist.
2. **Add an A/A arm** (control vs control) to show the noise floor. It's cheap.
3. **The effect is huge, so samples can be modest.** About 30 runs per arm gives tight intervals.
4. **Report the held-out resilience result as a guardrail.** It's a genuine finding: "a checklist fixes wiring but agents stop adding fallbacks". It suggests a 4th checklist item, which a follow-up experiment could test.
5. **Wire the main runs into the outer Flagsmith experiment** (`docs_variant` flag, run = identity), so assignment and results live in Flagsmith itself. The pilot used fixed round-robin assignment on purpose, to keep pilot data out of the official experiment.

## Cost
Total for the pilot: about 2.2M input tokens (≈1.9M of them cached) and about 41k output tokens across 20 runs. Check the exact spend on the OpenAI usage page.

## Caveats
- One model, one task, Node only.
- Grading runs in Docker on one machine. Every visitor shares one source IP, which makes IP-based identity fail *completely*. In production it would fail *partially* (NAT, mobile carriers, network changes). Either way it's a broken experiment, but we should say this explicitly.
- The control docs were converted from HTML with tab labels kept, which is, if anything, kinder than many fetch tools.

## Frontier-model check: `gpt-6.2-sol` via the ChatGPT plan (25 Nov)

| Docs version | Wired correctly | Avg checks | Avg input tokens | Avg agent time |
|---|---|---|---|---|
| `control` (live page) | **5 / 5** | 6.0 | 249k | 76 s |
| `agent_ready` | **5 / 5** | 6.0 | 264k | 83 s |

- **The effect disappears on the frontier default model.** It integrates correctly even from today's mixed-tab page, and it also passed the held-out "Flagsmith down" check every time.
- **No usage limits were hit** across the 10 runs, at about 80 s per run.
- **What this means:** the docs gap is a small-model problem. That makes the result more useful, not less, because most cost-sensitive teams use small models in CI and other automation. The comparison is:
  - small model + today's docs: **0/10**;
  - small model + agent-ready docs: **9/10**, at about 88k tokens and 21 s per run;
  - frontier model + any docs: 5/5, at about 250k tokens and 80 s per run, on a model that is far more expensive per token.

  **Agent-ready docs let the cheap model do the frontier model's job.** We report that honestly and don't hide the frontier result.

# Main experiment results (25 Nov 2026)

**Question:** which version of Flagsmith's Experimentation docs makes a coding agent wire an A/B test correctly?

**Setup:**
- **Agent:** Codex CLI 0.172.0 with `gpt-5.4-mini`, one fresh Docker container per run, no internet except the model API.
- **Task:** add a Flagsmith Experimentation A/B test of the signup button to a small Express app (`pilot/TASK.md`).
- **Assignment:** Flagsmith assigns the docs version through the multivariate flag `docs_variant`, with each run as an identity. The exposure is recorded only after the run completes, so runs aborted by usage limits never enter the data.
- **Grading:** the agent's app is actually run against self-hosted Flagsmith. Twenty scripted visitors load the page and sign up, and we check the events that reach Flagsmith (`pilot/grade.mjs`). The grader was validated beforehand against a correct reference app and three known-buggy ones.
- **Analysis:** Flagsmith Experimentation's Bayesian engine (experiment 4), plus raw rates below.

## Docs versions (each differs from the previous by one change)

| Version | What it is |
|---|---|
| `control` | Flagsmith's live "Run an Experiment" page, all SDK tabs (JavaScript, React, Python, Java, Node.js, Go, Flutter) |
| `node_only` | The same page with every non-Node.js tab removed. Nothing else is changed. |
| `agent_ready` | `node_only` plus a 5-item wiring checklist at the top |

## Results

| | Runs | Wired correctly | 95% CI | App crashed / errored | Silently broken | Avg input tokens | Still works when Flagsmith is down |
|---|---|---|---|---|---|---|---|
| `control` | 50 | **1 (2%)** | 0.4–10.5% | 20 (40%) | 29 (58%) | 152k | 20 (40%) |
| `node_only` | 70 | **2 (3%)** | 0.8–9.8% | 1 (1%) | 67 (96%) | 112k | 38 (54%) |
| `agent_ready` | 54 | **54 (100%)** | 93.4–100% | 0 | 0 | 114k | 7 (13%) |

The 95% CIs are Wilson intervals on the raw rates. Flagsmith's assignment split came out at 50 / 70 / 54.

### Flagsmith Experimentation's verdict (experiment 4, vs control)

| Metric (direction) | `node_only` | `agent_ready` |
|---|---|---|
| Checks passed, mean (increase) | +38.1% [11.9, 64.3], win 99.8% | **+298.8% [230.1, 367.4], win 100%** |
| Input tokens, mean (should not increase) | −26.3% [−37.2, −15.5] ✅ | −25.0% [−35.9, −14.1] ✅ |
| Resilient when Flagsmith is down (should not decrease) | +35.7% [−19.3, 90.8], inconclusive | **−67.6% [−92.8, −42.4] ❌ guardrail breached** |
| Wired correctly, occurrence (increase) | no verdict, see note | no verdict, see note |
| App broken, occurrence (should not increase) | no verdict | no verdict |

**Note on the missing verdicts.** Flagsmith only computes occurrence-metric inference once every arm has at least 5 conversions. Control wired correctly only once in 50 runs, so the effect is too extreme for Flagsmith to report on the primary metric. The raw rates and intervals above carry that comparison. Worth raising with Flagsmith as product feedback.

## What it means
1. **There are two failure classes, and each has its own fix.**
   - **Crashes (40% of control runs) come from mixed-language tabs.** Agents building a Node server copied the browser SDK (`flagsmith.init`, `identify`, `track`) or other languages' argument orders. Removing the other tabs alone cut crashes from 40% to 1%.
   - **Silent breakage survives tab removal.** With Node-only docs, 96% of runs "worked" but were wrong. 63 of 67 used a single identity for every visitor (a hard-coded ID like the docs' `'user_42'`, or the shared IP address), so the experiment can never split traffic. Nothing errors and the app looks fine.
   - **The 5-line checklist fixed the silent class completely:** 54 of 54.
2. **Better docs are also cheaper.** Both Node-only versions used about 25% fewer input tokens than the live page.
3. **The guardrail caught a real regression.** With the checklist, agents stopped adding fallbacks, and only 13% of apps still rendered when Flagsmith was unreachable, vs 40% with the live page. The checklist never mentions fallbacks or timeouts. So `agent_ready` wins on its goal but **should not be shipped as-is**. The obvious next step is a 6th checklist item ("give the client a timeout and a default value") and a follow-up test.
4. **Frontier model context** (`pilot/PILOT.md`): `gpt-6.2-sol` wired correctly 5/5 with *either* the live page or agent-ready docs, at about 250k tokens and 80 s per run. Agent-ready docs let the small model match it, using about 114k tokens and 24 s per run.

## Validity notes
- **A/A check** (identical agent-ready copies, 40 runs, API, earlier docs build): 79% vs 77%. No difference appears where none exists.
- **No runs lost to the outage.** 7 runs aborted by "Quota exceeded" were discarded by design (no exposure recorded). The PC shut down during a pause. Flagsmith's counts matched the local records exactly before and after.
- **Limitations:**
  - One model, one task, one language.
  - Every scripted visitor shares one source IP, so IP-based identity fails completely here. In production it would fail partially (NAT, carriers, network changes). It's broken either way.
- Run artefacts (diffs, agent logs, grader output) are in `pilot/runs/main-*/`. They're excluded from git until curated.

## Follow-up: agent-ready v2 (adds a 6th item: timeout + default value + try/catch)

Flagsmith experiment 5, flag `docs_variant_v2`. The primary metric is resilience; wiring, checks, tokens and "broken" are guardrails.

| | Runs | Still renders when Flagsmith is down | Wired correctly | App broken | Avg input tokens |
|---|---|---|---|---|---|
| v1 (`agent_ready`) | 50 | 14% | **96%** | 0% | 111k |
| v2 (`agent_ready_v2`) | 59 | **97%** | 80% | 8.5% | 121k |

**Flagsmith's verdict (v2 vs v1):**

| Metric | Result | Outcome |
|---|---|---|
| Resilience | **+590%** [110, 1070], win 99.2% | ✅ goal met |
| Wired correctly | **−17.0%** [−28.8, −5.2], win 0.2% | ❌ guardrail breached |
| Checks passed | −10.3% [−18.4, −2.2] | ❌ guardrail breached |
| Tokens | +8.9% [−3.5, 21.2] | inconclusive |

**Why v2 lost wiring:**
- **8 of the 59 v2 runs read `req.cookies` without a cookie parser, against 2 of the 50 v1 runs.** Express doesn't parse cookies by default, so every request got a fresh `randomUUID()`. That gives 40 identities for 20 visitors and zero attributed conversions: the "fresh ID per request" bug, back again. It's silent, and the app looks fine.
- **2 v2 apps crashed on unrelated slips:** a variable removed during the refactor, and an `eventProcessorConfig` set without `enableEvents`.
- **Plausible mechanism:** the extra item sends agents into a larger try/catch refactor, and they stop checking that the ID actually survives a second request.

**Reading:** neither version ships as-is.
- **v1:** wires correctly, but the page breaks when Flagsmith is down.
- **v2:** survives outages, but more often breaks the experiment silently.

**Candidate v3:** turn the identity item into a *self-check* ("load the page twice with the same cookie and confirm the same identifier comes back; your framework may not parse cookies by default"). Agents can verify behaviour; they don't reliably infer it.

## Final round: v3 (adds an identity self-check)

Flagsmith experiment 6, flag `docs_variant_v3`, v1 (`agent_ready`) against v3 (`agent_ready_v3`). The
rule was set in the experiment's hypothesis before its first run: ship v3 only if wiring holds and
resilience improves. Round finished 26 Nov 2026, 05:45 IST.

| | Runs | Wired correctly | Still renders when Flagsmith is down | App broken | Avg input tokens |
|---|---|---|---|---|---|
| v1 (`agent_ready`) | 70 | 59 (84%) | 13 (19%) | 3 | 117k |
| v3 (`agent_ready_v3`) | 52 | 48 (92%) | 52 (100%) | 1 | 120k |

**Flagsmith's verdict (v3 against v1):**

| Metric | Result | Rule |
|---|---|---|
| Resilience (goal) | **+438.5%** [172.4, 704.5], chance to win 99.9% | improved |
| Wired correctly (must not decrease) | +9.5% [−4.6, 23.7], chance to win 90.7% | held |
| Checks passed (must not decrease) | +4.4% [−1.9, 10.8] | held |
| Input tokens (must not increase) | +2.9% [−10.2, 16.0] | no increase shown |
| App broken (must not increase) | 1 of 52 vs 3 of 70, too few for an inference | no worse |

**Decision: v3 ships.** Both conditions of the rule hold and no guardrail is breached. It ships by
setting `docs_variant_v3` to `agent_ready_v3` in Flagsmith.

**Run-to-run variation:** the same v1 checklist wired 54/54 in the main experiment, 48/50 in the v2
round and 59/70 here. Every comparison above is between versions run side by side in the same round,
assigned by Flagsmith.

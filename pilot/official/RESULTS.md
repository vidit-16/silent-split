# Results: Flagsmith's own coding-agent prompt

Pre-registered in `PROTOCOL.md` (commit `4033e41`, amendment `581b629`, checklist choice `05608b7`), all
before the first counted run. Flagsmith experiment 7, flag `docs_variant_prompt`, docs delivered by the
docs server. Same model (`gpt-5.4-mini`), sandbox and grader as every other round. Ran in two parts: 26
Nov 2026, 05:50 to 06:05 IST, to the pre-registered 25 per arm; then 27 Nov, 05:45 to 05:58 IST,
extended with `--min-per-arm 50` as the protocol allows, so that Flagsmith could analyse it. No run was
invalid, and every run in each arm was served the same page byte for byte.

Both arms got Flagsmith's setup prompt, unchanged, with our answers appended. They differ only in the
page the prompt points to.

| | Runs | Wired correctly | 95% interval | Crashed or errored | Still renders when Flagsmith is down | Avg input tokens |
|---|---|---|---|---|---|---|
| Today's page | 64 | **0** | 0.0–5.7% | 25 (39%) | 9 (14%) | 140k |
| Today's page + the v3 checklist, every SDK tab kept | 50 | **33 (66%)** | 52.2–77.6% | 4 (8%) | 42 (84%) | 144k |

How today's page failed with Flagsmith's prompt: 16 runs called browser-SDK methods that don't exist in
Node.js, 1 passed an event config without turning events on, and 8 crashed or errored for other reasons;
of the 39 that looked fine, 17 gave every visitor the IP address as the identity, 11 a name the agent
made up, 3 a new identity on every request, 5 recorded no exposures, and 3 failed in other ways.

With the checklist, of the 17 that did not wire correctly: 3 crashed or errored, 6 recorded no
exposures, 4 made a new identity on every request, 4 failed in other ways. None gave every visitor one
identity. (The fourth app counted as crashed wired correctly but returned errors on some requests.)

## The two parts

| | Today's page | With the checklist |
|---|---|---|
| 26 Nov (to 25 per arm) | 0 of 43 | 20 of 25 |
| 27 Nov (extension to 50) | 0 of 21 | 13 of 25 |
| Both | 0 of 64 | 33 of 50 |

Same page, model, sandbox and grader on both days. The checklist arm did worse in the second part. A gap
this size between two groups of 25 happens by chance about 7% of the time (Fisher's exact test, two
sided), so it may be noise, but it means the first part's 80% was on the high side. 66% over all 50 is
the figure we report.

## Flagsmith's own analysis

Refreshed 27 Nov 2026, 00:28 UTC, with 64 identities on today's page and 50 on the checklist.

- **Wired correctly (primary): no verdict.** Flagsmith shows 0 of 64 against 33 of 50 but computes no
  result, because it needs at least 5 successes in each version and today's page had none. The
  difference is not in doubt; Flagsmith's rule for when to give a verdict is not met by a control that
  never succeeds.
- **Checks passed (secondary): +180.4%** (+135.9% to +225.0%), chance to win above 99.9%.
- **Still renders when Flagsmith is down (guardrail, should not decrease): +497.3%** (+125.5% to
  +869.2%), chance to win 99.6%.
- **Input tokens (guardrail, should not increase): +2.8%** (−8.9% to +14.4%). Not a clear change either
  way.
- **App broken (guardrail, should not increase): no verdict**, because the checklist version had 4 broken
  apps, fewer than 5. Raw: 25 of 64 against 4 of 50.

So no guardrail was breached, and the protocol's reading for the checklist arm stands.

## The split

Flagsmith assigned 64 runs to today's page and 50 to the checklist. A split this uneven or more has a
probability of about 0.22 if each run is a fair coin flip. (The first part alone, 43 to 25, was about
0.04.) Assignment is Flagsmith's hash of each run's identity, which the runner does not influence, and
the stopping rule (stop when both versions have the target) does not change which version a run gets;
it is why today's page ended with more than 50. Flagsmith reported no sample-ratio value for this
experiment.

## Reading

With the prompt the hackathon front page recommends, small-model agents given today's page wired the
experiment correctly 0 times in 64. Adding the checklist to the page, without removing any SDK tab
(the change an upstream pull request would make), took it to 33 of 50. This is the "today's page wires
poorly, the checklist fixes it" outcome described in the protocol, but a partial fix: the checklist with
every tab kept did clearly less well than the checklist on the Node-only page (48 of 52 in the v3
round), and 17 of 50 runs still failed.

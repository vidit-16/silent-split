# Results: Flagsmith's own coding-agent prompt

Pre-registered in `PROTOCOL.md` (commit `4033e41`, amendment `581b629`, checklist choice `05608b7`), all
before the first counted run. Flagsmith experiment 7, flag `docs_variant_prompt`, docs delivered by the
docs server. Same model (`gpt-5.4-mini`), sandbox and grader as every other round. Round ran 26 Nov
2026, 05:50 to 06:05 IST. No run was invalid.

Both arms got Flagsmith's setup prompt, unchanged, with our answers appended. They differ only in the
page the prompt points to.

| | Runs | Wired correctly | 95% interval | Crashed or errored | Still renders when Flagsmith is down | Avg input tokens |
|---|---|---|---|---|---|---|
| Today's page | 43 | **0** | 0.0–8.2% | 19 (44%) | 6 (14%) | 141k |
| Today's page + the v3 checklist, every SDK tab kept | 25 | **20 (80%)** | 60.9–91.1% | 1 (4%) | 21 (84%) | 141k |

How today's page failed with Flagsmith's prompt: 13 runs called browser-SDK methods that don't exist in
Node.js and 6 crashed or errored for other reasons; of the 24 that looked fine, 11 gave every visitor
the IP address as the identity, 6 a name the agent made up, 3 a new identity on every request, 2
recorded no exposures, and 2 failed in other ways.

## Flagsmith's own analysis

None yet. Flagsmith computes results once each version has at least 50 identities, and this round's
pre-registered target was 25 per arm, set by the free daily model allowance. As the protocol says,
the analysis above is the raw rates with Wilson intervals. If the round is extended to 50 per arm,
Flagsmith's verdict is added here.

## The split

Flagsmith assigned 43 runs to today's page and 25 to the checklist. A split this uneven or more has a
probability of about 0.04 if each run is a fair coin flip, so it is worth stating. Assignment is
Flagsmith's hash of each run's identity, which the runner does not influence, and the runner's
stopping rule (stop when both versions have 25) does not change which version a run gets. Flagsmith's
own sample-ratio check needs at least 100 identities.

## Reading

With the prompt the hackathon front page recommends, small-model agents given today's page wired the
experiment correctly 0 times in 43. Adding the checklist to the page, without removing any SDK tab
(the change an upstream pull request would make), took it to 20 of 25. This is the "today's page wires
poorly, the checklist fixes it" outcome described in the protocol. The checklist without removing the
tabs did less well than the checklist on the Node-only page (48 of 52 in the v3 round), and still
breaks some runs: 5 of 25 here.

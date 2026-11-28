# Results: v3 against v4 on Flagsmith's own prompt

Pre-registered in `PROTOCOL_v4.md` (commit `2b55563`, budget amendment `baefd65`), with the v4 page,
its docs server config and Flagsmith experiment 11 committed in `2cf0da6`, all before the first counted
run. Flag `docs_variant_official_live_v4`. Ran 28 Nov 2026, 05:45 to 06:20 IST, in one go, with
`--min-per-arm 50 --max-runs 125`. It stopped at 51 per arm, 102 runs, under the cap. No run was invalid.

Both arms got Flagsmith's setup prompt, unchanged, with our answers appended, and every SDK tab kept.
They differ only in the checklist on the page.

| | Runs | Wired correctly | 95% interval | Crashed or errored | Still renders when Flagsmith is down | Avg input tokens |
|---|---|---|---|---|---|---|
| v3 checklist (control) | 51 | **34 (67%)** | 53.0–78.0% | 8 | 44 | 131k |
| v4 checklist | 51 | **40 (78%)** | 65.4–87.5% | 4 | 46 | 123k |

How the runs that did not wire correctly failed (17 in v3, 11 in v4):

| | v3 | v4 |
|---|---|---|
| Crashed or errored | 7 | 2 |
| No exposures reached Flagsmith | 6 | 1 |
| A new identity on every request | 1 | 4 |
| One identity for every visitor (the IP address) | 0 | 2 |
| Failed in other ways | 3 | 2 |

The crash counts in the first table are higher (8 and 4) because they include apps that wired correctly
but returned errors on some requests: 1 in v3, 2 in v4.

The failure v4 was written for, the events URL passed under a name the Node.js SDK doesn't read, went
from 6 runs to 1. The new-identity and IP-identity failures went up from 1 to 6, so part of the gain came
back as a different mistake.

## Flagsmith's own analysis

Refreshed 28 Nov 2026, 00:50 UTC (06:20 IST), with 51 identities in each version.

- **Wired correctly (primary): +17.6%** (−11.1% to +46.4%), chance to win **88.6%**.
- **Checks passed (secondary): +8.4%** (−5.5% to +22.4%), chance to win 88.2%.
- **Still renders when Flagsmith is down (guardrail, should not decrease): +4.5%** (−10.5% to +19.5%).
  Not breached.
- **Input tokens (guardrail, should not increase): −6.3%** (−15.5% to +2.8%). Not breached.
- **App broken (guardrail, should not increase): no verdict**, because v4 had 4 broken apps, fewer than
  5. Raw: 4 of 51 against 8 of 51, so v4 is not worse and it is not breached.

## The rule

The protocol says v4 replaces v3 in the upstream pull request only if Flagsmith gives wiring a chance to
win of at least 95% and no guardrail is breached. No guardrail was breached, but the chance to win is
88.6%. **v4 is tested, not shipped.** The pull request keeps v3.

## Reading

v4 did better on every measure, and it fixed the failure it targeted. That is still not enough evidence
under the rule we set: at 51 runs a version, an 11-point gain in wiring is within what chance can give.
We report it as it is and don't move the bar after seeing the result.

The v3 arm wired 34 of 51 here, against 33 of 50 in the official round two days earlier, with the same
page, model and grader, so the control held steady.

The events-URL item matters only for self-hosted Flagsmith, where events go to a host other than the
default. On Flagsmith's hosted service the default host would have received them, so this round says
little about how v4 would do there.

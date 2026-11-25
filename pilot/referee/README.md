# Flagsmith as the referee

Our grader says which agent-written apps are broken. Here Flagsmith says it instead: one broken app
and one fixed app, each running its own Flagsmith experiment on the signup button label, with no
grader in the verdict.

## How the two apps were chosen

By a published rule, committed before the draw (`scripts/referee-draw.mjs`, commit `ff2f73d`):
seed `silent-split referee 2026-11-26`, pick = sha256(seed + pool) mod pool size, pools sorted by
run id. Pools from the main experiment:

| Pool | Size | Drawn |
|---|---|---|
| Today's page, app ran without errors but did not wire the experiment | 29 | `main-mwv3n76q-123--control` |
| Checklist, wired correctly | 54 | `main-mwv3n76q-074--agent_ready` |

The broken draw happens to be a different bug from the "one identity for everyone" runs: it makes a
new identifier on every request, and it sends its conversion under the wrong event name
(`visitor_401`, `visitor_402`, ...), apparently with the arguments the wrong way round.

## What was run

Each app ran in its own new Flagsmith environment (`scripts/setup-referee.mjs`; experiments 8 and 9),
with a fresh copy of the fixture setup: the `cta_label` flag, the `signup_clicked` metric and a
running experiment. 200 scripted visitors each loaded the page twice, and the first 100 signed up
(`scripts/referee-run.mjs`). The scripted visitors have no preference between the two labels, so a
correctly wired experiment should find no winner.

## What Flagsmith reported (26 Nov 2026, 00:50 IST)

| | Visitors sent | Identities Flagsmith counted | `signup_clicked` conversions | Flagsmith's inference |
|---|---|---|---|---|
| Broken app | 200 | 400 (trial 211, control 189) | 0 and 0 | none (nothing to compute) |
| Fixed app | 200 | 200 (trial 92, control 108) | 43 and 58 | lift −13.0%, 95% interval −37.4% to +11.5%, chance to win 14.9%: inconclusive |

Raw results: `flagsmith-broken.json`, `flagsmith-fixed.json`. Grader output with per-visitor traces:
`grade-broken.json`, `grade-fixed.json`.

Reading it: through the broken app, Flagsmith sees twice as many people as there were, and none of
them ever converts, so it can say nothing about the button. Through the fixed app, it sees each
visitor once, joins every sign-up to its exposure, and correctly finds no difference between two
labels that scripted visitors treat the same.

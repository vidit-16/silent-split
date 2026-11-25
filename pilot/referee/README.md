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

## Flagsmith's dashboard (screenshots in `screens/`, taken 26 Nov 2026 01:03 IST)

- Broken app, experiment 8 (`broken-overview.jpg`, `broken-analysis.jpg`): "Users enrolled 400",
  "Collecting data", both variants at 0.0%, and "No conversions recorded yet."
- Fixed app, experiment 9 (`fixed-overview.jpg`, `fixed-analysis.jpg`): "Users enrolled 200", 108 and
  92 exposures, 53.7% and 46.7%, credible interval [−37.4%, 11.5%].

The fixed app's page also shows a banner, "Control is the winner ... 85% probability of being the
best arm. No variant has outperformed it. Consider rolling out Control to all users." That is a
recommendation to keep Control because no variant beat it, not a measured win: 85% is below the 95%
Flagsmith's docs give for a winning verdict, and the interval crosses zero. The scripted visitors
have no preference between the labels, so no difference is the expected result. Calling a null
result "the winner" may be worth raising with Flagsmith as feedback.

These screenshots are 800 pixels wide, from the app's browser pane. Larger captures for the site
come later.

Reading it: through the broken app, Flagsmith sees twice as many people as there were, and none of
them ever converts, so it can say nothing about the button. Through the fixed app, it sees each
visitor once, joins every sign-up to its exposure, and correctly finds no difference between two
labels that scripted visitors treat the same.

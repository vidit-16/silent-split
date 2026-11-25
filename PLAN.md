# Silent Split: plan and review checklist

Re-read before starting each piece of work and after finishing it. Tick an item only when it is visible
in the repo or on the site, not when it is planned.

## The idea in one line

We A/B tested the docs that teach A/B testing, using the product they document. Coding agents wire
Flagsmith experiments that look fine and measure nothing; a short checklist fixes it for small models;
Flagsmith Experimentation decides what ships, and the agents' failures write the next docs version.

Track 01 (Test Something Real). One experiment at the centre: the main 3-arm test, with v2/v3 as its
iteration. Everything else supports it.

## Decisions (locked)

- Name: **Silent Split**.
- Track 01. One hypothesis and one verdict in the story; other rounds are supporting evidence.
- No live experiment on the site itself (cut 25 Nov: second experiment, cannot reach Flagsmith's
  minimums, adds a fourth kind of participant).
- One site, two routes: `/` story, `/runs` explorer (a table plus run pages, nothing more).
- No assistant name anywhere; commits in the owner's own style; nothing backdated.
- Open-weights models untested (no GPU, free tiers far below one agent run). Stated in Limitations.
- Upstream PR opened Thursday evening, after the v3 verdict; the official-prompt result added later.

## Build order and status

1. [x] Docs server: the flag decides which docs each agent receives (`docs-server/`).
2. [ ] v3 round finishes (auto-restart 5:40 AM IST 26 Nov), read Flagsmith experiment 6, apply the
   pre-committed rule, flip the flag on camera if it ships.
3. [ ] Rebuild `live_checklist.md` from the shipped checklist; commit; start experiment 7; run the
   official-prompt round through the docs server (target 25 per arm, 50 if credits allow).
4. [ ] Upstream PR to Flagsmith's docs with the tested checklist (Thursday evening).
5. [x] Grader per-visitor trace (validated on all five reference apps and three saved agent apps,
   same verdicts as before). [ ] Re-grade the showcase runs once they are drawn by the published rule.
6. [x] Flagsmith as referee: drawn by the committed rule, experiments 8 and 9, 200 visitors each.
   Broken: 400 identities, 0 conversions, no inference. Fixed: 200 identities, 101 conversions,
   inconclusive (correct: visitors have no preference). See `pilot/referee/README.md`.
   [ ] Dashboard screenshots of experiments 8 and 9 (needs the owner signed in to the dashboard).
7. [ ] Loop command: drafts the next docs edit from failed runs with evidence, waits for a human to
   approve, sets up the next Flagsmith experiment. Cut to "shown from history" if it threatens 2–6.
8. [ ] Copy deck (every word of the site; doubles as the voiceover).
9. [ ] Site: hero (two lanes of 20 visitors), why it breaks, "Would you ship it?", the fix, the side
   effect and the loop, Flagsmith runs it, small vs frontier, method and limits, use it.
10. [ ] `/runs` explorer, generated from run files.
11. [ ] README: hero image, three lines, quick start that runs one turn of the loop on someone else's
    docs, what is built vs planned.
12. [ ] Deploy (silentsplit.vercel.app or similar), social preview image.
13. [ ] Captures and video (autopilot tour + real captures), last.

## Judge review checklist (from three simulated judges, 25–26 Nov)

Use of Flagsmith
- [x] Flagsmith's own results are the referee for broken vs fixed (API results committed;
      dashboard screenshots still to take).
- [ ] The docs server is used in a real round, not just demoed.
- [ ] Flag flip ships the winner, visible.
- [ ] Name the interesting metrics: mean (checks), lower-is-better (tokens), a guardrail that tripped.
- [ ] Say plainly that Flagsmith withheld a verdict on the primary metric (control < 5 conversions).

Impact
- [ ] Official-prompt round run and reported win or lose, pre-registration linked.
- [ ] Upstream PR open early; any response shown.
- [ ] Quick start works on someone else's docs, not just ours.
- [ ] Small-model scope stated up front; exact numbers, never slogans: 54/54 at 114k input tokens
      per run vs frontier 19/20 at 252k on today's page.
- [ ] Optional: checklist shared in the hackathon Discord as help, framed as service.

Creativity
- [ ] The loop shown as one diagram, "a human approves" visible, only the iteration that really ran
      claimed (main → v2 → v3).
- [ ] The game is memorable and never mocks Flagsmith's docs or the agents.

Honesty and trust
- [ ] Checklist history with dates from the run files (pilot 24 Nov, main 25 Nov); no claim the
      commits cannot support.
- [ ] Every grader check mapped to the Flagsmith doc or organiser guidance it comes from.
- [ ] Held-out checks identical across all versions, with the commit that shows it.
- [x] Referee apps drawn by a published random rule (seed in the repo, rule committed first).
- [ ] Game runs drawn by a published random rule too.
- [ ] Small model, no internet, scripted visitors, one task, one language: stated up front.
- [ ] Built vs planned stated in the README.
- [ ] Every number on the site generated from run files and Flagsmith's API, with the snapshot date.

Clarity
- [ ] Fixed words: agent, run, visitor. Never mixed.
- [ ] Only three named versions in the story: today's page, the checklist, the shipped one.
- [ ] One diagram of the experiment about experiments.
- [ ] Tone: "here is a measured fix", never "Flagsmith's docs fail".
- [ ] The checklist has six items, about 300 words. Never "five lines" or "six lines".
- [ ] Track 01 focus: one hypothesis, short.

## Own review notes

- The headline must cover both failure classes: 29/50 looked fine and measured nothing, 20/50 crashed.
- The docs exhibit is the Markdown the agents read, dated 24 Nov 2026, credited (Flagsmith, BSD-3).
- The checklist's examples are Node-flavoured; the PR says exactly what was tested.
- Timeline risk: the official-prompt result may land late Saturday; the hero and story are built on
  the main experiment's data, which is final.

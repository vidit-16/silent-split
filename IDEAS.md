# Toggle Wars: idea shortlist, revised (24 Nov 2026)

## 1. Honest audit of the first shortlist

| Idea | Is it generic? | Evidence |
|---|---|---|
| Scam-spotting training game | **Yes, very.** WeMakeDevs judges have already seen this theme. | At WeMakeDevs' own First Commit hackathon (Sept 2026): **Raksha** (a digital-arrest scam agent in Hindi) and **Doosri Raay** (a digital-arrest scam app for parents). On Devpost: ThinkTwice and ScamGuard. Plus Google's ShieldUp!, a HDFC quiz, a Quint quiz, and a MyGov fraud quiz. "Social-good scam awareness for India" is the first thing any AI suggests for an Indian audience. The experiment twist doesn't save it: judges see "scam quiz" before they see the twist. |
| AI model/prompt A/B (cheap vs expensive LLM) | **Yes, in the experimentation world.** | LaunchDarkly sells a product for it (AI Configs and AI Experiments). Statsig, GrowthBook, Kameleoon, Datadog and Flagsmith itself have blog posts and tutorials. |
| Donation-page anchors | **Yes, textbook.** | A classic pricing and anchoring example in every A/B testing course. |
| Onboarding speed / empty state | **Yes.** | Literally on the organisers' own Track 01 idea list and in the ideas blog. |

**Conclusion:** all four were safe, template-shaped ideas. None would make a judge stop and lean in.

## 2. What a "can't-beat-this" idea needs
1. **Specific to this hackathon and this sponsor**, not transplantable to any A/B tool.
2. **Real events, not `Math.random()`**, because nearly every other entry will be simulated.
3. **Gives the judges something they didn't know**, ideally about their own product.
4. **Hits every scorecard line on purpose:** Flagsmith is the mechanism, a team would use it tomorrow, it's new, and the demo explains itself in 10 seconds.
5. **Interesting metrics with guardrails**, as Jacob asked.

## 3. New #1: "Your docs have a new reader"
### A/B testing Flagsmith's own docs on AI coding agents, using Flagsmith Experimentation

**The idea in one breath:**
- In 2026, much Flagsmith integration code is written by coding agents that read the docs. Flagsmith even publishes a setup prompt for them.
- We serve each agent run a different version of the Experimentation docs. Flagsmith assigns the version through a multivariate flag.
- Each run gets the same task: "add an A/B test to this app". The code the agent writes is actually executed, and the real events it fires are checked.
- Flagsmith Experimentation then tells us which docs make agents ship a **correctly wired** experiment.

**Why it hooks the judges:**
- **The metrics are Kunal's own blog.** The "four wiring mistakes" from *How to Win Toggle Wars* become automated checks: a fresh UUID per request, exposures on one side only, conversions not firing, and a late switch from on/off to multivariate. Judges watch an agent make the exact mistake their blog warned about, then watch the better docs prevent it.
- **It gives Flagsmith a finding about its own product.** Something like: "with today's docs, X% of agent runs wired the experiment correctly; with variant B, Y%". We then open a real docs PR upstream. That's impact you can't fake, plus an open-source contribution.
- **It's the hottest dev-tools topic of 2026.** Microsoft published an "Agent Experience (AX)" playbook (Oct 2026), and Netlify and Auth0 launched AX scores. All of them use eval harnesses. **Nobody has run AX as a real A/B test on a feature-flag experimentation platform.** The closest is Convert's llms.txt split test, which measures referral clicks, not whether the integration works.
- **Real events.** A conversion only fires when the agent's code actually runs and passes the checks. The outcomes are as real as code execution, not coin flips.
- **Flagsmith is the mechanism twice over.** It decides which docs each agent sees, and it measures the outcome. Inside each run, the agent is also integrating Flagsmith. Remove Flagsmith and nothing is left.
- **Interesting metrics (each one maps to an aggregation type):**
  - **Goal:** "experiment wired correctly", as an `occurrence`, higher is better.
  - **Secondary:** checks passed out of 5, as a `mean`.
  - **Guardrail 1:** tokens used per run, as a `mean`, should not increase. Better docs that cost twice as much context are a real tradeoff.
  - **Guardrail 2:** run broke the app, as an `occurrence`, should not increase.
- **The demo explains itself in 10 seconds.** Split screen: same task, same model, different docs. The left agent creates `uuid()` per request and its experiment is silently broken. The right agent persists the ID and gets green checks. Then the Flagsmith results across hundreds of runs. Then we flip the flag to ship the better docs, and the next agent run gets them with no deploy.

**Experiment design (draft):**
- **Hypothesis:** docs that start with a 5-line "wiring checklist" (stable ID, both sides exposed, event on the action, flush, multivariate from the start) raise the share of correctly wired agent integrations, without raising tokens used.
- **Variants:**
  - `control`: Flagsmith's current published Experimentation run guide.
  - `checklist`: the same guide with the checklist first.
  - Optional `minimal`: a short llms.txt-style version. It tests whether less is more, and only if the budget allows.
- **Identity:** one agent run, with a fixed seed and task variant.
- **Task fixture:** a tiny app with a button. The agent is told to A/B test the button label.
- **Grader:** it runs the agent's code in a Docker sandbox and sends two visits plus one click per identity through a recording proxy, then checks five things:
  - (1) The app runs. This is a gate.
  - (2) The same identity gets the same variant.
  - (3) Exposures appear for both variants.
  - (4) The conversion fires with the same identifier, on the click.
  - (5) Events are flushed.
- **Sample size:** roughly 150–300 runs per arm, using a cheap model through a configurable OpenAI-compatible endpoint, at a few dollars total. The minimum and the stop rule are set before we look at results. The first step is an A/A dry run.
- **Environments:** the outer experiment runs in one Flagsmith environment, and the agents' integrations target a separate fixture environment. This is a natural showcase of environments.

**Risks, stated honestly:**
- **"Users are agents" might look like a shortcut around real traffic.** Mitigation: the outcomes are executed code, not simulated coin flips. Agents are the docs' *real* readers, not stand-ins for humans, and we say this up front.
- **Less emotional than a family story.** Mitigation: the "your docs have a new reader" framing plus the split-screen failure.
- **Needs an LLM API key with a little credit.** The provider is configurable, so no vendor is baked in.
- **The result could be "no difference".** It's still a publishable, honest finding: "Flagsmith's docs are already robust for agents, here's the evidence."
- **It touches Track 02 territory.** We enter it as Track 01, since the A/B test is the product. If multi-track submission is confirmed, it qualifies for both.

## 3b. Deeper dig on #1 (24 Nov, round 2)

### Prior art: what exists, and why #1 is still new
- **DeltaSelect** (arXiv, Sep 2026): "affordable A/B testing for coding agents". It compares versions of an agent's *own* skill or instruction bundle on fixed tasks. It uses 10 configurations, academic scoring and no product docs.
- **Mintlify's own study:** no docs vs Mintlify docs over MCP, measuring answer quality on codebases. It's vendor-run and doesn't check SDK integration correctness.
- **Microsoft AX playbook, Netlify AXIS, Auth0 score:** eval harnesses and scores, not live A/B tests on an experimentation platform.
- **Convert's llms.txt split test:** measures referral clicks, not working integrations.
- **Error-message studies** (type errors, "self-reflective APIs", MCP error text): show that wording changes agent repair rates, which supports the premise.
- **Not found anywhere:** a randomized experiment, run *on a feature-flag experimentation platform*, testing a real SDK's docs against **executed** integration correctness, with an upstream fix. The building blocks exist and the combination doesn't. That's the honest novelty claim.

### What Flagsmith's docs actually look like to an agent (checked 24 Nov)
- **No `llms.txt`:** `docs.flagsmith.com/llms.txt` returns 404.
- **No markdown versions:** `.md` URLs return 404 and there's no copy-as-markdown link. Agents get Docusaurus HTML with *every* SDK tab mixed together.
- **What the "Run an Experiment" page (~2,000 words) covers:**

  | Pitfall from Kunal's blog | Covered on the page? |
  |---|---|
  | Fresh UUID per request | Only "use the same identifier". No explicit warning, and examples use the literal `'user_42'`. |
  | Start with a multivariate flag, not boolean | **Not mentioned.** The word "multivariate" doesn't appear. |
  | Default flag handler / fallback | **Not mentioned.** |
  | Node: buffered events are dropped if you exit without closing | The warning appears only in the Python tab. |
  | `trackEvent` fired at the moment of the action | The Node snippet has no handler context. Only the React tab shows it in `onClick`. |

- **The coding-agent setup page** covers keyed multivariate variations and where the conversion happens. It doesn't cover the fresh-UUID trap or fallbacks.
- **Our own setup also hit an undocumented silent failure.** The self-hosted warehouse type mismatch makes the SDK log "rejected… status 404. Dropping them." and nothing else. That's a perfect real-world example of an error message that tells neither a human nor an agent how to fix it.

**These gaps are the experiment's variants and the upstream PR.** That makes the hypothesis concrete and checkable instead of a vague "better docs".

### Sharpened design
- **Arm `control`:** today's docs exactly as an agent receives them (the HTML page converted to text, all tabs included).
- **Arm `agent_ready`:** the same content as clean markdown for the agent's language, plus a 6-line wiring checklist covering stable ID, keyed multivariate, exposure at render, event on the action, close before exit, and a fallback handler.
- **Optional arm `llms_txt`:** a short llms.txt-style index that links to the markdown. It tests the thing Flagsmith doesn't have yet.
- **Task:** "Add an A/B test of the CTA label to this app using Flagsmith Experimentation." The model can't rely on memory, because `getExperimentFlag` and `trackEvent` shipped in 2026, after most model training cutoffs. So the docs really decide the outcome.
- **Grader:** a sandboxed run plus a recording proxy, checking the 5 points below. Each result fires a real event into the outer Flagsmith experiment.
  1. The app runs.
  2. The same identity gets the same variant.
  3. Exposures are recorded for both variants.
  4. The conversion fires on the click with the same identifier.
  5. Events are flushed.
- **Deliverables beyond the experiment:**
  1. **Upstream PR to Flagsmith docs:** add `llms.txt` and the checklist callout, backed by the experiment's numbers.
  2. **A reusable harness ("docs under test"):** any dev-tools team supplies docs variants, a task and a grader, and gets a Flagsmith experiment out. This is the answer to "would a team actually use it?"
- **Optional human leg (only if time allows):** the same grader as a public "wiring checker" that Toggle Wars participants can run on their own integration. This brings real human users during the event. It's distribution, not a second experiment.

### Feasibility (4 days, head start allowed)

| Piece | Effort |
|---|---|
| Fixture app + task prompt | ½ day |
| Docs variants (control conversion, agent_ready, llms_txt) | ½ day |
| Minimal agent runner (OpenAI-compatible, configurable model, one repair turn) | 1 day |
| Sandbox grader + recording proxy + outer experiment events | 1 day |
| Replay/split-screen demo page, README, video | 1 day |

- **Cost:** about 10k tokens per run × 300–600 runs. That's around $1–5 on a cheap model, or a free tier with rate limits.
- **Needs from you:** an API key for any OpenAI-compatible provider.

## 3c. Full audit of #1 against every judging signal (round 3)

### A. Official scorecard (website, applies to every track)
| Criterion | How #1 meets it | Residual risk → fix |
|---|---|---|
| **Use of Flagsmith:** "do the flags or experiments do real work?" | **Removal test:** take Flagsmith out and there's no assignment, no measurement and no rollout. It's used *twice*: the outer experiment, and the integration each agent writes. | Could look like a "wrapper" if we only use the experiment. **Fix:** also use flags for real work: `runner_enabled` as a kill switch if cost spikes, task difficulty as remote config, agent model/language as **traits**, local evaluation plus a fallback handler. Run self-hosted, and set the experiment up via the **CLI** that Flagsmith prefers. |
| **Impact:** real problem, would a developer or team use it? | Flagsmith's docs team would act on it the day they see it, and we hand them the PR. Any dev-tools company could reuse the harness. Agent-written integrations are now the default path. | "Impact for whom?" is less obvious than a family app. **Fix:** frame it around the silent-failure cost, below. |
| **Creativity:** new, or familiar idea taken somewhere new | No published randomized test of SDK docs on a flag platform with executed grading. The subjects are agents, the metrics are code that actually runs, and the outcome is a fix to the sponsor's own docs. | Low. |
| **Demo video** (~25%) | The split screen explains itself: same task, different docs, one silently broken. | It's technical, so the hook must land in 15 seconds (see C). |

### B. Track 01 "What the judges look for" (website) and Kunal's How-to-Win
| Item | #1 |
|---|---|
| One experiment done well beats many features | ✅ One experiment. The extras are deliverables of that experiment, not new features. |
| Clear hypothesis | ✅ "An agent-ready docs version with a 6-line wiring checklist raises correctly wired integrations without raising tokens used." It's written down before any data. |
| Versions behind a flag | ✅ `docs_variant` multivariate flag with keyed variations, set up as multivariate from day one. |
| Metric from real events | ✅ **Stronger than almost any entry.** Events fire only from executed grader checks, never `Math.random()`. |
| Results you can explain | ✅✅ The grader logs *which* check failed in each run, so we can say "control lost mostly on the new-ID-per-request check". Most entries can only say "B got more clicks". |
| "Four days of data, pick a metric that fires early" | ✅ Each run finishes in about a minute, and **we control the sample size**. Everyone else is begging for traffic. |
| Disclose synthetic traffic | ✅ We say plainly that the subjects are agents. That's the point, not a disclaimer. |
| Credible interval, not just win % | ✅ We pre-register the run count, report the interval, and say what more runs would change. |
| Don't peek and stop | ✅ Stop rule fixed in advance (N runs per arm). |
| Guardrail metric | ✅ Tokens per run (average, should not rise) and "broke the app" (should not rise). |
| A/A test first | ✅ It costs us almost nothing: identical docs in both arms. We **show the A/A result in the video** as the noise floor. Almost nobody else can afford to do this. |
| The four wiring mistakes | ✅✅ They *are* our grader checks, so the judges see their own blog used as the scoring rubric. |
| README that doesn't assume your laptop, keys in env vars | ✅ Planned: one-command Docker setup, `.env.example`, "what success looks like". |
| Record the video Saturday, submit early Sunday | ✅ Planned. |

### C. Kickoff stream (Jacob and Kunal)
| Signal | #1 |
|---|---|
| "Creative use of experiments… more interesting metrics" than "number go up" | ✅ Occurrence goal, average checks passed, two guardrails (one average, one should-not-increase), plus a per-check breakdown. |
| "Real-world use cases… fix a real problem for someone… real value" | ✅ The "someone" is Flagsmith's own docs and every developer who uses an agent to integrate them. Weaker emotionally than a family app, so the framing matters. |
| **"Open-source shared set of skills… a skill that helps define an experiment would be a really cool way to contribute"** | ✅✅ **New deliverable: ship the winning docs version as an open-source Flagsmith Experimentation agent skill (`SKILL.md`), and the experiment *proves* the skill works.** Jacob asked for exactly this, and nobody else will have evidence behind theirs. |
| "We do want you to try self-hosted" | ✅ Already running self-hosted. |
| "We love the CLI" | ✅ Experiment setup scripted with the Flagsmith CLI. |
| Contribute to the repo (issues, docs) | ✅ Upstream docs PR (llms.txt, checklist, Node "close before exit" warning). Optionally an issue about the silent self-hosted 404 we found. |
| Deployment = "extra points" | ✅ Deploy the results/replay page publicly, and optionally the wiring checker. |
| "Mention the AI tools you used and how" | ✅ A README section. We'd describe the coding tools generically and the experiment's agents by provider and model. |
| Judging is public, with scores and comments | → The README and repo must read well to strangers. Polish counts. |
| Submit to multiple tracks, can win one (stream) vs "enter one track" (rules) | → **Ask in Discord on day 1.** If allowed, enter Track 01 *and* Track 02: our runner is literally "an agent that works with Flagsmith". |

### D. Past WeMakeDevs winners
| Pattern | #1 |
|---|---|
| Specific, relatable pain | Silent failure: an experiment that *looks* healthy (50/50 split) but is garbage, so a team ships the wrong "winner". Every developer fears this. |
| Built for someone who isn't the user | ✅ It's built for the *agent's* future users, and for Flagsmith. |
| Write-up of "what broke" valued | ✅ Our own silent-404 story, plus the agents' failure catalogue. |
| Polish, UX, live URL | → A polished replay page is essential, not optional. |

### E. Honest weak spots and how we neutralise them
1. **"It's about agents, so is it Track 02?"** Track 01 is defined by *running a real A/B test*, and ours is the purest one in the competition. Mitigation: ask in Discord early and use multi-track if allowed. The video's first line says "this is an A/B test".
2. **Less heart-tugging than a family app.** Mitigation: the hook is fear of a silent bug, not compassion. Open on a dashboard that looks perfect and then reveal it's broken.
3. **Effect could be null.** Mitigation: a **pilot before the 26th** (head start allowed), about 20 runs per arm, to choose a model whose baseline success is in the 30–70% range, so there's room to move. A null result with a tight interval is still an honest finding.
4. **Too technical for a 2-minute video.** Mitigation: one visual metaphor (two agents, same task, one silently wrong) and one number (the success-rate gap). Everything else goes in the README.
5. **Cost and API key.** Pennies to a few dollars, using any OpenAI-compatible provider.

### F. The hook script (first 15 seconds)
> *"This experiment shows a perfect 50/50 split and a 92% winner. It's completely wrong. An AI agent wrote it from the docs, and it generated a new user ID on every request. Nothing errored. 4,000 people are building experiments this week, most with AI agents. So we ran an A/B test on Flagsmith's own docs, using Flagsmith, to find out which docs make agents build experiments that actually work."*

### F2. We don't know the judges
- No judges are named on the site, the blogs, or anywhere I could find. On the stream, Kunal said judging is public and we'll see who judged, with scores and comments. That most likely means after submission.
- **Likely panel, inferred and not confirmed:** Flagsmith staff (the sponsor normally judges WeMakeDevs sponsor hackathons) plus the WeMakeDevs team, possibly with community developers.
- **Flagsmith's own taste, from their 2025 "Hack the Flag" hackathon on HackQuest** (judges also unnamed):

  | Criterion | Weight |
  |---|---|
  | Innovation | 25% |
  | Functionality | 25% |
  | Technical excellence | 20% |
  | UX | 15% |
  | Relevance | 10% |
  | Presentation | 5% |

  So **working, technically solid software** matters to them as much as the idea.
- **Flagsmith's current direction:** an Oct 2026 blog post on putting AI agents to work on flags via the CLI, a post on feature-flagged AI workflows, and an internal 2026 hackathon themed "AI-led coding and experimentation". The agent angle fits where the company is heading, and nothing they've published duplicates a docs A/B test, llms.txt or agent skills.
- **Design rule that follows:** every hook must land for *any* developer with zero context. The references to Kunal's blog and Jacob's request are a bonus for insiders, never load-bearing. The video explains the silent bug in plain words, and the repo has to *run* (Functionality and Technical excellence are 45% of Flagsmith's own past rubric).

### G. Legitimate edges (no rule-bending)
- **Start the pilot now.** Head-start work is explicitly allowed.
- **Ask the Flagsmith team in Discord** whether the docs gaps are known. That gets them invested before judging.
- **Open the upstream PR before the deadline,** so it's visible, and ideally reviewed, when judges look.
- **Star the repo** (the AirPods draw).
- **Submit Sunday morning, not 7:59 PM.**
- **Do NOT scan other teams' repos** without consent. It would be unethical, and it risks the "tampering" disqualification clause. The checker is opt-in only.

## 4. Other directions explored and set aside
- **Agent-readable SDK error messages:** A/B test the SDK's warning text, like the silent 404 we hit, by whether agents self-repair. It's novel and backed by research, but narrower. Best kept as a "next experiment" slide or a follow-up PR.
- **Experimenting on hackathon participants directly:** an A/B-tested wiring checker for Toggle Wars entrants. It has real users, but on its own it's a Track 02/03-style tool. It's better as #1's human leg.

## 4b. Backup: a live help bot for Toggle Wars participants
A Discord help bot answers Flagsmith questions in the hackathon server. Its answer style (code-first vs explanation-first) is a multivariate flag. "Solved ✅" reactions and follow-up questions are the metrics.
- **Upside:** real human users, the judges see it live in their own server, and it's highly specific to this event.
- **Blocker:** it needs the Discord admins to allow a bot, which isn't in our control, and traffic depends on how many people ask questions. Only worth it if the admins say yes on day one.

## 5. Recommendation
**Go with #1.** It's the only option that is specific to this sponsor and this hackathon, uses real (executed) events, hands the judges a finding about their own docs, ends in an upstream contribution, and maps every metric to Kunal's own "how to win" blog.

## Sources
- Raksha (First Commit): https://builder.aws.com/content/3JaXJDoVJjDmIQnKzN894bvUFUb/raksha · Doosri Raay: https://builder.aws.com/content/3JbQlupOv8TQqXhSzZSA1UTYljR/doosri-raay-we-built-the-outsider-a-scam-app-whose-only-screen-for-the-parent-shows-no-warning
- Devpost scam games: https://devpost.com/software/thinktwice-ja4oml · https://devpost.com/software/scamguard
- ShieldUp!: https://research.google/pubs/shield-up-inoculating-users-against-online-scams-using-a-game-based-approach/
- LaunchDarkly AI experiments: https://launchdarkly.com/blog/introducing-ai-experiments-and-ai-versioning/
- Microsoft AX playbook: https://developer.microsoft.com/blog/introducing-the-agent-experience-ax-practitioner-playbook/ · AX evals: https://developer.microsoft.com/blog/building-ax-evals-that-actually-work/
- Netlify AX measurement: https://www.netlify.com/blog/how-we-measure-netlify-agent-experience
- Convert llms.txt split testing: https://docs.developers.convert.com/docs/llm-testing
- AgentA/B (LLM agents as simulated web users, a different idea): https://arxiv.org/pdf/2504.09723
- Hugging Face on agent docs (having llms.txt ≠ agents using it): https://huggingface.co/blog/phranzia/ai-agent-documentation-guide
- Flagsmith coding-agent setup prompt: https://docs.flagsmith.com/experimentation/set-up-with-a-coding-agent · Run an Experiment: https://docs.flagsmith.com/experimentation/run-an-experiment
- DeltaSelect (A/B testing coding-agent instruction bundles): https://arxiv.org/pdf/2609.19607
- Mintlify docs-for-agents study: https://www.mintlify.com/blog/structured-docs-coding-agents
- Agent error-message research: https://arxiv.org/abs/2606.01522 · https://arxiv.org/pdf/2609.35381
- Stack Overflow on agents grading their own homework: https://stackoverflow.blog/2026/11/13/your-coding-agent-shouldn-t-grade-its-own-homework

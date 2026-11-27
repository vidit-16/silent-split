# Toggle Wars — The Flagsmith Experimentation Hackathon (research notes)

Compiled 2026-11-24 from the WeMakeDevs hackathon page (Overview, Rules, Schedule, Resources tabs), the four WeMakeDevs blog posts, and the Flagsmith Experimentation docs.

---

## 1. Key facts

| | |
|---|---|
| Organiser / sponsor | WeMakeDevs × Flagsmith (open-source feature flag platform) |
| Format | Online, free, open worldwide |
| Hacking starts | **Thu 26 Nov 2026, 8:00 AM IST** |
| Submissions close | **Sun 29 Nov 2026, 8:00 PM IST** — late submissions not accepted |
| Results | "Soon after" (no date given) — track winners + AirPods draw |
| Webinar | 23 Nov 8:30 PM IST (already happened) — recording: https://www.youtube.com/live/wm2mKxQDpHQ |
| Team size | **1–4** (rules page; one blog says "any size" — rules win). One team per person, one project per team. Every member must register. |
| Register | https://www.wemakedevs.org/hackathons/flagsmith (WeMakeDevs account → "Register now") |
| Help | Flagsmith Discord: https://discord.gg/hFhxNtXzgm (team is active there all 4 days) |
| Registered so far | 5,999 on the live page (25 Nov evening); ~4,000 per Kunal at the 23 Nov kickoff |
| Judging | Online and **public**: judges are named, you see your scores and judges' comments and can compare with others; all projects become public on the site after the event (webinar) |

**The brief:** build a project with Flagsmith, use feature flags to ship it, and use **Experimentation** (Flagsmith's new A/B-testing product, Beta) to find out which version wins.

## 2. Tracks & prizes ("$5K in prizes")

Enter **one** track; you are judged only in it. One winner per track, no runner-up tiers.

| Track | Prize | What to build | Track-specific judging |
|---|---|---|---|
| **01 Test Something Real** | **$2,000 cash** | An app running a real A/B test with Flagsmith Experimentation. "The experiment is what counts, not the size of the app." Simulated traffic is fine. | Clear hypothesis; both versions behind a flag; metric from real events; results you can explain. One well-designed test > many features. |
| **02 AI Agents & Feature Flags** | **$1,000 cash** | An agent/tool that operates Flagsmith for you (e.g. set up experiments from a prompt) | Uses Flagsmith **CLI, API or MCP server**; saves real time; **a human approves the changes** (show it in the video); clear output |
| **03 Build on Open Source Flagsmith** | **PS5 + GTA 6 bundle** | Around **self-hosted** Flagsmith: integration, dashboard, plugin, starter template | Self-hosted; integrations/plugins/dev tooling; **easy for others to reuse** — README, sane defaults, working example matter more than extra features |
| **04 Flagsmith Agent Skills** (added after 24 Nov) | **$500 cash** | An Agent Skill that takes a coding agent through a *whole* Flagsmith job with the Flagsmith CLI. Winning skills get merged into the official Flagsmith skills repo. | Completes the whole job; **token efficiency** (token count is judged, record it for the demo run); creative use of the CLI; safety around production changes |
| Bonus | **AirPods** | Random draw among people who ⭐ star https://github.com/Flagsmith/flagsmith | — |

## 3. Judging (same scorecard for every track)

1. **Use of Flagsmith** — core to the project; flags/experiments do real work. Test: *remove Flagsmith — if behaviour is identical, you score zero here.* Use the flag as the mechanism, not a wrapper.
2. **Impact** — solves a real problem; would a dev/team actually use it? Honest narrow scope beats overselling.
3. **Creativity** — new idea, or familiar idea taken somewhere new.
4. **Demo video** — shows the problem, what you built, how Flagsmith fits. The blog says it's **~25% of the score** and the only thing most judges watch fully. (Overview page lists no weights.)

From the webinar: a deployed app earns extra points (not required). You're also asked to state which AI tools you used and how.

**Re-checked on the live page, 25 Nov evening.** The scorecard is the same four items with no weights; the "~25% for the video" figure is only in the blog. Rules unchanged. New since 24 Nov:
- Track 04 (above).
- The front page now says: "Paste Flagsmith's setup prompt into Claude Code or any coding agent. It creates the flag, the metric and the experiment, and adds the code to your app after you approve it." The FAQ repeats it: "Flagsmith even has a setup prompt for coding agents."
- FAQ, Track 01: "Focus on the experiment. One well-designed A/B test with a clear hypothesis and results you can explain counts for more than an app that uses lots of Flagsmith features. The app only needs to be real enough to run the test on."
- FAQ, Track 01: simulated users and traffic are fine. The track tip also says to share the app widely enough that both versions get real traffic before Sunday.
- Track 01 judging list: one experiment done well beats many features; a clear hypothesis; versions behind a flag; a metric from real events; results you can explain.

**Re-checked 28 Nov, early morning.** Scorecard and Track 01 list unchanged. Rule 5 now reads: "You can enter more than one track, and your project is judged in each track you enter." That settles the earlier conflict (the webinar still said only one prize per project). Rule 8 unchanged: public repo, README with setup steps and how Flagsmith is used, short demo video. The Day 2 email adds: the README should *start* with the setup steps and the Flagsmith explanation.
- Resources add "How Flagsmith tests its own sign-up page".

## 4. Rules (all 12, condensed)

1. Teams of 1–4; one team per person; one project per team.
2. Every member registers with a WeMakeDevs account.
3. Hacking window 26 Nov 8 AM IST → 29 Nov 8 PM IST; no late submissions.
4. **Head start allowed** — you may try Flagsmith and start building before it begins.
5. Flagsmith must be core; enter one track.
6. Frameworks, OSS libraries, public APIs and datasets allowed.
7. AI coding assistants allowed — you must understand and be able to explain your code.
8. **Submission = public GitHub repo + README (setup steps + how you used Flagsmith) + short demo video of the working project.**
9. Online, free, worldwide.
10. You own what you build; settle ownership inside the team.
11. Respect / Code of Conduct (https://www.wemakedevs.org/coc). Harassment, plagiarism, tampering with judging → DQ.
12. WeMakeDevs may DQ rule-breakers; judging decisions are final.

Not specified anywhere: submission form/platform & fields, video length/hosting (blog suggests **2–3 min**), deployed-link requirement, judges' names.

## 5. How Flagsmith Experimentation works

Four "rounds": **create a multivariate flag → pick a metric → split traffic → ship the winner.**

- **Warehouse first** (once per environment): Environment Settings → Warehouse → Flagsmith (managed, Cloud only) → Enable. Statuses: Created → Pending Connection → Connected. *First event can take up to a few hours to process* — set this up early. BYO: ClickHouse, Databricks, PostgreSQL (needs Scale-Up/Enterprise on Cloud; no restriction self-hosted). Without a warehouse, events are silently rejected.
- **Flag**: must be **multivariate**. Flag's own value = control. Every variation needs a **key** (no key → no exposures). Flag is **locked** while the experiment runs (rollout % still editable). One active experiment per flag.
- **Metric**: name, aggregation (**Occurrence** / Count / Sum / Mean), direction (up / down / informational), event name (case-sensitive, must match exactly). Sum/Mean need a numeric `value`.
- **Experiment wizard**: Setup (name, hypothesis, flag) → Rollout (% of identities in experiment + variation split, weights sum to 100) → Measurement (primary metric + expected direction) → Review & Launch (starts immediately). Ending freezes results; can't restart.
- **Results**: Bayesian engine → per variation: exposures, occurrence rate, lift, **95% credible interval**, **win probability**. Roll the winner out by setting it as the flag value.

### SDK minimum versions (event-capable)

| SDK | Package | Min |
|---|---|---|
| JS / React | `@flagsmith/flagsmith` | 12.4.0 |
| Node | `@flagsmith/nodejs` (old `flagsmith-nodejs` can't send events) | 9.1.0 |
| Python | `flagsmith` | 6.3.0 |
| Java | `com.flagsmith:flagsmith-java-client` | 8.2.0 |
| Go | `flagsmith-go-client/v5` | v5.3.0 |
| Flutter | `flagsmith` | 6.2.0 |

### Core calls

```python
from flagsmith import Flagsmith
flagsmith = Flagsmith(
    environment_key=os.environ["FLAGSMITH_ENVIRONMENT_KEY"],
    enable_events=True,
    default_flag_handler=lambda name: DEFAULTS.get(name, DefaultFlag(False, None)),
)
flag = flagsmith.get_experiment_flag("invite_cta", identifier=visitor_id)  # assigns + records exposure
label = flag.value
flagsmith.track_event("invite_link_copied", identifier=visitor_id)        # conversion
```

| | Exposure | Conversion |
|---|---|---|
| JS | `flagsmith.getExperimentFlag('x')` (after `identify`) | `flagsmith.trackEvent('purchase', {value})` |
| React | `useExperiment('x')` | `useFlagsmith().trackEvent(...)` |
| Node | `await flagsmith.getExperimentFlag('x', 'user_42')` | `flagsmith.trackEvent('purchase', {identifier, value})` |
| Go | `client.GetExperimentFlag(ctx, "x", ec)` | `client.TrackEvent("purchase", &EventOptions{...})` |

- Events batched every 10 s — **flush before exit** (`flushEvents()` JS, `close()` Node/Java, `EventProcessorConfig(max_buffer_items=1)` Python scripts).
- If you evaluate in one place and render in another, use the normal flag call + `trackExposureEvent` at the display point.
- Exposures dedup per identity; conversions only count after first exposure.
- Events rejected if timestamp > 10 days old or > 24 h future; batches > 2 MiB rejected.

### Other Flagsmith concepts (from "What a Feature Flag Actually Does")
- Flags separate **deploy** from **release**: merge unfinished work, gradual rollout, kill switch without deploy, targeting.
- `is_feature_enabled` (state) vs `get_feature_value` (string/number/JSON value = remote config).
- **Identities** + **traits** → **segments**; per-identity overrides.
- **Remote eval** (default, client-side key, browsers/mobile) vs **local eval** (server-side **secret** key, `enable_local_evaluation=True`, polls Environment Document; default 60 s — use ~15 s for demos/kill switches). Local eval sees only traits passed at runtime.
- Also: scheduled changes, change requests (second reviewer), audit log, `offline_mode`.
- Build the SDK client **once** at startup.
- Self-host: `curl -o docker-compose.yml https://raw.githubusercontent.com/Flagsmith/flagsmith/main/docker-compose.yml && docker-compose up` (Experimentation included by default). Point SDK at it with `api_url`.

### Coding-agent setup prompt (https://docs.flagsmith.com/experimentation/set-up-with-a-coding-agent)
Uses **Flagsmith CLI v2+** (`curl -fsSL https://get.flagsmith.com | sh` or `brew install Flagsmith/tap/flagsmith`; fallback `npm i -g @flagsmith/cli`). Flow: `flagsmith login` → `flagsmith init --project … --environment …` → check warehouse → `flagsmith feature create <flag> --value control --enabled` → `flagsmith feature variant add <flag> --value … --key … --weight 0` → POST metric → POST experiment (not started) → show code plan, wait for approval → wire SDK → POST `/experiments/<id>/start/` → optional simulated traffic → `/results/refresh/` (once per 5 min) → `/results/`.
Note: the prompt says **not to use the Flagsmith MCP server for experiments — it cannot start them.** Relevant for Track 02.

## 6. Winning advice (from "How to Win Toggle Wars")

**Four wiring mistakes that invalidate a Track 01 result:**
1. **Unstable identifier** — fresh UUID per request reassigns users. Generate once, persist in cookie/localStorage.
2. **Exposures on one side only** — flag read in one place, rendered from another.
3. **Exposures rising, conversions flat** — `track_event` not firing, or different identifier, or fired on page load instead of the action.
4. **Boolean converted to multivariate late** — start multivariate from day one.

**Reading results honestly:** win probability is a belief, not a significance test. Check whether the **credible interval crosses zero** — e.g. "+14.9% lift, 84% win, CI −14.1% to +44.0%" is *not* a win. Decide sample size in advance, don't peek-and-stop, track one **guardrail metric**, disclose synthetic traffic, and say in the demo what more traffic would be needed. Run an **A/A test** first to see what noise looks like.

**Submission hygiene:** README must not assume your laptop — env vars, real run command, what success looks like. Never commit server-side keys. Add `default_flag_handler` fallback (demos on bad wifi). Record the video Saturday, not in the last hour.

**Suggested timeline:**
- Now → 25 Nov: register, star the repo, create Flagsmith project, enable warehouse, read one flag, run a throwaway A/A loop with a few hundred scripted sessions; pick track + one-sentence question with a defined win.
- Thu 26: build the project itself.
- Fri 27: flag + metric + experiment live with traffic; run the 4 wiring checks.
- Sat 28: more traffic, README, **record demo**.
- Sun 29: buffer; read results properly; submit well before 8 PM IST.

## 7. Project ideas listed by organisers

**Track 01:** pricing headline framing (free-tier clicks) · 3-step wizard vs long form (signups) · "Copy" vs "Copy snippet" on docs (copies) · gallery-first vs reviews-first product page (add-to-cart) · outcome vs action wording on share button (links copied) · two empty-state prompts (any action) · 3-field vs 6-field signup · annual vs monthly first · setup quiz vs straight to dashboard · empty first screen vs sample data.

**Track 02:** PR-reading agent that proposes flag/variations/metric for approval · Slack/CLI command "test two headlines on pricing" → configured experiment · experiment watcher alerting when CI stops crossing zero · flag janitor opening PRs to remove stale flags · rollout assistant 1→10→50% that pauses on error spikes · query tool over flag/segment config · feature request → flagged rollout · PR reviewer wrapping risky code in flags · roll out winner after human approval · bot explaining which flags a user sees.

**Track 03:** flag-state dashboard across environments · starter templates (Next.js / FastAPI / Flutter) with multivariate + events wired · log annotator tagging variation served · incident-timeline integration (flag changes beside deploys/alerts) · local override proxy to pin variations per tab for QA · env config diff → change request · VS Code plugin with inline live flag values · terminal dashboard to toggle flags · one-command Docker setup with sample app · admin-panel plugin.

## 8. Reference example
Aayush Sharma's "Overlap" meeting planner (https://overlap-gdzp.onrender.com): flag `invite_cta`, control "Copy invite link" vs "Get everyone's times", metric `invite_link_copied` (occurrence). 502 synthetic visitors: 30.4% vs 34.9%, +14.9% lift, 84% win, CI −14.1% … +44.0% → kept running rather than declaring a winner.

## 9. Links

- Hackathon: https://www.wemakedevs.org/hackathons/flagsmith (tabs: /rules, /schedule, /resources)
- Flagsmith signup: https://dub.sh/flagsmith · GitHub: https://github.com/Flagsmith/flagsmith
- Experimentation docs: https://docs.flagsmith.com/experimentation
- Coding-agent prompt: https://docs.flagsmith.com/experimentation/set-up-with-a-coding-agent
- Local setup prompt: https://docs.flagsmith.com/getting-started/run-locally-with-a-coding-agent
- CLI: https://docs.flagsmith.com/integrating-with-flagsmith/CLI · API: https://docs.flagsmith.com/sdk-api/flagsmith-api
- Statistics glossary: https://docs.flagsmith.com/experimentation/statistics
- PayPal button example: https://docs.flagsmith.com/experimentation/example-paypal-button
- Demo video: https://screen.studio/share/zGVJ4wBv · Demo app: https://github.com/Flagsmith/experimentation-demo-app
- Self-host Docker: https://docs.flagsmith.com/deployment-self-hosting/hosting-guides/docker#experimentation · Helm: …/kubernetes-openshift#experimentation
- Blogs: Bayesian A/B testing https://www.flagsmith.com/blog/bayesian-a-b-testing · Dogfooding https://www.flagsmith.com/blog/dogfooding-experimentation
- Discord: Flagsmith https://discord.gg/hFhxNtXzgm · WeMakeDevs https://discord.gg/wemakedevs

## 10. Kickoff webinar (23 Nov, recording: https://www.youtube.com/live/wm2mKxQDpHQ)

Hosts: Kunal Kushwaha (WeMakeDevs), Jacob (runs Customer Success at Flagsmith) and Bakir (Flagsmith).

### Things said on the stream that are NOT on the website
(Kunal said the site would be updated with these answers. A re-check on 24 Nov found no changes yet.)

| Topic | What was said | Website says |
|---|---|---|
| **Multiple tracks** | "You can submit your projects for different tracks… but you can only win one." | Rule 5: "Enter one track". **Conflict.** Ask in Discord before relying on multi-track submission. |
| **Deployment** | Not required, but "it helps, it's extra points." | Not mentioned |
| **AI tools** | Encouraged; "mention the kind of tools you've used and how you used them" in the submission | Allowed; must be able to explain the code |
| **Submission** | You fill in a **questionnaire** + demo video + GitHub repo | Repo + README + video |
| **Judging transparency** | Judges are public, scores and comments are visible, projects are listed publicly afterwards | "Judging decisions are final" |
| **Simulated traffic (Track 01)** | Confirmed OK. ("You won't get real users in 3 days.") One co-host briefly said the opposite and Kunal corrected him. | Fine |
| **Free plan limits** | The free tier is "generous", and self-hosting is less restrictive. If a plan or licensing limit blocks you, **ask in the hackathon Discord and Flagsmith will unblock you.** Pricing: flagsmith.com/pricing | "Start on Cloud for free" |
| **Self-hosting** | Jacob: "for this hackathon we do want you to try self-hosted" | Required only for Track 03 |
| **Teammates** | You invite teammates by email from the Register flow | Every member registers |

### Flagsmith product points from the demo
- Hierarchy: **Organisation → Projects → Environments** (dev / staging / QA / prod). Define a flag once and promote it across environments. A flag has a default **on/off state** plus an optional **value**.
- A multivariate flag can serve values (e.g. control 100%, treatment 0%) with no experiment attached. The experiment sets the split.
- **Warehouse is per environment** so test data stays separate from production. Self-hosted / open source uses **Postgres** (already a Flagsmith prerequisite). SaaS offers a one-click managed warehouse or bring-your-own.
- **The experiment wizard has an audience step.** You can restrict the experiment to a **segment** (e.g. trial users), then set the % of that audience enrolled and the control/treatment split.
- A flag already used by one experiment can't be picked for another.
- Bucketing is **deterministic, by hashing the identifier**. The same identifier always gets the same variant, and the split converges to the weights as data grows.
- **Exposure and conversion events can fire in different places** (e.g. exposure in the frontend, conversion later in the backend), as long as they use the same identity.
- Demo app: a "Flagsmith swag shop" (flag `new_checkout_offer`, metric "checkout conversion" = occurrence, higher is better). It shows a **debug panel** with the current variant and identity, a "new identity" button to re-bucket, and a "batch data" button to seed traffic. Result: 1,500 exposures → **99% probability that treatment wins, credible interval +1.6% to +29.1%** (doesn't cross zero, so it's a real win). There is also a time-series chart of exposures and conversions per variant.
- Live remote-config demo: turning off the `announcement` flag removed a banner without a redeploy. Changing its value ("Hello hackers") updated the banner text on the next flag refetch. Identity **overrides** were also shown.
- **Remote vs local eval:** local eval polls on a configurable interval and evaluates in-process. Remote eval calls the API on every read. Network latency rarely matters. What matters is *when* you refetch flags.
- **Offline / API down:** local eval keeps serving the last known good state. Remote eval needs a default handler. The SDKs include offline and default handlers (inject defaults at build time or hardcode them). See the "defensive coding" section of the docs.
- **Traits vs segments:** a trait is a property you send (e.g. `country`, `is_beta_tester`). A segment is a rule over traits (e.g. `country == IN`). Put an override on that segment.
- Integrations: **OpenFeature** (Flagsmith works as a provider for most OpenFeature SDKs), plus a **GitHub integration** that shows feature states on PRs and issues, and a Jira integration. Flags pair well with **trunk-based development**.
- SDKs cover web, mobile (incl. Flutter) and backend.
- **Flag vs env var:** for a few global on/off switches, an env var or key-value store is fine. Flags earn their place with % rollouts, targeting, per-environment state, staged rollout plans, experiments, governance (ownership, who can change what, audit log) and flag lifecycle (is it safe to delete?).

### Track-specific signals
- **Track 02:** Flagsmith "likes the **CLI** more than the MCP" because it's more performant. Custom tools calling the REST API or CLI directly are fine; the official MCP server isn't required. They may later rebuild the MCP server on top of the CLI. Jacob liked the idea of an "describe an experiment in plain English → AI prepares it → human approves → it's created" tool.
- **Skills contribution idea:** Flagsmith hopes to launch an **open-source shared set of agent skills**. A skill that helps define an experiment would be "a really cool way to contribute." There's no skills ecosystem yet beyond GitHub, so this is a gap.
- **Track 03:** look at Flagsmith GitHub issues (especially **good first issue** and heavily upvoted or commented ones). Most of their internal roadmap is too big for a hackathon. Alternatively, use the SDK in your language and build whatever annoyed you along the way. Running Flagsmith open source locally is enough to start.

### What would impress the Flagsmith team (Jacob)
- **Creative use of experiments**, especially **more interesting metrics** than "more clicks is good", e.g. lower-is-better, count, sum/mean, or should-not-increase guardrails. "Advanced isn't better", it just has to be interesting.
- **Real-world value:** solving a real problem for a passion project, a local club or community, a neighbour or family member. "Anything that's real value is cool to me."

## 11. Ecosystem & tooling gaps (researched 24 Nov)

**Experimentation analysis (docs):**
- **Engine:** Bayesian (the frequentist engine is deferred).
- **What you get, per metric:** lift, 95% credible interval and win probability (also labelled "chance to beat control" or "chance to be best").
- **Verdicts:** winning if the probability is above 95%, losing if below 5%, otherwise inconclusive.
- **Metrics:** you can have several per experiment, as goal or guardrail metrics. Guardrails come from each metric's expected direction.
- **Minimum data:** each variant needs at least 50 identities, and occurrence metrics need at least 5 conversions. Until then it shows "Collecting data".
- **SRM warning:** flags a suspicious traffic split once there are at least 100 identities. Don't act on results while it shows.
- **Identities seen in two variants** are excluded from the results.
- **Stopping early:** the docs say checking results early ("peeking") is "safe" under the Bayesian engine. The blog's "don't stop early" advice is still sound practice.

**Missing in the docs:**
- No sample-size or power calculator, no minimum detectable effect guidance.
- No stopping-rule guidance and no multiple-comparison correction.
- No results export.

**MCP server** (`https://mcp.flagsmith.com`, 47 core tools):
- It can create, list, read and update experiments and metrics (only name and hypothesis can be updated on an experiment). It can read exposures and results, which return null until computed.
- It **cannot start or end experiments or refresh results.**

**CLI** (`flagsmith-cli`, Go):
- Commands include `init`, `flag list/enable`, `evaluate --identity`, `eval <f> --test` (exits non-zero when the flag is off, for CI) and `environment document`.
- `api <path>` gives raw API access. That is how you start experiments and refresh results.
- Output: `--json` and `--jq`. A GitHub Action, `Flagsmith/setup-cli@v1`, uses OIDC.

**Self-hosted Experimentation:**
- Set `EXPERIMENTATION_ENABLED=true`.
- The quick option is the "Flagsmith database" warehouse, which requires Postgres.
- The full docker-compose stack runs ClickHouse, the ingestion service and warehouse delivery.

**What already exists:**
- Core tools: the CLI, the MCP server (0 stars), the Terraform provider, a Backstage plugin (0 stars) and an n8n node.
- Integrations: Jira, OpenFeature providers (JS, Python, Kotlin, Swift), plus 19 more covering Datadog, Grafana, Sentry, Slack, Segment, Amplitude, Mixpanel, Heap and others.

**Gaps:**
- **No VS Code extension.** It's on the organisers' own idea list, so expect duplicates.
- **No agent-skills repo** (Flagsmith only has an `AGENTS.md`).
- OFREP support (#3617) and the remaining OpenFeature providers (#5380) are open issues.
- Webhooks only send FLAG_UPDATED (#72, good first issue).
- Integration health (#4324) and before/after flag state in integrations (#687) are open.
- The `experimentation-demo-app` repo returns 404.

## 12. Open questions (still not published)
- Submission questionnaire fields; demo video max length/hosting.
- Judges' names; results date.
- Multi-track submission (webinar says yes, rules say one track): confirm in Discord.
- Exact free-tier limits for Experimentation / managed warehouse. The practical answer is to self-host, or ask in Discord if you hit a limit.

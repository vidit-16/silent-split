// Builds the site into site/dist: the story page (/) and the run explorer (/runs/). Every number comes
// from site/data/numbers.json (scripts/numbers.mjs), the showcase (pilot/showcase) or the run export
// (site/data/runs*, scripts/export-site-data.mjs). Nothing is typed by hand.
// Usage: node site/build.mjs
import { readFileSync, writeFileSync, mkdirSync, cpSync, existsSync, rmSync, readdirSync } from 'node:fs';

const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const at = (p) => `${root}${p}`;
const N = JSON.parse(readFileSync(at('site/data/numbers.json'), 'utf8'));
const show = JSON.parse(readFileSync(at('pilot/showcase/index.json'), 'utf8'));
const OUT = at('site/dist');
// The public repo, filled in when it is published (e.g. https://github.com/<user>/<repo>). Until then the links say so.
const REPO = (process.env.SITE_REPO ?? 'https://github.com/vidit-16/silent-split').replace(/\/$/, '');
const SITE = (process.env.SITE_URL ?? 'https://silent-split-dusky.vercel.app').replace(/\/$/, '');
// PR_URL: the opened pull request to Flagsmith's docs, once it exists.
const PR_URL = process.env.PR_URL ?? 'https://github.com/Flagsmith/flagsmith/pull/9174';
const gh = (path = '') => (REPO ? `${REPO}${path ? `/blob/main/${path}` : ''}` : '#repo-not-public-yet');

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const get = (path) => path.split('.').reduce((o, k) => o?.[k], N);
const num = (path) => { const v = get(path); if (v == null) throw new Error(`missing number: ${path}`); return v; };
const k = (n) => `${Math.round(n / 1000)}k`;
const pct = (x, d = 1) => `${x >= 0 ? '+' : '−'}${Math.abs(x * 100).toFixed(d)}%`;
const ci = ([a, b]) => `${(a * 100).toFixed(1)}–${(b * 100).toFixed(1)}%`;
const inf = (exp, metric, arm) => { const i = num(`flagsmith.${exp}.metrics.${metric}.inference.${arm}`); return i; };
const range = (i) => `${pct(i.lift)} (${pct(i.ci_low)} to ${pct(i.ci_high)})`;
const meanOf = (key, arm) => { const v = N.flagsmith[key].metrics.agent_checks_passed.variants[arm === 'official_control' || arm === 'control' ? 'control' : arm]; return (v.sum / v.n).toFixed(2); };
const runsLink = (q, text) => `<a class="link" href="/runs/?${new URLSearchParams(q)}">${text}</a>`;
const md = (s) => esc(s).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');

// ---------- lanes from the showcase traces ----------
function lane(runId) {
  const g = JSON.parse(readFileSync(at(`pilot/showcase/${runId}/grade.json`), 'utf8'));
  return {
    run: runId,
    visitors: g.notes.trace.visitors.map((v) => {
      const ex = v.requests.flatMap((r) => r.exposures);
      return { id: v.identities[0] ?? null, variant: ex[0]?.variant ?? null, exposed: ex.length > 0, converted: v.converted, attributed: v.conversion_attributed };
    }),
  };
}
const heroBroken = show.hero.find((h) => h.arm === 'control');
const heroFixed = show.hero.find((h) => h.arm !== 'control');
const GAME_ORDER = ['main-mwv3n76q-129--control', 'main-mwv3n76q-099--agent_ready', 'main-mwv3n76q-013--node_only', 'main-mwv3n76q-094--control', 'main-mwv3n76q-113--agent_ready', 'main-mwv3n76q-056--node_only'];
const game = GAME_ORDER.map((id) => {
  const e = show.game.find((g) => g.runId === id);
  if (!e) throw new Error(`game run not in the showcase: ${id}`);
  const report = readFileSync(at(`pilot/showcase/${id}/agent-summary.md`), 'utf8').trim();
  const shot = existsSync(at(`site/assets/apps/${id}.png`)) ? `assets/apps/${id}.png` : null;
  return { id, docs: e.docs, wired: e.regrade.wired, report, shot, signed_up: e.signed_up, lane: lane(id) };
});
const lanes = { broken: lane(heroBroken.runId), fixed: lane(heroFixed.runId) };

// ---------- numbers used in the copy ----------
const m = N.main, v2 = N.v2, v3 = N.v3, off = N.official, fr = N.frontier.reference;
const checklist = readFileSync(at('pilot/docs/checklist_v3.md'), 'utf8').split('\n').filter((l) => /^\d+\. /.test(l)).map((l) => l.replace(/^\d+\. /, ''));
const sharedSilent = m.node_only.silent_kinds;
const stamp = new Date(N.generated_at).toUTCString().replace(/ \d\d:\d\d:\d\d GMT/, '');
const officialVerdict = N.flagsmith.official?.metrics?.agent_wired_correctly?.inference?.official_live_checklist;
const officialChecks = N.flagsmith.official?.metrics?.agent_checks_passed?.inference?.official_live_checklist;
const officialResilient = N.flagsmith.official?.metrics?.agent_resilient?.inference?.official_live_checklist;
// The official round ran in two batches (one per day); the checklist arm's wiring per batch, from the run export.
const allRuns = (() => { const r = JSON.parse(readFileSync(at('site/data/runs.json'), 'utf8')); return Array.isArray(r) ? r : r.runs; })();
const offDays = Object.values(allRuns.filter((r) => r.round === 'official' && r.arm === 'official_live_checklist').reduce((acc, r) => {
  const batch = r.id.split('-')[1];
  (acc[batch] ??= { batch, day: new Date(r.started).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' }), runs: 0, wired: 0 });
  acc[batch].runs++; if (r.wired) acc[batch].wired++;
  return acc;
}, {})).sort((a, b) => a.batch.localeCompare(b.batch));
// How many runs the loop's draft for Flagsmith's prompt was made from, as its DRAFT.md records it.
const officialDraftRuns = Number(readFileSync(at('loop/official_next/DRAFT.md'), 'utf8').match(/from (\d+) graded runs/)[1]);
const v4 = JSON.parse(readFileSync(at('loop/official_live_v4/state.json'), 'utf8'));

// ---------- the docs exhibit (excerpts of the page the agents read) ----------
const exhibit = `
<h3>Run an Experiment</h3>
<p>Once an experiment is running, Flagsmith serves the variations automatically through the flag. Your application has two jobs: record exposures, and record conversion events.</p>
<h4>Initialise</h4>
<div class="tabs pin" id="pin-tabs"><span class="on">JavaScript</span><span>React</span><span>Python</span><span>Java</span><span>Node.js</span><span>Go</span><span>Flutter</span></div>
<pre>import flagsmith from '@flagsmith/flagsmith';

await flagsmith.init({
    environmentID: 'YOUR_CLIENT_SIDE_ENVIRONMENT_KEY',
    enableEvents: true,
    // eventProcessorConfig: { eventsApiUrl: '…' },
});
await flagsmith.<mark>identify</mark>('user_42');</pre>
<p class="pin" id="pin-events"><code>eventProcessorConfig</code> requires <code>enableEvents: true</code>; <code>init</code> throws without it. <span class="tag">JavaScript tab only</span></p>
<h4>Record exposures</h4>
<p>Call the experiment flag method at the point of display. It returns the variation and records an exposure for the identity.</p>
<pre class="pin" id="pin-ids">const flag = await flagsmith.getExperimentFlag('checkout_button', <mark>'user_42'</mark>);</pre>
<h4>Track conversions</h4>
<pre>flagsmith.trackEvent('purchase', { identifier: <mark>'user_42'</mark>, value: 99.5 });</pre>
<h4>Troubleshooting</h4>
<p>No results yet? Check that events are enabled, that the identifier matches between flags and events, and that the metric's event name is spelled the same.</p>
<p class="pin" id="pin-missing"><span class="tag">Missing: what to do when Flagsmith can't be reached</span></p>
<p class="credit">Excerpts of docs.flagsmith.com/experimentation/run-an-experiment as converted for the agents on 24 Nov 2026. © Flagsmith, BSD-3-Clause.</p>`;

// ---------- page ----------
const NAV = (current) => `<header class="nav">
  <a class="wordmark" href="/">Silent Split</a>
  <nav aria-label="Main"><ul>
    <li class="wide"><a href="/#idea">The experiment</a></li>
    <li class="wide"><a href="/#ship">Would you ship it?</a></li>
    <li class="wide"><a href="/#flagsmith">Flagsmith</a></li>
    <li><a href="/runs/"${current === 'runs' ? ' aria-current="page"' : ''}>Every run</a></li>
  </ul></nav>
</header>`;

const head = (title, desc, extra = '') => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:type" content="website">
<meta name="theme-color" content="#0a0d14">
<link rel="icon" href="/assets/icon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=League+Spartan:wght@700&family=Figtree:wght@400;600&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/styles.css">
<script>document.documentElement.classList.add('js')</script>
${extra}
</head>`;

const stepsIdea = [
  { say: 'Flagsmith picks the docs.', more: `A flag decides which version of the Run an Experiment page each agent reads. Every run is an identity in Flagsmith, so the split is Flagsmith's own.` },
  { say: 'The agent writes the code.', more: `A coding agent adds the experiment to a small Express app, alone, in a sandbox with no internet. Here are two agents' answers to the same question: who is this visitor?` },
  { say: 'Twenty visitors decide.', more: `We run the app and send 20 scripted visitors through it, about half of them signing up. What reached Flagsmith is the outcome, and Flagsmith gives the verdict.` },
];

const ROWS = [
  ['Runs', (a) => a.runs],
  ['Wired correctly', (a) => `${a.wired} of ${a.runs}`],
  ['95% interval', (a) => ci(a.wired_ci95)],
  ['Looked fine, measured nothing', (a) => a.looks_fine_but_broken],
  ['Crashed or returned errors', (a) => a.crashed],
  ['Input tokens per run', (a) => k(a.mean_input_tokens)],
];
const COLS = [["Today's page", m.control], ['Node.js tab only', m.node_only], ['Node.js only, plus the checklist', m.agent_ready]];

const BARS = [
  ["Today's page", 'main experiment', m.control.resilient, m.control.runs, ''],
  ['The checklist', 'main experiment', m.agent_ready.resilient, m.agent_ready.runs, 'bad'],
  ['Second version', 'adds a timeout and a fallback', v2.agent_ready_v2.resilient, v2.agent_ready_v2.runs, 'good'],
  ['Third version', 'shipped', v3.agent_ready_v3.resilient, v3.agent_ready_v3.runs, 'good'],
];

const ROUNDS = [
  {
    tab: 'Main experiment', date: '25 Nov', bands: [
      ["Today's page", 'The control', `${m.control.wired} of ${m.control.runs}`, `${m.control.resilient} of ${m.control.runs}`],
      ['Node.js tab only', 'The other SDK tabs removed', `${m.node_only.wired} of ${m.node_only.runs}`, `${m.node_only.resilient} of ${m.node_only.runs}`],
      ['The checklist', 'Node.js only, plus five checks', `${m.agent_ready.wired} of ${m.agent_ready.runs}`, `${m.agent_ready.resilient} of ${m.agent_ready.runs}`],
    ], decision: ['Not shipped', `A guardrail tripped: still renders when Flagsmith is down, ${m.control.resilient} of ${m.control.runs} → ${m.agent_ready.resilient} of ${m.agent_ready.runs}, ${range(inf('main', 'agent_resilient', 'agent_ready'))}.`],
  },
  {
    tab: 'Second version', date: '25 Nov', bands: [
      ['The checklist', 'Run again as the control', `${v2.agent_ready.wired} of ${v2.agent_ready.runs}`, `${v2.agent_ready.resilient} of ${v2.agent_ready.runs}`],
      ['Second version', 'Adds a sixth check: a timeout and a fallback', `${v2.agent_ready_v2.wired} of ${v2.agent_ready_v2.runs}`, `${v2.agent_ready_v2.resilient} of ${v2.agent_ready_v2.runs}`],
    ], decision: ['Not shipped', `Fixed the outage case, but wiring fell: ${range(inf('v2', 'agent_wired_correctly', 'agent_ready_v2'))}.`],
  },
  {
    tab: 'Third version', date: '26 Nov', bands: [
      ['The checklist', 'Run again as the control', `${v3.agent_ready.wired} of ${v3.agent_ready.runs}`, `${v3.agent_ready.resilient} of ${v3.agent_ready.runs}`],
      ['Third version', 'Adds a self-check: load the page twice, same identifier', `${v3.agent_ready_v3.wired} of ${v3.agent_ready_v3.runs}`, `${v3.agent_ready_v3.resilient} of ${v3.agent_ready_v3.runs}`],
    ], decision: ['Shipped', `Wiring held, ${range(inf('v3', 'agent_wired_correctly', 'agent_ready_v3'))}; outage case ${N.v3.agent_ready.resilient} of ${N.v3.agent_ready.runs} → ${N.v3.agent_ready_v3.resilient} of ${N.v3.agent_ready_v3.runs}, ${range(inf('v3', 'agent_resilient', 'agent_ready_v3'))}. On 27 Nov the experiment was completed in Flagsmith and the third version rolled out to every reader.`],
  },
  {
    tab: "Flagsmith's prompt", date: '26–27 Nov', bands: [
      ["Today's page", "Flagsmith's own coding-agent prompt", `${off.official_control.wired} of ${off.official_control.runs}`, `${off.official_control.resilient} of ${off.official_control.runs}`],
      ["Today's page with the checklist", 'Every SDK tab kept, as a docs change would leave it', `${off.official_live_checklist.wired} of ${off.official_live_checklist.runs}`, `${off.official_live_checklist.resilient} of ${off.official_live_checklist.runs}`],
    ], decision: ['Proposed upstream', 'The checklist, added to today\'s page, goes to Flagsmith as a pull request.'],
  },
  {
    tab: 'Fourth version', date: '28 Nov', bands: N.official_v4 ? [
      ['The third version', "Flagsmith's prompt, every tab kept", `${N.official_v4.official_live_checklist.wired} of ${N.official_v4.official_live_checklist.runs}`, `${N.official_v4.official_live_checklist.resilient} of ${N.official_v4.official_live_checklist.runs}`],
      ['Fourth version', 'Adds the events URL for self-hosted Flagsmith; three items made exact', `${N.official_v4.official_live_v4.wired} of ${N.official_v4.official_live_v4.runs}`, `${N.official_v4.official_live_v4.resilient} of ${N.official_v4.official_live_v4.runs}`],
    ] : [
      ['The third version', "Flagsmith's prompt, every tab kept", 'Runs 28 Nov', '50 runs planned'],
      ['Fourth version', 'Adds the events URL for self-hosted Flagsmith; three items made exact', 'Runs 28 Nov', '50 runs planned'],
    ], extra: v4Strip(), decision: v4Decision(),
  },
];

// The rule registered in pilot/official/PROTOCOL_v4.md, applied to Flagsmith's numbers: ship only if wiring's
// chance to be best is at least 95% and no guardrail's interval lies wholly on the wrong side of zero (or, where
// Flagsmith gives no inference, the fourth version's raw rate is worse).
// Flagsmith's interval for wiring against zero, and how the failures moved: the way the judges asked for v4.
function v4Strip() {
  const w = N.flagsmith.official_v4?.metrics?.agent_wired_correctly?.inference?.official_live_v4;
  if (!N.official_v4 || !w) return '';
  const lo = -0.3, hi = 0.6, x = (v) => `${(((v - lo) / (hi - lo)) * 100).toFixed(2)}%`;
  const k = (arm, kind) => N.official_v4[arm].silent_kinds?.[kind] ?? 0;
  const ids = (arm) => k(arm, 'new_identity_per_request') + k(arm, 'one_identity_ip') + k(arm, 'one_identity_constant');
  return `<div class="band v4strip">
          <div class="ci"><span class="lab">Wiring, fourth against third: Flagsmith's 95% interval</span>
            <div class="track" role="img" aria-label="${esc(`Lift ${range(w)}; the interval crosses zero`)}">
              <i class="zero" style="left:${x(0)}"><b>0</b></i>
              <i class="whisk" style="left:${x(w.ci_low)};width:calc(${x(w.ci_high)} - ${x(w.ci_low)})"></i>
              <i class="dot" style="left:${x(w.lift)}"></i>
              <span class="end" style="left:${x(w.ci_low)}">${pct(w.ci_low)}</span><span class="end" style="left:${x(w.ci_high)}">${pct(w.ci_high)}</span>
            </div>
            <span class="lab">Chance to be best ${(w.chance_to_win * 100).toFixed(1)}%. Needed 95%, set before the run. At 51 runs a version, wiring would have had to rise about 25 points, from 67% to over 90%, to clear it reliably.</span></div>
          <div class="swap"><span class="lab">Where the failures went</span>
            <p><span>Events never reached Flagsmith</span><b>${k('official_live_checklist', 'no_exposures')} → ${k('official_live_v4', 'no_exposures')}</b></p>
            <p><span>Wrong visitor identity</span><b>${ids('official_live_checklist')} → ${ids('official_live_v4')}</b></p>
            <span class="lab">v4's new item fixed the failure it was written for; some of the gain came back as identity mistakes.</span></div>
        </div>`;
}

function v4Decision() {
  const rule = 'The fourth version replaces the third only if Flagsmith gives wiring a chance to be best of at least 95% and no guardrail gets worse.';
  const f = N.flagsmith.official_v4;
  if (!N.official_v4 || !f?.metrics) return ['Registered before it runs', `Flagsmith experiment ${v4.experiment}. ${rule} Reported either way.`];
  const arm = 'official_live_v4', ctl = 'control';
  const g = (name) => f.metrics[name];
  const breached = [['agent_checks_passed', -1], ['agent_resilient', -1], ['agent_input_tokens', 1], ['agent_app_broken', 1]].filter(([name, bad]) => {
    const m = g(name); const i = m.inference?.[arm];
    if (i) return bad < 0 ? i.ci_high < 0 : i.ci_low > 0;
    const rate = (v) => v.sum / v.n; return bad * (rate(m.variants[arm]) - rate(m.variants[ctl])) > 0;
  });
  const w = g('agent_wired_correctly').inference?.[arm];
  const ship = w && w.chance_to_win >= 0.95 && breached.length === 0;
  const why = w ? `wiring ${range(w)}, chance to be best ${(w.chance_to_win * 100).toFixed(1)}%` : 'no verdict on wiring';
  return ship
    ? ['Shipped', `Flagsmith experiment ${v4.experiment}: ${why}, no guardrail worse. It replaces the third version in the pull request.`]
    : ['Tested, not shipped', `Flagsmith experiment ${v4.experiment}: ${why}${breached.length ? `; guardrail worse: ${breached.map(([n]) => n).join(', ')}` : ', no guardrail worse'}. The rule, set before the run, needed 95%, so the pull request keeps the third version.`];
}

const refCount = (side) => {
  const v = N.referee?.[side]?.results?.results?.payload?.metrics?.[0]?.variants;
  if (!v) throw new Error(`missing referee results: ${side}`);
  return { people: Object.values(v).reduce((a, x) => a + x.n, 0), signups: Object.values(v).reduce((a, x) => a + x.sum, 0) };
};
const refBroken = refCount('broken'), refFixed = refCount('fixed');
const refLead = Math.round(Math.max(...Object.values(N.referee.fixed.results.results.payload.metrics[0].inference).map((i) => Math.max(i.chance_to_win, 1 - i.chance_to_win))) * 100);
// Three pictures from Flagsmith: the sharp crops (scripts make them from fresh screenshots) when present, else the older shots.
const shot = (fresh, old) => (existsSync(at(`site/assets/flagsmith/${fresh}`)) ? `/assets/flagsmith/${fresh}` : `/assets/flagsmith/${old}`);
const pngSize = (url) => { const f = at(`site${url}`); if (!url.endsWith('.png') || !existsSync(f)) return ''; const b = readFileSync(f); return ` width="${b.readUInt32BE(16)}" height="${b.readUInt32BE(20)}"`; };
const TRIO = [
  [shot('winner-crop.png', 'winner.jpg'), 'Flagsmith confirming the third version', `<strong>The winner, confirmed.</strong> Flagsmith suggested rolling the third version out; it now reads rolled out to everyone.`, existsSync(at('site/assets/flagsmith/winner-phone.png')) ? '/assets/flagsmith/winner-phone.png' : null],
  [shot('experiments-crop.png', 'experiments.jpg'), 'The experiments in Flagsmith', `<strong>Every round is an experiment.</strong> One per docs version, each set up in Flagsmith before its first run.`],
  [shot('rollout-crop.png', 'flag.jpg'), 'The third version rolled out in Flagsmith', `<strong>Shipped by the flag.</strong> On 27 Nov we completed the experiment and rolled the third version out to every reader.`],
];
const ALSO = [
  ['A guardrail, tested head on.', `The checklist broke the outage case, so the second round made it the primary metric: ${range(inf('v2', 'agent_resilient', 'agent_ready_v2'))}.`],
  ['The referee.', `We also let Flagsmith judge two apps the agents built. A broken one gave it ${refBroken.people} people and ${refBroken.signups || 'no'} sign-ups, and it computed nothing. A fixed one gave ${refFixed.people} people and ${refFixed.signups} sign-ups; control led at ${refLead}%, short of a confirmed winner. Right, since scripted visitors have no preference.`],
];
const pic = (name) => (existsSync(at(`site/assets/flagsmith/${name}.jpg`)) ? `/assets/flagsmith/${name}.jpg` : existsSync(at(`pilot/referee/screens/${name}.jpg`)) ? `/assets/flagsmith/${name}.jpg` : null);

const R = N.reach;
const rinf = (key, metric) => Object.values(N.flagsmith[key]?.metrics?.[metric]?.inference ?? {})[0] ?? null;
const frac = (a, metric = 'wired') => `${a[metric]} of ${a.runs}`;
const best = (i) => `${(i.chance_to_win * 100).toFixed(1)}%`;
const reachCards = [
  ['A Python app', `gpt-5.4-mini · Flask · Flagsmith experiment ${N.flagsmith.py.experiment}`,
    [['Wired correctly', frac(R.py.official_control), frac(R.py.official_live_checklist_py2)],
     ['Still works with Flagsmith down', frac(R.py.official_control, 'resilient'), frac(R.py.official_live_checklist_py2, 'resilient')],
     ['App broken', frac(R.py.official_control, 'crashed'), frac(R.py.official_live_checklist_py2, 'crashed')]],
    'No verdict: the run cap was reached with today\'s page at 48',
    `Flagsmith needs 50 a version. Shown as a description only: 95% intervals ${ci(R.py.official_control.wired_ci95)} and ${ci(R.py.official_live_checklist_py2.wired_ci95)}. The checklist was written for the Python SDK, and its wording was fixed once after a first attempt crashed every app.`],
  ['A newer small model', `gpt-6-luna · Node.js · Flagsmith experiment ${N.flagsmith.luna.experiment}`,
    [['Wired correctly', frac(R.luna.official_control), frac(R.luna.official_live_checklist)],
     ['Still works with Flagsmith down', frac(R.luna.official_control, 'resilient'), frac(R.luna.official_live_checklist, 'resilient')],
     ['App broken', frac(R.luna.official_control, 'crashed'), frac(R.luna.official_live_checklist, 'crashed')]],
    'Doesn\'t carry over on wiring: it already wires',
    `Wiring: chance to be best ${best(rinf('luna', 'agent_wired_correctly'))}, no significant change. Outage case: ${best(rinf('luna', 'agent_resilient'))}. The broken apps count against the checklist under our rule.`],
  ['A third small model', `gpt-reserve · Node.js · Flagsmith experiment ${N.flagsmith.reserve.experiment}`,
    [['Wired correctly', frac(R.reserve.official_control), frac(R.reserve.official_live_checklist)],
     ['Still works with Flagsmith down', frac(R.reserve.official_control, 'resilient'), frac(R.reserve.official_live_checklist, 'resilient')],
     ['App broken', frac(R.reserve.official_control, 'crashed'), frac(R.reserve.official_live_checklist, 'crashed')]],
    'Doesn\'t carry over: unclear on wiring, and a guardrail counts against it',
    `Wiring: chance to be best ${best(rinf('reserve', 'agent_wired_correctly'))}. Outage case: ${best(rinf('reserve', 'agent_resilient'))}. Most of its failures were runs that stopped at a step our sandbox couldn't do, on both pages.`],
];

const QA = [
  ['Is this only one model?', `On wiring, mostly yes. gpt-5.4-mini almost never wired from today's page, in Node.js and Python. Two newer small models wired ${frac(R.luna.official_control)} and ${frac(R.reserve.official_control)} from it, and a frontier model ${fr.control.wired} of ${fr.control.runs} on our earlier, shorter task.`, `For the models that already wire, the checklist's gain is apps that keep working when Flagsmith is down: ${frac(R.luna.official_control, 'resilient')} → ${frac(R.luna.official_live_checklist, 'resilient')} and ${frac(R.reserve.official_control, 'resilient')} → ${frac(R.reserve.official_live_checklist, 'resilient')}.`],
  ['Were the rules set before the runs?', "Yes. Each round's hypothesis, metrics and guardrails were set in Flagsmith before its first run, and Flagsmith's own timestamps show it.", 'None was edited afterwards. The round with Flagsmith\'s prompt was also committed to the repository before it ran.'],
  ['Did you pick the dramatic runs?', 'No. The runs on this page were drawn by a published rule, with the seed in the repository.', `Seed: "${esc(show.seed)}". Every run, picked or not, is in the run explorer.`],
  ['Does the setup itself make a difference?', `An A/A test came first: two identical copies of an earlier checklist wired ${N.aa.agent_ready.wired} of ${N.aa.agent_ready.runs} and ${N.aa.agent_ready_b.wired} of ${N.aa.agent_ready_b.runs}.`, 'No difference where none exists.'],
  ['Where do the numbers come from?', `Every number here is generated from the run files and Flagsmith's API, as of ${stamp}.`, `${num('total_graded_runs')} graded runs, ${N.stopped_first_attempts} of them from two first attempts that were stopped and are never used in a result. Runs cut short by usage limits never counted and never reached Flagsmith.`],
];

const index = `${head('Silent Split', `We A/B tested Flagsmith's experiment docs on coding agents, using Flagsmith. With Flagsmith's own agent prompt and today's page, a small model wired ${off.official_control.wired} of ${off.official_control.runs} tests. With a six-item checklist added: ${off.official_live_checklist.wired} of ${off.official_live_checklist.runs}.`, `<meta property="og:image" content="${SITE}/assets/preview.png"><meta property="og:url" content="${SITE}/"><meta name="twitter:card" content="summary_large_image">`)}
<body>
${NAV('story')}
<main>
<section class="hero wrap" aria-labelledby="h-hero">
  <h1 id="h-hero" data-rise style="--i:0">${off.official_control.wired} of ${off.official_control.runs} agents wired the A/B test.</h1>
  <div class="hero-grid">
  <div class="hero-copy">
  <p class="intro" data-rise style="--i:1">We pasted Flagsmith's own coding-agent prompt, unchanged, into a small coding model, gpt-5.4-mini, and pointed it at today's Run an Experiment page, ${off.official_control.runs} times. ${runsLink({ round: 'official', docs: "Today's page" }, 'Not one app')} measured its test correctly: one identity per visitor, every exposure and sign-up recorded. With a six-item checklist added to the same page, every SDK tab kept: ${runsLink({ round: 'official', docs: "Today's page with the checklist" }, `${off.official_live_checklist.wired} of ${off.official_live_checklist.runs}`)}.</p>
  <p class="second" data-rise style="--i:2">Our first experiment, with a shorter task: ${runsLink({ round: 'main', docs: "Today's page" }, `${m.control.wired} of ${m.control.runs}`)} from today's page, ${runsLink({ round: 'main', docs: 'Node.js tab only' }, `${m.node_only.wired} of ${m.node_only.runs}`)} from its Node.js part alone, ${runsLink({ round: 'main', docs: 'The checklist' }, `${m.agent_ready.wired} of ${m.agent_ready.runs}`)} with the first five checklist items added.</p>
  <div class="actions" data-rise style="--i:3"><a class="button" href="#ship">Would you ship it?</a><a class="link" href="/runs/">See all ${num('total_graded_runs')} runs</a></div>
  <p class="caveat" data-rise style="--i:4">The wiring failures are this model's: two newer small models wired ${frac(R.luna.official_control)} and ${frac(R.reserve.official_control)} from today's page, and a frontier model ${fr.control.wired} of ${fr.control.runs} on our shorter task. What held on every model: apps built from today's page <a class="link" href="#reach">fall over when Flagsmith is down</a>, and the checklist fixes that.</p>
  </div>
  <div class="stage">
    <p class="stage-cap small">Replayed from two runs of the main experiment: 20 scripted visitors each.</p>
    <div class="fragment lane" data-ui id="hero-lane">
      <div class="lane-head">
        <div class="lane-tabs" role="tablist" aria-label="Docs version">
          <button role="tab" aria-selected="true" data-lane="broken">Today's page</button>
          <button role="tab" aria-selected="false" data-lane="fixed">With the checklist</button>
        </div>
        <span class="lane-run" id="hero-run">run ${esc(heroBroken.runId.replace('main-', ''))}</span>
      </div>
      <div id="hero-lane-body"></div>
    </div>
  </div>
  </div>
</section>

<section class="section wrap" id="idea" aria-labelledby="h-idea">
  <h2 id="h-idea" class="idea-head" data-reveal>An A/B test of the A/B testing docs</h2>
  <p class="intro-copy idea-intro" data-reveal style="--i:1">We ran it with the product the docs are for. ${num('total_graded_runs')} runs, every one graded by running the code the agent wrote.</p>
  <div class="grid pinned">
    <div class="steps">
      ${stepsIdea.map((s, i) => `<div class="step${i === 0 ? ' active' : ''}" data-step="${i}"><p>${esc(s.say)}</p><p>${esc(s.more)}</p></div>`).join('\n      ')}
    </div>
    <div class="holder">
      <div class="board">
        <div class="state on" data-state="0" data-ui>
          <div class="term"><h3>Flagsmith · flag <code>docs_variant</code></h3>
            <pre><span class="k">identity</span>   main-mwv3n76q-091
<span class="k">variation</span>  <span class="v">agent_ready</span>
<span class="k">docs</span>       Node.js only, plus the checklist

<span class="k">identity</span>   main-mwv3n76q-134
<span class="k">variation</span>  <span class="v">control</span>
<span class="k">docs</span>       Today's page, every SDK tab</pre></div>
          <div class="term"><h3>Assigned so far, main experiment</h3>
            <pre><span class="k">control</span>      ${m.control.runs} runs
<span class="k">node_only</span>    ${m.node_only.runs} runs
<span class="k">agent_ready</span>  ${m.agent_ready.runs} runs</pre></div>
        </div>
        <div class="state" data-state="1" data-ui>
          <div class="term"><h3>Run 134, today's page · server.js</h3>
            <pre><span class="add">+const visitorId = 'launchpad-visitor';</span>
<span class="add">+const flag = await flagsmith.getExperimentFlag('cta_label', visitorId);</span>
<span class="add">+flagsmith.trackEvent('signup_clicked', { identifier: visitorId });</span></pre></div>
          <div class="term"><h3>Run 091, with the checklist · server.js</h3>
            <pre><span class="add">+  const cookies = getCookies(req.headers.cookie);</span>
<span class="add">+  if (cookies[VISITOR_COOKIE]) return cookies[VISITOR_COOKIE];</span>
<span class="add">+  const visitorId = crypto.randomUUID();</span>
<span class="add">+  res.cookie(VISITOR_COOKIE, visitorId, { httpOnly: true, sameSite: 'lax' });</span>
<span class="add">+const flag = await flagsmith.getExperimentFlag(CTA_FLAG, visitorId);</span>
<span class="add">+flagsmith.trackEvent('signup_clicked', { identifier: visitorId });</span></pre></div>
        </div>
        <div class="state" data-state="2" data-ui>
          <div class="lane" id="idea-lane"></div>
          <div class="term"><h3>Sent to Flagsmith for run 091</h3>
            <pre><span class="k">agent_wired_correctly</span>  1
<span class="k">agent_checks_passed</span>    6 of 6
<span class="k">agent_input_tokens</span>     ${heroFixed.original.input_tokens.toLocaleString('en-GB')}</pre></div>
        </div>
      </div>
    </div>
  </div>
</section>

<section class="section" id="ship" aria-labelledby="h-ship">
  <div class="split">
    <div class="left">
      <p class="meta" id="game-meta">Round 1 of ${game.length} · the agent's own report</p>
      <div class="report" id="game-report"></div>
    </div>
    <div class="right">
      <p class="meta" id="game-docs">The app it built, running</p>
      <div id="game-app"></div>
      <div class="choices" id="game-choices">
        <button class="button dark" data-call="ship">Ship it</button>
        <button class="button outline" data-call="back">Send it back</button>
        <a class="link" id="game-code" href="/runs/">See the code</a>
      </div>
      <div class="reveal" id="game-reveal" hidden></div>
      <p class="score" id="game-score">Every agent here opened its report with "Done." These rounds were drawn by a published rule, not picked. In the full experiment, ${m.control.looks_fine_but_broken} of ${m.control.runs} apps built from today's page looked like this and measured nothing.</p>
    </div>
    <h2 id="h-ship"><span class="a">Would you</span> <span class="b">ship it?</span></h2>
  </div>
</section>

<section class="section wrap" aria-labelledby="h-why">
  <div class="grid exhibit">
    <div class="notes">
      <h2 id="h-why" data-reveal>Four ways today's page goes wrong</h2>
      <p class="intro-copy" data-reveal style="--i:1">The page as the agents read it. Four notes from the runs.</p>
      <div class="note" data-reveal><strong>${m.control.crash_causes.browser_sdk_method} of ${m.control.runs}</strong><p>The JavaScript tab is the browser SDK. ${m.control.crash_causes.browser_sdk_method} runs copied it into a Node server, where <code>identify</code>, <code>track</code> and <code>getValue</code> don't exist, and the app crashed. With the other tabs removed, crashes fell from ${m.control.crashed} of ${m.control.runs} to ${m.node_only.crashed} of ${m.node_only.runs}.</p></div>
      <div class="note" data-reveal><strong>${sharedSilent.one_identity_ip + sharedSilent.one_identity_constant} of ${m.node_only.runs}</strong><p>Every example uses one fixed identifier. Agents copied the pattern, not the string. With the Node-only page, ${sharedSilent.one_identity_ip + sharedSilent.one_identity_constant} of ${m.node_only.runs} apps gave every visitor one identity: ${sharedSilent.one_identity_ip} used the IP address and ${sharedSilent.one_identity_constant} a name they made up. Nothing errors, and the test is dead.</p></div>
      <div class="note" data-reveal><strong>${m.control.crash_causes.events_without_enableEvents} runs</strong><p>Setting <code>eventProcessorConfig</code> without <code>enableEvents: true</code> throws, in Node.js too. The page says so only under the JavaScript tab, not the Node.js one. ${m.control.crash_causes.events_without_enableEvents} Node.js runs hit it.</p></div>
      <div class="note" data-reveal><strong>No line</strong><p>Nothing on the page says what to do when Flagsmith can't be reached.</p></div>
    </div>
    <div class="page" data-ui aria-label="Excerpts of Flagsmith's Run an Experiment page">${exhibit}</div>
  </div>
</section>

<section class="section wrap compare" id="fix" aria-labelledby="h-fix">
  <h2 id="h-fix" data-reveal>Six checks before you finish</h2>
  <div class="checklist" data-reveal style="--i:1">
    <ol>${checklist.map((c) => `<li>${md(c)}</li>`).join('')}</ol>
    <p class="src small">The shipped checklist, about 300 words. The main experiment below ran its first version, five checks; rounds two and three added the last item and the self-check in the first.</p>
  </div>
  <div class="ctable" role="table" aria-label="Main experiment, same model, run side by side and assigned by Flagsmith">
    <span class="feat" aria-hidden="true"></span>
    <div class="head" role="columnheader"></div>${COLS.map(([n], i) => `<div class="head${i === 2 ? ' c3' : ''}" role="columnheader">${esc(n)}</div>`).join('')}
    ${ROWS.map(([name, f], r) => `<div class="name${r % 2 ? ' alt' : ''}" role="rowheader">${esc(name)}</div>${COLS.map(([n, a], i) => `<div class="${r % 2 ? 'alt' : ''}${i === 2 ? ' c3' : ''}" role="cell" data-col="${esc(n)}">${esc(f(a))}</div>`).join('')}`).join('\n    ')}
  </div>
  <div class="after">
    <p>Flagsmith's verdict on the checklist against today's page: checks passed ${pct(inf('main', 'agent_checks_passed', 'agent_ready').lift)}, chance to be best ${(inf('main', 'agent_checks_passed', 'agent_ready').chance_to_win * 100).toFixed(0)}%; input tokens ${pct(inf('main', 'agent_input_tokens', 'agent_ready').lift)}, not a clear change.</p>
    <p class="muted">Flagsmith gave no verdict on "wired correctly" itself: it waits for at least 5 successes in each version, and today's page had ${m.control.wired}.</p>
  </div>
</section>

<section class="section bars" aria-labelledby="h-side">
  <div class="copy wrap">
    <div>
      <p class="figure" data-reveal>${m.agent_ready.resilient} of ${m.agent_ready.runs}</p>
      <h2 id="h-side" data-reveal style="--i:1">Our fix broke something else</h2>
    </div>
    <div class="story" data-reveal style="--i:2">
      <p>Before the first run, we added a guardrail: does the page still render when Flagsmith is down? With today's page, ${m.control.resilient} of ${m.control.runs} apps did. With the checklist, ${m.agent_ready.resilient} of ${m.agent_ready.runs}. Flagsmith flagged it, ${pct(inf('main', 'agent_resilient', 'agent_ready').lift)}, so we didn't ship it.</p>
      <p>The next version fixed the outage case, ${v2.agent_ready_v2.resilient} of ${v2.agent_ready_v2.runs}, but wiring fell to ${v2.agent_ready_v2.wired} of ${v2.agent_ready_v2.runs}, mostly from cookies read without a parser. The third asks the agent to load the page twice and confirm the same identifier comes back: ${v3.agent_ready_v3.wired} of ${v3.agent_ready_v3.runs} wired, and ${v3.agent_ready_v3.resilient} of ${v3.agent_ready_v3.runs} still rendered with Flagsmith down.</p>
    </div>
  </div>
  <figure class="chart waiting wrap" data-ui>
    <figcaption><strong>Still renders with Flagsmith down</strong><span>Share of apps, by docs version</span></figcaption>
    ${BARS.map(([label, note, a, n, cls]) => `<div class="hbar ${cls}" style="--v:${(a / n).toFixed(3)}"><span class="lbl">${esc(label)}<small>${esc(note)}</small></span><span class="track"><span class="fill"></span></span><span class="val">${Math.round((a / n) * 100)}%<small>${a} of ${n}</small></span></div>`).join('\n    ')}
  </figure>
</section>

<section class="section wrap agenda" aria-labelledby="h-loop">
  <div class="top">
    <h2 id="h-loop" data-reveal><span>Failures write</span> the next version</h2>
    <a class="button quiet" href="${gh('scripts/loop.mjs')}">The loop command</a>
  </div>
  <div class="body">
    <div class="tabs" role="tablist" aria-label="Rounds">
      ${ROUNDS.map((r, i) => `<button role="tab" aria-selected="${i === 2}" data-day="${i}"><span>${esc(r.tab)}</span><small>${esc(r.date)} 2026</small></button>`).join('\n      ')}
    </div>
    <div>
      ${ROUNDS.map((r, i) => `<div class="day${i === 2 ? ' on' : ''}" role="tabpanel" data-day="${i}">
        ${r.bands.map(([name, note, w, res]) => `<div class="band"><span class="t">${esc(name)}<small>${esc(note)}</small></span><span class="m">${esc(w)}<small>wired correctly</small></span><span class="m">${esc(res)}<small>survive Flagsmith down</small></span></div>`).join('')}
        ${r.extra ?? ''}
        <div class="band decision"><span class="t">${esc(r.decision[0])}<small>${esc(r.decision[1])}</small></span></div>
      </div>`).join('\n      ')}
    </div>
  </div>
  <div class="loopnote"><p>Each round's failed runs become the next version. A command drafts it from a fixed library, with the agents' own code as evidence, and a person approves; every change in Flagsmith is a printed CLI command. It missed the fourth version's biggest fix, an events URL the SDK ignores, so we added that by hand and said so. We then let a small model draft from the same runs: it missed that fix three times out of three, and its one idea contradicted the SDK. So a person still reads every proposal.</p></div>
</section>

<section class="section wrap fs" id="flagsmith" aria-labelledby="h-fs">
  <h2 id="h-fs" data-reveal>Flagsmith decides</h2>
  <p class="lead" data-reveal style="--i:1">Every round is a Flagsmith experiment, with its hypothesis, primary metric and guardrails set before the first run. A flag picks the docs each agent reads; Flagsmith's analysis says what ships.</p>
  <div class="trio">
    ${TRIO.map(([src, alt, cap, phone], i) => `<figure data-reveal style="--i:${i}"><div class="crop"><picture>${phone ? `<source media="(max-width: 640px)" srcset="${phone}">` : ''}<img src="${src}" alt="${esc(alt)}"${pngSize(src)}></picture></div><figcaption>${cap}</figcaption></figure>`).join('\n    ')}
  </div>
  <ul class="also">
    ${ALSO.map(([t, p]) => `<li><strong>${esc(t)}</strong> ${esc(p)}</li>`).join('\n    ')}
  </ul>
</section>

<section class="section wrap mosaic" aria-labelledby="h-official">
  <h2 id="h-official">What about Flagsmith's prompt?</h2>
  <p class="lead">The hackathon page suggests pasting Flagsmith's setup prompt into a coding agent. We tested it, unchanged, with today's page and with the checklist added, every SDK tab kept.</p>
  <div class="tiles">
    <figure class="shot shutter" data-reveal>
      ${existsSync(at('site/assets/flagsmith/prompt.png')) ? '<img src="/assets/flagsmith/prompt.png" alt="Flagsmith\'s Set up an experiment with a coding agent page" width="1600" height="1000" loading="lazy">' : ''}
      <figcaption class="over">With today's page, ${off.official_control.crashed} of ${off.official_control.runs} apps crashed. ${off.official_control.crash_causes.browser_sdk_method} of them called browser-SDK methods in Node.js. Of the rest, ${off.official_control.silent_kinds.one_identity_ip} gave every visitor the IP address as the identity.</figcaption>
    </figure>
    <div class="side">
      <div class="tile" data-reveal style="--i:1">
        <div class="pair">
          <div><b><a href="/runs/?round=official&amp;docs=${encodeURIComponent("Today's page")}">${off.official_control.wired}/${off.official_control.runs}</a></b><span>wired correctly from today's page</span></div>
          <div><b><a href="/runs/?round=official&amp;docs=${encodeURIComponent("Today's page with the checklist")}">${off.official_live_checklist.wired}/${off.official_live_checklist.runs}</a></b><span>with the checklist added</span></div>
        </div>
      </div>
      <dl class="facts small">
        <div><dt>Model</dt><dd>gpt-5.4-mini</dd></div>
        <div><dt>Prompt</dt><dd>Flagsmith's, unchanged</dd></div>
        <div><dt>95% intervals</dt><dd>${ci(off.official_control.wired_ci95)} and ${ci(off.official_live_checklist.wired_ci95)}</dd></div>
        <div><dt>The split</dt><dd>${off.official_control.runs} and ${off.official_live_checklist.runs} from a 50/50 allocation: the round ran until both had 50</dd></div>
        <div><dt>Day to day</dt><dd>The checklist wired ${offDays.map((d) => `${d.wired} of ${d.runs} on ${d.day}`).join(' and ')}, same page and model</dd></div>
        <div><dt>Flagsmith's verdict</dt><dd>${officialVerdict ? `${range(officialVerdict)}, chance to be best ${(officialVerdict.chance_to_win * 100).toFixed(1)}%` : officialChecks ? `None on wiring, since today's page had ${off.official_control.wired}. Checks passed ${range(officialChecks)} (mean ${meanOf('official', 'official_control')} → ${meanOf('official', 'official_live_checklist')} of 6); still renders when Flagsmith is down ${pct(officialResilient.lift)}` : 'Waiting for 50 runs per version'}</dd></div>
      </dl>
    </div>
  </div>
</section>

<section class="section wrap reach" id="reach" aria-labelledby="h-reach">
  <h2 id="h-reach" data-reveal>Another language, two more models</h2>
  <p class="lead" data-reveal style="--i:1">The same round again: Flagsmith's prompt, today's page against the page with the checklist, with one thing changed each time. Each is its own Flagsmith experiment, with its rule committed before it ran.</p>
  <div class="reach-cards">
    ${reachCards.map(([title, sub, rows, stamp, note], i) => `<article class="tile reach-card" data-reveal style="--i:${i + 2}">
      <h3>${title}</h3>
      <p class="meta">${sub}</p>
      <table class="reach-table"><thead><tr><th></th><th>Today's page</th><th>With the checklist</th></tr></thead><tbody>
        ${rows.map(([label, a, b]) => `<tr><th scope="row">${label}</th><td>${a}</td><td>${b}</td></tr>`).join('')}
      </tbody></table>
      <p class="stamp">${stamp}</p>
      <p class="note">${note}</p>
    </article>`).join('\n    ')}
  </div>
  <p class="foot" data-reveal>Two of these rounds were stopped once and re-run under an amendment committed first; the first attempts are in the <a class="link" href="/runs/?round=${encodeURIComponent('Python app, stopped first attempt')}">run explorer</a>. Write-up: <a class="link" href="${gh('pilot/official/RESULTS_reach.md')}">RESULTS_reach.md</a>.</p>
</section>

<section class="section wrap limits" aria-labelledby="h-limits">
  <h2 id="h-limits" data-reveal>What this doesn't prove</h2>
  <ul data-reveal style="--i:1">
    <li><strong>That other apps fail the same way.</strong> One task, one small app in each of two languages, Node.js and Python.</li>
    <li><strong>That every model struggles.</strong> Of four models tried with one agent, Codex CLI, one failed on wiring; two newer small models and a frontier model mostly managed without the checklist.</li>
    <li><strong>That "wired correctly" is the only bar.</strong> It is our grader's strict one: 20 scripted visitors, each its own identity, each exposure recorded, each sign-up joined to its visitor.</li>
    <li><strong>That the checklist is general.</strong> It was written from failures on this app and grader. The round with Flagsmith's own prompt tests it with a different prompt and the full page, but still on the same app.</li>
    <li><strong>That self-hosted problems are everyone's.</strong> The agents had no internet and a self-hosted Flagsmith; the events-URL failure only happens there.</li>
    <li><strong>Anything about the button.</strong> Scripted visitors have no preference, so no conversion result says which label is better.</li>
  </ul>
</section>

<section class="section wrap" aria-labelledby="h-qa">
  <div class="grid qa">
    <div class="qs" role="tablist" aria-labelledby="h-qa">
      <h2 id="h-qa">Fair questions</h2>
      ${QA.map(([q, a, b], i) => `<button role="tab" aria-selected="${i === 0}" data-q="${i}">${esc(q)}</button><div class="inline-answer${i === 0 ? ' on' : ''}" data-q="${i}"><p>${a}</p><p>${b}</p></div>`).join('\n      ')}
    </div>
    <div class="pane" aria-live="polite">
      ${QA.map(([q, a, b], i) => `<div class="answer${i === 0 ? ' on' : ''}" data-q="${i}"><p>${a}</p><p>${b}</p></div>`).join('\n      ')}
    </div>
  </div>
</section>

<section class="wrap cta" aria-labelledby="h-use">
  <div class="say">
  <h2 id="h-use">Test your own version of the page</h2>
  <p>Let the loop draft the next version from a round's failed runs, or write your own. Approving it creates the Flagsmith experiment; the same agents, app and grader then run against it, and Flagsmith gives the verdict.</p>
  <div class="actions"><a class="button" href="${gh('README.md')}#setup-test-your-own-version-of-the-page">Read the setup steps</a>${PR_URL ? `<a class="link" href="${PR_URL}">The checklist, open as a pull request to Flagsmith's docs</a>` : `<a class="link" href="${gh('upstream/PR.md')}">The checklist, drafted as a pull request to Flagsmith's docs</a>`}</div>
  </div>
<pre data-ui aria-label="Quick start"><span class="muted"># draft the next version from what failed
# (or write your own loop/my_version/docs.md)</span>
node scripts/loop.mjs draft --tag official \\
  --arm official_control --name my_version

<span class="muted"># a person approves it: this creates the Flagsmith experiment</span>
node scripts/loop.mjs approve --name my_version

<span class="muted"># start it in Flagsmith, serve the docs, run the agents</span>
node docs-server/server.mjs \\
  docs-server/experiments/my_version.json
node pilot/run.mjs --flag docs_variant_my_version \\
  --docs-server http://localhost:4100 --min-per-arm 50 \\
  --expected-arms official_control,my_version --tag my_version</pre>
</section>
</main>

<footer class="footer wrap">
  <p><strong>Silent Split.</strong> We A/B tested the docs that teach A/B testing, using the product they document. Built for Toggle Wars, Flagsmith × WeMakeDevs, November 2026.</p>
  <ul><li><a href="#idea">The experiment</a></li><li><a href="#ship">Would you ship it?</a></li><li><a href="#fix">The checklist</a></li><li><a href="/runs/">Every run</a></li><li><a href="${gh()}">Code on GitHub</a></li></ul>
  <p class="small muted">Flagsmith docs excerpts © Flagsmith, BSD-3-Clause. Numbers as of ${stamp}.</p>
</footer>
<script type="application/json" id="data">${JSON.stringify({ lanes, game, heroRuns: { broken: heroBroken.runId, fixed: heroFixed.runId } }).replace(/</g, '\\u003c')}</script>
<script type="module" src="/story.js"></script>
</body>
</html>
`;

// ---------- link preview (rendered to site/assets/preview.png by a 1200x630 screenshot of /preview.html) ----------
const preview = `<!doctype html><html><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=League+Spartan:wght@700&family=Figtree:wght@400;600&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/styles.css">
<style>body{width:1200px;height:630px;overflow:hidden;margin:0;padding:56px 64px;background:var(--bg)}
.pv h1{font-size:96px;line-height:.9}.pv p{font-size:30px;margin-top:18px;color:var(--muted);max-width:none}
.pv .lanes{position:absolute;left:64px;right:64px;bottom:56px;display:grid;grid-template-columns:1fr 1fr;gap:40px}
.pv .lanes b{display:block;font-size:22px;font-weight:600;margin-bottom:12px}.pv .lanes .tally,.pv .lanes .verdict,.pv .lanes .rows{display:none}
.pv .big{position:absolute;right:64px;top:56px;font-family:var(--font-display);font-size:96px;letter-spacing:-.05em;color:var(--accent);line-height:.9}</style>
</head><body class="pv"><h1>Silent Split</h1><p>Flagsmith's own agent prompt, today's docs page, then the same page with a six-item checklist.</p>
<div class="big nums">${off.official_control.wired}/${off.official_control.runs} → ${off.official_live_checklist.wired}/${off.official_live_checklist.runs}</div>
<div class="lanes"><div><b>Today's page: one identity for everyone</b><div class="lane">__BROKEN__</div></div><div><b>With the checklist: one per visitor</b><div class="lane">__FIXED__</div></div></div>
<script type="module">import { laneHTML } from '/lane.js'; const L=${JSON.stringify(lanes)}; for (const k of ['broken','fixed']) document.body.innerHTML=document.body.innerHTML.replace('__'+k.toUpperCase()+'__', laneHTML(L[k],{rows:false}));</script>
</body></html>`;

// ---------- write ----------
rmSync(OUT, { recursive: true, force: true });
mkdirSync(`${OUT}/runs`, { recursive: true });
writeFileSync(`${OUT}/index.html`, index);
writeFileSync(`${OUT}/preview.html`, preview);
for (const f of ['styles.css', 'lane.js', 'story.js', 'runs.js']) if (existsSync(at(`site/src/${f}`))) cpSync(at(`site/src/${f}`), `${OUT}/${f}`);
if (existsSync(at('site/src/runs.html'))) {
  writeFileSync(`${OUT}/runs/index.html`, readFileSync(at('site/src/runs.html'), 'utf8').replace('<!--HEAD-->', head('Every run · Silent Split', `All ${num('total_graded_runs')} graded agent runs: docs version, outcome, failure, tokens, and what 20 visitors showed.`)).replace('<!--NAV-->', NAV('runs')));
}
if (existsSync(at('site/assets'))) cpSync(at('site/assets'), `${OUT}/assets`, { recursive: true });
mkdirSync(`${OUT}/assets/flagsmith`, { recursive: true });
if (existsSync(at('pilot/referee/screens'))) for (const f of readdirSync(at('pilot/referee/screens'))) if (!existsSync(at(`site/assets/flagsmith/${f}`))) cpSync(at(`pilot/referee/screens/${f}`), `${OUT}/assets/flagsmith/${f}`);
cpSync(at('site/data/runs.json'), `${OUT}/data/runs.json`);
cpSync(at('site/data/runs'), `${OUT}/data/runs`, { recursive: true });
console.log(`Built site/dist: index.html${existsSync(`${OUT}/runs/index.html`) ? ', runs/index.html' : ''}; ${game.filter((g) => !g.shot).length} game runs without an app screenshot`);

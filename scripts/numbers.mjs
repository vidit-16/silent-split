// Every number the site and README quote, computed from the run files and Flagsmith's API.
// Nothing on the site is typed by hand: copy refers to these keys.
// Usage: node scripts/numbers.mjs   (writes site/data/numbers.json)
import 'dotenv/config';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';

import { loadRuns as load, crashed, crashCause, silentKind } from './lib/runs.mjs';

// Wilson 95% interval for k successes out of n.
function wilson(k, n) {
  if (!n) return null;
  const z = 1.959964, p = k / n, d = 1 + z * z / n;
  const c = (p + z * z / (2 * n)) / d, h = (z / d) * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n));
  return [Math.max(0, c - h), Math.min(1, c + h)];
}
const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

function arm(rows) {
  const n = rows.length;
  const wired = rows.filter((r) => r.wired_correctly).length;
  const crash = rows.filter(crashed);
  const silent = rows.filter((r) => !r.wired_correctly && !crashed(r));
  const count = (xs, f) => xs.reduce((m, x) => ((m[f(x)] = (m[f(x)] ?? 0) + 1), m), {});
  return {
    runs: n,
    wired, wired_rate: n ? wired / n : null, wired_ci95: wilson(wired, n),
    crashed: crash.length, crash_causes: count(crash, crashCause),
    looks_fine_but_broken: silent.length, silent_kinds: count(silent, silentKind),
    resilient: rows.filter((r) => r.checks.heldout_resilient).length,
    mean_input_tokens: Math.round(mean(rows.map((r) => r.input_tokens ?? 0))),
    mean_agent_seconds: Math.round(mean(rows.map((r) => r.agent_seconds ?? 0))),
  };
}
const byArm = (rows) => Object.fromEntries([...new Set(rows.map((r) => r.arm))].map((a) => [a, arm(rows.filter((r) => r.arm === a))]));

// Flagsmith's own verdicts for the outer experiments.
const API = process.env.FLAGSMITH_API_URL.replace(/\/$/, '');
const ENV = process.env.FLAGSMITH_ENVIRONMENT_KEY;
const H = { Authorization: `Api-Key ${process.env.FLAGSMITH_ADMIN_API_KEY}` };
const metricNames = Object.fromEntries(
  ((await fetch(`${API}/environments/${ENV}/experiment-metrics/`, { headers: H }).then((r) => r.json())).results ?? []).map((m) => [m.id, m.name]),
);
async function verdict(id) {
  const res = await fetch(`${API}/environments/${ENV}/experiments/${id}/results/`, { headers: H }).then((r) => r.json());
  const p = res.results?.payload;
  if (!p) return { experiment: id, as_of: null };
  return {
    experiment: id, as_of: res.results.as_of,
    metrics: Object.fromEntries(p.metrics.map((m) => [metricNames[m.metric_id] ?? m.metric_id, { variants: m.variants, inference: m.inference }])),
  };
}

const main = load('main');
const sum = (...tags) => tags.reduce((s, t) => s + load(t).length, 0);
const out = {
  generated_at: new Date().toISOString(),
  total_graded_runs: sum('pilot2', 'aa', 'main', 'v2', 'v3', 'official', 'official_v4', 'sol-check', 'sol', 'luna', 'py', 'luna2', 'py2', 'reserve'),
  // Two first attempts stopped early under Amendment 1 of PROTOCOL_reach.md: graded and published, never read.
  stopped_first_attempts: sum('luna', 'py'),
  model_small: 'gpt-5.4-mini', model_frontier: 'gpt-6.2-sol', agent: 'Codex CLI 0.172.0',
  pilot: byArm(load('pilot2')),
  aa: byArm(load('aa')),
  main: byArm(main),
  v2: byArm(load('v2')),
  v3: byArm(load('v3')),
  official: byArm(load('official')),
  official_v4: byArm(load('official_v4')),
  // PROTOCOL_reach.md: Flagsmith's prompt on other models and on a Python app.
  reach: {
    luna: byArm(load('luna2')), py: byArm(load('py2')), reserve: byArm(load('reserve')),
    stopped: { luna: byArm(load('luna')), py: byArm(load('py')) },
  },
  frontier: { first_check: byArm(load('sol-check')), reference: byArm(load('sol')) },
  flagsmith: { main: await verdict(4), v2: await verdict(5), v3: await verdict(6), official: await verdict(7), official_v4: await verdict(11),
    luna: await verdict(16), py: await verdict(17), reserve: await verdict(18), luna_stopped: await verdict(13), py_stopped: await verdict(14) },
  referee: existsSync('pilot/referee/flagsmith-broken.json') ? {
    broken: JSON.parse(readFileSync('pilot/referee/flagsmith-broken.json', 'utf8')),
    fixed: JSON.parse(readFileSync('pilot/referee/flagsmith-fixed.json', 'utf8')),
  } : null,
};
mkdirSync('site/data', { recursive: true });
writeFileSync('site/data/numbers.json', JSON.stringify(out, null, 2) + '\n');
console.log(JSON.stringify({ total: out.total_graded_runs, main: out.main, v2: out.v2, v3: out.v3, frontier: out.frontier.reference }, null, 1));

// Creates (idempotently) the two referee environments: each is a fresh copy of the fixture setup
// (warehouse, flag `cta_label` with key `trial`, metric `signup_clicked`, a running experiment), so the
// broken app and the fixed app each get an experiment of their own that only their visitors reach.
// Keys go to .local/referee.json (gitignored); experiment ids to pilot/referee/environments.json.
import 'dotenv/config';
import { writeFileSync, mkdirSync } from 'node:fs';

const API = process.env.FLAGSMITH_API_URL.replace(/\/$/, '');
const PROJECT = Number(process.env.FLAGSMITH_PROJECT_ID);
const H = { Authorization: `Api-Key ${process.env.FLAGSMITH_ADMIN_API_KEY}`, 'Content-Type': 'application/json' };

async function api(path, method = 'GET', body) {
  const r = await fetch(API + path, { method, headers: H, body: body ? JSON.stringify(body) : undefined });
  const text = await r.text();
  if (!r.ok) throw new Error(`${method} ${path} -> ${r.status} ${text}`);
  return text ? JSON.parse(text) : null;
}
const list = (d) => (Array.isArray(d) ? d : d.results);

const feature = list(await api(`/projects/${PROJECT}/features/?search=cta_label`)).find((f) => f.name === 'cta_label');
const trial = list(await api(`/projects/${PROJECT}/features/${feature.id}/mv-options/`)).find((o) => o.key === 'trial');

async function setup(name) {
  let env = list(await api(`/environments/?project=${PROJECT}`)).find((e) => e.name === name);
  if (!env) env = await api('/environments/', 'POST', { name, project: PROJECT });
  const E = env.api_key;
  if (!list(await api(`/environments/${E}/warehouse-connections/`)).length) {
    await api(`/environments/${E}/warehouse-connections/`, 'POST', {
      warehouse_type: 'postgres', name: 'Flagsmith database', config: { source: 'flagsmith_database' },
    });
  }
  const keys = list(await api(`/environments/${E}/api-keys/`));
  const serverKey = (keys.find((k) => k.name === 'referee-server') ??
    (await api(`/environments/${E}/api-keys/`, 'POST', { name: 'referee-server' }))).key;
  let metric = list(await api(`/environments/${E}/experiment-metrics/`)).find((m) => m.name === 'signup_clicked');
  if (!metric) {
    metric = await api(`/environments/${E}/experiment-metrics/`, 'POST', {
      name: 'signup_clicked', aggregation: 'occurrence', direction: 'up', definition: { version: 1, event: 'signup_clicked' },
    });
  }
  let exp = list(await api(`/environments/${E}/experiments/`)).find((x) => x.name === `CTA label (${name})`);
  if (!exp) {
    exp = await api(`/environments/${E}/experiments/`, 'POST', {
      feature: feature.id,
      name: `CTA label (${name})`,
      hypothesis: 'The "Start free trial" label gets more sign-ups than "Sign up". Run on an agent-written app to see what Flagsmith can measure through it.',
      metrics: [{ metric: metric.id, expected_direction: 'increase' }],
      experiment_rollout: {
        enabled: true, rollout_percentage: 100,
        feature_state_value: { type: 'string', value: 'Sign up' },
        multivariate_feature_state_values: [{ multivariate_feature_option: trial.id, percentage_allocation: 50 }],
      },
    });
  }
  if (exp.status !== 'running') exp = await api(`/environments/${E}/experiments/${exp.id}/start/`, 'POST');
  return { name, environment: E, serverKey, experiment: exp.id, status: exp.status };
}

const out = { broken: await setup('Referee: broken app'), fixed: await setup('Referee: fixed app') };
mkdirSync('.local', { recursive: true });
writeFileSync('.local/referee.json', JSON.stringify(out, null, 2));
const pub = Object.fromEntries(Object.entries(out).map(([k, v]) => [k, { name: v.name, experiment: v.experiment, status: v.status }]));
writeFileSync('pilot/referee/environments.json', JSON.stringify(pub, null, 2) + '\n');
console.log(JSON.stringify(pub, null, 2));

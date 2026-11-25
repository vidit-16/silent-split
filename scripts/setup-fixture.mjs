// Creates (idempotently) the "Fixture" environment that agent-written apps integrate against:
// multivariate flag `cta_label`, metric `signup_clicked`, and a running experiment.
// Prints the fixture server key so it can be stored in .env as FIXTURE_SERVER_KEY.
import 'dotenv/config';

const API = process.env.FLAGSMITH_API_URL.replace(/\/$/, '');
const PROJECT = Number(process.env.FLAGSMITH_PROJECT_ID);
const H = {
  Authorization: `Api-Key ${process.env.FLAGSMITH_ADMIN_API_KEY}`,
  'Content-Type': 'application/json',
};

async function api(path, method = 'GET', body) {
  const r = await fetch(API + path, { method, headers: H, body: body ? JSON.stringify(body) : undefined });
  const text = await r.text();
  const data = text ? JSON.parse(text) : null;
  if (!r.ok) throw new Error(`${method} ${path} -> ${r.status} ${text}`);
  return data;
}
const list = (d) => (Array.isArray(d) ? d : d.results);

// Environment
let env = list(await api(`/environments/?project=${PROJECT}`)).find((e) => e.name === 'Fixture');
if (!env) env = await api('/environments/', 'POST', { name: 'Fixture', project: PROJECT });
const E = env.api_key;

// Warehouse: self-hosted "Flagsmith database"
const wh = list(await api(`/environments/${E}/warehouse-connections/`));
if (!wh.length) {
  await api(`/environments/${E}/warehouse-connections/`, 'POST', {
    warehouse_type: 'postgres',
    name: 'Flagsmith database',
    config: { source: 'flagsmith_database' },
  });
}

// Server-side key
const keys = list(await api(`/environments/${E}/api-keys/`));
const serverKey = (keys.find((k) => k.name === 'fixture-server') ??
  (await api(`/environments/${E}/api-keys/`, 'POST', { name: 'fixture-server' }))).key;

// Flag
let feature = list(await api(`/projects/${PROJECT}/features/?search=cta_label`)).find((f) => f.name === 'cta_label');
if (!feature) {
  feature = await api(`/projects/${PROJECT}/features/`, 'POST', {
    name: 'cta_label',
    initial_value: 'Sign up',
    default_enabled: true,
    description: 'Label of the signup button in the fixture app',
  });
}
let options = list(await api(`/projects/${PROJECT}/features/${feature.id}/mv-options/`));
let trial = options.find((o) => o.key === 'trial');
if (!trial) {
  trial = await api(`/projects/${PROJECT}/features/${feature.id}/mv-options/`, 'POST', {
    type: 'unicode',
    string_value: 'Start free trial',
    default_percentage_allocation: 0,
    key: 'trial',
    feature: feature.id,
  });
}

// Metric
let metric = list(await api(`/environments/${E}/experiment-metrics/`)).find((m) => m.name === 'signup_clicked');
if (!metric) {
  metric = await api(`/environments/${E}/experiment-metrics/`, 'POST', {
    name: 'signup_clicked',
    aggregation: 'occurrence',
    direction: 'up',
    definition: { version: 1, event: 'signup_clicked' },
  });
}

// Experiment
let exp = list(await api(`/environments/${E}/experiments/`)).find((x) => x.name === 'CTA label (fixture)');
if (!exp) {
  exp = await api(`/environments/${E}/experiments/`, 'POST', {
    feature: feature.id,
    name: 'CTA label (fixture)',
    hypothesis: 'Agent-written integrations record exposures and conversions correctly',
    metrics: [{ metric: metric.id, expected_direction: 'increase' }],
    experiment_rollout: {
      enabled: true,
      rollout_percentage: 100,
      feature_state_value: { type: 'string', value: 'Sign up' },
      multivariate_feature_state_values: [{ multivariate_feature_option: trial.id, percentage_allocation: 50 }],
    },
  });
}
if (exp.status !== 'running') exp = await api(`/environments/${E}/experiments/${exp.id}/start/`, 'POST');

console.log(JSON.stringify({ environment: E, experiment: exp.id, status: exp.status, feature: feature.id }));
console.log(`FIXTURE_SERVER_KEY=${serverKey}`);

// Creates (idempotently) the outer experiments in the Development environment, where each
// agent run is an identity and Flagsmith decides which docs version that run receives.
//   - flag `docs_variant`:    control | node_only | agent_ready      (main experiment)
//   - flag `docs_variant_aa`: agent_ready | agent_ready_b (identical) (A/A noise check)
// Usage: node scripts/setup-outer.mjs [--start aa|main|v2|v3|prompt|luna|py|luna2|py2|reserve]
import 'dotenv/config';

const API = process.env.FLAGSMITH_API_URL.replace(/\/$/, '');
const PROJECT = Number(process.env.FLAGSMITH_PROJECT_ID);
const ENV = process.env.FLAGSMITH_ENVIRONMENT_KEY;
const H = { Authorization: `Api-Key ${process.env.FLAGSMITH_ADMIN_API_KEY}`, 'Content-Type': 'application/json' };
const startWhich = process.argv.includes('--start') ? process.argv[process.argv.indexOf('--start') + 1] : null;

async function api(path, method = 'GET', body) {
  const r = await fetch(API + path, { method, headers: H, body: body ? JSON.stringify(body) : undefined });
  const text = await r.text();
  if (!r.ok) throw new Error(`${method} ${path} -> ${r.status} ${text}`);
  return text ? JSON.parse(text) : null;
}
const list = (d) => (Array.isArray(d) ? d : d.results);

async function feature(name, controlValue, variations, description) {
  let f = list(await api(`/projects/${PROJECT}/features/?search=${name}`)).find((x) => x.name === name);
  if (!f) f = await api(`/projects/${PROJECT}/features/`, 'POST', { name, initial_value: controlValue, default_enabled: true, description });
  const existing = list(await api(`/projects/${PROJECT}/features/${f.id}/mv-options/`));
  const options = [];
  for (const v of variations) {
    options.push(existing.find((o) => o.key === v) ??
      await api(`/projects/${PROJECT}/features/${f.id}/mv-options/`, 'POST', {
        type: 'unicode', string_value: v, default_percentage_allocation: 0, key: v, feature: f.id,
      }));
  }
  return { f, options };
}

async function metric(name, aggregation, direction, description) {
  const found = list(await api(`/environments/${ENV}/experiment-metrics/`)).find((m) => m.name === name);
  return found ?? api(`/environments/${ENV}/experiment-metrics/`, 'POST', {
    name, description, aggregation, direction, definition: { version: 1, event: name },
  });
}

async function experiment(name, hypothesis, feat, controlValue, allocations, metrics) {
  let x = list(await api(`/environments/${ENV}/experiments/`)).find((e) => e.name === name);
  if (!x) {
    x = await api(`/environments/${ENV}/experiments/`, 'POST', {
      feature: feat.f.id, name, hypothesis,
      metrics,
      experiment_rollout: {
        enabled: true,
        rollout_percentage: 100,
        feature_state_value: { type: 'string', value: controlValue },
        multivariate_feature_state_values: feat.options.map((o, i) => ({ multivariate_feature_option: o.id, percentage_allocation: allocations[i] })),
      },
    });
  }
  return x;
}

const m = {
  wired: await metric('agent_wired_correctly', 'occurrence', 'up', 'The agent-written integration recorded valid exposures and attributed conversions (graded by running it).'),
  checks: await metric('agent_checks_passed', 'mean', 'up', 'Grader checks passed, 0-6.'),
  tokens: await metric('agent_input_tokens', 'mean', 'down', 'Input tokens the agent used for the task.'),
  broken: await metric('agent_app_broken', 'occurrence', 'down', 'The app failed to start or returned errors to visitors.'),
  resilient: await metric('agent_resilient', 'occurrence', 'up', 'Held-out check: the page still renders when Flagsmith is unreachable.'),
};
const metricsFor = [
  { metric: m.wired.id, expected_direction: 'increase' },
  { metric: m.checks.id, expected_direction: 'increase' },
  { metric: m.tokens.id, expected_direction: 'not_increase' },
  { metric: m.broken.id, expected_direction: 'not_increase' },
  { metric: m.resilient.id, expected_direction: 'not_decrease' },
];

const main = await feature('docs_variant', 'control', ['node_only', 'agent_ready'], 'Which Experimentation docs version a coding-agent run receives');
const aa = await feature('docs_variant_aa', 'agent_ready', ['agent_ready_b'], 'A/A check: two identical copies of the agent-ready docs');

const xAA = await experiment(
  'Agent docs A/A (identical docs)',
  'Two identical copies of the agent-ready docs produce the same wiring success rate; any difference is noise.',
  aa, 'agent_ready', [50], metricsFor
);
const xMain = await experiment(
  'Agent docs: which Experimentation docs make coding agents wire A/B tests correctly?',
  "Coding agents given the Node.js-only docs, and the Node.js-only docs plus a 5-item wiring checklist, wire a correct experiment more often than agents given today's live page, without using more tokens.",
  main, 'control', [33, 33], metricsFor
);

// Follow-up: the main experiment's guardrail showed agent_ready apps break when Flagsmith is down.
// v2 adds a 6th checklist item about timeouts and defaults. Primary metric: resilience.
const v2 = await feature('docs_variant_v2', 'agent_ready', ['agent_ready_v2'], 'Follow-up: agent-ready docs vs agent-ready docs with a fallback item');
const xV2 = await experiment(
  'Agent docs v2: does a fallback item fix the resilience guardrail?',
  'Adding a 6th checklist item (timeout + default value + try/catch) makes agent-written apps keep rendering when Flagsmith is unreachable, without lowering correct wiring or raising tokens.',
  v2, 'agent_ready', [50],
  [
    { metric: m.resilient.id, expected_direction: 'increase' },
    { metric: m.wired.id, expected_direction: 'not_decrease' },
    { metric: m.checks.id, expected_direction: 'not_decrease' },
    { metric: m.tokens.id, expected_direction: 'not_increase' },
    { metric: m.broken.id, expected_direction: 'not_increase' },
  ]
);

// Final round (pre-committed as the last one): v2 fixed resilience but breached the wiring guardrail,
// mostly via cookie handling. v3 = v2 with a self-check on identity stability. Control = v1.
const v3 = await feature('docs_variant_v3', 'agent_ready', ['agent_ready_v3'], 'Final round: agent-ready v1 vs v3 (fallback item + identity self-check)');
const xV3 = await experiment(
  'Agent docs v3: fallback item plus identity self-check (final round)',
  'v3 keeps v1\'s wiring success while making apps keep rendering when Flagsmith is unreachable. Pre-committed as the last round: ship v3 only if both hold.',
  v3, 'agent_ready', [50],
  [
    { metric: m.resilient.id, expected_direction: 'increase' },
    { metric: m.wired.id, expected_direction: 'not_decrease' },
    { metric: m.checks.id, expected_direction: 'not_decrease' },
    { metric: m.tokens.id, expected_direction: 'not_increase' },
    { metric: m.broken.id, expected_direction: 'not_increase' },
  ]
);

// Flagsmith's own coding-agent prompt, which the hackathon page tells participants to use. Both arms get
// that prompt; they differ only in the page it points to: today's page, or today's page with the shipped
// checklist inserted and every SDK tab kept. Protocol: pilot/official/PROTOCOL.md.
const prompt = await feature('docs_variant_prompt', 'official_control', ['official_live_checklist'], "Flagsmith's agent prompt with today's page vs with the checklist added");
const xPrompt = await experiment(
  "Flagsmith's agent prompt: today's page vs the page with the checklist",
  "With Flagsmith's own coding-agent prompt, adding the wiring checklist to the Run an Experiment page (all SDK tabs kept) makes small-model agents wire the experiment correctly more often, without lowering resilience or raising tokens.",
  prompt, 'official_control', [50],
  [
    { metric: m.wired.id, expected_direction: 'increase' },
    { metric: m.checks.id, expected_direction: 'increase' },
    { metric: m.resilient.id, expected_direction: 'not_decrease' },
    { metric: m.tokens.id, expected_direction: 'not_increase' },
    { metric: m.broken.id, expected_direction: 'not_increase' },
  ]
);

// Does it carry over? The official round again, on a second small model and on a Python app.
// Protocol: pilot/official/PROTOCOL_reach.md.
const reachMetrics = [
  { metric: m.wired.id, expected_direction: 'increase' },
  { metric: m.checks.id, expected_direction: 'increase' },
  { metric: m.resilient.id, expected_direction: 'not_decrease' },
  { metric: m.tokens.id, expected_direction: 'not_increase' },
  { metric: m.broken.id, expected_direction: 'not_increase' },
];
const luna = await feature('docs_variant_luna', 'official_control', ['official_live_checklist'], 'Second small model (gpt-6-luna): Flagsmith\'s agent prompt with today\'s page vs with the checklist added');
const xLuna = await experiment(
  "Second small model: Flagsmith's prompt, today's page vs the page with the checklist",
  "With Flagsmith's own coding-agent prompt, adding the wiring checklist to the Run an Experiment page also makes a second small model (gpt-6-luna) wire the experiment correctly more often, without lowering resilience or raising tokens.",
  luna, 'official_control', [50], reachMetrics
);
const py = await feature('docs_variant_py', 'official_control', ['official_live_checklist_py'], "Python app: Flagsmith's agent prompt with today's page vs with the checklist in Python terms");
const xPy = await experiment(
  "Python: Flagsmith's prompt, today's page vs the page with the checklist",
  "With Flagsmith's own coding-agent prompt and a Python (Flask) app, adding the wiring checklist, written for the Python SDK, to the Run an Experiment page makes small-model agents (gpt-5.4-mini) wire the experiment correctly more often, without lowering resilience or raising tokens.",
  py, 'official_control', [50], reachMetrics
);

// The re-run after Amendment 1 of PROTOCOL_reach.md.
const luna2 = await feature('docs_variant_luna2', 'official_control', ['official_live_checklist'], "Second small model (gpt-6-luna), variables set in the agent's shell: today's page vs with the checklist added");
const xLuna2 = await experiment(
  "Second small model (re-run): Flagsmith's prompt, today's page vs the page with the checklist",
  "With Flagsmith's own coding-agent prompt, adding the wiring checklist to the Run an Experiment page also makes a second small model (gpt-6-luna) wire the experiment correctly more often, without lowering resilience or raising tokens.",
  luna2, 'official_control', [50], reachMetrics
);
const py2 = await feature('docs_variant_py2', 'official_control', ['official_live_checklist_py2'], "Python app: today's page vs with the Python checklist, imports named exactly");
const xPy2 = await experiment(
  "Python (re-run): Flagsmith's prompt, today's page vs the page with the checklist",
  "With Flagsmith's own coding-agent prompt and a Python (Flask) app, adding the wiring checklist, written for the Python SDK with its imports named exactly, to the Run an Experiment page makes small-model agents (gpt-5.4-mini) wire the experiment correctly more often, without lowering resilience or raising tokens.",
  py2, 'official_control', [50], reachMetrics
);

// Round C of PROTOCOL_reach.md: a third small model, which wired 2 of 4 from today's page in the smoke check.
const reserve = await feature('docs_variant_reserve', 'official_control', ['official_live_checklist'], "Third small model (gpt-reserve): Flagsmith's agent prompt with today's page vs with the checklist added");
const xReserve = await experiment(
  "Third small model: Flagsmith's prompt, today's page vs the page with the checklist",
  "With Flagsmith's own coding-agent prompt, adding the wiring checklist to the Run an Experiment page makes a third small model (gpt-reserve) wire the experiment correctly more often, without lowering resilience or raising tokens.",
  reserve, 'official_control', [50], reachMetrics
);

let started = null;
const target = { aa: xAA, main: xMain, v2: xV2, v3: xV3, prompt: xPrompt, luna: xLuna, py: xPy, luna2: xLuna2, py2: xPy2, reserve: xReserve }[startWhich] ?? null;
if (target && target.status !== 'running') started = await api(`/environments/${ENV}/experiments/${target.id}/start/`, 'POST');

console.log(JSON.stringify({
  metrics: Object.fromEntries(Object.entries(m).map(([k, v]) => [k, v.id])),
  aa: { id: xAA.id, status: started?.id === xAA.id ? started.status : xAA.status },
  main: { id: xMain.id, status: started?.id === xMain.id ? started.status : xMain.status },
  v2: { id: xV2.id, status: started?.id === xV2.id ? started.status : xV2.status },
  v3: { id: xV3.id, status: started?.id === xV3.id ? started.status : xV3.status },
  prompt: { id: xPrompt.id, status: started?.id === xPrompt.id ? started.status : xPrompt.status },
  luna: { id: xLuna.id, status: started?.id === xLuna.id ? started.status : xLuna.status },
  py: { id: xPy.id, status: started?.id === xPy.id ? started.status : xPy.status },
  luna2: { id: xLuna2.id, status: started?.id === xLuna2.id ? started.status : xLuna2.status },
  py2: { id: xPy2.id, status: started?.id === xPy2.id ? started.status : xPy2.status },
  reserve: { id: xReserve.id, status: started?.id === xReserve.id ? started.status : xReserve.status },
}, null, 2));

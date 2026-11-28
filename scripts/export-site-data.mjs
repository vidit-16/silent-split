// Exports every graded run for the site's run explorer: site/data/runs.json (one row per run) and
// site/data/runs/<runId>.json (the agent's report, its diff, the grader's checks and, where recorded,
// the per-visitor trace). Refuses to write anything that contains a secret from .env.
// Usage: node scripts/export-site-data.mjs
import 'dotenv/config';
import { readFileSync, writeFileSync, mkdirSync, existsSync, rmSync } from 'node:fs';
import { loadRuns, runsDir, crashed, failureKinds } from './lib/runs.mjs';

const ROUNDS = [
  { tag: 'pilot2', name: 'Pilot' },
  { tag: 'aa', name: 'A/A test' },
  { tag: 'main', name: 'Main experiment' },
  { tag: 'v2', name: 'Second version' },
  { tag: 'v3', name: 'Third version' },
  { tag: 'official', name: "Flagsmith's own prompt" },
  { tag: 'official_v4', name: "Flagsmith's prompt, fourth version" },
  { tag: 'luna2', name: "Flagsmith's prompt, second small model" },
  { tag: 'py2', name: "Flagsmith's prompt, Python app" },
  { tag: 'reserve', name: "Flagsmith's prompt, third small model" },
  { tag: 'luna', name: 'Second small model, stopped first attempt' },
  { tag: 'py', name: 'Python app, stopped first attempt' },
  { tag: 'sol-check', name: 'Frontier model, first check' },
  { tag: 'sol', name: 'Frontier model, reference' },
];
const DOCS = {
  'pilot2:control': "Today's page", 'pilot2:agent_ready': 'Pilot checklist',
  'aa:agent_ready': 'Checklist, copy A', 'aa:agent_ready_b': 'Checklist, copy B',
  'main:control': "Today's page", 'main:node_only': 'Node.js tab only', 'main:agent_ready': 'The checklist',
  'v2:agent_ready': 'The checklist', 'v2:agent_ready_v2': 'Checklist, second version',
  'v3:agent_ready': 'The checklist', 'v3:agent_ready_v3': 'Checklist, third version (shipped)',
  'official:official_control': "Today's page", 'official:official_live_checklist': "Today's page with the checklist",
  'official_v4:official_live_checklist': "Today's page with the checklist", 'official_v4:official_live_v4': 'Checklist, fourth version',
  'luna2:official_control': "Today's page", 'luna2:official_live_checklist': "Today's page with the checklist",
  'py2:official_control': "Today's page", 'py2:official_live_checklist_py2': "Today's page with the Python checklist",
  'reserve:official_control': "Today's page", 'reserve:official_live_checklist': "Today's page with the checklist",
  'luna:official_control': "Today's page", 'luna:official_live_checklist': "Today's page with the checklist",
  'py:official_control': "Today's page", 'py:official_live_checklist_py': "Today's page with the Python checklist (first wording)",
  'sol-check:control': "Today's page", 'sol-check:agent_ready': 'The checklist',
  'sol:control': "Today's page", 'sol:agent_ready_v3': 'Checklist, third version (shipped)',
};

const secrets = ['FLAGSMITH_SERVER_KEY', 'FLAGSMITH_ENVIRONMENT_KEY', 'FLAGSMITH_ADMIN_API_KEY', 'OPENAI_API_KEY',
  'FIXTURE_SERVER_KEY', 'GEMINI_API_KEY', 'OPENROUTER_API_KEY'].map((k) => process.env[k]).filter((v) => v && v.length >= 8);
function write(file, data) {
  const text = JSON.stringify(data) + '\n';
  for (const s of secrets) if (text.includes(s)) throw new Error(`refusing to write ${file}: it contains a secret from .env`);
  writeFileSync(file, text);
}

// The batch part of a run id is Date.now() in base 36 at the start of the round.
const startedAt = (id) => { const b = id.split('-')[1]; const t = parseInt(b, 36); return t > 1.7e12 && t < 2e12 ? new Date(t).toISOString() : null; };

function report(runId) {
  for (const f of ['codex.jsonl', 'gemini.jsonl']) {
    const p = `${runsDir}/${runId}/${f}`;
    if (!existsSync(p)) continue;
    const msgs = readFileSync(p, 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } })
      .filter((e) => e?.item?.type === 'agent_message').map((e) => e.item.text);
    if (msgs.length) return msgs.at(-1);
  }
  return null;
}

rmSync('site/data/runs', { recursive: true, force: true });
mkdirSync('site/data/runs', { recursive: true });
const rows = [];
for (const { tag, name } of ROUNDS) {
  for (const r of loadRuns(tag)) {
    const dir = `${runsDir}/${r.runId}`;
    const t = existsSync(`${dir}/trace.json`) ? JSON.parse(readFileSync(`${dir}/trace.json`, 'utf8')) : null;
    const kinds = failureKinds(r);
    const ev = r.notes?.events ?? {};
    const row = {
      id: r.runId, round: tag, round_name: name, arm: r.arm, docs: DOCS[`${tag}:${r.arm}`] ?? r.arm, model: r.model,
      started: startedAt(r.runId),
      wired: r.wired_correctly, checks_passed: r.checks_passed, checks_total: r.checks_total,
      outcome: r.wired_correctly ? 'wired' : crashed(r) ? 'crashed' : 'looks_fine',
      kinds, resilient: Boolean(r.checks.heldout_resilient),
      identities: ev.exposure_identities ?? 0,
      input_tokens: r.input_tokens ?? null, agent_seconds: r.agent_seconds != null ? Math.round(r.agent_seconds) : null,
      traced: Boolean(t?.trace),
    };
    rows.push(row);
    write(`site/data/runs/${r.runId}.json`, {
      ...row,
      checks: r.checks, events: ev, http_errors: r.notes?.http_errors ?? 0,
      app_log: (r.notes?.app_log ?? '').slice(-2000),
      commands: r.commands ?? null, output_tokens: r.output_tokens ?? null,
      report: report(r.runId),
      diff: existsSync(`${dir}/agent.diff`) ? readFileSync(`${dir}/agent.diff`, 'utf8') : '',
      trace: t ? { traced_at: t.traced_at, same_as_original: t.same_as_original, wired: t.wired, checks_passed: t.checks_passed, ...t.trace } : null,
    });
  }
}
write('site/data/runs.json', { generated_at: new Date().toISOString(), runs: rows });
console.log(`${rows.length} runs exported, ${rows.filter((r) => r.traced).length} with a trace`);

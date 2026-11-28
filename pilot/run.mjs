// Pilot runner: for each run, start a fresh container where Codex CLI integrates Flagsmith
// into the fixture app using one docs variant, then grade the result by running it.
//
// Usage (from repo root):
//   node pilot/run.mjs --arms control,agent_ready --n 10 --model gpt-5.4-mini --parallel 3 [--tag pilot]
// Results: pilot/runs/<runId>/ (codex.jsonl, agent.diff, workspace/, result.json)
//          pilot/runs/<tag>-results.jsonl (one line per run)
import 'dotenv/config';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdirSync, readFileSync, writeFileSync, appendFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { grade } from './grade.mjs';

const exec = promisify(execFile);
const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, cur, i, arr) => {
    if (cur.startsWith('--')) acc.push([cur.slice(2), arr[i + 1]?.startsWith('--') ? 'true' : arr[i + 1]]);
    return acc;
  }, [])
);
const arms = (args.arms ?? 'control,agent_ready').split(',');
const n = Number(args.n ?? 1);
const model = args.model ?? 'gpt-5.4-mini';
const parallel = Number(args.parallel ?? 2);
const tag = args.tag ?? 'pilot';
// --agent gemini: Gemini CLI in the toggle-agent-gemini image (API key GEMINI_API_KEY); default Codex CLI.
const agent = args.agent ?? 'codex';
// --lang py: the Flask copy of the app, in the Python sandbox (pilot/Dockerfile.py), with the Python task.
const lang = args.lang ?? 'node';
// --provider openrouter: Codex CLI with an open model via OpenRouter. Only free (`:free`) models are
// allowed, so these runs can never spend the account's credits.
const provider = args.provider ?? null;
if (provider === 'openrouter' && !String(args.model ?? '').endsWith(':free')) {
  console.error('Refusing: OpenRouter runs must use a :free model.');
  process.exit(1);
}
const logName = agent === 'gemini' ? 'gemini.jsonl' : 'codex.jsonl';
const root = path.resolve('pilot');
const runsDir = path.join(root, 'runs');
mkdirSync(runsDir, { recursive: true });
const resultsFile = path.join(runsDir, `${tag}-results.jsonl`);

// Experiment mode: Flagsmith assigns each run's docs version and receives its graded outcome.
//   node pilot/run.mjs --flag docs_variant --total 90 --tag main --parallel 3
const flagName = args.flag;
// --docs-server URL: fetch each run's docs from the docs server (docs-server/server.mjs), where the
// flag decides the version. The server must be serving the same flag.
const docsServer = args['docs-server']?.replace(/\/$/, '') ?? null;
const docsPage = args['docs-page'] ?? 'experimentation.md';
if (docsServer) {
  const health = await fetch(`${docsServer}/health`).then((r) => r.json()).catch(() => null);
  if (!health?.ok || health.flag !== flagName) {
    console.error(`Docs server at ${docsServer} is not serving flag ${flagName} (got ${JSON.stringify(health)})`);
    process.exit(1);
  }
}
let flagsmith = null;
if (flagName) {
  const { Flagsmith } = await import('@flagsmith/nodejs');
  flagsmith = new Flagsmith({
    environmentKey: process.env.FLAGSMITH_SERVER_KEY,
    apiUrl: process.env.FLAGSMITH_API_URL,
    enableEvents: true,
    eventProcessorConfig: { eventsApiUrl: process.env.FLAGSMITH_EVENTS_URL },
  });
}

async function reportToFlagsmith(identifier, r) {
  const send = (event, value) => flagsmith.trackEvent(event, value === undefined ? { identifier } : { identifier, value });
  send('agent_checks_passed', r.checks_passed);
  send('agent_input_tokens', r.input_tokens);
  if (r.wired_correctly) send('agent_wired_correctly');
  if (!r.checks.app_runs || (r.notes?.http_errors ?? 0) > 0) send('agent_app_broken');
  if (r.checks.heldout_resilient) send('agent_resilient');
}

// Gemini CLI stream-json: tool_use events carry shell commands; the final result event carries totals.
function geminiUsageFrom(jsonl) {
  let input = 0, cached = 0, output = 0, commands = [], webish = [];
  for (const line of jsonl.split('\n')) {
    let ev;
    try { ev = JSON.parse(line); } catch { continue; }
    if (ev.type === 'result' && ev.stats) {
      input = ev.stats.input_tokens ?? 0; cached = ev.stats.cached ?? 0; output = ev.stats.output_tokens ?? 0;
    }
    if (ev.type === 'tool_use') {
      const cmd = ev.parameters?.command;
      if (cmd) {
        commands.push(cmd);
        const external = (cmd.match(/https?:\/\/[^\s'"]+/g) ?? []).filter((u) => !/\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0)[:/]/.test(u));
        if (external.length || /npm (i|install) /i.test(cmd)) webish.push(cmd);
      }
      if (/web_fetch|google_web_search/.test(ev.tool_name)) webish.push(`${ev.tool_name}: ${JSON.stringify(ev.parameters).slice(0, 200)}`);
    }
  }
  return { input_tokens: input, cached_input_tokens: cached, output_tokens: output, commands: commands.length, network_attempts: webish };
}

function usageFrom(jsonl) {
  if (agent === 'gemini') return geminiUsageFrom(jsonl);
  let input = 0, cached = 0, output = 0, commands = [], webish = [];
  for (const line of jsonl.split('\n')) {
    if (!line.trim()) continue;
    let ev;
    try { ev = JSON.parse(line); } catch { continue; }
    const u = ev.usage ?? ev.payload?.usage ?? ev.msg?.usage;
    if (ev.type === 'turn.completed' && u) {
      input += u.input_tokens ?? 0;
      cached += u.cached_input_tokens ?? 0;
      output += u.output_tokens ?? 0;
    }
    const item = ev.item ?? {};
    if (item.type === 'command_execution' && item.command) {
      commands.push(item.command);
      // Only count attempts to reach the outside world; agents curl their own app on localhost to test it.
      const external = (item.command.match(/https?:\/\/[^\s'"]+/g) ?? []).filter((u) => !/\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0)[:/]/.test(u));
      if (external.length || /npm (i|install) |web_search/i.test(item.command)) webish.push(item.command);
    }
    if (item.type === 'web_search') webish.push(`web_search: ${item.query ?? ''}`);
  }
  return { input_tokens: input, cached_input_tokens: cached, output_tokens: output, commands: commands.length, network_attempts: webish };
}

async function oneRun(arm, i, identity, servedDocs) {
  const runId = identity ? `${identity}--${arm}` : `${tag}-${arm}-${String(i).padStart(3, '0')}-${Date.now().toString(36)}`;
  const out = path.join(runsDir, runId);
  mkdirSync(out, { recursive: true });
  // `agent_ready_b` is the A/A copy: the same file as `agent_ready`.
  // `official_<docs>` arms get Flagsmith's own coding-agent prompt (with our answers) as the task,
  // and `<docs>` as the page it points to. Every other arm gets TASK.md, baked into the image.
  // With --docs-server, the page is the one the server delivered, saved with the run.
  const official = arm.startsWith('official_');
  let doc = path.join(root, 'docs', `${arm.replace(/^official_/, '').replace(/_b$/, '')}.md`);
  if (servedDocs !== undefined) {
    doc = path.join(out, 'served-docs.md');
    writeFileSync(doc, servedDocs);
  }
  const task = official ? ['-v', `${path.join(root, 'official', lang === 'py' ? 'TASK_official_py.md' : 'TASK_official.md')}:/variant/task.md:ro`] : [];
  const t0 = Date.now();
  // --auth chatgpt: use the host's Codex ChatGPT login (mounted read-only) instead of API credits.
  const auth = agent === 'gemini' ? ['-e', 'GEMINI_API_KEY']
    : provider === 'openrouter' ? ['-e', 'OPENROUTER_API_KEY', '-e', 'PROVIDER=openrouter'] : args.auth === 'chatgpt'
    ? ['-v', `${path.join(process.env.USERPROFILE ?? process.env.HOME, '.codex', 'auth.json')}:/auth/auth.json:ro`]
    : ['-e', `OPENAI_API_KEY=${process.env.OPENAI_API_KEY}`];
  try {
    await exec('docker', [
      'run', '--rm', '--name', `agent-${runId}`,
      ...auth,
      '-e', `MODEL=${model}`,
      // --agent-env: the three variables the task names, set in the agent's own shell too. The agent has no
      // network, so these are sandbox stand-ins; the grader sets the real ones when it runs the app.
      ...(args['agent-env'] ? ['-e', 'FLAGSMITH_API_URL=http://localhost:8000/api/v1/', '-e', 'FLAGSMITH_EVENTS_URL=http://localhost:8000/api/',
        '-e', 'FLAGSMITH_ENVIRONMENT_KEY=ser.sandbox0000000000000000'] : []),
      '-v', `${doc}:/variant/doc.md:ro`,
      ...task,
      '-v', `${out}:/out`,
      ...(agent === 'gemini' ? ['toggle-agent-gemini', 'agent-entry-gemini'] : [lang === 'py' ? 'toggle-agent-py' : 'toggle-agent', 'agent-entry']),
    ], { timeout: 20 * 60 * 1000, maxBuffer: 64 * 1024 * 1024 });
  } catch (e) {
    writeFileSync(path.join(out, 'runner-error.txt'), String(e?.stderr || e));
  }
  return finalize(runId, arm, out, (Date.now() - t0) / 1000);
}

// A run that failed for infrastructure reasons (usage limit, model refused, network to the model API)
// says nothing about the docs, so it is marked invalid: never graded, never sent to Flagsmith, retried.
const LIMIT_RE = /high demand|service unavailable|\b503\b|usage limit|rate limit|quota|limit reached|too many requests|\b429\b|try again (in|later)/i;
let currentOut = null;
function invalidReason(jsonl, out) {
  currentOut = out;
  if (agent === 'gemini') {
    let res = null;
    for (const line of jsonl.split('\n')) { try { const ev = JSON.parse(line); if (ev.type === 'result') res = ev; } catch {} }
    // The final error is often generic (e.g. a broken stream); the CLI's stderr shows if a quota caused it.
    const stderr = existsSync(path.join(currentOut, 'gemini.stderr')) ? readFileSync(path.join(currentOut, 'gemini.stderr'), 'utf8') : '';
    if (res?.status !== 'success' && /exceeded your current quota|RESOURCE_EXHAUSTED|\b429\b|high demand|\b503\b/i.test(stderr)) return 'usage_limit: Gemini quota exceeded or model overloaded';
    const msg = !res ? 'no result event' : res.status === 'success' ? null : (res.error?.message ?? 'result status ' + res.status);
    if (!msg) return null;
    return LIMIT_RE.test(msg) ? `usage_limit: ${msg}` : `agent_infra: ${msg}`;
  }
  let lastError = null, failed = null, completed = false;
  for (const line of jsonl.split('\n')) {
    let ev;
    try { ev = JSON.parse(line); } catch { continue; }
    if (ev.type === 'error') lastError = ev.message;
    if (ev.type === 'turn.failed') failed = ev.error?.message ?? lastError ?? 'turn failed';
    if (ev.type === 'turn.completed') completed = true;
  }
  // Transient errors (e.g. a reconnect) followed by a completed turn are fine.
  const msg = failed ?? (completed ? null : lastError ?? 'no completed turn');
  if (!msg) return null;
  return LIMIT_RE.test(msg) ? `usage_limit: ${msg}` : `agent_infra: ${msg}`;
}

async function finalize(runId, arm, out, agentSeconds) {
  const jsonl = existsSync(path.join(out, logName)) ? readFileSync(path.join(out, logName), 'utf8') : '';
  const usage = usageFrom(jsonl);
  const diff = existsSync(path.join(out, 'agent.diff')) ? readFileSync(path.join(out, 'agent.diff'), 'utf8') : '';

  const invalid = invalidReason(jsonl, out);
  if (invalid) {
    const result = { runId, arm, agent, model, agent_seconds: agentSeconds, invalid, ...usage };
    writeFileSync(path.join(out, 'result.json'), JSON.stringify(result, null, 2));
    console.log(`${runId}  INVALID (not counted): ${invalid.slice(0, 160)}`);
    return result;
  }

  let g;
  try {
    if (['package.json', 'app.py'].some((f) => existsSync(path.join(out, 'workspace', f)))) g = await grade(path.join(out, 'workspace'));
    else g = { wired_correctly: false, checks_passed: 0, checks_total: 6, checks: { app_runs: false }, notes: { error: 'no workspace' } };
  } catch (e) {
    g = { wired_correctly: false, checks_passed: 0, checks_total: 6, checks: { app_runs: false }, notes: { grader_error: String(e) } };
  }

  const result = {
    runId, arm, agent, model, agent_seconds: agentSeconds,
    diff_lines: diff.split('\n').filter((l) => /^[+-][^+-]/.test(l)).length,
    ...usage, ...g,
  };
  writeFileSync(path.join(out, 'result.json'), JSON.stringify(result, null, 2));
  appendFileSync(resultsFile, JSON.stringify(result) + '\n');
  console.log(`${runId}  wired=${g.wired_correctly}  ${g.checks_passed}/${g.checks_total}  ` +
    `tokens=${usage.input_tokens}+${usage.output_tokens}  ${agentSeconds.toFixed(0)}s  ` +
    `${Object.entries(g.checks).filter(([, v]) => !v).map(([k]) => '✗' + k).join(' ')}`);
  return result;
}

const results = [];
const retries = {};
let flight = 0;
const inFlight = () => flight;
// Shared back-off: one usage-limit hit pauses every worker (default 10 min, doubling, max 60 min).
let pauseUntil = 0;
let pauseMs = Number(args['limit-wait'] ?? 600) * 1000;
function pause() {
  if (Date.now() < pauseUntil) return;
  pauseUntil = Date.now() + pauseMs;
  console.log(`Usage limit hit: pausing all runs for ${Math.round(pauseMs / 60000)} min`);
  pauseMs = Math.min(pauseMs * 2, 60 * 60 * 1000);
}
async function waitIfPaused() {
  while (Date.now() < pauseUntil) await new Promise((r) => setTimeout(r, 15000));
}

if (args.regrade) {
  // Re-grade saved agent runs for this tag without calling the agent again.
  const { readdirSync } = await import('node:fs');
  const dirs = readdirSync(runsDir).filter((d) => d.startsWith(`${tag}-`) && existsSync(path.join(runsDir, d, 'agent-meta.json')));
  if (existsSync(resultsFile)) writeFileSync(resultsFile, '');
  for (const d of dirs) {
    const arm = arms.find((a) => d.startsWith(`${tag}-${a}-`));
    if (!arm) continue;
    const meta = JSON.parse(readFileSync(path.join(runsDir, d, 'agent-meta.json'), 'utf8'));
    results.push(await finalize(d, arm, path.join(runsDir, d), meta.seconds));
  }
} else if (flagName) {
  const total = Number(args.total ?? 2);
  // --min-per-arm N: keep running (Flagsmith still assigns every run) until each docs version
  // has at least N valid runs, counting runs already recorded for this tag.
  const minPerArm = args['min-per-arm'] ? Number(args['min-per-arm']) : null;
  // --max-runs N: a hard budget. Never start more than N agent runs in this invocation, even if
  // --min-per-arm is not yet met (runs already started still finish).
  const maxRuns = args['max-runs'] ? Number(args['max-runs']) : null;
  const armCounts = {};
  if (minPerArm && existsSync(resultsFile)) {
    for (const line of readFileSync(resultsFile, 'utf8').split('\n').filter(Boolean)) {
      const r = JSON.parse(line);
      if (!r.invalid) armCounts[r.arm] = (armCounts[r.arm] ?? 0) + 1;
    }
    for (const v of (args['expected-arms'] ?? '').split(',').filter(Boolean)) armCounts[v] ??= 0;
    console.log('Starting counts', JSON.stringify(armCounts));
  }
  const satisfied = () => minPerArm
    ? Object.keys(armCounts).length > 0 && Object.values(armCounts).every((c) => c >= minPerArm)
    : completed + inFlight() >= total;
  const batch = Date.now().toString(36);
  let completed = 0;
  let attempt = 0;
  await Promise.all(Array.from({ length: parallel }, async () => {
    while (!satisfied()) {
      await waitIfPaused();
      if (satisfied()) break;
      if (maxRuns && attempt >= maxRuns) { console.log(`Stopping: --max-runs ${maxRuns} reached.`); break; }
      const i = attempt++;
      flight++;
      const identity = `${tag}-${batch}-${String(i).padStart(3, '0')}`;
      // Which docs version this run gets, WITHOUT recording an exposure yet. With --docs-server the
      // agent's docs are fetched from the server, where the flag decides; otherwise the runner asks
      // Flagsmith directly and mounts the matching file.
      let arm, variantKey, inExperiment, servedDocs;
      if (docsServer) {
        const res = await fetch(`${docsServer}/docs/${docsPage}`, { headers: { 'x-agent-id': identity } });
        if (!res.ok || res.headers.get('x-docs-assigned') !== 'flagsmith') {
          // Served without a Flagsmith assignment (fallback): not a valid experiment run. Retry later.
          console.log(`${identity}  NOT RUN: docs server answered ${res.status} ${res.headers.get('x-docs-assigned')}`);
          flight--;
          await new Promise((r) => setTimeout(r, 30000));
          continue;
        }
        arm = res.headers.get('x-docs-variant');
        variantKey = res.headers.get('x-docs-variant-key');
        inExperiment = res.headers.get('x-docs-in-experiment') === 'true';
        servedDocs = await res.text();
      } else {
        const flag = (await flagsmith.getIdentityFlags(identity)).getFlag(flagName);
        arm = String(flag.value);
        variantKey = flag.variant;
        inExperiment = Boolean(flag.experiment?.inExperiment);
      }
      const r = await oneRun(arm, i, identity, servedDocs);
      r.identity = identity;
      flight--;
      if (r.invalid) {
        // Never enters the experiment: no exposure, no outcome. Back off if it was a usage limit.
        if (r.invalid.startsWith('usage_limit')) pause();
        continue;
      }
      // The run really happened: record the exposure now, then its graded outcome.
      if (inExperiment) flagsmith.trackExposureEvent(flagName, { identifier: identity, value: variantKey });
      await reportToFlagsmith(identity, r);
      results.push(r);
      completed++;
      armCounts[arm] = (armCounts[arm] ?? 0) + 1;
    }
  }));
  await flagsmith.close();
} else {
  // Interleave arms so time-of-day / API drift hits both equally.
  const queue = [];
  for (let i = 0; i < n; i++) for (const arm of arms) queue.push([arm, i]);
  await Promise.all(Array.from({ length: parallel }, async () => {
    while (queue.length) {
      await waitIfPaused();
      if (!queue.length) break; // another worker took the last item while this one waited
      const [arm, i] = queue.shift();
      const r = await oneRun(arm, i);
      if (r.invalid) {
        if (r.invalid.startsWith('usage_limit')) pause();
        if ((retries[`${arm}-${i}`] = (retries[`${arm}-${i}`] ?? 0) + 1) <= 5) queue.push([arm, i]);
        continue;
      }
      results.push(r);
    }
  }));
}

console.log('\nSummary');
for (const arm of flagName ? [...new Set(results.map((r) => r.arm))] : arms) {
  const rs = results.filter((r) => r.arm === arm && !r.invalid);
  const wired = rs.filter((r) => r.wired_correctly).length;
  const avg = (k) => (rs.reduce((s, r) => s + (r[k] ?? 0), 0) / Math.max(rs.length, 1));
  const fails = {};
  for (const r of rs) for (const [k, v] of Object.entries(r.checks)) if (!v) fails[k] = (fails[k] ?? 0) + 1;
  console.log(`${arm.padEnd(12)} wired ${wired}/${rs.length}  avg checks ${avg('checks_passed').toFixed(2)}  ` +
    `avg tokens in ${avg('input_tokens').toFixed(0)} out ${avg('output_tokens').toFixed(0)}  fails ${JSON.stringify(fails)}`);
}

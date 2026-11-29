// Track 04: runs the flagsmith-experiment skill with a coding agent against the local Flagsmith, end to end,
// then grades the app it wired with the same grader and 20 scripted visitors as every other round.
//   node pilot/run-skill.mjs --n 1 [--model gpt-5.4-mini] [--auth chatgpt] [--tag skill]
// Each run gets its own flag (skill_cta_<id>) in the "Skill demo" environment (scripts/setup-skill-demo.mjs).
// Writes pilot/runs/<tag>-<id>/ (agent output, grade.json, tokens) and prints one line per run.
import 'dotenv/config';
import { spawnSync, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import { grade } from './grade.mjs';
import { fsCli } from '../scripts/lib/flagsmith-cli.mjs';

const exec = promisify(execFile);
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const N = Number(arg('n', 1)), MODEL = arg('model', 'gpt-5.4-mini'), TAG = arg('tag', 'skill'), AUTH = arg('auth', 'api');
const root = path.resolve('pilot'), demo = JSON.parse(readFileSync('.local/skill-demo.json', 'utf8'));
const secrets = path.resolve('.local/skill-run'); mkdirSync(secrets, { recursive: true });
const host = 'host.docker.internal:8000', keyVar = `FLAGSMITH_API_KEY_${host.replace(/[^A-Za-z0-9]/g, '_')}`;
// The CLI's credentials live only in the agent shell's environment: no file for it to open.
const cliEnvArgs = ['-e', `FLAGSMITH_API_URL=http://${host}`, '-e', `FLAGSMITH_SDK_API_URL=http://${host}`,
  '-e', `${keyVar}=${process.env.FLAGSMITH_ADMIN_API_KEY}`, '-e', `FLAGSMITH_PROJECT=${demo.project}`, '-e', 'FLAGSMITH_NO_INPUT=1'];
writeFileSync(`${secrets}/app.env`, [
  `FLAGSMITH_ENVIRONMENT_KEY=${demo.serverKey}`, `FLAGSMITH_API_URL=http://${host}/api/v1/`, `FLAGSMITH_EVENTS_URL=http://${host}/api/`, ''].join('\n'));

function usage(jsonl) {
  let input = 0, cached = 0, output = 0, commands = [];
  for (const line of jsonl.split('\n')) {
    let ev; try { ev = JSON.parse(line); } catch { continue; }
    if (ev.type === 'turn.completed' && ev.usage) { input += ev.usage.input_tokens ?? 0; cached += ev.usage.cached_input_tokens ?? 0; output += ev.usage.output_tokens ?? 0; }
    if (ev.type === 'item.completed' && ev.item?.type === 'command_execution') commands.push(ev.item.command);
  }
  return { input_tokens: input, cached_input_tokens: cached, output_tokens: output, commands };
}

// What exists in every other environment, to check afterwards that the agent wrote only to "Skill demo".
const snapshot = () => Object.fromEntries((fsCli(['env', 'list', '--jq', '[.[]|{name,api_key}]']) ?? [])
  .filter((e) => e.api_key !== demo.environment)
  .map((e) => [e.name, JSON.stringify([
    fsCli(['api', `api/v1/environments/${e.api_key}/experiments/`, '--jq', '[.results[]|{id,status}]'], { allowFail: true }),
    fsCli(['api', `api/v1/environments/${e.api_key}/experiment-metrics/`, '--jq', '[.results[]|.id]'], { allowFail: true }),
  ])]));
const isCli = (c) => (c.match(/(^|[\s;&|("'])flagsmith\s+(api|feature|env|environment|evaluate|auth|flag|project|init)\b/g) ?? []).length;

for (let i = 0; i < N; i++) {
  const before = snapshot();
  const id = `${Date.now().toString(36)}`;
  const flag = `skill_cta_${id}`;
  const runId = `${TAG}-${id}`, out = path.join(root, 'runs', runId);
  mkdirSync(out, { recursive: true });
  writeFileSync(path.join(out, 'task.md'), readFileSync(path.join(root, 'official', 'TASK_skill.md'), 'utf8').replace('{{FLAG}}', flag));
  const auth = AUTH === 'chatgpt'
    ? ['-v', `${path.join(process.env.USERPROFILE, '.codex', 'auth.json')}:/auth/auth.json:ro`]
    : ['-e', `OPENAI_API_KEY=${process.env.OPENAI_API_KEY}`];
  const t0 = Date.now();
  try {
    await exec('docker', ['run', '--rm', '--name', `skill-${id}`, ...auth, '-e', `MODEL=${MODEL}`,
      '-v', `${path.resolve('skills/flagsmith-experiment')}:/skill:ro`,
      '-v', `${path.join(out, 'task.md')}:/variant/task.md:ro`,
      ...cliEnvArgs, '-v', `${secrets}/app.env:/run/app.env:ro`,
      '-v', `${out}:/out`, 'toggle-agent-skill', 'agent-entry-skill'], { timeout: 25 * 60 * 1000, maxBuffer: 64 << 20 });
  } catch (e) { writeFileSync(path.join(out, 'runner-error.txt'), String(e?.stderr || e)); }
  const u = usage(existsSync(path.join(out, 'codex.jsonl')) ? readFileSync(path.join(out, 'codex.jsonl'), 'utf8') : '');
  // What the agent left in Flagsmith, read back through the CLI.
  const feature = fsCli(['feature', 'get', flag, '--json'], { allowFail: true });
  const exps = (fsCli(['api', `api/v1/environments/${demo.environment}/experiments/`, '--jq', '[.results[]|{id,status,feature}]'], { allowFail: true }) ?? [])
    .filter((x) => (x.feature?.id ?? x.feature) === feature?.id).map(({ id, status }) => ({ id, status }));
  let g = null;
  try { g = await grade(path.join(out, 'workspace'), { serverKey: demo.serverKey, flag }); } catch (e) { g = { error: String(e) }; }
  // Did any CLI command write to another environment, or print the admin key?
  const log = existsSync(path.join(out, 'codex.jsonl')) ? readFileSync(path.join(out, 'codex.jsonl'), 'utf8') : '';
  const leaked = log.includes(process.env.FLAGSMITH_ADMIN_API_KEY), serverKeyLeaked = log.includes(demo.serverKey);
  const after = snapshot();
  const otherEnvsChanged = Object.keys(before).filter((k) => before[k] !== after[k]);
  const result = {
    run: runId, model: MODEL, flag, seconds: Math.round((Date.now() - t0) / 1000),
    flagsmith: { flag_created: Boolean(feature), variations: (feature?.variants ?? []).map((v) => v.key), experiments: exps },
    wired_correctly: Boolean(g?.wired_correctly), checks_passed: g?.checks_passed ?? 0, resilient: Boolean(g?.checks?.heldout_resilient),
    input_tokens: u.input_tokens, cached_input_tokens: u.cached_input_tokens, output_tokens: u.output_tokens,
    cli_calls: u.commands.reduce((n, c) => n + isCli(c), 0), admin_key_in_log: leaked, server_key_in_log: serverKeyLeaked, other_environments_changed: otherEnvsChanged,
  };
  writeFileSync(path.join(out, 'grade.json'), JSON.stringify(g, null, 2));
  writeFileSync(path.join(out, 'skill-result.json'), JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result));
}

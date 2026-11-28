// The model-assisted draft step (loop/AGENT_REPLAY.md). A small model reads a round's graded runs, the page they
// read and the installed SDK source, in a sandbox, and proposes at most three checklist items with evidence.
// It changes nothing: the proposals go into DRAFT.md for a person to read, like the rule-based ones.
import { mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { addedLines } from './runs.mjs';

export const PROMPT = `You are helping improve a documentation page. Coding agents read the page in docs/page.md and
were asked to add a Flagsmith A/B experiment to a small Express app (Node.js SDK @flagsmith/nodejs). A grader then ran
each app with 20 scripted visitors and checked what reached Flagsmith.

runs/INDEX.md lists every run: wired correctly or not, which grader checks failed, and what reached Flagsmith.
runs/<id>/ holds each run's diff (the code the agent wrote), the grader's result and the end of the app log.
The installed SDK source is in /opt/fixture/node_modules/@flagsmith/nodejs (read-only).

Your job: find the most common reasons the failed runs did not work, by comparing their code with the runs that
did work, and propose at most three new checklist items for the page that would have prevented them.

Rules:
- Only propose an item for a failure you can see in at least two failed runs. Cite those run ids.
- Quote the lines of agent code that show the problem.
- Check every claim about the SDK (option names, method names, behaviour) against the SDK source, and say which
  file you checked.
- Don't propose anything the page already says, even in other words. Read the page first.
- Don't edit any file except proposals.json.

Write proposals.json in the current directory:
{"items": [{"title": "...", "item": "the checklist item, one or two sentences, as it would appear on the page",
  "failure": "what went wrong, in one sentence", "runs": ["<run id>", ...], "code": ["quoted line", ...],
  "sdk_checked": "file(s) in the SDK source you read"}]}
`;

const tail = (s, n) => String(s ?? '').split('\n').slice(-n).join('\n');

export function buildInput(runs, docsFile, dir) {
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(path.join(dir, 'docs'), { recursive: true });
  writeFileSync(path.join(dir, 'docs', 'page.md'), readFileSync(docsFile, 'utf8'));
  writeFileSync(path.join(dir, 'PROMPT.md'), PROMPT);
  const index = ['| Run | Wired correctly | Checks failed | Exposures | Exposure identities | Conversions | App errors |', '|---|---|---|---|---|---|---|'];
  for (const r of runs) {
    const d = path.join(dir, 'runs', r.runId);
    mkdirSync(d, { recursive: true });
    const diff = path.join('pilot/runs', r.runId, 'agent.diff');
    writeFileSync(path.join(d, 'agent.diff'), existsSync(diff) ? readFileSync(diff, 'utf8') : '');
    const ev = r.notes?.events ?? {};
    writeFileSync(path.join(d, 'grader.json'), JSON.stringify({ wired_correctly: r.wired_correctly, checks: r.checks, events: ev, http_errors: r.notes?.http_errors ?? 0 }, null, 2));
    writeFileSync(path.join(d, 'app-log-tail.txt'), tail(r.notes?.app_log, 40));
    const failed = Object.entries(r.checks).filter(([, v]) => !v).map(([k]) => k).join(', ') || 'none';
    index.push(`| ${r.runId} | ${r.wired_correctly ? 'yes' : 'no'} | ${failed} | ${ev.exposures ?? 0} | ${ev.exposure_identities ?? 0} | ${ev.conversion_events ?? 0} | ${r.notes?.http_errors ?? 0} |`);
  }
  writeFileSync(path.join(dir, 'runs', 'INDEX.md'), index.join('\n') + '\n');
  return { runs: runs.length, failed: runs.filter((r) => !r.wired_correctly).length, lines: runs.reduce((n, r) => n + addedLines(r.runId).length, 0) };
}

// Runs the model once in the agent sandbox image; returns { proposals, seconds, raw }.
export function runAgent(model, inputDir, outDir) {
  mkdirSync(outDir, { recursive: true });
  const auth = path.join(process.env.USERPROFILE ?? process.env.HOME, '.codex', 'auth.json');
  const script = [
    'set -e',
    'mkdir -p "$HOME/.codex" && cp /auth/auth.json "$HOME/.codex/auth.json" && chmod 600 "$HOME/.codex/auth.json"',
    'mkdir -p /w && cp -a /draft/. /w/',
    'start=$(date +%s)',
    'set +e',
    'codex exec --json -m "$MODEL" --dangerously-bypass-approvals-and-sandbox --skip-git-repo-check --ephemeral -C /w "$(cat /w/PROMPT.md)" > /out/codex.jsonl 2> /out/codex.stderr',
    'echo "{\\"exit_code\\": $?, \\"seconds\\": $(( $(date +%s) - start ))}" > /out/agent-meta.json',
    'cp /w/proposals.json /out/proposals.json 2>/dev/null || true',
  ].join('\n');
  execFileSync('docker', ['run', '--rm', '-v', `${auth}:/auth/auth.json:ro`, '-v', `${path.resolve(inputDir)}:/draft:ro`,
    '-v', `${path.resolve(outDir)}:/out`, '-e', `MODEL=${model}`, '--entrypoint', 'sh', 'toggle-agent', '-c', script],
  { stdio: 'inherit', timeout: 30 * 60 * 1000 });
  const meta = JSON.parse(readFileSync(path.join(outDir, 'agent-meta.json'), 'utf8'));
  const file = path.join(outDir, 'proposals.json');
  let proposals = null;
  try { proposals = JSON.parse(readFileSync(file, 'utf8')).items ?? null; } catch {}
  return { proposals, seconds: meta.seconds, exit_code: meta.exit_code };
}

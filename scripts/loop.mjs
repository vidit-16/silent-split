// The docs loop: failures write the next version, Flagsmith decides what ships, a person approves.
//
//   node scripts/loop.mjs draft --tag <round> --arm <docs version> --name <new version>
//       Reads the round's graded runs of that docs version, groups what went wrong, and drafts the
//       next version: the current docs plus one checklist item per failure that is common enough,
//       each with its evidence (counts, example runs, the code the agents wrote). Writes
//       loop/<name>/DRAFT.md and loop/<name>/docs.md. Nothing else changes.
//
//   (a person reads DRAFT.md, edits docs.md as they see fit)
//
//   node scripts/loop.mjs approve --name <new version>
//       Asks the person to type the version name to confirm. Then copies docs.md into pilot/docs,
//       writes the docs-server config, and creates (does not start) a Flagsmith experiment: the
//       current version against the new one, with the same goal metric and guardrails.
//
//   node scripts/loop.mjs start --name <new version>
//       Asks the person again, then starts the experiment. Agents are assigned from then on.
//
//   (the round runs: node pilot/run.mjs --flag ... --docs-server ...)
//
//   node scripts/loop.mjs ship --name <new version>
//       Reads Flagsmith's results, applies the rule (chance to be best of at least 95%, no guardrail worse)
//       and says ship or keep. The person types the name again, and the experiment is completed with the
//       winner rolled out to everyone through the flag.
//
//   node scripts/loop.mjs status
//
// Every Flagsmith change goes through the official Flagsmith CLI (`flagsmith feature create`,
// `flagsmith feature variant add`, `flagsmith api ...`), and each command is printed before it runs.
//
// The drafting is rule-based, from the fix library below. With `--agent <model> [--times N]`, a small model
// also reads the runs and the SDK source in a sandbox and proposes up to three items with evidence
// (loop/AGENT_REPLAY.md); those are listed in DRAFT.md for the person and never added on their own.
// Either way the person decides what ships to the experiment.
import 'dotenv/config';
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { loadRuns, addedLines, failureKinds } from './lib/runs.mjs';
import { fsCli, shown } from './lib/flagsmith-cli.mjs';
import { buildInput, runAgent } from './lib/draft-agent.mjs';

const args = Object.fromEntries(process.argv.slice(3).reduce((a, c, i, arr) => (c.startsWith('--') && a.push([c.slice(2), arr[i + 1]?.startsWith('--') ? true : arr[i + 1] ?? true]), a), []));
const cmd = process.argv[2];

// ---------- fix library: one checklist item per failure kind ----------
// `evidence` picks the lines of agent code that show the failure.
const FIXES = {
  breaks_when_flagsmith_down: {
    title: 'The page still works when Flagsmith is down',
    item: '**The page still works when Flagsmith is unreachable.** Give the client a short timeout (for example `requestTimeoutSeconds: 3`) and a `defaultFlagHandler` that returns the control value, and wrap flag calls in `try`/`catch` so a failed call renders the control version instead of an error.',
    evidence: (lines) => lines.filter((l) => /new Flagsmith\(|getExperimentFlag|getIdentityFlags/.test(l)),
    absent: (lines) => !lines.some((l) => /requestTimeoutSeconds|defaultFlagHandler/.test(l)),
  },
  new_identity_per_request: {
    title: 'One identifier per visitor, checked',
    item: '**Check that the identifier really is stable.** Request the page twice, sending back the cookie from the first response, and confirm the same identifier is used both times. Web frameworks often do not parse cookies for you (Express needs `cookie-parser` or reading `req.headers.cookie`), and a missing parser silently creates a new identifier on every request.',
    evidence: (lines) => lines.filter((l) => /req\.cookies|randomUUID|uuid|cookie/i.test(l)),
  },
  one_identity_ip: {
    title: 'Never the IP address as the identifier',
    item: '**Never use the IP address as the identifier.** Everyone behind one network or proxy becomes one visitor, and the experiment cannot split them. Generate an ID per visitor and keep it in a cookie.',
    evidence: (lines) => lines.filter((l) => /req\.ip|x-forwarded-for|remoteAddress/i.test(l)),
  },
  one_identity_constant: {
    title: 'Never a fixed identifier',
    item: '**Never a fixed identifier.** An ID written into the code, like the `user_42` in the examples, makes every visitor the same person to Flagsmith. Generate one per visitor and keep it in a cookie.',
    evidence: (lines) => lines.filter((l) => /(getExperimentFlag|getIdentityFlags|identifier)[^\n]*['"`][\w-]+['"`]/.test(l) && !/cta_label|signup_clicked/.test(l.replace(/['"`](cta_label|signup_clicked)['"`]/g, ''))),
  },
  no_exposures: {
    title: 'Record the exposure where the visitor sees the variation',
    item: '**Record the exposure where the visitor sees the variation.** Read the flag with `getExperimentFlag(...)` (or call `trackExposureEvent`) in the code that renders it, with events enabled, so Flagsmith knows who saw which version.',
    evidence: (lines) => lines.filter((l) => /getValue|getFeatureValue|getFlag\(|isFeatureEnabled|hasFeature/.test(l)),
  },
  'crash:browser_sdk_method': {
    title: 'Server SDK calls only',
    item: '**Use the server SDK\'s own calls.** In Node.js there is no `init`, `identify`, `track` or `getValue`; those belong to the browser SDK. Use `getExperimentFlag`, `trackEvent` and `close` from `@flagsmith/nodejs`.',
    evidence: (lines) => lines.filter((l) => /\.(init|identify|track|getValue|hasFeature|setEvent)\(/.test(l)),
  },
  'crash:events_without_enableEvents': {
    title: 'Turn events on',
    item: '**Turn events on.** `eventProcessorConfig` needs `enableEvents: true`; without it the client throws.',
    evidence: (lines) => lines.filter((l) => /eventProcessorConfig|enableEvents/.test(l)),
  },
  lost_on_shutdown: {
    title: 'Send buffered events before exit',
    item: '**Send buffered events before the process exits.** Events are sent in batches; on `SIGTERM`, `await flagsmith.close()` before exiting so the last ones are not lost.',
    evidence: (lines) => lines.filter((l) => /SIGTERM|close\(\)|process\.on/.test(l)),
  },
};

// ---------- draft ----------
function draft() {
  const { tag, arm, name } = args;
  if (!tag || !arm || !name) throw new Error('draft needs --tag <round> --arm <docs version> --name <new version>');
  const runs = loadRuns(tag).filter((r) => r.arm === arm);
  if (!runs.length) throw new Error(`no graded runs of "${arm}" in round "${tag}"`);
  const minShare = Number(args['min-share'] ?? 0.05);
  const byKind = {};
  for (const r of runs) for (const k of failureKinds(r)) (byKind[k] ??= []).push(r);
  const docsFile = [`pilot/docs/${arm.replace(/^official_/, '')}.md`, `pilot/docs/${arm}.md`].find((f) => existsSync(f)) ?? `pilot/docs/${arm}.md`;
  const docs = readFileSync(docsFile, 'utf8');
  const proposals = Object.entries(byKind)
    .filter(([k, rs]) => FIXES[k] && rs.length >= Math.max(2, Math.ceil(minShare * runs.length)))
    // Skip fixes the docs already contain, so the loop proposes only what is new.
    .filter(([k]) => !docs.includes(FIXES[k].item.slice(0, 40)))
    .sort((a, b) => b[1].length - a[1].length);

  const wired = runs.filter((r) => r.wired_correctly).length;
  const lines = [
    `# Draft: ${name}`,
    '',
    `Drafted ${new Date().toISOString()} from ${runs.length} graded runs of \`${arm}\` in round \`${tag}\`.`,
    `Wired correctly: ${wired} of ${runs.length}. Status: **awaiting approval**. Nothing changes until a person runs`,
    `\`node scripts/loop.mjs approve --name ${name}\`.`,
    '',
    '## What went wrong',
    '',
    '| Failure | Runs | Fix in the library |',
    '|---|---|---|',
    ...Object.entries(byKind).sort((a, b) => b[1].length - a[1].length)
      .map(([k, rs]) => `| ${k} | ${rs.length} of ${runs.length} | ${FIXES[k] ? (proposals.some(([p]) => p === k) ? FIXES[k].title : `${FIXES[k].title} (not proposed: too rare, or already in the docs)`) : 'none: read these runs by hand'} |`),
    '',
    '## Proposed additions to the checklist',
    '',
  ];
  if (!proposals.length) lines.push('None. No failure is common enough, or the docs already cover it.', '');
  for (const [k, rs] of proposals) {
    const fix = FIXES[k];
    lines.push(`### ${fix.title}`, '', fix.item, '', `Evidence: ${rs.length} of ${runs.length} runs. Examples:`, '');
    let shown = 0;
    for (const r of rs) {
      if (shown >= 3) break;
      const added = addedLines(r.runId);
      const ev = fix.evidence(added).slice(0, 2);
      const note = fix.absent?.(added) ? ' (no timeout or default handler anywhere in the change)' : '';
      if (!ev.length && !note) continue;
      lines.push(`- \`${r.runId}\`${note}`, ...ev.map((l) => `  \`${l.trim().slice(0, 140)}\``));
      shown++;
    }
    lines.push('');
  }

  // The proposed docs: the current page with the new items appended to its checklist.
  const items = proposals.map(([k]) => FIXES[k].item);
  let next = docs;
  const heading = docs.match(/^## Wiring checklist.*$/m);
  if (items.length && heading) {
    const start = docs.indexOf(heading[0]);
    const after = docs.slice(start);
    const nextHeading = after.slice(heading[0].length).search(/^## /m);
    const end = nextHeading < 0 ? docs.length : start + heading[0].length + nextHeading;
    const section = docs.slice(start, end).trimEnd();
    const n = (section.match(/^\d+\. /gm) ?? []).length;
    const added = items.map((t, i) => `${n + i + 1}. ${t}`).join('\n');
    next = docs.slice(0, start) + section + '\n' + added + '\n\n' + docs.slice(end);
  } else if (items.length) {
    const marker = '## Instrument your application';
    const block = `## Wiring checklist (read this first)\n\n${items.map((t, i) => `${i + 1}. ${t}`).join('\n')}\n\n`;
    next = docs.includes(marker) ? docs.replace(marker, block + marker) : block + docs;
  }
  mkdirSync(`loop/${name}`, { recursive: true });

  // --agent <model>: also ask a small model, in the sandbox, for up to three items (loop/AGENT_REPLAY.md).
  // Its proposals are listed for the person; they are not added to docs.md.
  if (args.agent) {
    const times = Number(args.times ?? 1);
    const inputDir = `loop/${name}/agent-input`;
    const built = buildInput(runs, docsFile, inputDir);
    lines.push(`## Proposals from ${args.agent} (${times} run${times > 1 ? 's' : ''}, not added to docs.md)`, '',
      `It read the page, ${built.runs} runs (${built.failed} failed) with their diffs and grader results, and the SDK source.`, '');
    for (let k = 1; k <= times; k++) {
      const res = runAgent(args.agent, inputDir, `loop/${name}/agent-${k}`);
      lines.push(`### Run ${k} (${res.seconds} s)`, '');
      if (!res.proposals?.length) lines.push(`No proposals written (exit code ${res.exit_code}). See \`loop/${name}/agent-${k}/codex.jsonl\`.`, '');
      for (const p of res.proposals ?? []) {
        lines.push(`- **${p.title}**: ${p.item}`, `  Failure: ${p.failure}`, `  Runs: ${(p.runs ?? []).map((x) => `\`${x}\``).join(', ')}`,
          ...(p.code ?? []).slice(0, 3).map((c) => `  \`${String(c).trim().slice(0, 140)}\``), `  SDK checked: ${p.sdk_checked ?? 'not said'}`, '');
      }
    }
  }
  writeFileSync(`loop/${name}/DRAFT.md`, lines.join('\n') + '\n');
  writeFileSync(`loop/${name}/docs.md`, next);
  writeFileSync(`loop/${name}/state.json`, JSON.stringify({ name, from: { tag, arm, docs: docsFile }, status: 'awaiting approval', proposed: proposals.map(([k]) => k) }, null, 2) + '\n');
  console.log(lines.join('\n'));
  console.log(`\nWrote loop/${name}/DRAFT.md and loop/${name}/docs.md. Read and edit them, then approve.`);
}

// ---------- approve ----------
async function approve() {
  const { name } = args;
  const dir = `loop/${name}`;
  if (!name || !existsSync(`${dir}/state.json`)) throw new Error('approve needs --name of an existing draft');
  const state = JSON.parse(readFileSync(`${dir}/state.json`, 'utf8'));
  if (state.status !== 'awaiting approval') throw new Error(`"${name}" is ${state.status}`);
  if (!process.stdin.isTTY) throw new Error('approve must be run by a person at a terminal');
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  console.log(`About to add docs version "${name}" and create a Flagsmith experiment: "${state.from.arm}" against "${name}".`);
  const typed = await rl.question(`Type the version name to approve, or anything else to cancel: `);
  rl.close();
  if (typed.trim() !== name) { console.log('Cancelled. Nothing changed.'); return; }

  writeFileSync(`pilot/docs/${name}.md`, readFileSync(`${dir}/docs.md`, 'utf8'));
  const flag = `docs_variant_${name}`;
  const config = {
    flag, control: state.from.arm, root: '../../pilot/docs', port: 4100,
    pages: { 'experimentation.md': { [state.from.arm]: state.from.docs.split('/').pop(), [name]: `${name}.md` } },
  };
  writeFileSync(`docs-server/experiments/${name}.json`, JSON.stringify(config, null, 2) + '\n');
  const exp = await createExperiment(flag, state.from.arm, name);
  Object.assign(state, { status: 'approved', approved_at: new Date().toISOString(), flag, experiment: exp.id });
  writeFileSync(`${dir}/state.json`, JSON.stringify(state, null, 2) + '\n');
  console.log(`Approved. Flagsmith experiment ${exp.id} created (not started). To run the round:`);
  console.log(`  node docs-server/server.mjs docs-server/experiments/${name}.json`);
  console.log(`  start experiment ${exp.id} in Flagsmith, then:`);
  console.log(`  node pilot/run.mjs --flag ${flag} --docs-server http://localhost:4100 --min-per-arm 50 --expected-arms ${state.from.arm},${name} --tag ${name}`);
}

// Creates the flag, its variant and the experiment through the official Flagsmith CLI
// (`flagsmith feature create`, `flagsmith feature variant add`, `flagsmith api`), printing each command.
export async function createExperiment(flagName, control, variant) {
  const ENV = process.env.FLAGSMITH_ENVIRONMENT_KEY;
  const run = (a, opts) => { console.log(`  $ ${shown(a)}`); return fsCli(a, opts); };
  let f = fsCli(['feature', 'get', flagName, '--json'], { allowFail: true });
  if (!f) f = run(['feature', 'create', flagName, '--value', control, '--enabled', '--description', `Docs loop: ${control} vs ${variant}`, '--json']);
  let opt = (f.variants ?? []).find((o) => o.key === variant);
  if (!opt) {
    run(['feature', 'variant', 'add', flagName, '--value', variant, '--key', variant, '--weight', '0']);
    opt = fsCli(['feature', 'get', flagName, '--json']).variants.find((o) => o.key === variant);
  }
  const metrics = Object.fromEntries(fsCli(['api', `api/v1/environments/${ENV}/experiment-metrics/`, '--jq', '[.results[]|{id,name}]']).map((m) => [m.name, m.id]));
  return run(['api', `api/v1/environments/${ENV}/experiments/`, '-X', 'POST', '--input', '-'], { input: {
    feature: f.id,
    name: `Docs loop: ${control} vs ${variant}`,
    hypothesis: `The drafted version ${variant} wires correctly more often than ${control}, without lowering resilience or raising tokens.`,
    metrics: [
      { metric: metrics.agent_wired_correctly, expected_direction: 'increase' },
      { metric: metrics.agent_checks_passed, expected_direction: 'not_decrease' },
      { metric: metrics.agent_resilient, expected_direction: 'not_decrease' },
      { metric: metrics.agent_input_tokens, expected_direction: 'not_increase' },
      { metric: metrics.agent_app_broken, expected_direction: 'not_increase' },
    ],
    experiment_rollout: {
      enabled: true, rollout_percentage: 100,
      feature_state_value: { type: 'string', value: control },
      multivariate_feature_state_values: [{ multivariate_feature_option: opt.id, percentage_allocation: 50 }],
    },
  } });
}

// ---------- start: a person starts the round's experiment ----------
async function start() {
  const { name } = args;
  const state = readState(name, 'approved');
  const ENV = process.env.FLAGSMITH_ENVIRONMENT_KEY;
  if (!(await confirm(`Start Flagsmith experiment ${state.experiment} ("${state.from.arm}" against "${name}")? Agents will be assigned from now on.`, name))) return;
  const cmd = ['api', `api/v1/environments/${ENV}/experiments/${state.experiment}/start/`, '-X', 'POST'];
  console.log(`  $ ${shown(cmd)}`);
  fsCli(cmd);
  Object.assign(state, { status: 'running', started_at: new Date().toISOString() });
  writeFileSync(`loop/${name}/state.json`, JSON.stringify(state, null, 2) + '\n');
  console.log(`Started. Serve the docs and run the agents:`);
  console.log(`  node docs-server/server.mjs docs-server/experiments/${name}.json`);
  console.log(`  node pilot/run.mjs --flag ${state.flag} --docs-server http://localhost:4100 --min-per-arm 50 --expected-arms ${state.from.arm},${name} --tag ${name}`);
}

// ---------- ship: read Flagsmith's verdict, apply the rule, a person completes the experiment ----------
// The rule every round here registers: the new version ships only if Flagsmith gives wiring a chance to be
// best of at least 95% and no guardrail's interval lies wholly on the wrong side of zero.
async function ship() {
  const { name } = args;
  const state = readState(name, ['running', 'approved', 'shipped', 'tested, not shipped']);
  const ENV = process.env.FLAGSMITH_ENVIRONMENT_KEY;
  const say = (a) => { console.log(`  $ ${shown(a)}`); return fsCli(a); };
  const exp = say(['api', `api/v1/environments/${ENV}/experiments/${state.experiment}/`]);
  const res = say(['api', `api/v1/environments/${ENV}/experiments/${state.experiment}/results/`]);
  const p = res?.results?.payload;
  if (!p) throw new Error(`Flagsmith has no results for experiment ${state.experiment} yet`);
  const names = Object.fromEntries(fsCli(['api', `api/v1/environments/${ENV}/experiment-metrics/`, '--jq', '[.results[]|{id,name}]']).map((m) => [m.id, m.name]));
  const by = Object.fromEntries(p.metrics.map((m) => [names[m.metric_id], m]));
  const inf = (m) => by[m]?.inference?.[name];
  const pct = (x) => `${x >= 0 ? '+' : ''}${(x * 100).toFixed(1)}%`;
  const w = inf('agent_wired_correctly');
  const guard = [['agent_checks_passed', -1], ['agent_resilient', -1], ['agent_input_tokens', 1], ['agent_app_broken', 1]];
  const breached = guard.filter(([m, bad]) => {
    const i = inf(m);
    if (i) return bad < 0 ? i.ci_high < 0 : i.ci_low > 0;
    const v = by[m]?.variants;
    if (!v) return false;
    const rate = (x) => x.sum / x.n;
    return bad * (rate(v[name]) - rate(v.control)) > 0;
  }).map(([m]) => m);
  const n = (m) => `${by[m]?.variants?.control?.sum ?? 0}/${by[m]?.variants?.control?.n ?? 0} vs ${by[m]?.variants?.[name]?.sum ?? 0}/${by[m]?.variants?.[name]?.n ?? 0}`;
  console.log(`Flagsmith experiment ${state.experiment}, as of ${res.results.as_of}`);
  console.log(`  wired correctly: ${n('agent_wired_correctly')}${w ? `, ${pct(w.lift)} (${pct(w.ci_low)} to ${pct(w.ci_high)}), chance to be best ${(w.chance_to_win * 100).toFixed(1)}%` : ', no verdict (fewer than 5 successes in a version)'}`);
  console.log(`  guardrails worse: ${breached.length ? breached.join(', ') : 'none'}`);
  const winner = Boolean(w && w.chance_to_win >= 0.95 && !breached.length);
  console.log(winner ? `The rule says: ship "${name}".` : `The rule says: keep "${state.from.arm}"; "${name}" is tested, not shipped.`);
  const rollout = winner ? name : state.from.arm;
  // Already completed in Flagsmith: report what was decided, change nothing.
  if (exp.status === 'completed') {
    const kept = exp.rollout_decision === 'variant' ? name : state.from.arm;
    console.log(`Experiment ${state.experiment} was already completed on ${exp.ended_at.slice(0, 10)}: "${kept}" rolled out to everyone. Nothing to do.`);
    return;
  }
  if (exp.status !== 'running') throw new Error(`experiment ${state.experiment} is ${exp.status}, not running`);
  if (!(await confirm(`Complete experiment ${state.experiment} and roll out "${rollout}" to everyone?`, name))) return;
  const body = winner
    ? { rollout_decision: 'variant', rollout_variant: fsCli(['feature', 'get', state.flag, '--json']).variants.find((o) => o.key === name).id }
    : { rollout_decision: 'control' };
  const cmd = ['api', `api/v1/environments/${ENV}/experiments/${state.experiment}/complete/`, '-X', 'POST', '--input', '-'];
  console.log(`  $ ${shown(cmd)}   (body ${JSON.stringify(body)})`);
  fsCli(cmd, { input: body });
  Object.assign(state, { status: winner ? 'shipped' : 'tested, not shipped', completed_at: new Date().toISOString(), rolled_out: rollout });
  writeFileSync(`loop/${name}/state.json`, JSON.stringify(state, null, 2) + '\n');
  console.log(`Completed. "${rollout}" now serves everyone through ${state.flag}.`);
}

function readState(name, want) {
  if (!name || !existsSync(`loop/${name}/state.json`)) throw new Error('needs --name of an existing draft');
  const state = JSON.parse(readFileSync(`loop/${name}/state.json`, 'utf8'));
  const wants = [want].flat();
  if (!wants.includes(state.status)) throw new Error(`"${name}" is ${state.status}, not ${wants.join(' or ')}`);
  return state;
}

// Every change to Flagsmith waits for a person at a terminal to type the version name.
async function confirm(question, name) {
  if (!process.stdin.isTTY) throw new Error('this step must be run by a person at a terminal');
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  console.log(question);
  const typed = await rl.question('Type the version name to go ahead, or anything else to cancel: ');
  rl.close();
  if (typed.trim() !== name) { console.log('Cancelled. Nothing changed.'); return false; }
  return true;
}

// ---------- status ----------
function status() {
  if (!existsSync('loop')) return console.log('No drafts yet.');
  for (const d of readdirSync('loop')) {
    if (!existsSync(`loop/${d}/state.json`)) continue;
    const s = JSON.parse(readFileSync(`loop/${d}/state.json`, 'utf8'));
    console.log(`${d}: ${s.status}, from ${s.from.arm} (${s.from.tag}), proposes ${s.proposed.join(', ') || 'nothing'}${s.experiment ? `, experiment ${s.experiment}` : ''}`);
  }
}

try {
  if (cmd === 'draft') draft();
  else if (cmd === 'approve') await approve();
  else if (cmd === 'start') await start();
  else if (cmd === 'ship') await ship();
  else if (cmd === 'status') status();
  else console.log('Usage: node scripts/loop.mjs draft|approve|start|ship|status (see the top of this file)');
} catch (e) {
  console.error(`loop: ${e.message}`);
  process.exit(1);
}

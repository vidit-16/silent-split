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
//   node scripts/loop.mjs status
//
// The drafting is rule-based, from the fix library below; it does not call a model. It proposes
// fixes only for failures seen in the runs, and the person decides what ships to the experiment.
import 'dotenv/config';
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { loadRuns, addedLines, failureKinds } from './lib/runs.mjs';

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

export async function createExperiment(flagName, control, variant) {
  const API = process.env.FLAGSMITH_API_URL.replace(/\/$/, '');
  const PROJECT = Number(process.env.FLAGSMITH_PROJECT_ID);
  const ENV = process.env.FLAGSMITH_ENVIRONMENT_KEY;
  const H = { Authorization: `Api-Key ${process.env.FLAGSMITH_ADMIN_API_KEY}`, 'Content-Type': 'application/json' };
  const api = async (p, method = 'GET', body) => {
    const r = await fetch(API + p, { method, headers: H, body: body ? JSON.stringify(body) : undefined });
    const t = await r.text();
    if (!r.ok) throw new Error(`${method} ${p} -> ${r.status} ${t}`);
    return t ? JSON.parse(t) : null;
  };
  const list = (d) => (Array.isArray(d) ? d : d.results);
  let f = list(await api(`/projects/${PROJECT}/features/?search=${flagName}`)).find((x) => x.name === flagName);
  if (!f) f = await api(`/projects/${PROJECT}/features/`, 'POST', { name: flagName, initial_value: control, default_enabled: true, description: `Docs loop: ${control} vs ${variant}` });
  const opts = list(await api(`/projects/${PROJECT}/features/${f.id}/mv-options/`));
  const opt = opts.find((o) => o.key === variant) ?? await api(`/projects/${PROJECT}/features/${f.id}/mv-options/`, 'POST', {
    type: 'unicode', string_value: variant, default_percentage_allocation: 0, key: variant, feature: f.id,
  });
  const metrics = Object.fromEntries(list(await api(`/environments/${ENV}/experiment-metrics/`)).map((m) => [m.name, m.id]));
  return api(`/environments/${ENV}/experiments/`, 'POST', {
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
  });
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
  else if (cmd === 'status') status();
  else console.log('Usage: node scripts/loop.mjs draft|approve|status (see the top of this file)');
} catch (e) {
  console.error(`loop: ${e.message}`);
  process.exit(1);
}

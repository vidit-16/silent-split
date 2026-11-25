// Builds the site's showcase material from the drawn runs (pilot/showcase/draw.json): re-grades each
// saved app with the per-visitor trace (same grader and defaults as the experiment), and copies the
// agent's own final message and its diff. Writes pilot/showcase/<runId>/ and pilot/showcase/index.json.
// Usage: node scripts/showcase-build.mjs
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs';
import { grade } from '../pilot/grade.mjs';

const draw = JSON.parse(readFileSync('pilot/showcase/draw.json', 'utf8'));
const DOCS = { control: "Today's page", node_only: 'Node-only page', agent_ready: 'Checklist' };
const index = { seed: draw.seed, game: [], hero: [] };

for (const group of ['hero', 'game']) {
  for (const { pool, runId } of draw[group]) {
    const src = `pilot/runs/${runId}`;
    const out = `pilot/showcase/${runId}`;
    mkdirSync(out, { recursive: true });
    const original = JSON.parse(readFileSync(`${src}/result.json`, 'utf8'));
    const events = readFileSync(`${src}/codex.jsonl`, 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } });
    const messages = events.filter((e) => e?.item?.type === 'agent_message').map((e) => e.item.text);
    const summary = messages.at(-1) ?? '';
    writeFileSync(`${out}/agent-summary.md`, summary + '\n');
    copyFileSync(`${src}/agent.diff`, `${out}/agent.diff`);
    console.log(`${group} ${runId}: re-grading`);
    const g = await grade(`${src}/workspace`);
    writeFileSync(`${out}/grade.json`, JSON.stringify(g, null, 2) + '\n');
    const same = g.wired_correctly === original.wired_correctly && g.checks_passed === original.checks_passed;
    const v = g.notes.trace?.visitors ?? [];
    const entry = {
      pool, runId, docs: DOCS[original.arm], arm: original.arm,
      original: { wired: original.wired_correctly, checks_passed: original.checks_passed, input_tokens: original.input_tokens, agent_seconds: Math.round(original.agent_seconds) },
      regrade: { wired: g.wired_correctly, checks_passed: g.checks_passed, same_as_original: same },
      visitors: v.length,
      distinct_identities: new Set(v.flatMap((x) => x.identities)).size,
      sample_identity: v[0]?.identities?.[0] ?? null,
      conversions_attributed: v.filter((x) => x.conversion_attributed).length,
      signed_up: v.filter((x) => x.converted).length,
    };
    index[group].push(entry);
    console.log(`  ${JSON.stringify(entry)}`);
  }
}
writeFileSync('pilot/showcase/index.json', JSON.stringify(index, null, 2) + '\n');

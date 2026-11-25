// Draws the two apps that Flagsmith referees, by a published rule, so nobody picks them by hand.
//
// Pools, from the main experiment (pilot/runs/main-results.jsonl):
//   broken: today's page (control) runs whose app ran without errors but did not wire the
//           experiment correctly (the "looks fine" failures)
//   fixed:  checklist (agent_ready) runs that wired it correctly
// Each pool is sorted by run id; the pick is sha256(`${SEED}:${pool}`) mod pool size.
//
// Usage: node scripts/referee-draw.mjs   (writes pilot/referee/draw.json)
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const SEED = 'silent-split referee 2026-11-26';
const runs = readFileSync('pilot/runs/main-results.jsonl', 'utf8').split('\n').filter(Boolean).map(JSON.parse);

const pools = {
  broken: runs.filter((r) => r.arm === 'control' && !r.wired_correctly && r.checks.app_runs && !(r.notes?.http_errors > 0)),
  fixed: runs.filter((r) => r.arm === 'agent_ready' && r.wired_correctly),
};

const draw = { seed: SEED, rule: 'sha256(`${seed}:${pool}`) mod pool size, pools sorted by run id', picks: {} };
for (const [name, pool] of Object.entries(pools)) {
  const ids = pool.map((r) => r.runId).sort();
  const n = BigInt('0x' + createHash('sha256').update(`${SEED}:${name}`).digest('hex'));
  const index = Number(n % BigInt(ids.length));
  draw.picks[name] = { pool_size: ids.length, index, runId: ids[index] };
}
writeFileSync('pilot/referee/draw.json', JSON.stringify(draw, null, 2) + '\n');
console.log(JSON.stringify(draw, null, 2));

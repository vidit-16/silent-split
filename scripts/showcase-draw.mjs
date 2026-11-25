// Draws the runs the site shows, by a published rule, so nobody picks the dramatic ones by hand.
//
// From the main experiment (pilot/runs/main-results.jsonl). "Looks fine" = the app ran and served
// every request without an error.
//   game: six rounds of "Would you ship it?", in this order of pools:
//     today-silent    today's page, looks fine, not wired          (2 rounds)
//     nodeonly-silent Node-only page, looks fine, not wired         (2 rounds)
//     checklist       checklist, wired correctly                    (2 rounds)
//     The site shuffles the rounds with the same seed.
//   hero: the two lanes at the top of the page
//     hero-broken     today's page, looks fine, every visitor on one identity (the most common
//                     silent failure on today's page)
//     hero-fixed      checklist, wired correctly
// Each pool is sorted by run id. The k-th pick for a slot is sha256(`${SEED}:${group}-${pool}:${k}:${attempt}`)
// mod the pool size, with attempt counting up from 0 until it lands on a run not already drawn.
//
// Usage: node scripts/showcase-draw.mjs   (writes pilot/showcase/draw.json)
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';

const SEED = 'silent-split showcase 2026-11-26';
const runs = readFileSync('pilot/runs/main-results.jsonl', 'utf8').split('\n').filter(Boolean).map(JSON.parse);
const looksFine = (r) => r.checks.app_runs && !(r.notes?.http_errors > 0);
const silent = (arm) => runs.filter((r) => r.arm === arm && !r.wired_correctly && looksFine(r));

const pools = {
  'today-silent': silent('control'),
  'nodeonly-silent': silent('node_only'),
  checklist: runs.filter((r) => r.arm === 'agent_ready' && r.wired_correctly),
  'hero-broken': silent('control').filter((r) => r.notes?.events?.exposure_identities === 1),
};
const slots = [
  ['game', 'today-silent', 2], ['game', 'nodeonly-silent', 2], ['game', 'checklist', 2],
  ['hero', 'hero-broken', 1], ['hero', 'checklist', 1],
];

const taken = new Set();
const draw = {
  seed: SEED,
  rule: 'k-th pick = sha256(`${seed}:${group}-${pool}:${k}:${attempt}`) mod pool size; pools sorted by run id; attempt counts up from 0 until the run is not already drawn',
  pool_sizes: Object.fromEntries(Object.entries(pools).map(([k, v]) => [k, v.length])),
  game: [], hero: [],
};
for (const [group, pool, count] of slots) {
  const ids = pools[pool].map((r) => r.runId).sort();
  for (let k = 0; k < count; k++) {
    let attempt = 0, id;
    do {
      const h = BigInt('0x' + createHash('sha256').update(`${SEED}:${group}-${pool}:${k}:${attempt++}`).digest('hex'));
      id = ids[Number(h % BigInt(ids.length))];
    } while (taken.has(id));
    taken.add(id);
    draw[group].push({ pool, runId: id });
  }
}
mkdirSync('pilot/showcase', { recursive: true });
writeFileSync('pilot/showcase/draw.json', JSON.stringify(draw, null, 2) + '\n');
console.log(JSON.stringify(draw, null, 2));

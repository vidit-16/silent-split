// Records the per-visitor trace for every graded run, for the run explorer. Each saved app is graded
// once more with the same grader and defaults; only the trace is kept, next to the run as trace.json,
// with whether this grade agrees with the original. The original grade stays the record: nothing in
// the results files changes, and no agent is called.
// Usage: node scripts/trace-all.mjs [--parallel 3] [--tags main,v2,...]
import { existsSync, writeFileSync } from 'node:fs';
import { grade } from '../pilot/grade.mjs';
import { loadRuns, runsDir } from './lib/runs.mjs';

const args = Object.fromEntries(process.argv.slice(2).reduce((a, c, i, arr) => (c.startsWith('--') && a.push([c.slice(2), arr[i + 1]]), a), []));
const parallel = Number(args.parallel ?? 3);
const tags = (args.tags ?? 'main,v2,v3,official,pilot2,aa,sol-check,sol').split(',');

const queue = tags.flatMap((t) => loadRuns(t)).filter((r) => existsSync(`${runsDir}/${r.runId}/workspace`) && !existsSync(`${runsDir}/${r.runId}/trace.json`));
console.log(`${queue.length} runs to trace`);
let done = 0, differ = 0;

await Promise.all(Array.from({ length: parallel }, async () => {
  while (queue.length) {
    const r = queue.shift();
    try {
      const g = await grade(`${runsDir}/${r.runId}/workspace`);
      const same = g.wired_correctly === r.wired_correctly && g.checks_passed === r.checks_passed;
      if (!same) differ++;
      writeFileSync(`${runsDir}/${r.runId}/trace.json`, JSON.stringify({
        traced_at: new Date().toISOString(),
        wired: g.wired_correctly, checks_passed: g.checks_passed, same_as_original: same,
        trace: g.notes.trace ?? null,
      }) + '\n');
      console.log(`${++done} ${r.runId} ${same ? 'same' : `DIFFERS (was ${r.wired_correctly}/${r.checks_passed}, now ${g.wired_correctly}/${g.checks_passed})`}`);
    } catch (e) {
      console.log(`${r.runId} ERROR ${e.message}`);
    }
  }
}));
console.log(`Traced ${done}; ${differ} differ from the original grade`);

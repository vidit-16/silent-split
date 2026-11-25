// Runs the two drawn apps (pilot/referee/draw.json) against their own referee environments with
// 200 scripted visitors each (the first 100 sign up), then asks Flagsmith for its own results.
// Usage: node scripts/referee-run.mjs [--results-only]
import 'dotenv/config';
import { readFileSync, writeFileSync } from 'node:fs';
import { grade } from '../pilot/grade.mjs';

const draw = JSON.parse(readFileSync('pilot/referee/draw.json', 'utf8'));
const envs = JSON.parse(readFileSync('.local/referee.json', 'utf8'));
const API = process.env.FLAGSMITH_API_URL.replace(/\/$/, '');
const H = { Authorization: `Api-Key ${process.env.FLAGSMITH_ADMIN_API_KEY}`, 'Content-Type': 'application/json' };
const VISITORS = 200;
const CLICKERS = 100;

if (!process.argv.includes('--results-only')) {
  for (const which of ['broken', 'fixed']) {
    const runId = draw.picks[which].runId;
    console.log(`${which}: grading ${runId} with ${VISITORS} visitors in "${envs[which].name}"`);
    const r = await grade(`pilot/runs/${runId}/workspace`, {
      serverKey: envs[which].serverKey, visitors: VISITORS, clickers: CLICKERS, heldout: false,
    });
    writeFileSync(`pilot/referee/grade-${which}.json`, JSON.stringify({ runId, visitors: VISITORS, clickers: CLICKERS, ...r }, null, 2) + '\n');
    console.log(`  events: ${JSON.stringify(r.notes.events)}`);
  }
}

for (const which of ['broken', 'fixed']) {
  const { environment, experiment } = envs[which];
  const url = `${API}/environments/${environment}/experiments/${experiment}`;
  const refresh = await fetch(`${url}/results/refresh/`, { method: 'POST', headers: H });
  const res = await fetch(`${url}/results/`, { headers: H }).then((x) => x.json());
  writeFileSync(`pilot/referee/flagsmith-${which}.json`, JSON.stringify({ experiment, refreshed: refresh.status, results: res }, null, 2) + '\n');
  console.log(`${which}: refresh ${refresh.status}; results ${JSON.stringify(res).slice(0, 600)}`);
}

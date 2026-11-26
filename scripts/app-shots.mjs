// Screenshots of the apps the agents built, for the site: each saved app is started the way the grader
// starts it (same image, same fixture key) and its home page is captured as a first-time visitor sees it.
// Usage: node scripts/app-shots.mjs <runId> [<runId> ...]   (writes site/assets/apps/<runId>.png)
import 'dotenv/config';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdirSync, mkdtempSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const exec = promisify(execFile);
const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(existsSync);
const api = (process.env.FLAGSMITH_API_URL ?? 'http://localhost:8000/api/v1/').replace('localhost', 'host.docker.internal');
mkdirSync('site/assets/apps', { recursive: true });

for (const runId of process.argv.slice(2)) {
  const ws = path.resolve(`pilot/runs/${runId}/workspace`);
  const name = `shot-${runId.slice(-24)}`;
  const port = 21000 + Math.floor(Math.random() * 9000);
  await exec('docker', ['rm', '-f', name]).catch(() => {});
  await exec('docker', ['run', '-d', '--init', '--name', name, '-p', `${port}:3000`, '-v', `${ws}:/src:ro`,
    '-e', `FLAGSMITH_ENVIRONMENT_KEY=${process.env.FIXTURE_SERVER_KEY}`,
    '-e', `FLAGSMITH_API_URL=${api}`, '-e', `FLAGSMITH_EVENTS_URL=${api.replace(/v1\/$/, '')}`, '-e', 'PORT=3000',
    'toggle-agent', 'sh', '-c',
    'cp -a /src/. /app/ && cp -a /opt/fixture/node_modules /app/ && cd /app && START=$(node -p "require(\'./package.json\').scripts.start") && exec $START']);
  let up = false;
  for (let i = 0; i < 60 && !up; i++) {
    try { up = (await fetch(`http://localhost:${port}/health`)).status < 500; } catch {}
    if (!up) await new Promise((r) => setTimeout(r, 500));
  }
  if (up) {
    const out = path.resolve(`site/assets/apps/${runId}.png`);
    const profile = mkdtempSync(path.join(tmpdir(), 'shot-'));
    await exec(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', `--user-data-dir=${profile}`, '--window-size=560,170', '--force-device-scale-factor=2', `--screenshot=${out}`, `http://localhost:${port}/`], { timeout: 60000 });
    console.log(`${runId}: ${out}`);
  } else {
    console.log(`${runId}: app did not start`);
  }
  await exec('docker', ['rm', '-f', name]).catch(() => {});
}

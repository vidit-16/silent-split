// Refresh and print results for a Flagsmith experiment via the Admin API.
// Usage: node scripts/results.mjs [experimentId] [--no-refresh]
import 'dotenv/config';

const base = process.env.FLAGSMITH_API_URL.replace(/\/$/, '');
const env = process.env.FLAGSMITH_ENVIRONMENT_KEY;
const headers = {
  Authorization: `Api-Key ${process.env.FLAGSMITH_ADMIN_API_KEY}`,
  'Content-Type': 'application/json',
};
const id = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : '1';
const url = `${base}/environments/${env}/experiments/${id}`;

async function call(path, method = 'GET') {
  const r = await fetch(url + path, { method, headers });
  const text = await r.text();
  let body;
  try { body = JSON.parse(text); } catch { body = text; }
  return { status: r.status, body };
}

const exp = await call('/');
console.log(`experiment ${id}: ${exp.body.name} status=${exp.body.status}`);

if (!process.argv.includes('--no-refresh')) {
  const r = await call('/results/refresh/', 'POST');
  console.log(`refresh -> HTTP ${r.status}`, typeof r.body === 'object' ? JSON.stringify(r.body) : '');
}

const res = await call('/results/');
console.log(`results -> HTTP ${res.status}`);
console.log(JSON.stringify(res.body, null, 2));

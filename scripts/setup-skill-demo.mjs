// Creates (idempotently) the "Skill demo" environment the Track 04 skill runs against: an empty environment
// with the self-hosted warehouse connected and a server-side key, so the agent itself creates the flag, the
// metric and the experiment with the Flagsmith CLI. Prints the environment's client key and writes
// .local/skill-demo.json (keys stay out of git).
import 'dotenv/config';
import { writeFileSync, mkdirSync } from 'node:fs';

const API = process.env.FLAGSMITH_API_URL.replace(/\/$/, '');
const PROJECT = Number(process.env.FLAGSMITH_PROJECT_ID);
const H = { Authorization: `Api-Key ${process.env.FLAGSMITH_ADMIN_API_KEY}`, 'Content-Type': 'application/json' };
async function api(path, method = 'GET', body) {
  const r = await fetch(API + path, { method, headers: H, body: body ? JSON.stringify(body) : undefined });
  const text = await r.text();
  if (!r.ok) throw new Error(`${method} ${path} -> ${r.status} ${text}`);
  return text ? JSON.parse(text) : null;
}
const list = (d) => (Array.isArray(d) ? d : d.results);

let env = list(await api(`/environments/?project=${PROJECT}`)).find((e) => e.name === 'Skill demo');
if (!env) env = await api('/environments/', 'POST', { name: 'Skill demo', project: PROJECT });
const E = env.api_key;
if (!list(await api(`/environments/${E}/warehouse-connections/`)).length) {
  await api(`/environments/${E}/warehouse-connections/`, 'POST', { warehouse_type: 'postgres', name: 'Flagsmith database', config: { source: 'flagsmith_database' } });
}
const keys = list(await api(`/environments/${E}/api-keys/`));
const serverKey = (keys.find((k) => k.name === 'skill-demo-server') ?? (await api(`/environments/${E}/api-keys/`, 'POST', { name: 'skill-demo-server' }))).key;
mkdirSync('.local', { recursive: true });
writeFileSync('.local/skill-demo.json', JSON.stringify({ environment: E, serverKey, project: PROJECT }, null, 2));
console.log(`Skill demo environment ready (client key ${E}); keys in .local/skill-demo.json`);

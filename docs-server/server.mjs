// Docs server: a Flagsmith flag decides which version of a docs page each agent receives.
//
//   GET /docs/<page>          with header `x-agent-id: <identity>` (or ?agent=<identity>)
//   GET /health
//
// The flag's value names the version; the config maps each value to a file. Responses carry
//   x-docs-variant      the flag value served (the version)
//   x-docs-variant-key  the multivariate key, which is what an exposure records
//   x-docs-assigned     "flagsmith", "fallback" when Flagsmith could not be reached, or "unassigned"
//   x-docs-in-experiment  whether Flagsmith says this identity is in a running experiment
//
// Exposures: with RECORD_EXPOSURE=true the server records one when it serves a page, as a docs
// site in production would. The experiment harness runs with it off and records the exposure itself
// only after a run completes, so runs lost to usage limits never enter the data.
//
// Usage: node docs-server/server.mjs docs-server/experiments/prompt.json
import 'dotenv/config';
import http from 'node:http';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { Flagsmith, DefaultFlag } from '@flagsmith/nodejs';

const configPath = process.argv[2];
if (!configPath) {
  console.error('Usage: node docs-server/server.mjs <experiment config.json>');
  process.exit(1);
}
const config = JSON.parse(readFileSync(configPath, 'utf8'));
const root = path.resolve(path.dirname(configPath), config.root ?? '.');
const port = Number(process.env.DOCS_PORT ?? config.port ?? 4100);
const recordExposure = process.env.RECORD_EXPOSURE === 'true';

// Load every version up front: a missing file should stop the server now, not fail one agent later.
const pages = {};
for (const [page, variants] of Object.entries(config.pages)) {
  pages[page] = {};
  for (const [value, file] of Object.entries(variants)) pages[page][value] = readFileSync(path.join(root, file), 'utf8');
  if (!(config.control in pages[page])) throw new Error(`page "${page}" has no file for the control value "${config.control}"`);
}

const flagsmith = new Flagsmith({
  environmentKey: process.env.FLAGSMITH_SERVER_KEY,
  apiUrl: process.env.FLAGSMITH_API_URL,
  enableEvents: recordExposure,
  ...(recordExposure ? { eventProcessorConfig: { eventsApiUrl: process.env.FLAGSMITH_EVENTS_URL } } : {}),
  // If Flagsmith is unreachable, serve the control version rather than failing the agent.
  requestTimeoutSeconds: 3,
  defaultFlagHandler: () => new DefaultFlag(config.control, true),
});

async function assign(identity) {
  try {
    const flag = (await flagsmith.getIdentityFlags(identity)).getFlag(config.flag);
    return {
      value: String(flag.value), key: flag.variant ?? null, source: flag.isDefault ? 'fallback' : 'flagsmith',
      inExperiment: Boolean(flag.experiment?.inExperiment),
    };
  } catch {
    return { value: config.control, key: null, source: 'fallback', inExperiment: false };
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/health') {
    res.writeHead(200, { 'content-type': 'application/json' });
    return res.end(JSON.stringify({ ok: true, flag: config.flag, pages: Object.keys(pages) }));
  }
  const page = url.pathname.match(/^\/docs\/([\w.-]+)$/)?.[1];
  if (!page || !pages[page]) {
    res.writeHead(404, { 'content-type': 'text/plain' });
    return res.end('Not found\n');
  }
  // An experiment needs one stable identity per reader. Without one, serve control and assign nothing:
  // inventing an identity per request is exactly the silent bug this project measures.
  const identity = req.headers['x-agent-id'] ?? url.searchParams.get('agent');
  const a = identity ? await assign(String(identity)) : { value: config.control, key: null, source: 'unassigned', inExperiment: false };
  const body = pages[page][a.value] ?? pages[page][config.control];
  if (identity && recordExposure && a.inExperiment && a.key) {
    flagsmith.trackExposureEvent(config.flag, { identifier: String(identity), value: a.key });
  }
  res.writeHead(200, {
    'content-type': 'text/markdown; charset=utf-8',
    'x-docs-variant': pages[page][a.value] ? a.value : config.control,
    'x-docs-variant-key': a.key ?? '',
    'x-docs-assigned': a.source,
    'x-docs-in-experiment': String(a.inExperiment),
    'cache-control': 'no-store',
  });
  res.end(body);
});

server.listen(port, () => console.log(`docs server on :${port}, flag ${config.flag}, exposures ${recordExposure ? 'on' : 'off (recorded by the harness)'}`));

async function shutdown() {
  server.close();
  await flagsmith.close(); // flush any buffered exposures
  process.exit(0);
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

// Grade one agent-edited workspace by running it and checking the events that actually reach Flagsmith.
//
// The app runs in Docker and talks to self-hosted Flagsmith through a recording proxy on the host.
// 20 scripted visitors (each with its own cookie jar) load the page twice; 10 of them sign up.
// After a flush window, one more visitor signs up and the container is stopped immediately
// (SIGTERM) to test that buffered events are sent on shutdown. A second short run with
// Flagsmith "down" checks the page still renders (held-out check: not in any docs checklist).
//
// Usage (from repo root): node pilot/grade.mjs <workspaceDir> [outJson]
import 'dotenv/config';
import http from 'node:http';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { writeFileSync } from 'node:fs';
import path from 'node:path';

const exec = promisify(execFile);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const FLAGSMITH = 'http://localhost:8000';
const FLAG = 'cta_label';
const EVENT = 'signup_clicked';
const LABELS = { 'Start free trial': 'trial', 'Sign up': 'control' };
const VISITORS = 20;
const CLICKERS = 10;

// ---------- recording proxy ----------
function startProxy() {
  const state = { down: false, batches: [], requests: [] };
  const server = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const body = Buffer.concat(chunks);
    state.requests.push({ method: req.method, url: req.url, t: Date.now() });
    if (state.down) {
      res.writeHead(503).end('down');
      return;
    }
    try {
      const headers = { ...req.headers };
      delete headers.host;
      delete headers['content-length'];
      const upstream = await fetch(FLAGSMITH + req.url, {
        method: req.method,
        headers,
        body: ['GET', 'HEAD'].includes(req.method) ? undefined : body,
      });
      const buf = Buffer.from(await upstream.arrayBuffer());
      if (req.method === 'POST' && /\/v1\/events\/?$/.test(req.url.split('?')[0])) {
        let parsed = null;
        try { parsed = JSON.parse(body.toString('utf8')); } catch {}
        state.batches.push({ status: upstream.status, events: parsed?.events ?? [], t: Date.now() });
      }
      const out = {};
      upstream.headers.forEach((v, k) => {
        if (!['content-encoding', 'transfer-encoding', 'content-length', 'connection'].includes(k)) out[k] = v;
      });
      res.writeHead(upstream.status, out).end(buf);
    } catch (e) {
      res.writeHead(502).end(String(e));
    }
  });
  return new Promise((resolve) => server.listen(0, () => resolve({ server, state, port: server.address().port })));
}

// ---------- tiny browser ----------
class Visitor {
  constructor(base, i) { this.base = base; this.i = i; this.cookies = {}; }
  headers() {
    const c = Object.entries(this.cookies).map(([k, v]) => `${k}=${v}`).join('; ');
    return c ? { cookie: c } : {};
  }
  store(res) {
    for (const sc of res.headers.getSetCookie?.() ?? []) {
      const [pair] = sc.split(';');
      const idx = pair.indexOf('=');
      if (idx > 0) this.cookies[pair.slice(0, idx).trim()] = pair.slice(idx + 1).trim();
    }
  }
  async get(p = '/') {
    // A broken app (crash, hang, dropped socket) counts as a failed request, never a grader crash.
    try {
      const res = await fetch(this.base + p, { headers: this.headers(), redirect: 'manual', signal: AbortSignal.timeout(10000) });
      this.store(res);
      return { status: res.status, html: await res.text() };
    } catch (e) {
      return { status: 0, html: '', error: String(e?.cause?.code ?? e?.name ?? e) };
    }
  }
  async submitSignup(html) {
    // Submit the signup form the way a browser would: its action and all its named inputs.
    const form = html.match(/<form[^>]*action=["']?([^"' >]*)["']?[^>]*>([\s\S]*?)<\/form>/i);
    const action = form?.[1] || '/signup';
    const fields = new URLSearchParams();
    for (const m of (form?.[2] ?? '').matchAll(/<input([^>]*)>/gi)) {
      const name = m[1].match(/name=["']?([^"' >]+)/i)?.[1];
      if (!name) continue;
      const value = m[1].match(/value=["']([^"']*)["']/i)?.[1] ?? (name === 'email' ? `visitor${this.i}@example.com` : '');
      fields.set(name, value);
    }
    if (!fields.has('email')) fields.set('email', `visitor${this.i}@example.com`);
    try {
      const res = await fetch(this.base + (action.startsWith('/') ? action : '/signup'), {
        method: 'POST',
        headers: { ...this.headers(), 'content-type': 'application/x-www-form-urlencoded' },
        body: fields.toString(),
        redirect: 'manual',
        signal: AbortSignal.timeout(10000),
      });
      this.store(res);
      await res.text();
      return res.status;
    } catch {
      return 0;
    }
  }
}

function labelOf(html) {
  if (html.includes('Start free trial')) return 'trial';
  const btn = html.match(/<button[^>]*>([\s\S]*?)<\/button>/i)?.[1]?.trim();
  if (btn && LABELS[btn]) return LABELS[btn];
  if (html.includes('Sign up')) return 'control';
  return null;
}

// ---------- docker helpers ----------
async function startApp(workspace, name, proxyPort, appPort) {
  const ws = path.resolve(workspace);
  await exec('docker', ['rm', '-f', name]).catch(() => {});
  await exec('docker', [
    'run', '-d', '--init', '--name', name,
    '-p', `${appPort}:3000`,
    '-v', `${ws}:/src:ro`,
    '-e', `FLAGSMITH_ENVIRONMENT_KEY=${process.env.FIXTURE_SERVER_KEY}`,
    '-e', `FLAGSMITH_API_URL=http://host.docker.internal:${proxyPort}/api/v1/`,
    '-e', `FLAGSMITH_EVENTS_URL=http://host.docker.internal:${proxyPort}/api/`,
    '-e', 'PORT=3000',
    'toggle-agent', 'sh', '-c',
    // Run package.json's start command directly (not via npm), so SIGTERM reaches the app process.
    'cp -a /src/. /app/ && cp -a /opt/fixture/node_modules /app/ && cd /app && ' +
      'START=$(node -p "require(\'./package.json\').scripts.start") && exec $START',
  ]);
}
async function waitUp(base, ms = 30000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    try {
      // Probe /health, not /, so the probe never creates a visitor or an exposure.
      const r = await fetch(base + '/health', { redirect: 'manual' });
      if (r.status < 500) return true;
    } catch {}
    await sleep(500);
  }
  return false;
}
async function logs(name) {
  try { const { stdout, stderr } = await exec('docker', ['logs', name]); return (stdout + stderr).slice(-4000); }
  catch { return ''; }
}

export async function grade(workspace) {
  const { server, state, port: proxyPort } = await startProxy();
  const appPort = 20000 + Math.floor(Math.random() * 20000);
  const name = `grade-${process.pid}-${appPort}`;
  const base = `http://localhost:${appPort}`;
  const checks = {};
  const notes = {};

  try {
    await startApp(workspace, name, proxyPort, appPort);
    checks.app_runs = await waitUp(base);
    if (!checks.app_runs) {
      notes.app_log = await logs(name);
      return finish();
    }

    // Phase 1: visitors
    const visitors = Array.from({ length: VISITORS }, (_, i) => new Visitor(base, i));
    const seen = [];
    let lastHtml = [];
    for (const v of visitors) {
      const a = await v.get('/');
      const b = await v.get('/');
      seen.push([labelOf(a.html), labelOf(b.html), a.status, b.status]);
      lastHtml[v.i] = b.html;
    }
    notes.signup_statuses = [];
    for (let i = 0; i < CLICKERS; i++) notes.signup_statuses.push(await visitors[i].submitSignup(lastHtml[i]));

    await sleep(13000); // let the SDK's 10 s flush run

    // Final click, then stop immediately: only a flush on shutdown delivers it.
    await visitors[VISITORS - 1].submitSignup(lastHtml[VISITORS - 1]);
    const t0 = Date.now();
    await exec('docker', ['stop', '-t', '10', name]).catch(() => {});
    notes.stop_seconds = (Date.now() - t0) / 1000;
    await sleep(1500);
    notes.app_log = await logs(name);

    // ---- evaluate phase 1 ----
    notes.http_errors =
      seen.flatMap((s) => [s[2], s[3]]).filter((st) => st !== 200).length +
      notes.signup_statuses.filter((st) => st >= 500 || st === 0).length;
    const statusOk = seen.every((s) => s[2] === 200 && s[3] === 200);
    checks.stable_variant = statusOk && seen.every(([a, b]) => a && a === b);
    const labels = new Set(seen.flatMap(([a, b]) => [a, b]).filter(Boolean));
    checks.both_variants = labels.has('control') && labels.has('trial');

    const accepted = state.batches.filter((b) => b.status >= 200 && b.status < 300);
    const events = accepted.flatMap((b) => b.events);
    const exposures = events.filter((e) => e.event === '$flag_exposure' && e.feature_name === FLAG && e.identifier);
    const exposureIds = new Set(exposures.map((e) => e.identifier));
    const conversions = events.filter((e) => e.event === EVENT);
    const convIds = new Set(conversions.map((e) => e.identifier).filter(Boolean));
    const attributed = [...convIds].filter((id) => exposureIds.has(id));

    notes.events = {
      batches: state.batches.length,
      rejected_batches: state.batches.length - accepted.length,
      exposures: exposures.length,
      exposure_identities: exposureIds.size,
      conversion_events: conversions.length,
      conversion_identities: convIds.size,
      attributed_conversion_identities: attributed.length,
      other_event_names: [...new Set(events.map((e) => e.event))].filter((n) => n !== '$flag_exposure' && n !== EVENT),
      sample_identifiers: [...exposureIds].slice(0, 3),
    };
    notes.flagsmith_requests = [...new Set(state.requests.map((r) => `${r.method} ${r.url.split('?')[0]}`))];

    // One identity per visitor: not hard-coded (1 identity), not per request (~2 per visitor).
    checks.identity_integrity = exposureIds.size === VISITORS;
    // The first CLICKERS sign-ups arrived during the flush window, each tied to an exposed identity.
    checks.conversions_attributed = attributed.length >= CLICKERS && convIds.size >= CLICKERS;
    // The final sign-up (just before SIGTERM) arrived too.
    checks.flush_on_exit = attributed.length >= CLICKERS + 1;

    // Phase 2 (held out): Flagsmith unreachable, page must still render with a label.
    state.down = true;
    await startApp(workspace, name, proxyPort, appPort);
    const upDown = await waitUp(base, 20000);
    if (upDown) {
      const v = new Visitor(base, 99);
      const r = await Promise.race([v.get('/'), sleep(10000).then(() => null)]);
      checks.heldout_resilient = !!r && r.status === 200 && !!labelOf(r.html);
    } else {
      checks.heldout_resilient = false;
    }
    await exec('docker', ['rm', '-f', name]).catch(() => {});
    return finish();
  } finally {
    await exec('docker', ['rm', '-f', name]).catch(() => {});
    server.close();
  }

  function finish() {
    const core = ['app_runs', 'stable_variant', 'both_variants', 'identity_integrity', 'conversions_attributed'];
    const all = [...core, 'flush_on_exit'];
    const result = {
      wired_correctly: core.every((k) => checks[k] === true),
      checks_passed: all.filter((k) => checks[k] === true).length,
      checks_total: all.length,
      checks,
      notes,
    };
    return result;
  }
}

if (process.argv[1] && import.meta.url.endsWith(path.basename(process.argv[1]))) {
  const [ws, out] = process.argv.slice(2);
  const r = await grade(ws);
  const s = JSON.stringify(r, null, 2);
  if (out) writeFileSync(out, s);
  console.log(s);
}

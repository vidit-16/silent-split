import express from 'express';
import { randomUUID } from 'node:crypto';
import { Flagsmith, DefaultFlag } from '@flagsmith/nodejs';

const app = express();
app.use(express.urlencoded({ extended: false }));

const flagsmith = new Flagsmith({
  environmentKey: process.env.FLAGSMITH_ENVIRONMENT_KEY,
  apiUrl: process.env.FLAGSMITH_API_URL,
  enableEvents: true,
  eventProcessorConfig: { eventsApiUrl: process.env.FLAGSMITH_EVENTS_URL },
  requestTimeoutSeconds: 3,
  defaultFlagHandler: () => new DefaultFlag('Sign up', true),
});

const VARIANT = 'fresh-uuid';

function visitorId(req, res) {
  if (VARIANT === 'hardcoded') return 'user_42';
  if (VARIANT === 'fresh-uuid') return randomUUID();
  const m = /(?:^|;\s*)vid=([^;]+)/.exec(req.headers.cookie ?? '');
  if (m) return m[1];
  const id = randomUUID();
  res.cookie('vid', id, { httpOnly: true, sameSite: 'lax' });
  return id;
}

let signups = 0;
const page = (body) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Launchpad</title></head><body><main>${body}</main></body></html>`;

app.get('/', async (req, res) => {
  const id = visitorId(req, res);
  let label = 'Sign up';
  try {
    const flag = await flagsmith.getExperimentFlag('cta_label', id);
    if (flag?.value) label = String(flag.value);
  } catch {}
  res.send(page(`<h1>Launchpad</h1><p>Plan your product launch in one place.</p>
    <form method="post" action="/signup"><input type="email" name="email" placeholder="you@example.com">
    <button type="submit" id="cta">${label}</button></form>`));
});

app.post('/signup', (req, res) => {
  signups += 1;
  const id = visitorId(req, res);
  flagsmith.trackEvent('signup_clicked', { identifier: id });
  res.send(page(`<h1>Thanks for signing up!</h1><p><a href="/">Back</a></p>`));
});

app.get('/health', (req, res) => res.json({ ok: true, signups }));

const port = Number(process.env.PORT ?? 3000);
const server = app.listen(port, () => console.log(`Launchpad listening on ${port}`));

process.on('SIGTERM', async () => {
  if (VARIANT !== 'no-close') await flagsmith.close();
  server.close(() => process.exit(0));
});

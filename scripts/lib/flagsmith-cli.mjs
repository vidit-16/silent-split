// Runs the official Flagsmith CLI (@flagsmith/cli, a dev dependency) against the instance in .env, with the
// Admin API key passed the way the CLI expects for a self-hosted host, and never printed.
//   fsCli(['feature', 'get', 'my_flag', '--json'])          -> parsed JSON (or text)
//   fsCli(['api', 'api/v1/...', '-X', 'POST', '--input', '-'], { input: {...} })
import 'dotenv/config';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const CLI = require.resolve('@flagsmith/cli/index.js');

export function cliEnv() {
  const url = new URL(process.env.FLAGSMITH_API_URL);
  // The CLI reads the key from a variable named after the host for anything but Flagsmith's cloud.
  const keyVar = `FLAGSMITH_API_KEY_${url.host.replace(/[^A-Za-z0-9]/g, '_')}`;
  return {
    ...process.env,
    FLAGSMITH_API_URL: url.origin,
    FLAGSMITH_SDK_API_URL: url.origin,
    [keyVar]: process.env.FLAGSMITH_ADMIN_API_KEY,
    FLAGSMITH_PROJECT: String(process.env.FLAGSMITH_PROJECT_ID),
    FLAGSMITH_NO_INPUT: '1',
  };
}

export function fsCli(args, { input, allowFail = false } = {}) {
  const r = spawnSync(process.execPath, [CLI, ...args], {
    env: cliEnv(), encoding: 'utf8', input: input === undefined ? undefined : JSON.stringify(input),
  });
  const key = process.env.FLAGSMITH_ADMIN_API_KEY;
  const clean = (s) => (key ? String(s ?? '').split(key).join('[key]') : String(s ?? ''));
  if (r.status !== 0) {
    if (allowFail) return null;
    throw new Error(`flagsmith ${args.join(' ')} failed: ${clean(r.stderr || r.stdout).trim()}`);
  }
  const out = clean(r.stdout).trim();
  try { return out ? JSON.parse(out) : null; } catch { return out; }
}

// The command line a person would type, for printing what the loop runs.
// The environment key is shown as $FLAGSMITH_ENVIRONMENT_KEY, so it never lands in a log or a screen recording.
export const shown = (args) => {
  const env = process.env.FLAGSMITH_ENVIRONMENT_KEY;
  return `flagsmith ${args.map((a) => (env ? a.split(env).join('$FLAGSMITH_ENVIRONMENT_KEY') : a)).map((a) => (/\s/.test(a) ? `"${a}"` : a)).join(' ')}`;
};

// Shared reading and classification of graded runs (used by numbers.mjs and loop.mjs).
import { readFileSync, existsSync } from 'node:fs';

export const runsDir = 'pilot/runs';
export const VISITORS = 20;

export function loadRuns(tag) {
  const f = `${runsDir}/${tag}-results.jsonl`;
  if (!existsSync(f)) return [];
  return readFileSync(f, 'utf8').split('\n').filter(Boolean).map(JSON.parse).filter((r) => !r.invalid);
}

export function addedLines(runId) {
  const f = `${runsDir}/${runId}/agent.diff`;
  if (!existsSync(f)) return [];
  return readFileSync(f, 'utf8').split('\n').filter((l) => l.startsWith('+') && !l.startsWith('+++')).map((l) => l.slice(1));
}

export const isIp = (id) => /^(::ffff:)?\d+\.\d+\.\d+\.\d+$|^::1$/.test(String(id));
export const crashed = (r) => !r.checks.app_runs || (r.notes?.http_errors ?? 0) > 0;

export function crashCause(r) {
  const log = r.notes?.app_log ?? '';
  if (/\b(init|identify|track|getValue|hasFeature|setTrait)\b[^\n]{0,40}is not a function|is not a function[^\n]{0,5}$/m.test(log) || /\.(init|identify|track|getValue|hasFeature) is not a function/.test(log)) return 'browser_sdk_method';
  if (/enableEvents/.test(log)) return 'events_without_enableEvents';
  if (/identifier.{0,30}(missing|invalid)/i.test(log)) return 'missing_identifier';
  // Some apps catch the error and answer 500 without logging it: look at the code the agent added.
  if (/\.(identify|getValue|hasFeature|setTrait|setEvent)\(/.test(addedLines(r.runId).join('\n'))) return 'browser_sdk_method';
  return 'other';
}

export function silentKind(r) {
  const ev = r.notes?.events ?? {};
  if (!(ev.exposures > 0)) return 'no_exposures';
  if (ev.exposure_identities === 1) return isIp(ev.sample_identifiers?.[0]) ? 'one_identity_ip' : 'one_identity_constant';
  if (ev.exposure_identities > VISITORS) return 'new_identity_per_request';
  return 'other';
}

// Every way a run fell short, including the held-out check and the shutdown flush, so a run can have
// several. Used by the loop to decide which fixes a draft needs.
export function failureKinds(r) {
  const kinds = [];
  if (crashed(r)) kinds.push(`crash:${crashCause(r)}`);
  else if (!r.wired_correctly) kinds.push(silentKind(r));
  if (r.checks.app_runs && !crashed(r) && r.wired_correctly && !r.checks.flush_on_exit) kinds.push('lost_on_shutdown');
  if (!r.checks.heldout_resilient) kinds.push('breaks_when_flagsmith_down');
  return kinds;
}

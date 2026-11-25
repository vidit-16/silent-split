// Simulate visitors for a running Flagsmith experiment.
// Each visitor gets a stable identifier, is bucketed with getExperimentFlag (records the exposure),
// and converts with a probability that depends on the variant they were served.
//
// Usage:
//   node scripts/simulate.mjs --flag smoke_test --event smoke_converted --n 300 \
//     --rates control=0.30,treatment=0.36 [--value-min 50 --value-max 500] [--prefix sim]
// Omit --rates for an A/A run (every variant converts at --base, default 0.3).
import 'dotenv/config';
import { Flagsmith } from '@flagsmith/nodejs';

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, cur, i, arr) => {
    if (cur.startsWith('--')) acc.push([cur.slice(2), arr[i + 1]?.startsWith('--') ? 'true' : arr[i + 1]]);
    return acc;
  }, [])
);

const flag = args.flag ?? 'smoke_test';
const event = args.event ?? 'smoke_converted';
const n = Number(args.n ?? 300);
const base = Number(args.base ?? 0.3);
const prefix = args.prefix ?? `sim-${Date.now().toString(36)}`;
const rates = Object.fromEntries(
  (args.rates ?? '').split(',').filter(Boolean).map((kv) => {
    const [k, v] = kv.split('=');
    return [k, Number(v)];
  })
);
const valueMin = args['value-min'] ? Number(args['value-min']) : undefined;
const valueMax = args['value-max'] ? Number(args['value-max']) : undefined;

const flagsmith = new Flagsmith({
  environmentKey: process.env.FLAGSMITH_SERVER_KEY,
  apiUrl: process.env.FLAGSMITH_API_URL,
  enableLocalEvaluation: true,
  enableEvents: true,
  eventProcessorConfig: { eventsApiUrl: process.env.FLAGSMITH_EVENTS_URL },
});

const tally = {};
for (let i = 0; i < n; i++) {
  const identifier = `${prefix}-${i}`;
  const f = await flagsmith.getExperimentFlag(flag, identifier);
  const variant = String(f.value);
  tally[variant] ??= { exposed: 0, converted: 0 };
  tally[variant].exposed++;

  // Same identifier must get the same variant on a repeat visit.
  const again = await flagsmith.getExperimentFlag(flag, identifier);
  if (String(again.value) !== variant) throw new Error(`Unstable bucketing for ${identifier}`);

  const p = rates[variant] ?? base;
  if (Math.random() < p) {
    const opts = { identifier };
    if (valueMin !== undefined && valueMax !== undefined) {
      opts.value = Math.round(valueMin + Math.random() * (valueMax - valueMin));
    }
    flagsmith.trackEvent(event, opts);
    tally[variant].converted++;
  }
}

await flagsmith.close();
console.log(`prefix=${prefix} flag=${flag} event=${event} n=${n}`);
console.table(
  Object.fromEntries(
    Object.entries(tally).map(([k, v]) => [k, { ...v, rate: (v.converted / v.exposed).toFixed(3) }])
  )
);

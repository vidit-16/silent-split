import { laneHTML } from './lane.js';

const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const PAGE = 60;
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

const OUTCOME = { wired: 'Wired correctly', looks_fine: 'Looked fine, measured nothing', crashed: 'Crashed or returned errors' };
const KIND = {
  'crash:browser_sdk_method': 'Called browser-SDK methods in Node.js',
  'crash:events_without_enableEvents': 'eventProcessorConfig without enableEvents',
  'crash:missing_identifier': 'Missing identifier',
  'crash:other': 'Crashed or returned errors',
  one_identity_ip: 'Every visitor got the IP address',
  one_identity_constant: 'Every visitor got one made-up identity',
  new_identity_per_request: 'A new identity on every request',
  no_exposures: 'No exposures recorded',
  other: 'Other',
  lost_on_shutdown: 'Events lost on shutdown',
  breaks_when_flagsmith_down: 'Breaks when Flagsmith is down',
};
const CHECK = {
  app_runs: 'The app starts and serves the page',
  stable_variant: 'Each visitor keeps the same variation on reload',
  both_variants: 'Both variations reach visitors',
  identity_integrity: 'One identity per visitor',
  conversions_attributed: 'Sign-ups joined to the visitor who made them',
  flush_on_exit: 'Events sent before the app stops',
  heldout_resilient: 'Still renders when Flagsmith is down (held-out check)',
};

const params = new URLSearchParams(location.search);
const state = { round: params.has('round') ? params.get('round') : '', q: params.get('q') ?? '', docs: params.get('docs') ?? '', outcome: params.get('outcome') ?? '', model: params.get('model') ?? '', shown: PAGE };
let runs = [];

const data = await fetch('/data/runs.json').then((r) => r.json());
runs = data.runs;
$('#ex-fresh').textContent = `${runs.length} graded runs, exported ${new Date(data.generated_at).toUTCString().replace(/:\d\d GMT/, ' UTC')}. Each run is one coding-agent attempt, graded by running its app with 20 scripted visitors.`;

// round tabs
const rounds = [...new Map(runs.map((r) => [r.round, r.round_name])).entries()];
$('#ex-rounds').innerHTML = [['', 'All rounds'], ...rounds].map(([k, n]) => `<button role="tab" data-round="${esc(k)}" aria-selected="${state.round === k}">${esc(n)} <span class="muted nums">${k ? runs.filter((r) => r.round === k).length : runs.length}</span></button>`).join('');
$('#ex-rounds').addEventListener('click', (e) => { const b = e.target.closest('[data-round]'); if (!b) return; state.round = b.dataset.round; state.shown = PAGE; sync(); });

// selects
const fill = (sel, values) => { $(sel).insertAdjacentHTML('beforeend', values.map((v) => `<option>${esc(v)}</option>`).join('')); };
fill('#f-docs', [...new Set(runs.map((r) => r.docs))]);
fill('#f-model', [...new Set(runs.map((r) => r.model))]);
const bar = $('#ex-bar');
bar.q.value = state.q; bar.docs.value = state.docs; bar.outcome.value = state.outcome; bar.model.value = state.model;
bar.addEventListener('input', () => { Object.assign(state, { q: bar.q.value, docs: bar.docs.value, outcome: bar.outcome.value, model: bar.model.value, shown: PAGE }); sync(); });
bar.addEventListener('submit', (e) => e.preventDefault());
$('#ex-more').addEventListener('click', () => { state.shown += PAGE; render(); });

function filtered() {
  const q = state.q.trim().toLowerCase();
  return runs.filter((r) => (!state.round || r.round === state.round) && (!state.docs || r.docs === state.docs) && (!state.outcome || r.outcome === state.outcome) && (!state.model || r.model === state.model) && (!q || r.id.toLowerCase().includes(q)));
}
function sync() {
  const p = new URLSearchParams();
  for (const k of ['round', 'q', 'docs', 'outcome', 'model']) if (state[k]) p.set(k, state[k]);
  if (!state.round) p.set('round', '');
  history.replaceState(null, '', `${location.pathname}${p.size ? `?${p}` : ''}${location.hash}`);
  render();
}
function render() {
  $('#ex-rounds').querySelectorAll('[data-round]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.round === state.round)));
  const rows = filtered();
  const wired = rows.filter((r) => r.wired).length;
  $('#ex-count').textContent = `${rows.length} runs · ${wired} wired correctly`;
  $('#ex-rows').innerHTML = rows.slice(0, state.shown).map((r) => `<tr data-id="${esc(r.id)}" tabindex="0" aria-selected="${location.hash === `#${r.id}`}">
    <td><span class="id">${esc(r.id)}</span><span class="sub muted">${esc(r.round_name)} · ${esc(r.model)}</span></td>
    <td>${esc(r.docs)}</td>
    <td><span class="mark ${r.outcome}">${esc(OUTCOME[r.outcome])}</span>${r.kinds.length && !r.wired && r.kinds[0] !== 'crash:other' ? `<span class="sub muted">${esc(KIND[r.kinds[0]] ?? r.kinds[0])}</span>` : ''}</td>
    <td class="r nums">${r.identities}</td>
    <td class="r nums">${r.checks_passed} <span class="muted">/${r.checks_total}</span></td>
    <td class="r nums">${r.input_tokens != null ? `${Math.round(r.input_tokens / 1000)}k` : '—'}</td>
    <td class="r nums">${r.agent_seconds != null ? `${r.agent_seconds}s` : '—'}</td>
  </tr>`).join('');
  $('#ex-more').hidden = rows.length <= state.shown;
}

$('#ex-rows').addEventListener('click', (e) => { const tr = e.target.closest('tr[data-id]'); if (tr) location.hash = tr.dataset.id; });
$('#ex-rows').addEventListener('keydown', (e) => { if (e.key === 'Enter') { const tr = e.target.closest('tr[data-id]'); if (tr) location.hash = tr.dataset.id; } });
addEventListener('hashchange', () => { detail(); render(); });

function diffHTML(diff) {
  return diff.split('\n').filter((l) => !l.startsWith('diff --git') && !l.startsWith('index ')).map((l) => {
    const cls = l.startsWith('+++') || l.startsWith('---') ? 'file' : l.startsWith('+') ? 'add' : l.startsWith('-') ? 'del' : l.startsWith('@@') ? 'hunk' : '';
    return `<span class="${cls}">${esc(l)}</span>`;
  }).join('\n');
}

async function detail() {
  const id = decodeURIComponent(location.hash.slice(1));
  const box = $('#ex-detail');
  if (!id) return;
  const r = await fetch(`/data/runs/${encodeURIComponent(id)}.json`).then((x) => (x.ok ? x.json() : null)).catch(() => null);
  if (!r) { box.innerHTML = `<p class="muted">No run called ${esc(id)}.</p>`; return; }
  const lane = r.trace?.visitors ? {
    run: r.id,
    visitors: r.trace.visitors.map((v) => { const ex = v.requests.flatMap((q) => q.exposures); return { id: v.identities[0] ?? null, variant: ex[0]?.variant ?? null, exposed: ex.length > 0, converted: v.converted, attributed: v.conversion_attributed }; }),
  } : null;
  box.innerHTML = `
    <h2>${esc(r.id)}</h2>
    <p class="muted small">${esc(r.round_name)} · ${esc(r.docs)} · ${esc(r.model)}${r.started ? ` · round started ${esc(new Date(r.started).toUTCString().replace(/:\d\d GMT/, ' UTC'))}` : ''}</p>
    <p class="verdict-line"><span class="mark ${r.outcome}">${esc(OUTCOME[r.outcome])}</span> ${r.kinds.map((k) => `<span class="kind">${esc(KIND[k] ?? k)}</span>`).join('')}</p>
    <dl class="facts">
      <div><dt>Checks passed</dt><dd class="nums">${r.checks_passed} of ${r.checks_total}</dd></div>
      <div><dt>Identities Flagsmith saw</dt><dd class="nums">${r.identities}</dd></div>
      <div><dt>Input tokens</dt><dd class="nums">${r.input_tokens?.toLocaleString('en-GB') ?? '—'}</dd></div>
      <div><dt>Agent time</dt><dd class="nums">${r.agent_seconds ?? '—'} s</dd></div>
    </dl>
    <h3>The grader's checks</h3>
    <ul class="checks">${Object.entries(r.checks).map(([k, v]) => `<li class="${v ? 'pass' : 'fail'}"><span>${v ? 'Pass' : 'Fail'}</span>${esc(CHECK[k] ?? k)}</li>`).join('')}</ul>
    <h3>What the 20 visitors showed</h3>
    ${lane ? `<div class="lane" data-ui>${laneHTML(lane, { rows: true })}</div><p class="muted small">From the saved app, run again on ${esc(new Date(r.trace.traced_at).toUTCString().slice(5, 16))} for its trace.${r.trace.same_as_original ? ' Same grade as the original.' : ` That run graded it ${r.trace.checks_passed} of ${r.checks_total}; the original grade above is the record.`}</p>` : `<p class="muted">No per-visitor trace for this run. From the original grade: ${plural(r.events?.exposure_identities ?? 0, 'identity', 'identities')} with an exposure, ${r.events?.attributed_conversion_identities ?? 0} with an attributed sign-up${r.events?.sample_identifiers?.length ? `, for example <code>${esc(r.events.sample_identifiers[0])}</code>` : ''}.</p>`}
    <h3>The agent's report</h3>
    <div class="report">${r.report ? esc(r.report).replace(/`([^`]+)`/g, '<code>$1</code>') : '<span class="muted">None saved.</span>'}</div>
    ${r.app_log && r.outcome === 'crashed' ? `<h3>App log</h3><pre class="log">${esc(r.app_log)}</pre>` : ''}
    <h3>The code it wrote</h3>
    <pre class="diff">${diffHTML(r.diff) || '<span class="muted">No change.</span>'}</pre>`;
  box.scrollTop = 0;
  if (matchMedia('(max-width: 1000px)').matches) box.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

render();
// On a wide screen, open the first run so the detail pane is never empty.
if (!location.hash && matchMedia('(min-width: 1001px)').matches) { const tr = $('#ex-rows tr[data-id]'); if (tr) { history.replaceState(null, '', `${location.search}#${tr.dataset.id}`); render(); } }
detail();

// The visitor lane: twenty scripted visitors and what Flagsmith recorded for each, replayed from a
// run's trace. Used by the hero, the game and the run pages.
// lane data: { run, docs, visitors: [{ id, variant, exposed, converted, attributed }] }

const FIG = '<svg viewBox="0 0 22 40" aria-hidden="true"><circle class="fig" cx="11" cy="7" r="6"/><path class="fig" d="M1 40V24c0-6 4.5-10 10-10s10 4 10 10v16z"/><rect class="signed" x="5" y="34" width="12" height="4"/></svg>';

const short = (id) => (id && id.length > 18 ? `${id.slice(0, 8)}…${id.slice(-4)}` : id ?? '');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export function summary(lane) {
  const ids = new Set(lane.visitors.map((v) => v.id).filter(Boolean));
  const exposures = lane.visitors.filter((v) => v.exposed).length;
  const converted = lane.visitors.filter((v) => v.converted).length;
  const attributed = lane.visitors.filter((v) => v.attributed).length;
  const ok = ids.size === lane.visitors.length && exposures === lane.visitors.length && attributed === converted;
  return { identities: ids.size, exposures, converted, attributed, ok };
}

function verdictText(lane, s) {
  if (s.ok) return `<strong>Wired.</strong> ${s.identities} visitors, ${s.identities} identities. Every sign-up joined to the visitor who made it.`;
  if (s.identities === 1) return `<strong>One identity for everyone.</strong> All ${lane.visitors.length} visitors became <code>${esc(short([...new Set(lane.visitors.map((v) => v.id))][0]))}</code>. To Flagsmith that is one person, so the test can never split.`;
  if (s.identities === 0 || s.exposures === 0) return '<strong>No exposures.</strong> The app never told Flagsmith that anyone saw the button. No exposures, no experiment.';
  if (s.identities > lane.visitors.length) return `<strong>A new identity on every request.</strong> ${s.identities} identities for ${lane.visitors.length} visitors, so sign-ups never meet the visit that led to them.`;
  return `<strong>Not wired.</strong> ${s.identities} identities, ${s.exposures} visitors with an exposure, ${s.attributed} of ${s.converted} sign-ups joined to their visitor.`;
}

export function laneHTML(lane, { rows = true, waiting = false } = {}) {
  const s = summary(lane);
  const n = lane.visitors.length;
  // identity bars: consecutive visitors who share one identity share one bar
  const bars = [];
  lane.visitors.forEach((v, i) => {
    const last = bars.at(-1);
    if (last && last.id === v.id && v.id) last.to = i; else bars.push({ id: v.id, from: i, to: i });
  });
  const crowd = lane.visitors.map((v, i) => `<div class="who${v.variant === 'trial' ? ' trial' : ''}${waiting ? ' waiting' : v.converted ? ' converted' : ''}" data-i="${i}" title="Visitor ${i + 1}">${FIG}</div>`).join('');
  const idBars = bars.filter((b) => b.id).map((b) => {
    const left = (b.from / n) * 100, width = ((b.to - b.from + 1) / n) * 100;
    const one = b.to - b.from + 1 > 1 ? ' one' : '';
    return `<span class="id${one}${waiting ? ' waiting' : ''}" data-i="${b.from}" style="left:${left}%;width:calc(${width}% - 4px)">${b.to > b.from ? `<code>${esc(b.id)}</code>` : ''}</span>`;
  }).join('');
  const table = rows ? `<table class="rows"><thead><tr><th scope="col">Visitor</th><th scope="col">Identity Flagsmith saw</th><th scope="col">Exposure</th><th scope="col">Sign-up</th></tr></thead><tbody>${
    lane.visitors.map((v, i) => `<tr class="${waiting ? 'waiting' : ''}" data-i="${i}"><td>${i + 1}</td><td>${v.id ? `<code>${esc(short(v.id))}</code>` : '<span class="bad">none</span>'}</td><td>${v.exposed ? esc(v.variant ?? 'yes') : '—'}</td><td>${v.converted ? (v.attributed ? `joined to <code>${esc(short(v.id))}</code>` : '<span class="bad">lost</span>') : '—'}</td></tr>`).join('')
  }</tbody></table>` : '';
  return `<div class="lane-body">
    <div class="crowd" aria-hidden="true">${crowd}</div>
    <div class="ids" aria-hidden="true">${idBars}</div>
    <dl class="tally">
      <div><dt>Identities</dt><dd class="nums${s.identities !== n ? ' bad' : ''}" data-count="${s.identities}">${waiting ? 0 : s.identities}</dd></div>
      <div><dt>Visitors exposed</dt><dd class="nums${s.exposures !== n ? ' bad' : ''}" data-count="${s.exposures}">${waiting ? 0 : s.exposures}</dd></div>
      <div><dt>Sign-ups joined</dt><dd class="nums${s.attributed !== s.converted || s.identities !== n ? ' bad' : ''}" data-count="${s.attributed}">${waiting ? 0 : `${s.attributed} of ${s.converted}`}</dd></div>
    </dl>
    <p class="verdict ${s.ok ? 'good' : 'bad'}">${verdictText(lane, s)}</p>
    ${table}
  </div>`;
}

// Replays a lane that was rendered with { waiting: true }: visitors arrive one by one.
export function replay(root, lane, { step = 110 } = {}) {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const n = lane.visitors.length;
  const dd = root.querySelectorAll('.tally dd');
  const seen = { ids: new Set(), exp: 0, conv: 0, att: 0 };
  let timer;
  const show = (i) => {
    const v = lane.visitors[i];
    root.querySelector(`.who[data-i="${i}"]`)?.classList.remove('waiting');
    root.querySelector(`tr[data-i="${i}"]`)?.classList.remove('waiting');
    root.querySelectorAll('.id.waiting').forEach((b) => { if (Number(b.dataset.i) <= i) b.classList.remove('waiting'); });
    if (v.id) seen.ids.add(v.id);
    if (v.exposed) seen.exp++;
    if (v.converted) { seen.conv++; root.querySelector(`.who[data-i="${i}"]`)?.classList.add('converted'); }
    if (v.attributed) seen.att++;
    dd[0].textContent = seen.ids.size; dd[1].textContent = seen.exp; dd[2].textContent = `${seen.att} of ${seen.conv}`;
  };
  if (reduce) { for (let i = 0; i < n; i++) show(i); return () => {}; }
  let i = 0;
  timer = setInterval(() => { show(i++); if (i >= n) clearInterval(timer); }, step);
  return () => clearInterval(timer);
}

import { laneHTML, replay, summary } from './lane.js';

const data = JSON.parse(document.getElementById('data').textContent);
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// ---------- reveal once on entry ----------
{
  const els = $$('[data-reveal]');
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -4% 0px', threshold: 0 });
  els.forEach((el) => io.observe(el));
  addEventListener('load', () => setTimeout(() => els.forEach((el) => { const r = el.getBoundingClientRect(); if (r.top < innerHeight && r.bottom > 0) el.classList.add('is-in'); }), 2500));
}

// ---------- hero: the two lanes ----------
{
  const body = $('#hero-lane-body');
  let stop = () => {};
  const show = (which, animate) => {
    stop();
    const lane = data.lanes[which];
    body.innerHTML = laneHTML(lane, { waiting: animate });
    $('#hero-run').textContent = `run ${data.heroRuns[which].replace('main-', '')}`;
    $$('.lane-tabs [data-lane]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.lane === which)));
    if (animate) stop = replay(body, lane);
  };
  // Until the reader picks a tab, the lane alternates on its own: today's page, then the checklist, each
  // replayed and then held long enough to read. Pauses while hovered or focused, or off screen.
  let current = 'broken', auto = !reduce, held = false, visible = true, timer;
  const HOLD = 20 * 110 + 4500;
  const schedule = () => {
    clearTimeout(timer);
    if (!auto) return;
    timer = setTimeout(() => {
      if (held || !visible) return schedule();
      current = current === 'broken' ? 'fixed' : 'broken';
      show(current, true); schedule();
    }, HOLD);
  };
  const pick = (which) => { auto = false; clearTimeout(timer); current = which; show(which, true); };
  $$('.lane-tabs [data-lane]').forEach((b) => b.addEventListener('click', () => pick(b.dataset.lane)));
  $('.lane-tabs').addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    const next = $('.lane-tabs [aria-selected="false"]');
    next.focus(); pick(next.dataset.lane);
  });
  const laneBox = $('#hero-lane');
  laneBox.addEventListener('pointerenter', () => { held = true; });
  laneBox.addEventListener('pointerleave', () => { held = false; });
  laneBox.addEventListener('focusin', () => { held = true; });
  laneBox.addEventListener('focusout', () => { held = false; });
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(laneBox);
  show('broken', !reduce);
  schedule();
}

// ---------- the idea: pinned fragment changes with the statement in view ----------
{
  const steps = $$('.pinned .step');
  const states = $$('.pinned .state');
  $('#idea-lane').innerHTML = laneHTML(data.lanes.fixed, { rows: false });
  const set = (i) => {
    steps.forEach((s, j) => s.classList.toggle('active', j === i));
    states.forEach((s, j) => s.classList.toggle('on', j === i));
  };
  // A step is active once its heading has reached the middle of the screen.
  let current = -1;
  const pick = () => {
    let i = 0;
    steps.forEach((s, j) => { if (s.firstElementChild.getBoundingClientRect().top < innerHeight * 0.55) i = j; });
    if (i !== current) { current = i; set(i); }
  };
  addEventListener('scroll', pick, { passive: true });
  addEventListener('resize', pick);
  pick();
}

// ---------- would you ship it? ----------
{
  const rounds = data.game;
  let i = 0, right = 0, answered = false;
  const report = $('#game-report'), app = $('#game-app'), reveal = $('#game-reveal'), meta = $('#game-meta'), docs = $('#game-docs');
  const fmt = (t) => esc(t).replace(/`([^`]+)`/g, '<code>$1</code>');
  const load = () => {
    const r = rounds[i];
    answered = false;
    meta.textContent = `Round ${i + 1} of ${rounds.length} · the agent's own report`;
    report.innerHTML = fmt(r.report);
    docs.textContent = 'The app it built, running';
    app.innerHTML = r.shot
      ? `<img class="appshot" src="/${r.shot}" alt="The app this agent built, as a visitor sees it" width="1120" height="340">`
      : `<p>It starts, serves the page and takes sign-ups: ${r.signed_up} of 20 visitors signed up without an error.</p>`;
    $('#game-code').href = `/runs/#${r.id}`;
    reveal.hidden = true; reveal.innerHTML = '';
    $$('#game-choices [data-call]').forEach((b) => { b.disabled = false; b.textContent = b.dataset.call === 'ship' ? 'Ship it' : 'Send it back'; });
  };
  const answer = (call) => {
    if (answered) return;
    answered = true;
    const r = rounds[i];
    const correct = (call === 'ship') === r.wired;
    if (correct) right++;
    const s = summary(r.lane);
    reveal.innerHTML = `<div class="lane" data-ui>${laneHTML(r.lane, { rows: false, waiting: !reduce })}</div>
      <p class="says"><strong>${correct ? 'Right.' : 'Not this time.'}</strong> ${r.wired ? 'This one works. Ship it.' : 'This one measures nothing.'} Docs it read: ${esc(r.docs)}.</p>`;
    reveal.hidden = false;
    if (!reduce) replay(reveal, r.lane, { step: 60 });
    const btns = $$('#game-choices [data-call]');
    btns.forEach((b) => (b.disabled = true));
    const next = document.createElement('button');
    next.className = 'button dark';
    next.textContent = i + 1 < rounds.length ? 'Next round' : 'See how you did';
    next.addEventListener('click', () => {
      next.remove();
      if (i + 1 < rounds.length) { i++; load(); report.focus?.(); }
      else finish();
    });
    reveal.append(next);
    next.focus();
    void s;
  };
  const finish = () => {
    reveal.innerHTML = `<p class="says"><strong>You called ${right} of ${rounds.length}.</strong> Every agent here said "Done." Only the visitors could tell.</p>`;
    const again = document.createElement('button');
    again.className = 'button dark'; again.textContent = 'Play again';
    again.addEventListener('click', () => { i = 0; right = 0; load(); });
    reveal.append(again);
  };
  $$('#game-choices [data-call]').forEach((b) => b.addEventListener('click', () => answer(b.dataset.call)));
  load();
}

// ---------- side effect: bars rise when seen ----------
{
  const chart = $('.chart');
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { chart.classList.remove('waiting'); io.disconnect(); } }), { threshold: 0 });
  io.observe(chart);
}

// ---------- the loop: round tabs ----------
{
  const tabs = $$('.agenda [data-day][role="tab"]');
  const days = $$('.agenda .day');
  const set = (i) => {
    tabs.forEach((t, j) => t.setAttribute('aria-selected', String(j === i)));
    days.forEach((d, j) => d.classList.toggle('on', j === i));
  };
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => set(i));
    t.addEventListener('keydown', (e) => {
      const d = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 0;
      if (!d) return;
      e.preventDefault();
      const j = (i + d + tabs.length) % tabs.length; tabs[j].focus(); set(j);
    });
  });
}

// ---------- fair questions ----------
{
  const qs = $$('.qa [data-q][role="tab"]');
  const set = (i) => {
    qs.forEach((q, j) => q.setAttribute('aria-selected', String(j === i)));
    $$('.qa .answer').forEach((a, j) => a.classList.toggle('on', j === i));
    $$('.qa .inline-answer').forEach((a, j) => a.classList.toggle('on', j === i));
  };
  qs.forEach((q, i) => {
    q.addEventListener('click', () => set(i));
    q.addEventListener('focus', () => set(i));
    if (matchMedia('(hover: hover)').matches) q.addEventListener('mouseenter', () => set(i));
  });
}

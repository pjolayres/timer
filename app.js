// Minimal interval timer: a list of timers that run one after another and loop.
// When a timer reaches 0 it rings until stopped; stopping moves on to the next timer.
(() => {
  'use strict';

  const DEFAULT_TIMERS = [45, 120]; // seconds
  const STORAGE_KEY = 'interval-timer-v1';
  const RING_INTERVAL_MS = 1300;
  const MAX_RINGS = 60; // stop chiming after ~80 s; the screen stays in the alarm state

  const $ = id => document.getElementById(id);
  const ICON = {
    play: '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>',
    pause: '<svg viewBox="0 0 24 24"><path d="M6 5h4v14H6zm8 0h4v14h-4z"/></svg>',
    stop: '<svg viewBox="0 0 24 24"><path d="M6 6h12v12H6z"/></svg>',
    x: '<svg viewBox="0 0 24 24"><path d="M19 6.4 17.6 5 12 10.6 6.4 5 5 6.4 10.6 12 5 17.6 6.4 19 12 13.4 17.6 19 19 17.6 13.4 12z"/></svg>'
  };

  /* ---------- saved settings ---------- */
  let T = DEFAULT_TIMERS.slice(); // timer lengths in seconds
  let auto = true;                // start the next timer automatically after stopping the alarm
  let idx = 0;                    // current timer
  try {
    const d = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (d && Array.isArray(d.T) && d.T.length) {
      T = d.T.map(n => Math.max(1, n | 0));
      auto = d.auto !== false;
      idx = Math.min(d.idx | 0, T.length - 1);
    }
  } catch (e) { /* storage unavailable: use defaults */ }
  const save = () => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ T, auto, idx })); } catch (e) { /* ignore */ }
  };

  // mode: idle | running | paused | ringing
  // While running, `end` is the wall-clock finish time, so throttled timers never drift.
  const S = { mode: 'idle', end: 0, rem: T[idx] * 1000 };
  const fmt = s => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');

  /* ---------- sound ---------- */
  let ac = null, ringTimer = 0, rings = 0;

  // Browsers only allow audio after a user gesture, so this runs on every tap.
  function unlock() {
    try {
      if (!ac) {
        // iOS 17+: play through the silent switch, like a real timer app.
        try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* ignore */ }
        const A = window.AudioContext || window.webkitAudioContext;
        if (A) ac = new A();
      }
      if (ac && ac.state !== 'running') ac.resume();
    } catch (e) { /* no audio */ }
  }

  function tone(t, freq, dur) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = 'sine';
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.6, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(ac.destination);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  function chime() {
    try {
      if (ac) {
        const t = ac.currentTime + 0.02;
        [0, 0.17, 0.34].forEach(x => tone(t + x, 1175, 0.13));
      }
    } catch (e) { /* ignore */ }
    try { if (navigator.vibrate) navigator.vibrate([250, 120, 250]); } catch (e) { /* ignore */ }
  }

  function silence() {
    if (ringTimer) { clearInterval(ringTimer); ringTimer = 0; }
    try { if (navigator.vibrate) navigator.vibrate(0); } catch (e) { /* ignore */ }
  }

  /* ---------- keep the screen awake while a timer is going ---------- */
  let wakeLock = null;
  async function wake(on) {
    try {
      if (on && !wakeLock && 'wakeLock' in navigator && !document.hidden) {
        wakeLock = await navigator.wakeLock.request('screen');
        wakeLock.addEventListener('release', () => { wakeLock = null; });
      } else if (!on && wakeLock) {
        const w = wakeLock;
        wakeLock = null;
        await w.release();
      }
    } catch (e) { wakeLock = null; }
  }

  /* ---------- state changes ---------- */
  function run() {
    S.end = Date.now() + S.rem;
    S.mode = 'running';
    wake(true);
  }

  function primary() {
    unlock();
    if (S.mode === 'ringing') return advance(auto);
    if (S.mode === 'running') {
      S.rem = Math.max(0, S.end - Date.now());
      S.mode = 'paused';
      wake(false);
    } else {
      run();
    }
    render();
  }

  function advance(start) {
    silence();
    idx = (idx + 1) % T.length;
    S.rem = T[idx] * 1000;
    if (start) run();
    else { S.mode = 'idle'; wake(false); }
    save();
    render();
  }

  function select(i) {
    silence();
    idx = i;
    S.rem = T[i] * 1000;
    S.mode = 'idle';
    wake(false);
    save();
    render();
  }

  function ring() {
    S.mode = 'ringing';
    S.rem = 0;
    rings = 0;
    chime();
    ringTimer = setInterval(() => {
      if (++rings >= MAX_RINGS) { clearInterval(ringTimer); ringTimer = 0; return; }
      chime();
    }, RING_INTERVAL_MS);
  }

  function tick() {
    if (S.mode === 'running' && S.end - Date.now() <= 0) ring();
    render();
  }

  /* ---------- drawing ---------- */
  let lastSeq = '';
  function render() {
    const ms = S.mode === 'running' ? Math.max(0, S.end - Date.now()) : S.rem;
    const secs = Math.ceil(ms / 1000);
    const total = T[idx] * 1000;
    const txt = fmt(secs);

    if ($('t').textContent !== txt) $('t').textContent = txt;
    $('fill').style.width = (S.mode === 'ringing' ? 100 : Math.min(100, (1 - ms / total) * 100)) + '%';
    document.body.className = S.mode === 'running' ? 'run' : S.mode === 'ringing' ? 'ring' : '';

    const next = fmt(T[(idx + 1) % T.length]);
    const st = {
      idle: 'Tap to start',
      paused: 'Paused',
      running: T.length > 1 ? 'Next ' + next : '',
      ringing: 'Tap to stop'
    }[S.mode];
    if ($('st').textContent !== st) $('st').textContent = st;

    const ic = S.mode === 'running' ? 'pause' : S.mode === 'ringing' ? 'stop' : 'play';
    if ($('go').dataset.ic !== ic) {
      $('go').dataset.ic = ic;
      $('go').innerHTML = ICON[ic];
      $('go').setAttribute('aria-label', { play: 'Start', pause: 'Pause', stop: 'Stop' }[ic]);
    }

    const seq = T.map((s, i) =>
      `<button class="chip${i === idx ? ' on' : ''}" data-i="${i}" aria-label="Timer ${i + 1}, ${fmt(s)}">${fmt(s)}</button>`
    ).join('<span class="arr" aria-hidden="true">&rarr;</span>');
    if (seq !== lastSeq) { $('seq').innerHTML = seq; lastSeq = seq; }

    document.title = S.mode === 'idle' ? 'Timer' : txt + ' · Timer';
  }

  /* ---------- edit sheet ---------- */
  let draft = [];

  function rowHTML(s, i) {
    const m = Math.floor(s / 60), sec = String(s % 60).padStart(2, '0');
    return `<div class="row"><span class="n">${i + 1}</span>
      <input data-i="${i}" data-k="m" inputmode="numeric" maxlength="2" value="${m}" aria-label="Timer ${i + 1} minutes"><span class="u">min</span>
      <input data-i="${i}" data-k="s" inputmode="numeric" maxlength="2" value="${sec}" aria-label="Timer ${i + 1} seconds"><span class="u">sec</span>
      ${draft.length > 1 ? `<button class="ic" data-del="${i}" aria-label="Remove timer ${i + 1}">${ICON.x}</button>` : ''}</div>`;
  }

  const drawList = () => { $('list').innerHTML = draft.map(rowHTML).join(''); };

  function openEdit() {
    if (S.mode === 'ringing') { silence(); S.mode = 'idle'; S.rem = T[idx] * 1000; render(); }
    draft = T.slice();
    $('auto').checked = auto;
    drawList();
    $('sheet').hidden = false;
  }

  function closeEdit() {
    const clean = draft.filter(s => s > 0);
    const changed = clean.join() !== T.join();
    T = clean.length ? clean : [60];
    auto = $('auto').checked;
    $('sheet').hidden = true;
    if (changed) {
      idx = Math.min(idx, T.length - 1);
      silence();
      S.mode = 'idle';
      S.rem = T[idx] * 1000;
      wake(false);
    }
    save();
    render();
  }

  $('list').addEventListener('input', e => {
    const el = e.target;
    if (!el.dataset.k) return;
    el.value = el.value.replace(/\D/g, '').slice(0, 2);
    const [mi, si] = el.closest('.row').querySelectorAll('input');
    const m = Math.min(99, parseInt(mi.value || '0', 10));
    const s = Math.min(59, parseInt(si.value || '0', 10));
    draft[+el.dataset.i] = m * 60 + s;
  });
  $('list').addEventListener('focusout', e => {
    const el = e.target;
    if (el.dataset.k === 's') el.value = String(Math.min(59, parseInt(el.value || '0', 10))).padStart(2, '0');
    if (el.dataset.k === 'm') el.value = String(parseInt(el.value || '0', 10));
  });
  $('list').addEventListener('focusin', e => { if (e.target.select) e.target.select(); });
  $('list').addEventListener('click', e => {
    const b = e.target.closest('[data-del]');
    if (!b) return;
    draft.splice(+b.dataset.del, 1);
    drawList();
  });
  $('add').addEventListener('click', () => { draft.push(draft[draft.length - 1] || 60); drawList(); });
  $('done').addEventListener('click', closeEdit);
  $('sheet').addEventListener('click', e => { if (e.target === $('sheet')) closeEdit(); });

  /* ---------- wiring ---------- */
  $('face').addEventListener('click', primary);
  $('go').addEventListener('click', primary);
  $('reset').addEventListener('click', () => select(idx));
  $('skip').addEventListener('click', () => {
    unlock();
    advance(S.mode === 'running' || (S.mode === 'ringing' && auto));
  });
  $('edit').addEventListener('click', openEdit);
  $('seq').addEventListener('click', e => {
    const c = e.target.closest('.chip');
    if (c) select(+c.dataset.i);
  });

  document.addEventListener('pointerdown', unlock, { passive: true });
  document.addEventListener('keydown', e => {
    if (!$('sheet').hidden) { if (e.key === 'Escape') closeEdit(); return; }
    if ((e.key === ' ' || e.key === 'Enter') && e.target === document.body) { e.preventDefault(); primary(); }
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    tick();
    if (S.mode === 'running' || S.mode === 'ringing') wake(true);
  });

  setInterval(tick, 200);
  render();

  /* ---------- offline support ---------- */
  if ('serviceWorker' in navigator && window.isSecureContext) {
    navigator.serviceWorker.register('sw.js').catch(() => { /* offline mode unavailable */ });
  }
})();

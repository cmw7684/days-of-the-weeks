// Days of the Weeks: home screen, routing, daily trivia, duel scores, family round, settings.
import { CATS, cat, store, today, addDays, heatOf, prettyDate, enc, dec, appUrl, esc, $, toast, confetti, shareText, fmtTime } from './util.js';
import { loadDay, unlockFamily } from './content.js';
import { cardHtml, marksHtml, bindCard, progressHtml } from './cards.js';
import { renderSudoku } from './sudoku.js';
import { renderCryptic, crypticScore } from './cryptic.js';
import { renderGameList, renderGame, importGame } from './game.js';
import { renderPodcast, loadEpisodes, askHtml, bindAsk, flushQuestions } from './podcast.js';
import { relayOn, postScores, fetchScores, enableNotifications } from './relay.js';
import { renderElement, elementScore } from './element.js';
import { renderFour, fourScore } from './four.js';
import { renderYears, yearsScore } from './years.js';
import { renderWorld, worldScore } from './world.js';
import { renderReckoner, reckonerScore } from './reckoner.js';
import { renderTales, talesScore } from './tales.js';

const view = $('#view');
let cleanup = null;
let gameId = null;
const FAMILY_FROM = '2026-12-25';

// ---------- routing ----------
function go(name) {
  if (location.hash.slice(1) === name) route(); else location.hash = name;
}
async function route() {
  if (cleanup) { try { cleanup(); } catch { /* ignore */ } cleanup = null; }
  window.scrollTo(0, 0);
  const s = store.get();
  if (!s.player) return onboarding();
  const name = location.hash.slice(1);
  const date = today();
  if (name === 'trivia') return trivia(date);
  if (name === 'sudoku') { cleanup = renderSudoku(view, date, () => go('')); return; }
  if (name === 'cryptic') { const d = await loadDay(date); cleanup = renderCryptic(view, date, d.cryptic, () => go('')); return; }
  if (name === 'game') {
    if (gameId) return renderGame(view, gameId, { onExit: () => { gameId = null; route(); } });
    return renderGameList(view, { openGame: id => { gameId = id; route(); }, onExit: () => go('') });
  }
  if (name === 'reckoner') { cleanup = await renderReckoner(view, date, () => go('')); return; }
  if (name === 'tales') { await renderTales(view, date, () => go('')); return; }
  if (name === 'element') { cleanup = renderElement(view, date, () => go('')); return; }
  if (name === 'world') { cleanup = await renderWorld(view, date, () => go('')); return; }
  if (name === 'four' || name === 'years') {
    const d = await loadDay(date);
    if (!d[name]) { view.innerHTML = '<button class="back" id="back">‹ Today</button><div class="card">Today\'s puzzle is on its way. Check back soon.</div>'; $('#back').onclick = () => go(''); return; }
    cleanup = name === 'four' ? renderFour(view, date, d.four, () => go('')) : renderYears(view, date, d.years, () => go(''));
    return;
  }
  if (name === 'family') return family();
  if (name === 'podcast') { cleanup = await renderPodcast(view, () => go('')); return; }
  if (name === 'settings') return settings();
  return home(date);
}

// Links that arrive from WhatsApp: #g=... (a game turn) or #r=... (someone's scores).
// The Home Screen app keeps its own storage, separate from Safari, so a link opened
// in Safari offers to copy itself for pasting into the app.
const standalone = !!(navigator.standalone || matchMedia('(display-mode: standalone)').matches);
const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

function importLink(text) {
  const t = String(text || '');
  if (/[#?&]g=/.test(t)) {
    const res = importGame(t);
    if (res.error) { toast(res.error); return false; }
    gameId = res.game.id;
    if (res.stale) toast('You already have a newer version of this game');
    go('game'); return true;
  }
  const m = t.match(/[#?&]r=([A-Za-z0-9_-]+)/);
  if (m) {
    try {
      const r = dec(m[1]);
      if (r.n && r.d && r.n !== store.get().player) {
        const s = store.get();
        (s.opp[r.n] ??= {})[r.d] = r; store.save();
        toast(`Got ${r.n}'s scores for ${prettyDate(r.d)}`);
      } else toast('Those are your own scores');
    } catch { toast('That scores link looks damaged'); return false; }
    go(''); return true;
  }
  toast('That doesn\'t look like a Days of the Weeks link'); return false;
}

export async function pasteFromWhatsApp(box) {
  try {
    const t = await navigator.clipboard.readText();
    if (t && /[#?&][gr]=/.test(t)) { importLink(t); return; }
  } catch { /* fall back to a paste box */ }
  box.innerHTML = `<div class="card" style="margin-top:12px"><div class="field"><label for="pasteLink">Paste the link from WhatsApp</label><textarea id="pasteLink" rows="3"></textarea></div><button class="btn wide" id="pasteGo">Open it</button></div>`;
  box.querySelector('#pasteGo').onclick = () => importLink(box.querySelector('#pasteLink').value);
  box.querySelector('#pasteLink').focus();
}

function handleIncoming() {
  const h = location.hash;
  if (!/^#[gr]=/.test(h)) return false;
  const link = location.href;
  history.replaceState(null, '', appUrl());
  if (isIOS && !standalone && !store.get().useSafari) {
    const what = h.startsWith('#g=') ? 'your turn in Across the Pond' : 'some scores to compare';
    view.innerHTML = `
      <section class="hero"><div class="greet">You've got ${what}</div><div class="sub">Let's open it in the app.</div>${SCENE}</section>
      <ol class="steps"><li>Tap <b>Copy</b> below.</li><li>Open <b>Days of the Weeks</b> from your Home Screen.</li><li>Tap <b>Paste from WhatsApp</b>.</li></ol>
      <button class="btn sun wide" id="copyLink">Copy</button>
      <button class="link" id="useSafari" style="display:block;margin:16px auto 0">I haven't installed the app, use Safari</button>`;
    $('#copyLink').onclick = async () => {
      try { await navigator.clipboard.writeText(link); toast('Copied. Now open the app.'); $('#copyLink').textContent = 'Copied'; }
      catch { toast('Couldn\'t copy. Long-press the link in WhatsApp and choose Copy.'); }
    };
    $('#useSafari').onclick = () => { store.get().useSafari = true; store.save(); importLink(link); };
    return 'hold';
  }
  importLink(link);
  return 'done';
}

// ---------- scores ----------
function summary(date) {
  const d = store.get().results[date] || {};
  const marks = d.trivia?.marks || [];
  const cr = crypticScore(d.cryptic, 5);
  return {
    t: marks.map(m => (m ? 1 : 0)).join(''),
    tDone: !!d.trivia?.done,
    s: d.sudoku?.done ? d.sudoku.secs : null,
    c: cr.solved,
    cDone: (d.cryptic?.status || []).filter(Boolean).length >= 5,
    x: { e: elementScore(d.element), f: fourScore(d.four), y: yearsScore(d.years), w: worldScore(d.world), r: reckonerScore(d.reckoner), l: talesScore(d.tales) },
  };
}
// One line per extra game for head to head: [label, my text, their text]
const fmtGuess = v => (v == null ? '–' : v === 'X' ? 'missed' : `${v}/6`);
const fmtFour = v => (v == null ? '–' : v.solved === 4 ? `${v.mistakes} slip${v.mistakes === 1 ? '' : 's'}` : `${v.solved}/4`);
const fmtReckoner = v => (v == null ? '–' : v === 0 ? 'no help' : `${v} help${v === 1 ? '' : 's'}`);
const extraLines = x => [
  ['Reckoner', fmtReckoner(x?.r)], ['Tall Tales', x?.l == null ? '–' : `${x.l}/12`], ['Element', fmtGuess(x?.e)], ['Four by Four', fmtFour(x?.f)], ['World', fmtGuess(x?.w)], ['Years', x?.y == null ? '–' : `${x.y}/5`],
];
const triviaScore = t => [...(t || '')].filter(x => x === '1').length;

function streak() {
  let n = 0, d = today();
  if (!summary(d).tDone) d = addDays(d, -1);
  while (summary(d).tDone) { n++; d = addDays(d, -1); }
  return n;
}

async function shareScores(date) {
  const me = store.get().player;
  const sm = summary(date);
  const lines = [
    `Days of the Weeks, ${prettyDate(date)} (${heatOf(date).name})`,
    `Trivia ${triviaScore(sm.t)}/6 ${[...sm.t].map(x => (x === '1' ? '🟩' : '🟥')).join('')}`,
    `Sudoku ${sm.s != null ? fmtTime(sm.s) : 'not yet'}`,
    `Cryptic ${sm.c}/5`,
  ];
  const payload = { n: me, d: date, t: sm.t, s: sm.s, c: sm.c };
  await shareText(lines.join('\n'), `${appUrl()}#r=${enc(payload)}`);
}

// ---------- home ----------
const ICONS = {
  trivia: '<svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true"><rect x="3" y="5" width="13" height="16" rx="2.5" fill="none" stroke="#fff" stroke-width="2"/><path d="M8 3h10.5A2.5 2.5 0 0 1 21 5.5V17" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"/><path d="M7.5 11a2 2 0 1 1 3 1.7c-.6.4-1 .8-1 1.5M9.5 17h0" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"/></svg>',
  sudoku: '<svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="3" fill="none" stroke="#fff" stroke-width="2"/><path d="M9 3v18M15 3v18M3 9h18M3 15h18" stroke="#fff" stroke-width="1.5"/></svg>',
  cryptic: '<svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true"><path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4z" fill="none" stroke="#fff" stroke-width="2"/><path d="M14 14h6v6h-6z" fill="#fff"/></svg>',
  game: '<svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true"><circle cx="12" cy="12" r="4.5" fill="#fff"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1" stroke="#fff" stroke-width="2" stroke-linecap="round"/></svg>',
  element: '<svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="3" fill="none" stroke="#fff" stroke-width="2"/><text x="12" y="16" text-anchor="middle" font-size="9" font-weight="900" fill="#fff" font-family="sans-serif">Fe</text></svg>',
  tales: '<svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true"><circle cx="10" cy="12" r="7.5" fill="none" stroke="#fff" stroke-width="2"/><path d="M10 12.5h11.5" stroke="#fff" stroke-width="3" stroke-linecap="round"/><path d="M7.5 16.2h4" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/><circle cx="7.6" cy="9.6" r="1.2" fill="#fff"/><circle cx="12.4" cy="9.6" r="1.2" fill="#fff"/></svg>',
  reckoner: '<svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="3" fill="none" stroke="#fff" stroke-width="2"/><path d="M7 8.5h4M9 6.5v4M13.5 8.5h4M7.3 14l3.4 3.4M10.7 14l-3.4 3.4M13.5 14.6h4M13.5 17h4" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/></svg>',
  four: `<svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true">${[0, 1, 2, 3].flatMap(r => [0, 1, 2, 3].map(c => `<rect x="${3 + c * 4.8}" y="${3 + r * 4.8}" width="3.6" height="3.6" rx="1" fill="#fff" opacity="${r === 0 ? 1 : 0.55}"/>`)).join('')}</svg>`,
  world: '<svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true"><circle cx="12" cy="12" r="8.5" fill="none" stroke="#fff" stroke-width="2"/><path d="M3.5 12h17M12 3.5c3 3.2 3 13.8 0 17M12 3.5c-3 3.2-3 13.8 0 17" fill="none" stroke="#fff" stroke-width="1.6"/></svg>',
  years: '<svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true"><path d="M7 3h10M7 21h10M8 3c0 5 8 5 8 9s-8 4-8 9M16 3c0 5-8 5-8 9" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"/></svg>',
  podcast: '<svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true"><rect x="9" y="2.5" width="6" height="11" rx="3" fill="#fff"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"/></svg>',
  family: '<svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true"><path d="M12 21s-7.5-4.6-9.3-9.2C1.4 8.4 3.6 5 7 5c2 0 3.4 1.1 5 3 1.6-1.9 3-3 5-3 3.4 0 5.6 3.4 4.3 6.8C19.5 16.4 12 21 12 21Z" fill="#fff"/></svg>',
};

const SCENE = `<svg viewBox="0 0 400 120" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
  <circle cx="318" cy="70" r="40" fill="#fff3c4"/><circle cx="318" cy="70" r="30" fill="#fff8de"/>
  <path d="M0 92 Q50 84 100 92 T200 92 T300 92 T400 92 V120 H0Z" fill="#11a7a8"/>
  <path d="M0 102 Q50 95 100 102 T200 102 T300 102 T400 102 V120 H0Z" fill="#0e8f90"/>
  <path d="M0 112 Q60 106 120 112 T240 112 T400 110 V120 H0Z" fill="#f6dcae"/>
  <g fill="#7a3b00"><path d="M66 112 C70 88 74 64 86 40 L90 42 C80 66 76 90 74 112Z"/></g>
  <g fill="#1f7a4d"><path d="M88 40 C70 30 52 34 40 46 C58 40 72 40 88 42Z"/><path d="M88 40 C96 24 112 18 128 22 C112 26 100 32 90 42Z"/><path d="M88 41 C104 36 120 40 130 52 C116 46 102 44 89 43Z"/><path d="M88 40 C78 26 62 20 48 24 C62 28 74 32 87 42Z"/><path d="M88 41 C82 50 78 60 78 70 C84 60 88 52 90 43Z"/></g>
</svg>`;

async function home(date) {
  const s = store.get();
  const me = s.player;
  const heat = heatOf(date);
  const sm = summary(date);
  const day = await loadDay(date);
  if (relayOn()) {
    // Scores sync quietly in both directions: post mine, fetch everyone else's.
    const mine = summary(date);
    if (mine.t || mine.s != null || mine.c || Object.values(mine.x).some(v => v != null)) postScores({ n: me, d: date, t: mine.t, s: mine.s, c: mine.c, x: mine.x });
    await fetchScores(date);
  }
  const hr = new Date().getHours();
  const hello = hr < 12 ? 'Morning' : hr < 18 ? 'Afternoon' : 'Evening';
  const opps = Object.entries(s.opp).map(([n, days]) => [n, days[date]]).filter(([, r]) => r);
  const yourTurns = Object.values(s.games).filter(g => g.w < 0 && g.p[g.t] === me).length;
  const showFamily = date >= FAMILY_FROM || s.familyPass;
  const st = streak();
  const eps = await loadEpisodes();
  const ep = eps[0];

  const tile = (id, title, sub, status, done, color) => `
    <button class="tile" data-go="${id}">
      <span class="ico" style="background:${color}">${ICONS[id]}</span>
      <span><h3>${title}</h3><p>${sub}</p></span>
      <span class="st ${done ? 'done' : ''}">${status}</span>
    </button>`;

  view.innerHTML = `
    <section class="hero">
      <div class="greet">${hello}, ${esc(me)}</div>
      <div class="sub">${esc(prettyDate(date, true))}</div>
      <div class="heat" title="How hard today is">${heat.level ? `<i>${[1, 2, 3, 4, 5, 6].map(n => `<b class="${n <= heat.level ? 'on' : ''}"></b>`).join('')}</i>` : ''}${esc(heat.name)}</div>
      ${SCENE}
    </section>
    ${day.title ? `<p class="center" style="font-weight:900;font-size:19px;margin:0 0 14px">${esc(day.title)}</p>` : ''}
    <div class="tiles">
      ${showFamily ? tile('family', 'The D-Man Round', 'A Christmas bonus, all about you know who', s.family?.done ? `${s.family.marks.filter(Boolean).length}/${s.family.marks.length}` : 'Play', s.family?.done, 'var(--coral)') : ''}
      ${tile('trivia', 'Trivia', '6 cards, one per category', sm.tDone ? `${triviaScore(sm.t)}/6` : sm.t.length ? `${sm.t.length}/6 done` : 'Play', sm.tDone, 'var(--coral)')}
      ${tile('sudoku', 'Sudoku', `${heat.name} grid`, sm.s != null ? fmtTime(sm.s) : s.results[date]?.sudoku?.secs ? 'Carry on' : 'Play', sm.s != null, 'var(--sea)')}
      ${tile('cryptic', 'Cryptic', '5 clues, hints if you need them', sm.cDone ? `${sm.c}/5` : sm.c ? `${sm.c}/5 so far` : 'Play', sm.cDone, 'var(--art)')}
      ${tile('reckoner', 'Reckoner', 'A crossword of numbers', sm.x.r != null ? 'Solved' : s.results[date]?.reckoner?.v?.some(Boolean) ? 'Carry on' : 'Play', sm.x.r != null, 'var(--spo)')}
      ${tile('tales', 'Tall Tales', 'Who\'s honest and who\'s fibbing?', sm.x.l != null ? `${sm.x.l}/12` : Object.keys(s.results[date]?.tales?.calls || {}).length ? 'Carry on' : 'Play', sm.x.l != null, 'var(--coral)')}
      ${tile('element', 'Element of the Day', 'The periodic table, Wordle style', sm.x.e != null ? fmtGuess(sm.x.e) : s.results[date]?.element?.guesses?.length ? 'Carry on' : 'Play', sm.x.e != null, 'var(--sci)')}
      ${tile('four', 'Four by Four', 'Sixteen words, four hidden groups', sm.x.f ? fmtFour(sm.x.f) : 'Play', !!sm.x.f, 'var(--his)')}
      ${tile('world', 'Where in the World', 'Name the country from its outline', sm.x.w != null ? fmtGuess(sm.x.w) : 'Play', sm.x.w != null, 'var(--geo)')}
      ${tile('years', 'Pin the Year', 'Five events in date order', sm.x.y != null ? `${sm.x.y}/5` : 'Play', sm.x.y != null, 'var(--ent)')}
    </div>

    <h2 class="sect">This week's news</h2>
    ${ep ? `<div class="tiles">${tile('podcast', 'The Weekly Weeks', esc(ep.title), s.pod?.[ep.date]?.done ? 'Played' : s.pod?.[ep.date]?.t ? 'Carry on' : 'Listen', !!s.pod?.[ep.date]?.done, 'var(--sea)')}</div>` : ''}
    ${askHtml()}

    <h2 class="sect">Head to head</h2>
    <div class="card">
      ${opps.length ? opps.map(([n, r]) => `
        <div class="duel" style="margin-bottom:12px">
          <div><div class="who">${esc(me)}</div><ul><li>Trivia <b>${sm.tDone ? triviaScore(sm.t) + '/6' : '–'}</b></li><li>Sudoku <b>${sm.s != null ? fmtTime(sm.s) : '–'}</b></li><li>Cryptic <b>${sm.c}/5</b></li>${extraLines(sm.x).map(([l, v]) => `<li>${l} <b>${v}</b></li>`).join('')}</ul></div>
          <div class="vs">vs</div>
          <div><div class="who">${esc(n)}</div><ul><li>Trivia <b>${r.t ? triviaScore(r.t) + '/6' : '–'}</b></li><li>Sudoku <b>${r.s != null ? fmtTime(r.s) : '–'}</b></li><li>Cryptic <b>${r.c ?? 0}/5</b></li>${extraLines(r.x).map(([l, v]) => `<li>${l} <b>${v}</b></li>`).join('')}</ul></div>
        </div>`).join('') : `<p class="muted" style="margin-top:0">${relayOn() ? `Play today's puzzles and you'll see ${me === 'D-Man' ? 'C-boy' : 'D-Man'}'s scores here next to yours.` : `When you've played, send your scores. When ${me === 'D-Man' ? 'C-boy' : 'D-Man'} sends theirs, they'll show up here side by side.`}</p>`}
      ${relayOn() ? `<p class="muted" style="margin:0;font-size:15px">Scores swap automatically as you both play.</p>` : `<button class="btn sun wide" id="shareScores">Send today's scores</button>
      <button class="btn alt wide" id="pasteWA" style="margin-top:10px">Paste from WhatsApp</button>`}
      <div id="pasteBox"></div>
      ${st > 1 ? `<p class="center muted" style="margin:12px 0 0"><b>${st}-day streak.</b> Pretty good.</p>` : ''}
    </div>

    <h2 class="sect">Game night</h2>
    <div class="tiles">${tile('game', 'Across the Pond', 'The board game, one turn at a time', yourTurns ? `Your turn${yourTurns > 1 ? ` ×${yourTurns}` : ''}` : 'Open', !yourTurns, 'var(--sun-deep)')}</div>
    ${day.fallback ? '<p class="muted center" style="font-size:14px;margin-top:24px">Today\'s trivia comes from the reserve pile while new cards are written.</p>' : ''}`;

  view.querySelectorAll('[data-go]').forEach(b => (b.onclick = () => go(b.dataset.go)));
  $('#shareScores')?.addEventListener('click', () => shareScores(date));
  $('#pasteWA')?.addEventListener('click', () => pasteFromWhatsApp($('#pasteBox')));
  bindAsk(view);
  if (isIOS && !standalone && !s.hideInstall) {
    const b = document.createElement('div'); b.className = 'card install';
    b.innerHTML = `<b>Make it an app</b><p style="margin:6px 0 10px">Tap the <b>Share</b> button below, then <b>Add to Home Screen</b>. It'll open full-screen like any other app.</p><button class="link" id="hideInstall">Hide this</button>`;
    view.querySelector('.hero').after(b); $('#hideInstall').onclick = () => { s.hideInstall = true; store.save(); b.remove(); };
  }
}

// ---------- daily trivia ----------
async function trivia(date) {
  const { trivia: items } = await loadDay(date);
  const st = (store.day(date).trivia ??= { marks: [], done: false });
  const heat = heatOf(date);
  const draw = () => {
    const i = st.marks.length;
    if (i >= items.length) {
      st.done = true; store.save();
      const sc = st.marks.filter(Boolean).length;
      if (sc === items.length) confetti();
      view.innerHTML = `
        <button class="back" id="back">‹ Today</button>
        <div class="card center"><div class="muted" style="font-weight:800">${esc(heat.name)} trivia</div>
          <div class="big-score">${sc}/${items.length}</div>
          <p class="muted">${sc === 6 ? 'A perfect round. If you\'re gonna have one, have a big one.' : sc >= 4 ? 'Pretty good.' : 'Tomorrow\'s another day.'}</p>
          ${relayOn() ? '<button class="btn sun wide" id="share">Back to today</button>' : '<button class="btn sun wide" id="share">Send today\'s scores</button>'}</div>
        <h2 class="sect">Today's answers</h2>
        ${items.map((q, k) => `<div class="card" style="margin-bottom:10px"><span class="pill" style="background:${cat(q.c).color}">${esc(cat(q.c).name)}</span>
          <p style="margin:8px 0 4px;font-weight:700">${esc(q.q)}</p><p style="margin:0"><b style="color:${st.marks[k] ? 'var(--ok)' : 'var(--bad)'}">${esc(q.a)}</b></p></div>`).join('')}`;
      $('#back').onclick = () => go('');
      $('#share').onclick = () => (relayOn() ? go('') : shareScores(date));
      return;
    }
    const q = items[i];
    view.innerHTML = `
      <button class="back" id="back">‹ Today</button>
      <div class="pagehead"><h1>Trivia</h1><span class="timer">${i + 1} of ${items.length}</span></div>
      ${progressHtml(st.marks, items.length)}
      ${cardHtml(q, { tag: heat.level ? heat.name : `Level ${q.d || i + 1}` })}
      ${marksHtml()}`;
    $('#back').onclick = () => go('');
    bindCard(view, ok => { st.marks.push(ok); store.save(); draw(); }, q);
  };
  draw();
}

// ---------- the D-Man round ----------
async function family() {
  const s = store.get();
  let cards = null;
  if (s.familyPass) { try { cards = await unlockFamily(s.familyPass); } catch { delete s.familyPass; store.save(); } }
  if (!cards) {
    view.innerHTML = `
      <button class="back" id="back">‹ Today</button>
      <div class="pagehead"><h1>The D-Man Round</h1></div>
      <div class="card"><p style="margin-top:0">This round is locked so only the family can see it. Enter the family password.</p>
        <form id="unlock"><div class="field"><label for="pw">Family password</label><input id="pw" type="password" autocomplete="off" autocapitalize="none"></div>
        <button class="btn wide">Unlock</button></form></div>`;
    $('#back').onclick = () => go('');
    $('#unlock').onsubmit = async e => {
      e.preventDefault();
      const pw = $('#pw').value;
      try { await unlockFamily(pw); s.familyPass = pw; store.save(); family(); }
      catch { toast('That\'s not it. Ask C-boy.'); }
    };
    return;
  }
  const st = (s.family ??= { marks: [], done: false });
  const draw = () => {
    const i = st.marks.length;
    if (i >= cards.length) {
      st.done = true; store.save(); confetti();
      const sc = st.marks.filter(Boolean).length;
      view.innerHTML = `
        <button class="back" id="back">‹ Today</button>
        <div class="card center"><div class="muted" style="font-weight:800">The D-Man Round</div><div class="big-score">${sc}/${cards.length}</div>
        <p class="muted">Merry Christmas from C-boy.</p><button class="btn alt wide" id="again">Play it again</button></div>`;
      $('#back').onclick = () => go('');
      $('#again').onclick = () => { st.marks = []; st.done = false; store.save(); draw(); };
      return;
    }
    view.innerHTML = `
      <button class="back" id="back">‹ Today</button>
      <div class="pagehead"><h1>The D-Man Round</h1><span class="timer">${i + 1} of ${cards.length}</span></div>
      ${progressHtml(st.marks, cards.length)}
      ${cardHtml({ ...cards[i], c: 'fam' }, { tag: 'Bonus', color: 'var(--coral)' })}${marksHtml()}`;
    $('#back').onclick = () => go('');
    bindCard(view, ok => { st.marks.push(ok); store.save(); draw(); }, cards[i]);
  };
  draw();
}

// ---------- first run & settings ----------
function onboarding() {
  view.innerHTML = `
    <section class="hero"><div class="greet">Welcome!</div><div class="sub">Trivia, sudoku and cryptic clues, new every day.</div>${SCENE}</section>
    <h2 style="font-size:24px;margin-bottom:12px">Who's playing?</h2>
    <div class="choices">
      <button class="btn sun" data-n="D-Man">D-Man</button>
      <button class="btn" data-n="C-boy">C-boy</button>
      <button class="btn alt" data-n="">Someone else</button>
    </div><div id="other"></div>`;
  view.querySelectorAll('[data-n]').forEach(b => (b.onclick = () => {
    if (b.dataset.n) { store.get().player = b.dataset.n; store.save(); route(); return; }
    $('#other').innerHTML = `<form class="card" id="nm" style="margin-top:12px"><div class="field"><label for="name">Your name</label><input id="name" autocomplete="given-name"></div><button class="btn wide">Start</button></form>`;
    $('#nm').onsubmit = e => { e.preventDefault(); const n = $('#name').value.trim(); if (n) { store.get().player = n; store.save(); route(); } };
    $('#name').focus();
  }));
}

function settings() {
  const s = store.get();
  view.innerHTML = `
    <button class="back" id="back">‹ Today</button>
    <div class="pagehead"><h1>Settings</h1></div>
    <div class="card">
      <form id="who"><div class="field"><label for="player">Playing as</label><input id="player" value="${esc(s.player)}" autocomplete="off"></div><button class="btn">Save</button></form>
    </div>
    ${relayOn() ? `<h2 class="sect">Notifications</h2><div class="card"><p style="margin-top:0">${s.notify ? 'On: you\'ll get a nudge when it\'s your turn in Across the Pond.' : 'Get a nudge when it\'s your turn in Across the Pond.'}</p><button class="btn ${s.notify ? 'alt' : ''}" id="notifyBtn">${s.notify ? 'Send a test' : 'Turn on notifications'}</button></div>` : ''}
    <h2 class="sect">Put it on your Home Screen</h2>
    <div class="card"><p style="margin:0">${standalone ? 'You\'re using the app. Links from WhatsApp open in Safari, so copy them and use <b>Paste from WhatsApp</b> on the home screen (or <b>Paste a turn</b> in Across the Pond).' : 'On iPhone or iPad: open this page in Safari, tap the Share button, then <b>Add to Home Screen</b>. It opens full-screen with its own icon, like any other app.'}</p></div>
    <h2 class="sect">Updates</h2>
    <div class="card"><p style="margin-top:0" id="verLine">Checking version…</p><button class="btn alt" id="updNow">Update now</button></div>
    <h2 class="sect">How the week works</h2>
    <div class="card"><p style="margin:0">Monday is Breezy and it heats up each day to Saturday's Scorcher. Sunday is a mix of everything. New questions and clues are added every month.</p></div>
    ${s.dev ? `<h2 class="sect">Testing</h2><div class="card"><div class="field"><label for="dt">Pretend it's this day</label><input id="dt" type="date" value="${esc(s.dateOverride || '')}"></div><div class="row"><button class="btn" id="setDt">Use this day</button><button class="btn alt" id="clrDt">Back to real today</button></div></div>` : ''}`;
  $('#back').onclick = () => go('');
  fetch('version.json', { cache: 'no-store' }).then(r => r.json()).then(v => { $('#verLine').textContent = `Version ${v.v}, published ${new Date(v.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}.`; })
    .catch(() => { $('#verLine').textContent = 'Version unknown (offline?).'; });
  $('#updNow').onclick = async () => {
    toast('Updating…');
    try {
      const regs = await navigator.serviceWorker?.getRegistrations?.() || [];
      await Promise.all(regs.map(r => r.update().catch(() => {})));
      const keys = await caches.keys(); await Promise.all(keys.map(k => caches.delete(k)));
    } catch { /* fine */ }
    location.reload();
  };
  $('#notifyBtn')?.addEventListener('click', async () => {
    const r = await enableNotifications().catch(() => 'Something went wrong. Try again later.');
    toast(r === 'ok' ? 'Done: you should see a test notification' : r);
    if (r === 'ok') settings();
  });
  $('#who').onsubmit = e => { e.preventDefault(); const n = $('#player').value.trim(); if (n) { s.player = n; store.save(); toast('Saved'); } };
  if (s.dev) {
    $('#setDt').onclick = () => { s.dateOverride = $('#dt').value || null; store.save(); go(''); };
    $('#clrDt').onclick = () => { delete s.dateOverride; store.save(); go(''); };
  }
}

// ---------- start ----------
let brandTaps = 0, brandTimer;
$('#brand').onclick = () => {
  brandTaps++; clearTimeout(brandTimer); brandTimer = setTimeout(() => (brandTaps = 0), 1500);
  if (brandTaps >= 5) { const s = store.get(); s.dev = !s.dev; store.save(); toast(s.dev ? 'Testing tools on (see Settings)' : 'Testing tools off'); brandTaps = 0; }
  gameId = null; go('');
};
$('#settingsBtn').onclick = () => go('settings');
addEventListener('hashchange', () => { if (handleIncoming() !== 'hold') route(); });
if (handleIncoming() !== 'hold') route();
// Send any questions that were saved while offline.
flushQuestions().catch(() => {});
addEventListener('online', () => flushQuestions().catch(() => {}));
document.addEventListener('visibilitychange', () => { if (!document.hidden) flushQuestions().catch(() => {}); });

if ('serviceWorker' in navigator && location.protocol === 'https:' && !location.hostname.endsWith('claude.ai') && !location.hostname.includes('claudeusercontent')) {
  navigator.serviceWorker.register('sw.js').catch(() => { /* fine without it */ });
}

// Reckoner: a crossword of numbers. Facts, sums and sudoku-style logic, one a day.
import { store, heatOf, confetti, esc, toast, hashStr } from './util.js';

const CAT = { s: 'Science', g: 'Geography', h: 'History', m: 'Measures and more', p: 'Sport', a: 'Arts and music', j: 'Jazz', n: 'In the news' };
const ALL = [...Array(25).keys()];
const sameLine = (i, j) => i % 5 === j % 5 || Math.floor(i / 5) === Math.floor(j / 5);

// Puzzles live in content/reckoner.json, one per date, made by tools/reckoner/make.py.
// A day without its own puzzle borrows an earlier one, so the game is never blank.
let cache = null;
export const loadReckoner = () => (cache ??= fetch('content/reckoner.json', { cache: 'no-cache' }).then(r => r.json()).then(d => d.days).catch(() => { cache = null; return null; }));
export function puzzleFor(date, days) {
  if (days[date]) return days[date];
  const all = Object.keys(days);
  const sameDay = all.filter(d => heatOf(d).level === heatOf(date).level);
  const from = sameDay.length ? sameDay : all;
  return days[from[hashStr(`reckoner-${date}`) % from.length]];
}

// For head to head: how much help it took (checks used plus digits revealed), or null if not finished.
export const reckonerScore = st => (st?.done ? 3 - st.checks + st.reveals : null);

function layout(g) {
  const land = i => g[i] === '#', words = {}, nums = {};
  let n = 0;
  for (const i of ALL) {
    if (land(i)) continue;
    const c = i % 5;
    const a = (c === 0 || land(i - 1)) && c < 4 && !land(i + 1);
    const d = (i < 5 || land(i - 5)) && i < 20 && !land(i + 5);
    if (a || d) nums[i] = ++n;
    if (a) { const s = []; for (let k = i; ; k++) { s.push(k); if (k % 5 === 4 || land(k + 1)) break; } words[`${n}A`] = s; }
    if (d) { const s = []; for (let k = i; ; k += 5) { s.push(k); if (k >= 20 || land(k + 5)) break; } words[`${n}D`] = s; }
  }
  const order = Object.keys(words).sort((a, b) => a.slice(-1).localeCompare(b.slice(-1)) || parseInt(a) - parseInt(b));
  return { words, nums, order };
}

const ref = k => `${parseInt(k)} ${k.endsWith('A') ? 'Across' : 'Down'}`;
function clueText(c) {
  switch (c[0]) {
    case 'square': return 'A square number';
    case 'cube': return 'A cube number';
    case 'prime': return 'A prime number';
    case 'mult': return `A multiple of ${c[1]}`;
    case 'ds': return `Its digits add up to ${c[1]}`;
    case 'multds': return `A multiple of ${c[1]} whose digits add up to ${c[2]}`;
    case 'primeds': return `A prime number whose digits add up to ${c[1]}`;
    case 'times': return `${c[1]} × ${ref(c[2])}`;
    case 'plus': return `${ref(c[2])} ${c[1] > 0 ? '+' : '−'} ${Math.abs(c[1])}`;
    case 'rev': return `${ref(c[1])} written backwards`;
    case 'sum': return `${ref(c[1])} + ${ref(c[2])}`;
    case 'prod': return `${ref(c[1])} × ${ref(c[2])}`;
    default: return c[1];
  }
}

const SUN = '<svg viewBox="0 0 80 80" aria-hidden="true"><circle cx="40" cy="40" r="15" fill="var(--sun-deep)"/><path d="M40 8v11M40 61v11M8 40h11M61 40h11M17 17l8 8M55 55l8 8M17 63l8-8M55 25l8-8" stroke="var(--sun-deep)" stroke-width="5" stroke-linecap="round"/></svg>';

export async function renderReckoner(view, date, onExit) {
  const days = await loadReckoner();
  if (!days) {
    view.innerHTML = '<button class="back" id="back">‹ Today</button><div class="card">Couldn\'t load today\'s puzzle. Check your connection and try again.</div>';
    view.querySelector('#back').onclick = onExit;
    return null;
  }
  const P = puzzleFor(date, days), g = P.g, C = P.c;
  const { words, nums, order } = layout(g);
  const blank = () => ({ v: Array(25).fill(''), n: Array(25).fill(0), m: Array(25).fill(''), checks: 3, reveals: 0, done: false });
  const day = store.day(date);
  if (!Array.isArray(day.reckoner?.v) || day.reckoner.v.length !== 25) day.reckoner = blank();
  const st = day.reckoner;
  let word = order[0], sel = words[word][0], notes = false;
  const undo = [];
  const digits = [1, 2, 3, 4, 5, 6, 7, 8, 9, 0];

  view.innerHTML = `
    <button class="back" id="back">‹ Today</button>
    <div class="pagehead"><h1>Reckoner</h1><span class="timer">${esc(heatOf(date).name)}</span></div>
    <div class="rk-grid" id="rkGrid" role="group" aria-label="Number grid"></div>
    <div class="rk-clue card"><button id="rkPrev" aria-label="Previous clue">‹</button><div id="rkClue" aria-live="polite"></div><button id="rkNext" aria-label="Next clue">›</button></div>
    <div id="rkKeys">
      <div class="pad rk-pad" id="rkPad">${digits.map(d => `<button data-d="${d}">${d}</button>`).join('')}</div>
      <div class="tools rk-tools"><button id="rkNotes" aria-pressed="false">Notes</button><button id="rkErase">Erase</button><button id="rkUndo">Undo</button><button id="rkReveal">Reveal digit</button><button id="rkCheck"></button></div>
    </div>
    <div id="rkDone"></div>
    <div id="rkList" class="rk-list"></div>
    <h2 class="sect">How to play</h2>
    <div class="card rk-how"><ul>
      <li>It's a crossword where every answer is a number, one digit to a square. No answer starts with 0.</li>
      <li>Some clues are facts. The rest are sums and logic, and many depend on another answer.</li>
      <li>No digit appears twice in the same row or the same column, even across the sand.</li>
      <li>You get three checks. Each one colours every digit you've put in:<br>
        <span class="rk-key ok">✓</span> right<br>
        <span class="rk-key near">↔</span> belongs elsewhere in this row or column<br>
        <span class="rk-key no">✕</span> not in this row or column</li>
      <li>Don't know a fact? Leave it. Every puzzle can still be solved with any two of its facts missing.</li>
    </ul></div>`;
  const q = s => view.querySelector(s);

  function clashes() {
    const out = new Set();
    for (const i of ALL) for (const j of ALL) if (i < j && st.v[i] !== '' && st.v[i] === st.v[j] && sameLine(i, j)) { out.add(i); out.add(j); }
    return out;
  }

  function draw() {
    const clash = clashes();
    q('#rkGrid').innerHTML = ALL.map(i => {
      if (g[i] === '#') return `<div class="land">${i === 12 ? SUN : ''}</div>`;
      const m = st.m[i];
      const cls = [m, words[word].includes(i) && !st.done && 'word', i === sel && !st.done && 'sel', clash.has(i) && m !== 'ok' && 'clash'].filter(Boolean).join(' ');
      const pencil = st.v[i] === '' && st.n[i] ? `<small>${digits.slice().sort().filter(d => (st.n[i] >> d) & 1).map(d => `<span>${d}</span>`).join('')}</small>` : '';
      const state = { ok: ', right', near: ', belongs elsewhere in this row or column', no: ', not in this row or column' }[m] || '';
      return `<button data-i="${i}" class="${cls}" aria-label="Row ${Math.floor(i / 5) + 1}, column ${i % 5 + 1}, ${st.v[i] || 'empty'}${state}">${nums[i] ? `<i>${nums[i]}</i>` : ''}${pencil}<b>${st.v[i]}</b>${m ? `<em>${{ ok: '✓', near: '↔', no: '✕' }[m]}</em>` : ''}</button>`;
    }).join('');
    q('#rkClue').innerHTML = `<b>${ref(word)} · ${CAT[C[word][0]] || 'Reckoning'} · ${words[word].length} digits</b><span>${esc(clueText(C[word]))}</span>`;
    q('#rkList').innerHTML = ['A', 'D'].map(t => `<h2 class="sect">${t === 'A' ? 'Across' : 'Down'}</h2><div class="card">${order.filter(k => k.endsWith(t)).map(k => `<button data-w="${k}" class="${k === word && !st.done ? 'cur' : ''}"><b>${parseInt(k)}</b><span>${esc(clueText(C[k]))}</span><u>${words[k].map(i => st.v[i] || '·').join('')}</u></button>`).join('')}</div>`).join('');
    q('#rkCheck').textContent = `Check (${st.checks})`;
    q('#rkCheck').disabled = !st.checks;
    q('#rkUndo').disabled = !undo.length;
    q('#rkKeys').hidden = st.done;
    if (st.done && !q('#rkDone').firstChild) {
      const c = 3 - st.checks;
      q('#rkDone').innerHTML = `<div class="card center" style="margin-top:16px"><h2 style="font-size:26px">Reckoned!</h2>
        <p class="muted">${c || st.reveals ? `Solved with ${c} check${c === 1 ? '' : 's'} and ${st.reveals} revealed digit${st.reveals === 1 ? '' : 's'}.` : 'No checks, no reveals. Pretty good!'}</p>
        <button class="btn wide" id="rkHome">Back to today</button></div>`;
      q('#rkHome').onclick = onExit;
    }
  }

  const commit = () => { store.save(); draw(); };
  const snap = () => undo.push([st.v.slice(), st.n.slice(), st.m.slice()]);
  function finish() {
    if (ALL.every(i => g[i] === '#' || st.v[i] === g[i])) {
      st.done = true; st.m = ALL.map(i => (g[i] === '#' ? '' : 'ok')); confetti();
    } else if (ALL.every(i => g[i] === '#' || st.v[i] !== '')) toast('The grid is full, but something\'s not right yet');
  }
  function move(d) { const w = words[word], p = w.indexOf(sel) + d; if (p >= 0 && p < w.length) sel = w[p]; }
  function goWord(k) { if (st.done) return; word = k; sel = words[k].find(i => st.v[i] === '') ?? words[k][0]; draw(); }
  const turn = d => goWord(order[(order.indexOf(word) + d + order.length) % order.length]);

  function digit(d) {
    if (st.done) return;
    if (st.m[sel] === 'ok') { move(1); draw(); return; }
    if (notes) { if (st.v[sel] !== '') return; snap(); st.n[sel] ^= 1 << d; commit(); return; }
    snap(); st.v[sel] = String(d); st.m[sel] = ''; move(1); finish(); commit();
  }
  function erase() {
    if (st.done) return;
    if (st.v[sel] === '' && !st.n[sel]) move(-1);
    if (st.m[sel] !== 'ok' && (st.v[sel] !== '' || st.n[sel])) { snap(); st.v[sel] = ''; st.n[sel] = 0; st.m[sel] = ''; }
    commit();
  }
  function doUndo() {
    if (st.done || !undo.length) return;
    const right = ALL.filter(i => st.m[i] === 'ok').map(i => [i, st.v[i]]);
    [st.v, st.n, st.m] = undo.pop();
    for (const [i, v] of right) { st.v[i] = v; st.m[i] = 'ok'; }
    commit();
  }
  function check() {
    if (st.done || !st.checks) return;
    const filled = ALL.filter(i => st.v[i] !== '');
    if (!filled.some(i => st.m[i] !== 'ok')) { toast('Put some digits in first'); return; }
    st.checks--;
    for (const i of filled) st.m[i] = st.v[i] === g[i] ? 'ok' : ALL.some(j => j !== i && sameLine(i, j) && g[j] === st.v[i]) ? 'near' : 'no';
    toast(`${filled.filter(i => st.m[i] === 'ok').length} of ${filled.length} digits right`);
    commit();
  }
  function reveal() {
    if (st.done) return;
    if (st.m[sel] === 'ok') { toast('That one\'s already right. Pick another square.'); return; }
    st.v[sel] = g[sel]; st.n[sel] = 0; st.m[sel] = 'ok'; st.reveals++; finish(); commit();
  }

  q('#rkGrid').onclick = e => {
    const b = e.target.closest('[data-i]'); if (!b || st.done) return;
    const i = +b.dataset.i, ks = order.filter(k => words[k].includes(i));
    if (i === sel) word = ks[(ks.indexOf(word) + 1) % ks.length]; else if (!words[word].includes(i)) word = ks[0];
    sel = i; draw();
  };
  q('#rkPad').onclick = e => { const b = e.target.closest('[data-d]'); if (b) digit(+b.dataset.d); };
  q('#rkList').onclick = e => { const b = e.target.closest('[data-w]'); if (b && !st.done) { goWord(b.dataset.w); window.scrollTo({ top: 0, behavior: 'smooth' }); } };
  q('#rkPrev').onclick = () => turn(-1);
  q('#rkNext').onclick = () => turn(1);
  q('#rkErase').onclick = erase;
  q('#rkUndo').onclick = doUndo;
  q('#rkCheck').onclick = check;
  q('#rkReveal').onclick = reveal;
  q('#rkNotes').onclick = e => { notes = !notes; e.currentTarget.classList.toggle('on', notes); e.currentTarget.setAttribute('aria-pressed', notes); };
  q('#back').onclick = onExit;

  const keys = e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (/^\d$/.test(e.key)) digit(+e.key);
    else if (e.key === 'Backspace' || e.key === 'Delete') { e.preventDefault(); erase(); }
    else if (e.key.startsWith('Arrow') && !st.done) {
      e.preventDefault();
      const d = { ArrowUp: -5, ArrowDown: 5, ArrowLeft: -1, ArrowRight: 1 }[e.key], flat = Math.abs(d) === 1;
      for (let j = sel + d; j >= 0 && j < 25 && (!flat || Math.floor(j / 5) === Math.floor(sel / 5)); j += d) {
        if (g[j] === '#') continue;
        sel = j; word = order.find(k => k.endsWith(flat ? 'A' : 'D') && words[k].includes(j)); draw(); break;
      }
    }
  };
  document.addEventListener('keydown', keys);
  draw();
  return () => { document.removeEventListener('keydown', keys); store.save(); };
}

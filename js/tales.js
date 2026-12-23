// Tall Tales: twelve regulars, each honest or a fibber. Trivia gets you started, logic does the rest.
import { store, heatOf, confetti, esc, hashStr } from './util.js';

const NAMES = ['Ada', 'Bix', 'Cleo', 'Dot', 'Ezra', 'Fitz', 'Gil', 'Hattie', 'Ike', 'June', 'Kit', 'Lou'];
const ALL = [...Array(12).keys()];
const WORD = ['none', 'one', 'two', 'three', 'four', 'five', 'six'];

// Puzzles live in content/tales.json, one per date, put together by tools/tales/make.py.
// A day without its own puzzle borrows an earlier one, so the game is never blank.
let cache = null;
const loadTales = () => (cache ??= fetch('content/tales.json', { cache: 'no-cache' }).then(r => r.json()).then(d => d.days).catch(() => { cache = null; return null; }));
function puzzleFor(date, days) {
  if (days[date]) return days[date];
  const all = Object.keys(days);
  const sameDay = all.filter(d => heatOf(d).level === heatOf(date).level);
  const from = sameDay.length ? sameDay : all;
  return days[from[hashStr(`tales-${date}`) % from.length]];
}

// For head to head: how many of the twelve were called right, or null if not finished.
export const talesScore = st => (st?.done ? 12 - Object.values(st.calls).filter(v => v === 'x').length : null);

// ---------- what people say about each other ----------
const table = t => [t * 3, t * 3 + 1, t * 3 + 2];
const neighbours = i => ALL.filter(j => Math.abs(i - j) === 3 || (Math.abs(i - j) === 1 && Math.floor(i / 3) === Math.floor(j / 3)));
const count = (line, seats) => seats.reduce((n, i) => n + ((line >> i) & 1), 0);
function holds([k, a, b], line) {
  switch (k) {
    case 'is': return ((line >> a) & 1) === b;
    case 'same': return ((line >> a) & 1) === ((line >> b) & 1);
    case 'diff': return ((line >> a) & 1) !== ((line >> b) & 1);
    case 'table': return count(line, table(a)) === b;
    case 'nb': return count(line, neighbours(a)) === b;
    default: return count(line, table(a)) > count(line, table(b));
  }
}
function about([k, a, b]) {
  switch (k) {
    case 'is': return [a];
    case 'same': case 'diff': return [a, b];
    case 'table': return table(a);
    case 'nb': return neighbours(a);
    default: return [...table(a), ...table(b)];
  }
}
function say([k, a, b]) {
  switch (k) {
    case 'is': return `${NAMES[a]} is ${b ? 'a fibber' : 'honest'}.`;
    case 'same': return `${NAMES[a]} and ${NAMES[b]} are the same: both honest or both fibbers.`;
    case 'diff': return `One of ${NAMES[a]} and ${NAMES[b]} is a fibber, and the other is honest.`;
    case 'table': return b ? `Exactly ${WORD[b]} of the people at table ${a + 1} ${b === 1 ? 'is a fibber' : 'are fibbers'}.` : `Nobody at table ${a + 1} is a fibber.`;
    case 'nb': return b ? `Exactly ${WORD[b]} of my neighbours ${b === 1 ? 'is a fibber' : 'are fibbers'}.` : 'None of my neighbours are fibbers.';
    default: return `There are more fibbers at table ${a + 1} than at table ${b + 1}.`;
  }
}

// ---------- faces ----------
const SK=['#f3c9a5','#8d5a3b','#f7d7bd','#5e3a28','#e0a878','#f3c9a5','#a86f47','#f7d7bd','#6d4530','#e8b98f','#f3c9a5','#8d5a3b'];
const HR=['#2b1a14','#161013','#c65a1e','#1b1215','#5a3820','#d9d3cf','#20161a','#e8b23a','#1a1114','#7a2d1b','#3a2a22','#141014'];
const TOP=[
 c=>`<path d="M12 34Q10 8 32 8T52 34Q46 20 32 20T12 34Z" fill="${c}"/><circle cx="32" cy="7" r="7" fill="${c}"/>`,
 c=>`<path d="M14 20Q14 4 32 5T50 20Z" fill="#2f6f8f"/><rect x="7" y="18" width="50" height="6" rx="3" fill="#24566f"/>`,
 c=>`<path d="M10 46Q4 8 32 8T54 46Q50 22 32 20T10 46Z" fill="${c}"/>`,
 c=>`<circle cx="32" cy="20" r="19" fill="${c}"/>`,
 c=>`<path d="M13 28Q12 9 34 9T51 28Q42 17 13 28Z" fill="${c}"/><path d="M22 46q5-4 10 0 5-4 10 0-5 5-10 2-5 3-10-2z" fill="${c}"/>`,
 c=>`<path d="M14 16Q18 2 34 5T54 16Q34 22 14 16Z" fill="#7d3cc0"/><circle cx="33" cy="4" r="2.5" fill="#7d3cc0"/><path d="M12 32q0-10 3-15l4 1q-4 6-4 14zM52 32q0-10-3-15l-4 1q4 6 4 14z" fill="${c}"/>`,
 c=>`<path d="M14 24Q14 10 32 10T50 24Q32 14 14 24Z" fill="${c}"/>`,
 c=>`<path d="M9 50Q4 7 32 7T55 50Q52 44 51 28 32 24 24 14 20 26 13 28 12 44 9 50Z" fill="${c}"/>`,
 c=>`<path d="M16 17L19 2H45L48 17Z" fill="#14202b"/><rect x="18" y="12" width="28" height="4" fill="#ffd23f"/><rect x="7" y="16" width="50" height="5" rx="2.5" fill="#14202b"/>`,
 c=>`<path d="M11 38Q8 9 32 9T53 38Q50 24 40 18 28 26 13 26Z" fill="${c}"/><path d="M42 10l10-6v12zM42 10l-10-6v12z" fill="#ff8fb1"/>`,
 c=>`<path d="M13 27L16 10 24 14 30 6 36 13 45 8 51 27Q32 17 13 27Z" fill="${c}"/>`,
 c=>`<path d="M13 26Q13 8 32 8T51 26Q32 18 13 26Z" fill="${c}"/><path d="M20 47q12 12 24 0v5q-12 12-24 0z" fill="${c}"/>`];
const GL='<g fill="none" stroke="#1a1014" stroke-width="2.4"><circle cx="24" cy="33" r="6.5"/><circle cx="40" cy="33" r="6.5"/><path d="M30.5 33h3"/></g>';
function face(i, st, fresh) {
  const nose=st=='fib'?`<g class="${fresh?'nose':''}" style="transform-origin:32px 39px"><path d="M31 36L62 38.5Q65 40 62 41.5L31 42Z" fill="${SK[i]}" stroke="#0005" stroke-width="1"/></g>`:'<path d="M32 35l-2.5 5h4" fill="none" stroke="#0006" stroke-width="2" stroke-linecap="round"/>';
  const mouth=st=='ok'?'<path d="M25 45q7 7 14 0" fill="none" stroke="#3a1015" stroke-width="2.6" stroke-linecap="round"/>':st=='fib'?'<path d="M26 47q5-3 9 0" fill="none" stroke="#3a1015" stroke-width="2.6" stroke-linecap="round"/>':'<path d="M27 46h10" stroke="#3a1015" stroke-width="2.6" stroke-linecap="round"/>';
  return`<svg viewBox="0 0 64 64" aria-hidden="true">${i==3?TOP[i](HR[i]):''}<ellipse cx="32" cy="35" rx="18" ry="21" fill="${SK[i]}"/>${i!=3?TOP[i](HR[i]):''}<circle cx="24.5" cy="33" r="2.6" fill="#1a1014"/><circle cx="39.5" cy="33" r="2.6" fill="#1a1014"/>${[4,6,10].includes(i)?GL:''}${mouth}${nose}</svg>`}

export async function renderTales(view, date, onExit) {
  const days = await loadTales();
  if (!days) {
    view.innerHTML = '<button class="back" id="back">‹ Today</button><div class="card">Couldn\'t load today\'s puzzle. Check your connection and try again.</div>';
    view.querySelector('#back').onclick = onExit;
    return;
  }
  const P = puzzleFor(date, days);
  const day = store.day(date);
  const st = (day.tales ??= { calls: {}, pen: {}, hints: 0, done: false });
  const fib = i => P.seats[i][0] === 1, claim = i => esc(P.seats[i][1]), story = i => esc(P.seats[i][2]), told = i => P.seats[i][3];
  let sel = null, refs = [], hinted = null, note = '', fresh = null;

  view.innerHTML = `
    <button class="back" id="back">‹ Today</button>
    <div class="pagehead"><h1>Tall Tales</h1><span class="timer">${esc(heatOf(date).name)}</span></div>
    <p class="tt-count" id="ttCount"></p>
    <div class="tt-board" id="ttBoard"></div>
    <div id="ttEnd"></div>
    <div class="card tt-panel" id="ttPanel" aria-live="polite"></div>
    <button class="btn alt wide" id="ttHelp" style="margin-top:12px">Who can I work out?</button>
    <p class="tt-note" id="ttNote" role="status"></p>
    <div id="ttTold"></div><div id="ttOpen"></div>
    <h2 class="sect">How to play</h2>
    <div class="card rk-how"><ul>
      <li>Every regular is either <b>honest</b> or a <b>fibber</b>. Honest people only say true things. Fibbers only say false things.</li>
      <li>Each has made one claim about the world. If you're sure it's true or false, call them.</li>
      <li>Right or wrong, they then tell you something about the others. If a fibber says it, believe the opposite.</li>
      <li>Use what you've been told to work out the rest, even when you don't know the facts. The number of fibbers is always shown at the top.</li>
      <li>Seats are in rows of three, called tables 1 to 4. Neighbours are the people directly beside, in front or behind, not diagonally.</li>
      <li>Today, knowing any ${WORD[P.need]} of the twelve is enough: logic can settle everyone else.</li>
    </ul></div>`;
  const q = s => view.querySelector(s);

  // Every honest/fibber line-up that fits the count and what these people said.
  const called = () => Object.keys(st.calls).map(Number);
  function lineUps(people) {
    const out = [];
    for (let m = 0; m < 4096; m++) if (count(m, ALL) === P.n && people.every(i => ((m >> i) & 1) === (fib(i) ? 1 : 0) && holds(told(i), m) !== fib(i))) out.push(m);
    return out;
  }
  const settled = (lines, i) => lines.every(m => ((m >> i) & 1) === ((lines[0] >> i) & 1));
  function provable() { const lines = lineUps(called()); return ALL.filter(i => !(i in st.calls) && settled(lines, i)); }
  function evidence(i) { let use = called(); for (const k of called()) { const less = use.filter(x => x !== k); if (settled(lineUps(less), i)) use = less; } return use; }

  function draw() {
    const known = called();
    q('#ttCount').innerHTML = `<b>${P.n} fibbers</b> tonight, ${known.filter(fib).length} found`;
    q('#ttBoard').innerHTML = [0, 1, 2, 3].map(t => `<div class="tt-table"><span aria-label="Table ${t + 1}">${t + 1}</span>${table(t).map(i => {
      const s = i in st.calls ? (fib(i) ? 'fib' : 'ok') : '';
      const mark = s ? `<em>${st.calls[i] === 'x' ? '✕' : '✓'}</em>` : st.pen[i] != null ? `<em class="pen">${st.pen[i] ? 'F?' : 'H?'}</em>` : '';
      return `<button class="tt-seat ${s} ${sel === i && !st.done ? 'sel' : ''} ${refs.includes(i) && !st.done ? 'ref' : ''}" data-i="${i}" aria-label="${NAMES[i]}, ${s === 'ok' ? 'honest' : s ? 'fibber' : 'not called yet'}">${face(i, s, i === fresh)}${NAMES[i]}${mark}</button>`;
    }).join('')}</div>`).join('');

    const i = sel;
    q('#ttPanel').hidden = st.done && i == null;
    if (i == null) q('#ttPanel').innerHTML = `<p class="tt-claim">Twelve regulars. ${WORD[P.n][0].toUpperCase() + WORD[P.n].slice(1)} of them never tell the truth.</p><p>Tap a face to hear their claim. Start with one you're sure about: once you've called it, they'll tell you something about the others.</p>`;
    else if (!(i in st.calls)) q('#ttPanel').innerHTML = `<h3>${NAMES[i]} says</h3><p class="tt-claim">“${claim(i)}”</p>
      <div class="tt-call"><button class="btn ok" data-call="0">Honest</button><button class="btn no" data-call="1">Fibber</button></div>
      <div class="tt-pencil">Just a hunch? Pencil it: <button data-pen="0" aria-pressed="${st.pen[i] === 0}">H?</button><button data-pen="1" aria-pressed="${st.pen[i] === 1}">F?</button></div>`;
    else q('#ttPanel').innerHTML = `<h3>${NAMES[i]} is ${fib(i) ? 'a fibber' : 'honest'}${st.calls[i] === 'x' ? ' and fooled you' : ''}</h3>
      <p><b>“${claim(i)}”</b> <b class="${fib(i) ? 'tt-false' : 'tt-true'}">${fib(i) ? 'False.' : 'True.'}</b> ${story(i)}</p>
      <div class="tt-say"><b>${NAMES[i]} also says${fib(i) ? ', so believe the opposite' : ''}</b>“${say(told(i))}”</div>`;

    q('#ttTold').innerHTML = known.length && !st.done ? `<h2 class="sect">What you've been told</h2><div class="card tt-list">${known.map(x => `<button data-look="${x}"><b>${NAMES[x]}</b><span>${fib(x) ? `<b class="tt-false">Not true:</b> <s>${say(told(x))}</s>` : say(told(x))}</span></button>`).join('')}</div>` : '';
    q('#ttOpen').innerHTML = st.done
      ? `<h2 class="sect">The full story</h2><div class="card tt-list">${ALL.map(x => `<button data-look="${x}"><b>${NAMES[x]}</b><span>${claim(x)} <b class="${fib(x) ? 'tt-false' : 'tt-true'}">${fib(x) ? 'False.' : 'True.'}</b> ${story(x)}</span></button>`).join('')}</div>`
      : `<h2 class="sect">Claims still open</h2><div class="card tt-list">${ALL.filter(x => !(x in st.calls)).map(x => `<button data-look="${x}"><b>${NAMES[x]}</b><span>${claim(x)}</span></button>`).join('')}</div>`;
    q('#ttHelp').hidden = st.done;
    q('#ttNote').textContent = note;
    if (st.done && !q('#ttEnd').firstChild) {
      const n = v => Object.values(st.calls).filter(x => x === v).length, x = n('x');
      q('#ttEnd').innerHTML = `<div class="card center" style="margin:12px 0"><h2 style="font-size:26px">${x === 0 ? 'Nobody fooled you' : x < 3 ? 'Pretty good ears' : 'They had you going'}</h2>
        <p class="muted">${n('l')} by logic, ${n('k')} by knowledge, ${x} fooled you${st.hints ? `, ${st.hints} hint${st.hints > 1 ? 's' : ''}` : ''}.</p>
        <button class="btn wide" id="ttHome">Back to today</button></div>`;
      q('#ttHome').onclick = onExit;
    }
  }

  function look(i, jump) {
    sel = i; note = ''; refs = i in st.calls ? about(told(i)) : []; draw();
    if (jump) window.scrollTo({ top: 0 });
    // keep the Honest and Fibber buttons on screen, on small phones too
    q('#ttPanel').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
  function call(guess) {
    const i = sel;
    if (st.done || i == null || i in st.calls) return;
    const sure = provable().includes(i), right = guess === (fib(i) ? 1 : 0);
    st.calls[i] = right ? (sure ? 'l' : 'k') : 'x';
    delete st.pen[i];
    hinted = null; refs = about(told(i));
    note = right ? (sure ? 'Proved by logic.' : 'You knew that one.') : `${NAMES[i]} fooled you.`;
    if (called().length === 12) { st.done = true; note = ''; if (!Object.values(st.calls).includes('x')) confetti(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
    store.save(); fresh = i; draw(); fresh = null;
  }
  function hint() {
    if (hinted != null && !(hinted in st.calls)) {
      const use = evidence(hinted);
      sel = hinted; refs = [hinted, ...use]; hinted = null; st.hints++;
      note = use.length ? `${use.length > 1 ? 'Put together' : 'Look again at'} what ${use.map(x => NAMES[x]).join(', ').replace(/, ([^,]*)$/, ' and $1')} said, and remember there are ${P.n} fibbers.` : 'Count the fibbers.';
    } else {
      const can = provable();
      if (!can.length) { note = 'Nobody can be proved yet. Call someone whose claim you\'re sure about.'; draw(); return; }
      hinted = can.map(i => [evidence(i).length, i]).sort((a, b) => a[0] - b[0])[0][1];
      sel = hinted; refs = []; st.hints++;
      note = `${NAMES[hinted]} can be proved right now. Tap again to see whose words you need.`;
    }
    store.save(); draw();
  }

  q('#ttBoard').onclick = e => { const b = e.target.closest('[data-i]'); if (b) look(+b.dataset.i); };
  q('#ttTold').onclick = q('#ttOpen').onclick = e => { const b = e.target.closest('[data-look]'); if (b) look(+b.dataset.look, true); };
  q('#ttPanel').onclick = e => {
    const c = e.target.closest('[data-call]'), p = e.target.closest('[data-pen]');
    if (c) call(+c.dataset.call);
    else if (p) { const v = +p.dataset.pen; if (st.pen[sel] === v) delete st.pen[sel]; else st.pen[sel] = v; store.save(); draw(); }
  };
  q('#ttHelp').onclick = hint;
  q('#back').onclick = onExit;
  draw();
}

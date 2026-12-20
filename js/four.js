// Four by Four: sort sixteen words into four hidden groups of four. Four mistakes allowed.
import { store, rng, shuffle, esc, confetti, toast } from './util.js';

const COLORS = ['var(--sun)', 'var(--sea)', 'var(--coral)', 'var(--art)'];
const MAX_MISTAKES = 4;

export function fourScore(st) { return st?.done ? { solved: st.solved.length, mistakes: st.mistakes } : null; }

export function renderFour(view, date, puzzle, onExit) {
  const groups = puzzle.groups.map((g, i) => ({ ...g, i }));
  const st = (store.day(date).four ??= { solved: [], mistakes: 0, done: false, tried: [] });
  let order = st.order || shuffle(groups.flatMap(g => g.words), rng('four-' + date));
  st.order = order;
  let sel = new Set();

  const groupOf = w => groups.find(g => g.words.includes(w));
  function draw(shake) {
    const solvedWords = new Set(st.solved.flatMap(i => groups[i].words));
    const left = order.filter(w => !solvedWords.has(w));
    const showAll = st.done;
    const bars = (showAll ? [...st.solved, ...groups.map(g => g.i).filter(i => !st.solved.includes(i))] : st.solved)
      .map(i => groups[i])
      .map(g => `<div class="fbar" style="background:${COLORS[g.lvl - 1] || COLORS[0]}"><b>${esc(g.label)}</b><span>${g.words.map(esc).join(', ')}</span></div>`).join('');
    view.innerHTML = `
      <button class="back" id="back">‹ Today</button>
      <div class="pagehead"><h1>Four by Four</h1><span class="timer">${'●'.repeat(MAX_MISTAKES - st.mistakes)}${'○'.repeat(st.mistakes)}</span></div>
      <p class="muted" style="margin:-8px 0 12px">Find four groups of four. Watch out for words that seem to fit more than one group.</p>
      ${bars}
      ${showAll ? '' : `<div class="fgrid ${shake ? 'shake' : ''}">${left.map(w => `<button class="ftile ${sel.has(w) ? 'on' : ''}" data-w="${esc(w)}">${esc(w)}</button>`).join('')}</div>
      <div class="row" style="margin-top:14px;justify-content:center">
        <button class="btn alt" id="shuf">Shuffle</button>
        <button class="btn alt" id="clear" ${sel.size ? '' : 'disabled'}>Deselect</button>
        <button class="btn" id="submit" ${sel.size === 4 ? '' : 'disabled'}>Submit</button>
      </div>`}
      ${st.done ? `<div class="card center" style="margin-top:14px"><h2 style="font-size:24px">${st.solved.length === 4 ? (st.mistakes ? `Solved with ${st.mistakes} mistake${st.mistakes > 1 ? 's' : ''}` : 'Perfect!') : 'Out of mistakes'}</h2>
        <p class="muted">${st.solved.length === 4 && !st.mistakes ? 'Pretty good. Very good, in fact.' : 'New grid tomorrow.'}</p><button class="btn wide" id="home2">Back to today</button></div>` : ''}`;
    view.querySelector('#back').onclick = onExit;
    view.querySelector('#home2')?.addEventListener('click', onExit);
    if (showAll) return;
    view.querySelector('.fgrid').addEventListener('click', e => {
      const b = e.target.closest('.ftile'); if (!b) return;
      const w = b.dataset.w;
      if (sel.has(w)) sel.delete(w); else if (sel.size < 4) sel.add(w);
      draw();
    });
    view.querySelector('#shuf').onclick = () => { const solvedSet = new Set(st.solved.flatMap(i => groups[i].words)); order = shuffle(order, () => Math.random()); st.order = order; store.save(); draw(); void solvedSet; };
    view.querySelector('#clear').onclick = () => { sel.clear(); draw(); };
    view.querySelector('#submit').onclick = submit;
  }

  function submit() {
    const words = [...sel];
    const key = words.slice().sort().join('|');
    if (st.tried.includes(key)) { toast('You\'ve already tried that one'); return; }
    st.tried.push(key);
    const g = groupOf(words[0]);
    if (words.every(w => groups.find(x => x.words.includes(w)) === g)) {
      st.solved.push(g.i); sel.clear();
      if (st.solved.length === 4) { st.done = true; if (!st.mistakes) confetti(); }
      toast(g.label);
      store.save(); draw();
      return;
    }
    st.mistakes++;
    const counts = groups.map(x => words.filter(w => x.words.includes(w)).length);
    if (Math.max(...counts) === 3) toast('One away…'); else toast('Not a group');
    if (st.mistakes >= MAX_MISTAKES) { st.done = true; }
    store.save(); draw(true);
  }
  draw();
  return () => store.save();
}

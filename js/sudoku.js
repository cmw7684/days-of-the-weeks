// Sudoku screen: tap a square, tap a number. Pencil notes, undo, gentle mistake check.
import { generate } from './sudoku-gen.js';
import { store, heatOf, fmtTime, confetti, esc, toast } from './util.js';

export function sudokuLevel(date) { return heatOf(date).level || 4; }

export function renderSudoku(view, date, onExit) {
  const level = sudokuLevel(date);
  const { puzzle, solution } = generate(date, level);
  const day = store.day(date);
  const st = (day.sudoku ??= { grid: puzzle.slice(), notes: {}, secs: 0, done: false, checks: 0 });
  if (!st.grid || st.grid.length !== 81) st.grid = puzzle.slice();
  let sel = st.grid.findIndex(v => !v);
  let notesMode = false;
  let showErr = false;
  const undo = [];
  let timer;

  view.innerHTML = `
    <button class="back" id="back">‹ Today</button>
    <div class="pagehead"><h1>Sudoku</h1><span class="timer" id="timer">${fmtTime(st.secs)}</span></div>
    <p class="muted" style="margin:-8px 0 14px">${esc(heatOf(date).name)}: ${puzzle.filter(Boolean).length} numbers to start</p>
    <div class="sgrid" id="grid" role="grid" aria-label="Sudoku grid"></div>
    <div class="pad" id="pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button data-n="${n}" aria-label="${n}">${n}</button>`).join('')}</div>
    <div class="tools">
      <button id="notes" aria-pressed="false">Notes</button>
      <button id="erase">Erase</button>
      <button id="undo">Undo</button>
      <button id="check">Check</button>
    </div>
    <div id="doneBox"></div>`;

  const gridEl = view.querySelector('#grid');
  const cells = [];
  for (let i = 0; i < 81; i++) {
    const b = document.createElement('button');
    const r = Math.floor(i / 9), c = i % 9;
    if (c === 2 || c === 5) b.classList.add('c3');
    if (r === 2 || r === 5) b.classList.add('r3');
    if (puzzle[i]) b.classList.add('given');
    b.dataset.i = i;
    cells.push(b); gridEl.append(b);
  }

  const peers = i => {
    const r = Math.floor(i / 9), c = i % 9, br = r - r % 3, bc = c - c % 3;
    return j => Math.floor(j / 9) === r || j % 9 === c || (Math.floor(j / 27) === br / 3 && Math.floor((j % 9) / 3) === bc / 3);
  };

  function draw() {
    const isPeer = sel >= 0 ? peers(sel) : () => false;
    const selVal = sel >= 0 ? st.grid[sel] : 0;
    const counts = Array(10).fill(0);
    st.grid.forEach(v => v && counts[v]++);
    cells.forEach((b, i) => {
      const v = st.grid[i];
      b.classList.toggle('sel', i === sel);
      b.classList.toggle('peer', i !== sel && isPeer(i));
      b.classList.toggle('same', i !== sel && !!v && v === selVal);
      b.classList.toggle('err', showErr && !!v && !puzzle[i] && v !== solution[i]);
      const n = st.notes[i];
      if (v) b.textContent = v;
      else if (n?.length) b.innerHTML = `<span class="notes">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(k => `<span>${n.includes(k) ? k : ''}</span>`).join('')}</span>`;
      else b.textContent = '';
      b.setAttribute('aria-label', `Row ${Math.floor(i / 9) + 1}, column ${i % 9 + 1}${v ? ', ' + v : ', empty'}`);
    });
    view.querySelectorAll('#pad button').forEach(b => b.classList.toggle('used', counts[b.dataset.n] >= 9));
  }

  function place(n) {
    if (st.done || sel < 0 || puzzle[sel]) return;
    undo.push([sel, st.grid[sel], (st.notes[sel] || []).slice()]);
    if (notesMode && n) {
      const set = new Set(st.notes[sel] || []);
      set.has(n) ? set.delete(n) : set.add(n);
      st.notes[sel] = [...set].sort();
      st.grid[sel] = 0;
    } else {
      st.grid[sel] = st.grid[sel] === n ? 0 : n;
      if (n) {
        delete st.notes[sel];
        // tidy pencil marks of that number in the row, column and box
        const isPeer = peers(sel);
        for (const k in st.notes) if (isPeer(+k)) st.notes[k] = st.notes[k].filter(x => x !== n);
      }
    }
    showErr = false;
    store.save(); draw(); checkDone();
  }

  function checkDone() {
    if (st.grid.every((v, i) => v === solution[i])) {
      st.done = true; clearInterval(timer); store.save();
      confetti();
      view.querySelector('#doneBox').innerHTML = `
        <div class="card center" style="margin-top:16px">
          <h2 style="font-size:26px">Solved in ${fmtTime(st.secs)}</h2>
          <p class="muted">${st.checks ? `You used Check ${st.checks} time${st.checks > 1 ? 's' : ''}.` : 'No checks needed. Pretty good!'}</p>
          <button class="btn wide" id="home2">Back to today</button>
        </div>`;
      view.querySelector('#home2').onclick = onExit;
    }
  }

  gridEl.addEventListener('click', e => { const b = e.target.closest('button'); if (b) { sel = +b.dataset.i; draw(); } });
  view.querySelector('#pad').addEventListener('click', e => { const b = e.target.closest('button'); if (b) place(+b.dataset.n); });
  view.querySelector('#erase').onclick = () => { if (sel >= 0 && !puzzle[sel]) { undo.push([sel, st.grid[sel], (st.notes[sel] || []).slice()]); st.grid[sel] = 0; delete st.notes[sel]; store.save(); draw(); } };
  view.querySelector('#undo').onclick = () => { const u = undo.pop(); if (!u || st.done) return; const [i, v, n] = u; st.grid[i] = v; if (n.length) st.notes[i] = n; else delete st.notes[i]; sel = i; store.save(); draw(); };
  view.querySelector('#notes').onclick = e => { notesMode = !notesMode; e.currentTarget.classList.toggle('on', notesMode); e.currentTarget.setAttribute('aria-pressed', notesMode); };
  view.querySelector('#check').onclick = () => {
    if (st.done) return;
    st.checks++; showErr = true; store.save(); draw();
    const wrong = st.grid.filter((v, i) => v && !puzzle[i] && v !== solution[i]).length;
    toast(wrong ? `${wrong} square${wrong > 1 ? 's' : ''} not right yet (in red)` : 'All good so far');
  };
  view.querySelector('#back').onclick = onExit;

  const keys = e => {
    if (e.key >= '1' && e.key <= '9') place(+e.key);
    else if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') place(0);
    else if (e.key.startsWith('Arrow')) {
      e.preventDefault();
      const d = { ArrowUp: -9, ArrowDown: 9, ArrowLeft: -1, ArrowRight: 1 }[e.key];
      sel = Math.min(80, Math.max(0, (sel < 0 ? 0 : sel) + d)); draw();
    }
  };
  document.addEventListener('keydown', keys);

  const tick = () => { if (!document.hidden && !st.done) { st.secs++; view.querySelector('#timer').textContent = fmtTime(st.secs); if (st.secs % 5 === 0) store.save(); } };
  if (!st.done) timer = setInterval(tick, 1000);
  draw();
  if (st.done) checkDone();

  return () => { clearInterval(timer); document.removeEventListener('keydown', keys); store.save(); };
}

// Element of the Day: guess the mystery element in six tries.
import { ELEMENTS, TYPE_NAMES } from './elements.js';
import { store, rng, heatOf, esc, confetti, toast } from './util.js';
import { pickerHtml, bindPicker } from './picker.js';

const MAX = 6;
const byZ = z => ELEMENTS[z - 1];
const COMMON = new Set([47, 50, 53, 74, 78, 79, 80, 82, 92, 94, 86, 55, 56]);

// Easier days use familiar elements; Friday and Saturday can be anything up to lawrencium.
export function elementOfDay(date) {
  const lvl = heatOf(date).level || 4;
  const pool = ELEMENTS.filter(([z]) =>
    lvl <= 2 ? z <= 36 || COMMON.has(z) :
    lvl <= 4 ? z <= 56 || (z >= 72 && z <= 83) || COMMON.has(z) :
    z <= 103);
  const r = rng('element-' + date);
  return pool[Math.floor(r() * pool.length)][0];
}

export function elementScore(st) { return st?.done ? (st.won ? st.guesses.length : 'X') : null; }

function clues(gz, az) {
  const g = byZ(gz), a = byZ(az);
  const out = [];
  // atomic number
  out.push(gz === az ? ['ok', String(g[0])] : [Math.abs(gz - az) <= 5 ? 'near' : 'no', `${g[0]} ${az > gz ? '↑' : '↓'}`]);
  // group
  if (g[3] && a[3]) out.push(g[3] === a[3] ? ['ok', `G${g[3]}`] : [Math.abs(g[3] - a[3]) <= 2 ? 'near' : 'no', `G${g[3]} ${a[3] > g[3] ? '→' : '←'}`]);
  else out.push(!g[3] && !a[3] ? ['ok', 'f-block'] : ['no', g[3] ? `G${g[3]}` : 'f-block']);
  // period
  out.push(g[4] === a[4] ? ['ok', `P${g[4]}`] : [Math.abs(g[4] - a[4]) === 1 ? 'near' : 'no', `P${g[4]} ${a[4] > g[4] ? '↓' : '↑'}`]);
  out.push([g[5] === a[5] ? 'ok' : 'no', TYPE_NAMES[g[5]]]);
  out.push([g[6] === a[6] ? 'ok' : 'no', g[6][0].toUpperCase() + g[6].slice(1)]);
  return out;
}

function tableHtml(guesses, answer, done) {
  const cells = [];
  for (const [z, sym, , grp, per] of ELEMENTS) {
    let row = per, col = grp;
    if (!grp) { row = per === 6 ? 8.5 : 9.5; col = 3 + (z - (per === 6 ? 57 : 89)); }
    const cls = done && z === answer ? 'ans' : guesses.includes(z) ? 'tried' : '';
    cells.push(`<span class="pt ${cls}" style="grid-row:${Math.floor(row * 2)}/span 2;grid-column:${col}" title="${sym}">${cls ? sym : ''}</span>`);
  }
  return `<div class="ptable" aria-hidden="true">${cells.join('')}</div>`;
}

export function renderElement(view, date, onExit) {
  const answer = elementOfDay(date);
  const st = (store.day(date).element ??= { guesses: [], done: false, won: false });
  const lvl = heatOf(date);

  function draw() {
    const rows = st.guesses.map(z => {
      const [num, ...rest] = clues(z, answer);
      return `<tr><th>${esc(byZ(z)[1])}<small>${esc(byZ(z)[2])}</small></th>${[num, ...rest].map(([c, t]) => `<td class="${c}">${esc(t)}</td>`).join('')}</tr>`;
    }).join('');
    const a = byZ(answer);
    view.innerHTML = `
      <button class="back" id="back">‹ Today</button>
      <div class="pagehead"><h1>Element of the Day</h1><span class="timer">${st.guesses.length}/${MAX}</span></div>
      <p class="muted" style="margin:-8px 0 12px">Guess the mystery element. Each guess tells you which way to go: ↑ higher atomic number, → further right, ↓ lower down the table. Amber means close.</p>
      ${tableHtml(st.guesses, answer, st.done)}
      <div class="scroll"><table class="clues"><thead><tr><th>Guess</th><th>No.</th><th>Group</th><th>Period</th><th>Type</th><th>State</th></tr></thead><tbody>${rows || '<tr><td colspan="6" class="muted" style="text-align:center;padding:14px">Your guesses appear here</td></tr>'}</tbody></table></div>
      ${st.done ? `<div class="card center" style="margin-top:14px">
          <div class="big-sym">${esc(a[1])}</div><h2 style="font-size:24px">${esc(a[2])}</h2>
          <p class="muted">Atomic number ${a[0]} · ${a[3] ? 'group ' + a[3] : 'f-block'}, period ${a[4]} · ${TYPE_NAMES[a[5]]}</p>
          <p><b>${st.won ? (st.guesses.length === 1 ? 'First guess. Show-off.' : `Got it in ${st.guesses.length}.`) : 'Not this time.'}</b> ${esc(lvl.name)} day.</p>
          <button class="btn wide" id="home2">Back to today</button></div>`
        : `<div style="margin-top:14px">${pickerHtml('Type an element or symbol…', 'Your guess')}</div>`}`;
    view.querySelector('#back').onclick = onExit;
    view.querySelector('#home2')?.addEventListener('click', onExit);
    if (!st.done) {
      bindPicker(view, ELEMENTS.map(([z, sym, name]) => ({ label: `${name} (${sym})`, value: z, keys: [sym, name] })), z => {
        st.guesses.push(z);
        if (z === answer) { st.done = true; st.won = true; confetti(); }
        else if (st.guesses.length >= MAX) { st.done = true; }
        else toast(`${byZ(z)[2]}: not it`);
        store.save(); draw();
      }, z => st.guesses.includes(z));
    }
  }
  draw();
  return () => store.save();
}

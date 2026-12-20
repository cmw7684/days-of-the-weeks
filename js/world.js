// Where in the World: name the country from its outline. Wrong guesses show how far off and which way.
import { store, rng, heatOf, esc, confetti, toast } from './util.js';
import { pickerHtml, bindPicker } from './picker.js';

const MAX = 6;
let cache = null;
export const loadWorld = () => (cache ??= fetch('content/world.json').then(r => r.json()));

export function countryOfDay(date, world) {
  const lvl = heatOf(date).level || 4;
  const ans = world.filter(c => c.ans);
  const cap = [0, 45, 70, 95, 120, 168, 168][lvl];
  const pool = ans.filter(c => c.rank <= cap && (lvl >= 5 || c.rank > 0));
  return pool[Math.floor(rng('world-' + date)() * pool.length)];
}
export function worldScore(st) { return st?.done ? (st.won ? st.guesses.length : 'X') : null; }

const rad = d => d * Math.PI / 180;
function distKm([la1, lo1], [la2, lo2]) {
  const a = Math.sin(rad(la2 - la1) / 2) ** 2 + Math.cos(rad(la1)) * Math.cos(rad(la2)) * Math.sin(rad(lo2 - lo1) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(a));
}
function bearing([la1, lo1], [la2, lo2]) {
  const y = Math.sin(rad(lo2 - lo1)) * Math.cos(rad(la2));
  const x = Math.cos(rad(la1)) * Math.sin(rad(la2)) - Math.sin(rad(la1)) * Math.cos(rad(la2)) * Math.cos(rad(lo2 - lo1));
  return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
}
const ARROWS = ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'];
const NAMES = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];

export async function renderWorld(view, date, onExit) {
  view.innerHTML = '<p class="loading">Spinning the globe…</p>';
  const world = await loadWorld();
  const target = countryOfDay(date, world);
  const st = (store.day(date).world ??= { guesses: [], done: false, won: false });
  const find = n => world.find(c => c.n === n);

  function draw() {
    const rows = st.guesses.map(n => {
      const c = find(n);
      if (n === target.n) return `<li class="wg ok"><b>${esc(n)}</b><span>Got it!</span></li>`;
      const km = distKm(c.c, target.c), b = Math.round(bearing(c.c, target.c) / 45) % 8;
      const pct = Math.max(0, Math.round(100 - km / 200));
      return `<li class="wg ${km < 1500 ? 'near' : ''}"><b>${esc(n)}</b><span>${Math.round(km / 1.609).toLocaleString('en-GB')} mi</span><span aria-label="${NAMES[b]}">${ARROWS[b]}</span><span>${pct}%</span></li>`;
    }).join('');
    view.innerHTML = `
      <button class="back" id="back">‹ Today</button>
      <div class="pagehead"><h1>Where in the World</h1><span class="timer">${st.guesses.length}/${MAX}</span></div>
      <div class="card wshape"><svg viewBox="0 0 100 100" role="img" aria-label="Outline of the mystery country"><path d="${target.p}" fill-rule="evenodd"/></svg></div>
      <p class="muted" style="margin:10px 0">Each wrong guess shows the distance and direction to the mystery country (centre to centre), and how close you are.</p>
      <ol class="wlist">${rows}</ol>
      ${st.done ? `<div class="card center"><h2 style="font-size:24px">${esc(target.n)}</h2>
          <p><b>${st.won ? (st.guesses.length === 1 ? 'Straight away. Impressive.' : `Got it in ${st.guesses.length}.`) : 'Not this time.'}</b></p>
          <button class="btn wide" id="home2">Back to today</button></div>`
        : pickerHtml('Type a country…', 'Your guess')}`;
    view.querySelector('#back').onclick = onExit;
    view.querySelector('#home2')?.addEventListener('click', onExit);
    if (!st.done) {
      bindPicker(view, world.map(c => ({ label: c.n, value: c.n, keys: c.a })), n => {
        st.guesses.push(n);
        if (n === target.n) { st.done = true; st.won = true; confetti(); }
        else if (st.guesses.length >= MAX) st.done = true;
        else toast('Not that one');
        store.save(); draw();
      }, n => st.guesses.includes(n));
    }
  }
  draw();
  return () => store.save();
}

// Pin the Year: put five events in date order, earliest first.
import { store, rng, shuffle, esc, confetti } from './util.js';

export function yearsScore(st) { return st?.done ? st.score : null; }

export function renderYears(view, date, events, onExit) {
  const st = (store.day(date).years ??= { order: null, done: false, score: 0 });
  if (!st.order || st.order.length !== events.length) st.order = shuffle(events.map((_, i) => i), rng('years-' + date));
  const correct = events.map((e, i) => i).sort((a, b) => events[a].y - events[b].y || a - b);

  function draw() {
    view.innerHTML = `
      <button class="back" id="back">‹ Today</button>
      <div class="pagehead"><h1>Pin the Year</h1></div>
      <p class="muted" style="margin:-8px 0 12px">Put these in order, earliest at the top. Use the arrows to move them, then lock in.</p>
      <ol class="yl">${st.order.map((ix, pos) => {
        const e = events[ix];
        const right = st.done && correct[pos] === ix;
        return `<li class="card yi ${st.done ? (right ? 'right' : 'wrong') : ''}">
          <div class="yt">${esc(e.e)}${st.done ? `<div class="yy">${e.y}${right ? '' : ` · should be ${ordinal(correct.indexOf(ix) + 1)}`}</div>` : ''}</div>
          ${st.done ? '' : `<div class="ya"><button data-mv="-1" data-p="${pos}" aria-label="Move up" ${pos ? '' : 'disabled'}>▲</button><button data-mv="1" data-p="${pos}" aria-label="Move down" ${pos < st.order.length - 1 ? '' : 'disabled'}>▼</button></div>`}
        </li>`;
      }).join('')}</ol>
      ${st.done ? `<div class="card center"><h2 style="font-size:24px">${st.score} out of ${events.length} in the right place</h2>
        <p class="muted">${st.score === events.length ? 'A historian\'s eye.' : 'New dates tomorrow.'}</p><button class="btn wide" id="home2">Back to today</button></div>`
        : '<button class="btn sun wide" id="lock">Lock in my order</button>'}`;
    view.querySelector('#back').onclick = onExit;
    view.querySelector('#home2')?.addEventListener('click', onExit);
    view.querySelector('#lock')?.addEventListener('click', () => {
      st.done = true;
      st.score = st.order.filter((ix, pos) => correct[pos] === ix || events[correct[pos]].y === events[ix].y).length;
      if (st.score === events.length) confetti();
      store.save(); draw();
    });
    view.querySelectorAll('[data-mv]').forEach(b => (b.onclick = () => {
      const p = +b.dataset.p, q = p + +b.dataset.mv;
      [st.order[p], st.order[q]] = [st.order[q], st.order[p]];
      store.save(); draw();
      view.querySelector(`[data-p="${q}"][data-mv="${b.dataset.mv}"]`)?.focus();
    }));
  }
  draw();
  return () => store.save();
}
const ordinal = n => n + (['th', 'st', 'nd', 'rd'][(n % 100 >> 3 ^ 1 && n % 10) || 0] || 'th');

// Daily cryptic: five standalone clues, with hints and a "how it works" for each.
import { store, esc, toast, confetti } from './util.js';

const clean = s => s.toUpperCase().replace(/[^A-Z]/g, '');

function clueHtml(c, i, st) {
  const status = st.status[i];
  const hints = st.hints[i] || 0;
  let text = esc(c.clue);
  if (hints >= 1 && c.d) {
    const d = esc(c.d);
    const at = text.indexOf(d);
    if (at >= 0) text = text.slice(0, at) + `<u>${d}</u>` + text.slice(at + d.length);
  }
  const ans = clean(c.a);
  const done = status === 'solved' || status === 'revealed';
  const hintLabel = ['Hint: definition', 'Hint: first letter', 'Show answer'][Math.min(hints, 2)];
  return `
  <div class="card clue" data-i="${i}">
    <div class="ct"><span class="num">${i + 1}</span>${text} <span class="muted">${esc(c.e)}</span></div>
    ${hints >= 1 && !done ? `<div class="letters">The underlined part is the definition.${hints >= 2 ? ` It starts with <b>${ans[0]}</b>.` : ''}</div>` : ''}
    <input id="cr${i}" aria-label="Answer to clue ${i + 1}" autocomplete="off" autocorrect="off" autocapitalize="characters" spellcheck="false"
      maxlength="${c.a.length + 4}" placeholder="${ans.length} letters" value="${esc(done ? c.a.toUpperCase() : (st.entries[i] || ''))}"
      class="${status === 'solved' ? 'right' : ''}" ${done ? 'readonly' : ''}>
    ${done ? `
      <div class="explain"><b>${status === 'solved' ? (hints ? 'Solved with a hint.' : 'Solved!') : 'Answer shown.'}</b> ${esc(c.x)}</div>` : `
      <div class="acts">
        <button class="btn" data-act="check">Check</button>
        <button class="btn alt" data-act="hint">${hintLabel}</button>
      </div>`}
  </div>`;
}

export function crypticScore(st, n) {
  return { solved: (st?.status || []).filter(s => s === 'solved').length, total: n };
}

export function renderCryptic(view, date, clues, onExit) {
  const root = document.createElement('div');
  view.replaceChildren(root);
  const day = store.day(date);
  const st = (day.cryptic ??= { entries: [], hints: [], status: [] });

  function draw(focus) {
    const sc = crypticScore(st, clues.length);
    const finished = clues.every((_, i) => st.status[i]);
    root.innerHTML = `
      <button class="back" id="back">‹ Today</button>
      <div class="pagehead"><h1>Cryptic</h1><span class="timer">${sc.solved}/${clues.length}</span></div>
      <p class="muted" style="margin:-8px 0 14px">Each clue has a definition at one end and wordplay for the same answer. Spaces and hyphens don't matter.</p>
      ${clues.map((c, i) => clueHtml(c, i, st)).join('')}
      ${finished ? `<div class="card center"><h2 style="font-size:24px">${sc.solved} out of ${clues.length}</h2><p class="muted">${sc.solved === clues.length ? 'Clean sweep. If you\'re gonna have one, have a big one.' : 'New clues tomorrow.'}</p><button class="btn wide" id="home2">Back to today</button></div>` : ''}`;
    root.querySelector('#back').onclick = onExit;
    root.querySelector('#home2')?.addEventListener('click', onExit);
    if (focus != null) root.querySelector(`.clue[data-i="${focus}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  root.addEventListener('input', e => {
    const m = e.target.id?.match(/^cr(\d+)$/);
    if (m) { st.entries[+m[1]] = e.target.value; e.target.classList.remove('wrong'); store.save(); }
  });
  root.addEventListener('keydown', e => {
    const m = e.target.id?.match(/^cr(\d+)$/);
    if (m && e.key === 'Enter') { e.preventDefault(); check(+m[1]); }
  });
  root.addEventListener('click', e => {
    const b = e.target.closest('button[data-act]');
    if (!b) return;
    const i = +b.closest('.clue').dataset.i;
    if (b.dataset.act === 'check') check(i);
    else hint(i);
  });

  function check(i) {
    const input = root.querySelector('#cr' + i);
    const guess = clean(input.value);
    const ans = clean(clues[i].a);
    if (!guess) { toast('Type an answer first'); return; }
    if (guess.length !== ans.length) { toast(`That's ${guess.length} letters; the answer has ${ans.length}`); return; }
    if (guess === ans) {
      st.status[i] = 'solved'; store.save();
      if (clues.every((_, k) => st.status[k] === 'solved')) confetti();
      draw(i);
    } else {
      input.classList.remove('wrong'); void input.offsetWidth; input.classList.add('wrong');
      toast('Not quite');
    }
  }
  function hint(i) {
    st.hints[i] = (st.hints[i] || 0) + 1;
    if (st.hints[i] >= 3) st.status[i] = 'revealed';
    store.save(); draw(i);
  }

  draw();
  return () => store.save();
}

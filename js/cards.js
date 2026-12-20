// Card-style questions: read it, say your answer out loud, flip, then be honest.
import { cat, esc } from './util.js';

export function cardHtml(item, { tag = '', color } = {}) {
  const c = cat(item.c);
  const col = color || c.color;
  const label = item.c === 'fam' ? 'The D-Man Round' : c.name;
  return `
  <div class="flip" id="flip">
    <div class="flip-inner">
      <div class="face">
        <div class="band" style="background:${col}"><span>${esc(label)}</span><span>${esc(tag)}</span></div>
        <div class="body">
          <div class="q">${esc(item.q)}</div>
          <div class="hint">Say your answer out loud, then tap to flip</div>
        </div>
      </div>
      <div class="face back-face">
        <div class="band" style="background:${col}"><span>Answer</span><span>${esc(tag)}</span></div>
        <div class="body">
          <div class="a">${esc(item.a)}</div>
          ${item.s ? `<div class="story">${esc(item.s)}</div>` : ''}
        </div>
      </div>
    </div>
  </div>`;
}

// Wires up one card: tap to flip, then "Got it" / "Missed it".
export function bindCard(root, onMark) {
  const flip = root.querySelector('#flip');
  const marks = root.querySelector('#marks');
  const doFlip = () => {
    if (flip.classList.contains('flipped')) return;
    flip.classList.add('flipped');
    root.querySelector('#flipBtn')?.setAttribute('hidden', '');
    marks.hidden = false;
    marks.querySelector('button').focus({ preventScroll: true });
  };
  flip.addEventListener('click', doFlip);
  root.querySelector('#flipBtn')?.addEventListener('click', doFlip);
  marks.addEventListener('click', e => {
    const b = e.target.closest('button[data-ok]');
    if (b) onMark(b.dataset.ok === '1');
  });
}

export const marksHtml = () => `
  <button class="btn sun wide" id="flipBtn" style="margin-top:16px">Flip the card</button>
  <div class="marks" id="marks" hidden>
    <button class="btn no" data-ok="0">Missed it</button>
    <button class="btn ok" data-ok="1">Got it</button>
  </div>`;

export function progressHtml(marks, total) {
  return `<div class="progress">${Array.from({ length: total }, (_, i) =>
    `<span class="${marks[i] === true ? 'ok' : marks[i] === false ? 'no' : i === marks.length ? 'cur' : ''}"></span>`).join('')}</div>`;
}

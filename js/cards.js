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
          <div class="hint">Type your answer below, or say it out loud and flip</div>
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

// ---------- typed answers: forgiving matching ----------
const STOP = new Set(['the', 'from', 'a', 'an', 'of', 'and', 'in', 'on', 'at', 'to', 'de', 'la', 'le', 'van', 'von', 'about', 'roughly']);
const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/&/g, ' and ').replace(/(\d),(\d)/g, '$1$2').replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim()
  .replace(/^(the|a|an) /, '');
const normN = s => numify(norm(s));
const NUMW = ['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve','thirteen','fourteen','fifteen','sixteen','seventeen','eighteen','nineteen','twenty'];
const numify = s => s.split(' ').map(w => (NUMW.includes(w) ? String(NUMW.indexOf(w)) : w)).join(' ');
const toks = s => norm(s).split(' ').filter(t => t && !STOP.has(t));
function lev(a, b) {
  if (a === b) return 0;
  const m = a.length, n = b.length; if (!m || !n) return m || n;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}
const close = (a, b) => a === b || (Math.min(a.length, b.length) >= 4 && lev(a, b) <= (a.length >= 8 ? 2 : 1));
function candidates(answer, alts = []) {
  const out = new Set();
  for (const raw of [answer, ...alts]) {
    const a = String(raw).replace(/^["“]|["”]$/g, '');
    out.add(a);
    const noParen = a.replace(/\([^)]*\)/g, ' ').trim();
    out.add(noParen);
    for (const m of a.matchAll(/\(([^)]*)\)/g)) out.add(m[1]);
    for (const part of noParen.split(/\s*(?:\/|;|\bor\b|\bby\b)\s*/)) out.add(part);
  }
  return [...out].filter(c => norm(c)).map(c => ({ n: normN(c), raw: c }));
}
// 'yes' = right, 'near' = let them decide, 'no' = wrong
export function judge(guess, answer, alts) {
  const g = normN(guess);
  if (!g) return 'no';
  const gt = g.split(' ').filter(t => t && !STOP.has(t));
  const gNum = g.match(/\d+(\.\d+)?/)?.[0];
  let near = false;
  for (const { n: c, raw } of candidates(answer, alts)) {
    if (g === c) return 'yes';
    const cNum = c.match(/\d+(\.\d+)?/)?.[0];
    if (gNum || cNum) { if (gNum && cNum && gNum === cNum) return 'yes'; if (gNum && cNum) continue; }
    else if (c.length >= 4 && lev(g, c) <= Math.max(1, Math.floor(c.length / 6))) return 'yes';
    const ct = c.split(' ').filter(t => t && !STOP.has(t));
    if (!ct.length || !gt.length) continue;
    const allIn = gt.every(t => ct.some(x => close(t, x)));
    const key = ct[ct.length - 1];
    const hasKey = gt.some(t => close(t, key));
    // a lone surname counts (Achebe, Wren), a lone common word doesn't (football)
    const properKey = new RegExp('\\b' + key.slice(0, 3), 'i').test(raw) && /[A-Z]/.test((raw.match(new RegExp('\\b(' + key.slice(0, 3) + ')', 'i')) || [''])[0]);
    if (allIn && hasKey && (gt.length >= Math.min(2, ct.length) || properKey)) return 'yes';
    if (gt.some(t => ct.some(x => close(t, x)))) near = true;
  }
  return near ? 'near' : 'no';
}

// Wires up one card: type an answer and Check, or just flip; then mark it.
export function bindCard(root, onMark, item) {
  const flip = root.querySelector('#flip');
  const marks = root.querySelector('#marks');
  const verdict = root.querySelector('#verdict');
  const typed = root.querySelector('#typed');
  const input = root.querySelector('#guess');
  const reveal = () => {
    flip.classList.add('flipped');
    root.querySelector('#answerArea')?.setAttribute('hidden', '');
  };
  const doFlip = () => {
    if (flip.classList.contains('flipped')) return;
    reveal();
    marks.hidden = false;
    marks.querySelector('button').focus({ preventScroll: true });
  };
  const check = () => {
    if (flip.classList.contains('flipped')) return;
    const guess = input.value.trim();
    if (!guess) { input.focus(); return; }
    input.blur();
    const v = judge(guess, item?.a, item?.alt);
    reveal();
    verdict.hidden = false;
    const said = `You typed “${guess.replace(/[<>&]/g, '')}”.`;
    if (v === 'yes') {
      verdict.className = 'verdict ok';
      verdict.innerHTML = `<b>That's right!</b> ${said}`;
      typed.innerHTML = `<button class="btn ok wide" data-ok="1">Next</button><button class="link" data-ok="0">Actually, mark it as missed</button>`;
    } else if (v === 'near') {
      verdict.className = 'verdict near';
      verdict.innerHTML = `<b>Close?</b> ${said} You decide.`;
      typed.innerHTML = `<div class="marks" style="margin-top:0"><button class="btn no" data-ok="0">Missed it</button><button class="btn ok" data-ok="1">Got it</button></div>`;
    } else {
      verdict.className = 'verdict no';
      verdict.innerHTML = `<b>Not this time.</b> ${said}`;
      typed.innerHTML = `<button class="btn no wide" data-ok="0">Next</button><button class="link" data-ok="1">Actually, I was right</button>`;
    }
    typed.hidden = false;
    typed.querySelector('button').focus({ preventScroll: true });
  };
  flip.addEventListener('click', () => { if (!input.value.trim()) doFlip(); });
  root.querySelector('#flipBtn')?.addEventListener('click', doFlip);
  root.querySelector('#checkBtn')?.addEventListener('click', check);
  input?.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); check(); } });
  const onClick = e => { const b = e.target.closest('button[data-ok]'); if (b) onMark(b.dataset.ok === '1'); };
  marks.addEventListener('click', onClick);
  typed.addEventListener('click', onClick);
}

export const marksHtml = () => `
  <div id="answerArea">
    <div class="typebox">
      <input id="guess" placeholder="Type your answer" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="done" aria-label="Your answer">
      <button class="btn" id="checkBtn">Check</button>
    </div>
    <button class="btn sun wide" id="flipBtn">Just flip the card</button>
  </div>
  <div id="verdict" class="verdict" hidden></div>
  <div id="typed" class="typed" hidden></div>
  <div class="marks" id="marks" hidden>
    <button class="btn no" data-ok="0">Missed it</button>
    <button class="btn ok" data-ok="1">Got it</button>
  </div>`;

export function progressHtml(marks, total) {
  return `<div class="progress">${Array.from({ length: total }, (_, i) =>
    `<span class="${marks[i] === true ? 'ok' : marks[i] === false ? 'no' : i === marks.length ? 'cur' : ''}"></span>`).join('')}</div>`;
}

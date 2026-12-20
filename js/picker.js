// A type-ahead box for guess games: type a few letters, tap a suggestion (or press Enter).
import { esc } from './util.js';

const norm = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');

export const pickerHtml = (placeholder, label) => `
  <div class="picker">
    <input id="pickIn" placeholder="${esc(placeholder)}" aria-label="${esc(label)}" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="go">
    <div id="pickList" class="pick-list" role="listbox"></div>
  </div>`;

// items: [{ label, value, keys: [extra search words] }]
export function bindPicker(root, items, onPick, isUsed = () => false) {
  const input = root.querySelector('#pickIn');
  const list = root.querySelector('#pickList');
  const prepared = items.map(it => ({ ...it, k: [it.label, ...(it.keys || [])].map(norm) }));
  let matches = [];
  const show = () => {
    const q = norm(input.value);
    if (!q) { list.innerHTML = ''; matches = []; return; }
    matches = prepared.filter(it => !isUsed(it.value) && it.k.some(k => k.startsWith(q)))
      .concat(prepared.filter(it => !isUsed(it.value) && !it.k.some(k => k.startsWith(q)) && it.k.some(k => k.includes(q))))
      .slice(0, 6);
    list.innerHTML = matches.map((m, i) => `<button type="button" data-i="${i}" role="option">${esc(m.label)}</button>`).join('')
      || '<div class="muted" style="padding:8px 12px">No match</div>';
  };
  input.addEventListener('input', show);
  input.addEventListener('keydown', e => { if (e.key === 'Enter' && matches[0]) { e.preventDefault(); pick(matches[0]); } });
  list.addEventListener('click', e => { const b = e.target.closest('button[data-i]'); if (b) pick(matches[+b.dataset.i]); });
  function pick(m) { input.value = ''; list.innerHTML = ''; matches = []; onPick(m.value); }
  return { focus: () => input.focus() };
}

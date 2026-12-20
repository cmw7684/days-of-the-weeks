// Shared helpers: dates, seeded randomness, storage, sharing.

export const CATS = [
  { id: 'geo', name: 'Geography', color: 'var(--geo)', hex: '#0fa3a3' },
  { id: 'ent', name: 'Entertainment', color: 'var(--ent)', hex: '#f25c8a' },
  { id: 'his', name: 'History', color: 'var(--his)', hex: '#d99a12' },
  { id: 'art', name: 'Arts & Literature', color: 'var(--art)', hex: '#7b5cd6' },
  { id: 'sci', name: 'Science & Nature', color: 'var(--sci)', hex: '#3fa34d' },
  { id: 'spo', name: 'Sport & Leisure', color: 'var(--spo)', hex: '#2f8fe0' },
];
export const cat = id => CATS.find(c => c.id === id) || CATS[0];

// Difficulty through the week, Florida style. Sunday is a mixed bag.
export const HEAT = [
  { name: 'Sunday Mix', level: 0 },   // Sun
  { name: 'Breezy', level: 1 },       // Mon
  { name: 'Mild', level: 2 },         // Tue
  { name: 'Warm', level: 3 },         // Wed
  { name: 'Hot', level: 4 },          // Thu
  { name: 'Sweltering', level: 5 },   // Fri
  { name: 'Scorcher', level: 6 },     // Sat
];

// ---------- dates (always local, never UTC) ----------
const pad = n => String(n).padStart(2, '0');
export const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parseYmd = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (s, n) => { const d = parseYmd(s); d.setDate(d.getDate() + n); return ymd(d); };
export function today() {
  const o = store.get().dateOverride;
  return o || ymd(new Date());
}
export const dow = s => parseYmd(s).getDay();
export const heatOf = s => HEAT[dow(s)];
export const prettyDate = (s, long) => parseYmd(s).toLocaleDateString('en-GB',
  long ? { weekday: 'long', day: 'numeric', month: 'long' } : { weekday: 'short', day: 'numeric', month: 'short' });

// ---------- seeded randomness (same puzzle for everyone on a given day) ----------
export function hashStr(str) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) { h = Math.imul(h ^ str.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909);
  return (h ^= h >>> 16) >>> 0;
}
export function rng(seed) {
  let a = typeof seed === 'string' ? hashStr(seed) : seed >>> 0;
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const shuffle = (arr, r) => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// ---------- storage ----------
const KEY = 'dotw.v1';
let mem = null;
export const store = {
  get() {
    if (mem) return mem;
    try { mem = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { mem = {}; }
    mem.results ??= {}; mem.opp ??= {}; mem.games ??= {};
    return mem;
  },
  save() { try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch { /* private mode: keep in memory */ } },
  day(date) { const s = this.get(); return (s.results[date] ??= {}); },
};

// ---------- encoding for links ----------
export const enc = obj => btoa(unescape(encodeURIComponent(JSON.stringify(obj)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const dec = str => { const b = str.replace(/-/g, '+').replace(/_/g, '/'); return JSON.parse(decodeURIComponent(escape(atob(b + '==='.slice((b.length + 3) % 4))))); };
export const appUrl = () => location.origin + location.pathname;

// ---------- UI helpers ----------
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const $ = (sel, root = document) => root.querySelector(sel);
let toastTimer;
export function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
}
export function confetti() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const box = document.createElement('div'); box.className = 'confetti';
  const cols = CATS.map(c => c.hex).concat('#ffc53d', '#ff5a5f');
  box.innerHTML = Array.from({ length: 60 }, () =>
    `<i style="left:${Math.random() * 100}%;background:${cols[Math.floor(Math.random() * cols.length)]};animation-delay:${Math.random() * .5}s;animation-duration:${1.4 + Math.random()}s"></i>`).join('');
  document.body.append(box); setTimeout(() => box.remove(), 3000);
}

// Share via the phone's share sheet (WhatsApp etc.), falling back to copying.
export async function shareText(text, url) {
  const full = url ? `${text}\n${url}` : text;
  if (navigator.share) {
    try { await navigator.share(url ? { text, url } : { text }); return 'shared'; }
    catch (e) { if (e && e.name === 'AbortError') return 'cancelled'; }
  }
  try { await navigator.clipboard.writeText(full); toast('Copied. Paste it into WhatsApp.'); return 'copied'; }
  catch { return showCopyBox(full); }
}
function showCopyBox(text) {
  const v = $('#view');
  const box = document.createElement('div'); box.className = 'card'; box.style.marginTop = '16px';
  box.innerHTML = `<p><b>Copy this and send it:</b></p><textarea readonly rows="5" style="width:100%;font:inherit;font-size:15px;border-radius:12px;padding:10px">${esc(text)}</textarea>`;
  v.append(box); box.querySelector('textarea').select();
  return 'manual';
}

export const fmtTime = s => `${Math.floor(s / 60)}:${pad(s % 60)}`;

// A small sun whose rays light up per category (used in Game Night).
export function sunSvg(rayMask = 0, label = '') {
  const rays = CATS.map((c, i) => {
    const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
    const x = 50 + Math.cos(a) * 36, y = 50 + Math.sin(a) * 36;
    const on = rayMask & (1 << i);
    return `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(a * 180 / Math.PI + 90).toFixed(1)})"><path d="M0 -13 L8 6 L-8 6 Z" fill="${on ? c.hex : 'currentColor'}" opacity="${on ? 1 : .15}"/></g>`;
  }).join('');
  return `<svg viewBox="0 0 100 100" role="img" aria-label="${esc(label)}">${rays}<circle cx="50" cy="50" r="22" fill="#ffc53d" stroke="#f5a623" stroke-width="3"/></svg>`;
}

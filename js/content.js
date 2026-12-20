// Loads the day's questions and clues. If a day hasn't been written yet,
// it falls back to a seeded pick from the question pool so the app never goes blank.
import { CATS, rng, shuffle, heatOf } from './util.js';

const cache = {};
async function getJson(path) {
  if (path in cache) return cache[path];
  cache[path] = fetch(path, { cache: 'no-cache' }).then(r => (r.ok ? r.json() : null)).catch(() => null);
  return cache[path];
}

export const loadPool = () => getJson('content/game-pool.json').then(p => p || []);

export async function loadDay(date) {
  const month = date.slice(0, 7);
  const file = await getJson(`content/daily/${month}.json`);
  const day = file?.days?.[date] || {};
  let trivia = day.trivia;
  let cryptic = day.cryptic;
  const title = day.title || '';
  if (!trivia?.length) trivia = await fallbackTrivia(date);
  if (!cryptic?.length) cryptic = await fallbackCryptic(date);
  const four = day.four?.groups?.length === 4 ? day.four : await fallbackOf('four', date);
  const years = day.years?.length ? day.years : await fallbackOf('years', date);
  return { trivia, cryptic, four, years, title, fallback: !day.trivia };
}

async function fallbackTrivia(date) {
  const pool = await loadPool();
  const r = rng('trivia-fallback-' + date);
  const lvl = heatOf(date).level;
  return CATS.map((c, i) => {
    const want = lvl || (i + 1);
    const inCat = pool.filter(q => q.c === c.id);
    const near = inCat.filter(q => Math.abs((q.d || 3) - want) <= 1);
    const pick = shuffle(near.length ? near : inCat, r)[0];
    return pick ? { c: c.id, q: pick.q, a: pick.a, s: pick.s || '' } : null;
  }).filter(Boolean);
}

// Reuse an earlier Four by Four or Pin the Year set until new ones are written.
async function fallbackOf(kind, date) {
  const idx = await getJson('content/daily/index.json');
  const all = [];
  for (const m of idx?.months || []) {
    const f = await getJson(`content/daily/${m}.json`);
    for (const [d, v] of Object.entries(f?.days || {})) if (v[kind] && d < date) all.push(v[kind]);
  }
  return all.length ? shuffle(all, rng(kind + '-fallback-' + date))[0] : null;
}

async function fallbackCryptic(date) {
  // Reuse clues from earlier months, seeded by date, until new ones are written.
  const idx = await getJson('content/daily/index.json');
  const months = idx?.months || [];
  const all = [];
  for (const m of months) {
    const f = await getJson(`content/daily/${m}.json`);
    for (const d of Object.values(f?.days || {})) all.push(...(d.cryptic || []));
  }
  return shuffle(all, rng('cryptic-fallback-' + date)).slice(0, 5);
}

// ---------- the D-Man family round (encrypted, so the public repo doesn't expose it) ----------
const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
export async function unlockFamily(pass) {
  const blob = await getJson('content/family.enc.json');
  if (!blob) throw new Error('missing');
  const norm = pass.trim().toLowerCase().replace(/\s+/g, ' ');
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(norm), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: b64(blob.salt), iterations: blob.iter, hash: 'SHA-256' },
    base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64(blob.iv) }, key, b64(blob.data));
  return JSON.parse(new TextDecoder().decode(plain));
}

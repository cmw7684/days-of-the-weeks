// Talks to the family relay (a small Cloudflare Worker, see worker/) so game turns and
// daily scores move between phones without anyone sending links.
import { store } from './util.js';

// Set once the relay is deployed. Empty means "no relay": the app falls back to WhatsApp links.
export const RELAY = 'https://days-of-the-weeks.weeklyweeks.workers.dev';

export const relayOn = () => !!RELAY;

async function api(path, { method = 'GET', body, timeout = 6000 } = {}) {
  if (!RELAY) throw new Error('no relay');
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeout);
  try {
    const r = await fetch(RELAY + path, { method, signal: ctl.signal, headers: body ? { 'Content-Type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined });
    const data = await r.json().catch(() => ({}));
    return { status: r.status, data };
  } finally { clearTimeout(timer); }
}

const newer = (a, b) => !b || a.n > b.n || (a.n === b.n && ((a.k || 0) > (b.k || 0) || (a.w >= 0 && b.w < 0)));

// Pull every game this player is in, keeping whichever copy is further along.
export async function syncGames() {
  if (!RELAY) return false;
  const me = store.get().player;
  try {
    const { status, data } = await api(`/games?player=${encodeURIComponent(me)}`);
    if (status !== 200) return false;
    const games = store.get().games;
    let changed = false;
    for (const id of data.deleted || []) if (games[id]) { delete games[id]; changed = true; }
    for (const g of data.games || []) {
      const local = games[g.id];
      if (newer(g, local)) { games[g.id] = { ...g, cur: local && local.n === g.n ? local.cur : null }; changed = true; }
      else if (local && newer(local, g)) pushGame(local);
    }
    if (changed) store.save();
    return changed;
  } catch { return false; }
}

export async function pushGame(g) {
  if (!RELAY) return;
  try {
    const { status, data } = await api(`/game/${g.id}`, { method: 'PUT', body: { ...g, cur: null } });
    if (status === 409 && data.game) { store.get().games[g.id] = data.game; store.save(); }
    if (status === 410) { delete store.get().games[g.id]; store.save(); }
  } catch { /* offline: it'll go next time */ }
}

export async function deleteGame(id) {
  const s = store.get();
  delete s.games[id]; store.save();
  if (!RELAY) return true;
  try { return (await api(`/game/${id}`, { method: 'DELETE' })).status === 200; } catch { return false; }
}

export async function postScores(payload) {
  if (!RELAY) return false;
  try { return (await api('/scores', { method: 'POST', body: payload })).status === 200; } catch { return false; }
}

export async function fetchScores(date) {
  if (!RELAY) return false;
  try {
    const { status, data } = await api(`/scores?d=${date}`, { timeout: 4000 });
    if (status !== 200) return false;
    const s = store.get();
    for (const [name, r] of Object.entries(data.scores || {})) if (name !== s.player) (s.opp[name] ??= {})[date] = r;
    store.save();
    return true;
  } catch { return false; }
}

// Turn on "your turn" notifications. iPhone and iPad need the app on the Home Screen (iOS 16.4 or later).
export async function enableNotifications() {
  if (!RELAY) return 'Notifications need the family relay, which isn\'t switched on yet.';
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
    return 'On iPhone, add Days of the Weeks to your Home Screen first, then turn notifications on from the app.';
  }
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') return 'Notifications are off. You can turn them on in Settings → Notifications → Weeks.';
  const reg = await navigator.serviceWorker.ready;
  const { data } = await api('/vapid');
  const key = Uint8Array.from(atob(data.key.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((data.key.length + 3) % 4)), c => c.charCodeAt(0));
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  const me = store.get().player;
  const r = await api('/subscribe', { method: 'POST', body: { player: me, sub: sub.toJSON() } });
  if (r.status !== 200) return 'Couldn\'t save notifications. Try again in a minute.';
  store.get().notify = true; store.save();
  await api('/test-push', { method: 'POST', body: { player: me } }).catch(() => {});
  return 'ok';
}

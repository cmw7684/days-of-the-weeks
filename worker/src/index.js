// Days of the Weeks relay. One Durable Object ("Hub") holds everything for the family:
// Across the Pond games, daily scores, and phones' notification subscriptions.
import { DurableObject } from 'cloudflare:workers';
import { newVapidKeys, sendPush } from './webpush.js';

const ORIGINS = ['https://cmw7684.github.io', 'http://localhost:8765'];
const MAX_BODY = 16 * 1024;

function cors(req, res) {
  const o = req.headers.get('Origin');
  const h = new Headers(res.headers);
  if (o && ORIGINS.includes(o)) h.set('Access-Control-Allow-Origin', o);
  h.set('Access-Control-Allow-Methods', 'GET, PUT, POST, DELETE, OPTIONS');
  h.set('Access-Control-Allow-Headers', 'Content-Type');
  h.set('Vary', 'Origin');
  return new Response(res.body, { status: res.status, headers: h });
}
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
const okName = n => typeof n === 'string' && n.length > 0 && n.length <= 30;
const okId = s => typeof s === 'string' && /^[a-z0-9]{4,16}$/i.test(s);
const okDate = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);

export default {
  async fetch(req, env) {
    if (req.method === 'OPTIONS') return cors(req, new Response(null, { status: 204 }));
    const len = +(req.headers.get('Content-Length') || 0);
    if (len > MAX_BODY) return cors(req, json({ error: 'too big' }, 413));
    const hub = env.HUB.get(env.HUB.idFromName('weeks-family'));
    return cors(req, await hub.fetch(req));
  },
};

export class Hub extends DurableObject {
  async vapid() {
    let v = await this.ctx.storage.get('vapid');
    if (!v) { v = await newVapidKeys(); await this.ctx.storage.put('vapid', v); }
    return v;
  }

  async notify(player, payload) {
    const subs = (await this.ctx.storage.get(`subs:${player}`)) || [];
    if (!subs.length) return 0;
    const vapid = await this.vapid();
    const keep = [];
    let sent = 0;
    for (const sub of subs) {
      try {
        const status = await sendPush(sub, payload, vapid);
        if (status === 404 || status === 410) continue; // subscription gone
        keep.push(sub);
        if (status < 300) sent++;
      } catch { keep.push(sub); }
    }
    if (keep.length !== subs.length) await this.ctx.storage.put(`subs:${player}`, keep);
    return sent;
  }

  async fetch(req) {
    const url = new URL(req.url);
    const path = url.pathname.replace(/\/+$/, '');
    let body = null;
    if (req.method === 'PUT' || req.method === 'POST') {
      const text = await req.text();
      if (text.length > MAX_BODY) return json({ error: 'too big' }, 413);
      try { body = JSON.parse(text); } catch { return json({ error: 'bad json' }, 400); }
    }

    if (path === '' || path === '/health') return json({ ok: true });

    if (path === '/vapid' && req.method === 'GET') return json({ key: (await this.vapid()).publicKey });

    if (path === '/subscribe' && req.method === 'POST') {
      const { player, sub } = body || {};
      if (!okName(player) || !sub?.endpoint || !sub?.keys?.p256dh || !sub?.keys?.auth) return json({ error: 'bad subscription' }, 400);
      const key = `subs:${player}`;
      const subs = ((await this.ctx.storage.get(key)) || []).filter(s => s.endpoint !== sub.endpoint);
      subs.push({ endpoint: sub.endpoint, keys: sub.keys });
      await this.ctx.storage.put(key, subs.slice(-5));
      return json({ ok: true });
    }

    if (path === '/test-push' && req.method === 'POST') {
      if (!okName(body?.player)) return json({ error: 'bad player' }, 400);
      const sent = await this.notify(body.player, { title: 'Days of the Weeks', body: 'Notifications are on. You\'ll hear when it\'s your turn.', url: './#game' });
      return json({ sent });
    }

    // ---- games ----
    const gm = path.match(/^\/game\/([a-z0-9]+)$/i);
    if (gm) {
      const id = gm[1];
      if (!okId(id)) return json({ error: 'bad id' }, 400);
      const key = `game:${id}`;
      const cur = await this.ctx.storage.get(key);
      const deleted = (await this.ctx.storage.get('deleted')) || [];
      if (req.method === 'GET') return cur ? json(cur) : json({ error: 'not found', deleted: deleted.includes(id) }, 404);
      if (req.method === 'DELETE') {
        await this.ctx.storage.delete(key);
        await this.ctx.storage.put('games', ((await this.ctx.storage.get('games')) || []).filter(x => x !== id));
        if (!deleted.includes(id)) await this.ctx.storage.put('deleted', [...deleted, id].slice(-500));
        return json({ ok: true });
      }
      if (req.method === 'PUT') {
        if (deleted.includes(id)) return json({ deleted: true }, 410);
        const g = body;
        if (!g || g.id !== id || !Array.isArray(g.p) || g.p.length !== 2 || !g.p.every(okName) || typeof g.n !== 'number') return json({ error: 'bad game' }, 400);
        // Only accept moves forward: a later turn, or more progress within the same turn.
        if (cur && (g.n < cur.n || (g.n === cur.n && (g.k || 0) < (cur.k || 0) && g.w === cur.w))) return json({ stale: true, game: cur }, 409);
        g.at = Date.now();
        await this.ctx.storage.put(key, g);
        const index = (await this.ctx.storage.get('games')) || [];
        if (!index.includes(id)) { index.push(id); await this.ctx.storage.put('games', index.slice(-200)); }
        const turnPassed = cur && cur.t !== g.t && g.w < 0;
        const won = g.w >= 0 && (!cur || cur.w < 0);
        if (turnPassed) await this.notify(g.p[g.t], { title: 'Your turn in Across the Pond', body: `${g.p[1 - g.t]} has had their go. Over to you!`, url: './#game' });
        if (won) await this.notify(g.p[1 - g.w], { title: 'Across the Pond', body: `${g.p[g.w]} won the game. Rematch?`, url: './#game' });
        if (!cur && g.p[g.t] !== g.p[0]) await this.notify(g.p[g.t], { title: 'New game of Across the Pond', body: `${g.p[0]} has started a game. Your turn!`, url: './#game' });
        return json({ ok: true });
      }
    }

    if (path === '/games' && req.method === 'GET') {
      const player = url.searchParams.get('player');
      if (!okName(player)) return json({ error: 'bad player' }, 400);
      const ids = (await this.ctx.storage.get('games')) || [];
      const all = ids.length ? await this.ctx.storage.get(ids.map(i => `game:${i}`)) : new Map();
      return json({ games: [...all.values()].filter(g => g && g.p.includes(player)), deleted: (await this.ctx.storage.get('deleted')) || [] });
    }

    // ---- daily scores ----
    if (path === '/scores' && req.method === 'POST') {
      const r = body;
      if (!okName(r?.n) || !okDate(r?.d)) return json({ error: 'bad scores' }, 400);
      const key = `scores:${r.d}`;
      const day = (await this.ctx.storage.get(key)) || {};
      const g = v => (v === 'X' || (Number.isInteger(v) && v >= 0 && v <= 10) ? v : null);
      const x = r.x && typeof r.x === 'object' ? {
        e: g(r.x.e), w: g(r.x.w), y: g(r.x.y),
        f: r.x.f && typeof r.x.f === 'object' ? { solved: Math.min(4, +r.x.f.solved || 0), mistakes: Math.min(4, +r.x.f.mistakes || 0) } : null,
      } : null;
      day[r.n] = { n: r.n, d: r.d, t: String(r.t || '').slice(0, 10), s: r.s ?? null, c: r.c ?? 0, x, at: Date.now() };
      await this.ctx.storage.put(key, day);
      return json({ ok: true });
    }
    if (path === '/scores' && req.method === 'GET') {
      const d = url.searchParams.get('d');
      if (!okDate(d)) return json({ error: 'bad date' }, 400);
      return json({ scores: (await this.ctx.storage.get(`scores:${d}`)) || {} });
    }

    return json({ error: 'not found' }, 404);
  }
}

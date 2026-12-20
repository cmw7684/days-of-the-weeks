// Game Night, "Across the Pond": a turn-by-turn trivia board game for players in
// different time zones. Each turn ends with a link you send on WhatsApp; the other
// player opens it, takes their turn and sends one back. No server needed.
import { CATS, cat, rng, store, enc, dec, appUrl, esc, sunSvg, shareText, toast, confetti } from './util.js';
import { loadPool } from './content.js';
import { cardHtml, marksHtml, bindCard } from './cards.js';
import { relayOn, syncGames, pushGame, enableNotifications, deleteGame } from './relay.js';

const ALL = 63; // all six rays
const rays = m => { let n = 0; for (let i = 0; i < 6; i++) if (m & (1 << i)) n++; return n; };
const me = () => store.get().player || 'D-Man';
const otherName = () => (me() === 'D-Man' ? 'C-boy' : 'D-Man');

export function newGame(opp) {
  const id = Math.random().toString(36).slice(2, 8);
  const s = { v: 1, id, p: [me(), opp], t: 0, n: 0, k: 0, r: [0, 0], u: [], L: [], w: -1, cur: null, at: Date.now() };
  saveGame(s);
  return s;
}
function saveGame(s) { s.at = Date.now(); store.get().games[s.id] = s; store.save(); pushGame(s); }
const myTurn = s => s.w < 0 && (s.p[s.t] === me() || !s.p.includes(me()));
const turnLink = s => `${appUrl()}#g=${enc({ ...s, cur: null })}`;

// Accepts a pasted link, or the bare code after #g=
export function importGame(text) {
  const m = String(text).match(/[#?&]g=([A-Za-z0-9_-]+)/) || String(text).trim().match(/^([A-Za-z0-9_-]{20,})$/);
  if (!m) return { error: 'That doesn\'t look like a game link.' };
  let s;
  try { s = dec(m[1]); } catch { return { error: 'That link looks damaged. Ask for it again.' }; }
  if (!s || s.v !== 1 || !s.id) return { error: 'That doesn\'t look like a game link.' };
  const mine = store.get().games[s.id];
  if (mine && (mine.n > s.n || (mine.n === s.n && mine.cur))) return { game: mine, stale: true };
  saveGame(s);
  return { game: s };
}

export async function renderGameList(view, { openGame, onExit }) {
  if (relayOn()) { view.innerHTML = '<p class="loading">Checking for moves…</p>'; await syncGames(); }
  const games = Object.values(store.get().games).sort((a, b) => b.at - a.at);
  view.innerHTML = `
    <button class="back" id="back">‹ Today</button>
    <div class="pagehead"><h1>Across the Pond</h1></div>
    <p class="muted" style="margin-top:-6px">The board game, one turn at a time. Spin, answer, and keep going while you're right. Win a ray for each category, then answer a final question to win. ${relayOn() ? 'When your turn ends, it goes straight to the other player.' : 'When your turn ends, send the link on WhatsApp.'}</p>
    ${relayOn() && !store.get().notify ? '<div class="card" style="margin-bottom:12px"><b>Know when it\'s your go</b><p class="muted" style="margin:6px 0 10px">Get a notification as soon as the other player has had their turn.</p><button class="btn wide" id="notifyOn">Turn on notifications</button></div>' : ''}
    <ul class="games">${games.length ? games.map(s => {
      const opp = s.p.find(n => n !== me()) || s.p[1];
      const status = s.w >= 0 ? `${esc(s.p[s.w])} won` : myTurn(s) ? 'Your turn' : `Waiting for ${esc(s.p[s.t])}`;
      return `<li><button class="tile" data-id="${esc(s.id)}" style="grid-template-columns:56px minmax(0,1fr) auto">
        <span class="ico" style="background:var(--sun);color:var(--ink)">${sunSvg(s.r[s.p.indexOf(me())] ?? s.r[0])}</span>
        <span><h3>vs ${esc(opp)}</h3><p>${rays(s.r[0])}–${rays(s.r[1])} rays · turn ${s.n + 1}</p></span>
        <span class="st ${myTurn(s) ? '' : 'done'}">${status}</span></button></li>`;
    }).join('') : '<li class="card muted">No games yet. Start one, or paste a link someone sent you.</li>'}</ul>
    <div class="row" style="margin-top:16px"><button class="btn sun" id="new">New game</button><button class="btn alt" id="paste">Paste a turn</button></div>
    <div id="extra"></div>`;
  view.querySelector('#back').onclick = onExit;
  view.querySelector('#notifyOn')?.addEventListener('click', async e => {
    e.currentTarget.disabled = true;
    const r = await enableNotifications().catch(() => 'Something went wrong. Try again later.');
    if (r === 'ok') { toast('Notifications on'); e.currentTarget.closest('.card').remove(); } else { toast(r); e.currentTarget.disabled = false; }
  });
  view.querySelectorAll('[data-id]').forEach(b => (b.onclick = () => openGame(b.dataset.id)));
  view.querySelector('#new').onclick = () => {
    const x = view.querySelector('#extra');
    x.innerHTML = `<div class="card" style="margin-top:16px"><div class="field"><label for="opp">Who are you playing?</label><input id="opp" value="${esc(otherName())}" autocomplete="off"></div><button class="btn wide" id="go">Start game, you go first</button></div>`;
    x.querySelector('#go').onclick = () => { const n = x.querySelector('#opp').value.trim() || otherName(); openGame(newGame(n).id); };
    x.querySelector('#opp').focus();
  };
  view.querySelector('#paste').onclick = async () => {
    try {
      const t = await navigator.clipboard.readText();
      const res = importGame(t);
      if (res.game) { openGame(res.game.id); return; }
    } catch { /* fall through to the manual box */ }
    const x = view.querySelector('#extra');
    x.innerHTML = `<div class="card" style="margin-top:16px"><div class="field"><label for="lnk">Paste the link from WhatsApp</label><textarea id="lnk" rows="3"></textarea></div><button class="btn wide" id="imp">Open turn</button></div>`;
    x.querySelector('#imp').onclick = () => {
      const res = importGame(x.querySelector('#lnk').value);
      if (res.error) toast(res.error); else openGame(res.game.id);
    };
    x.querySelector('#lnk').focus();
  };
}

export async function renderGame(view, id, { onExit }) {
  if (relayOn()) await syncGames();
  const s = store.get().games[id];
  if (!s) { onExit(); return; }
  const pool = await loadPool();
  const byId = new Map(pool.map(q => [q.id, q]));

  function draw(phase = '') {
    const turnName = s.p[s.t];
    const lastBy = s.L.length ? s.L[0].p : -1;
    view.innerHTML = `
      <button class="back" id="back">‹ All games</button>
      <div class="players">${s.p.map((n, i) => `
        <div class="player ${s.w < 0 && i === s.t ? 'turn' : ''}">
          <div class="nm">${esc(n)}</div>${sunSvg(s.r[i], `${n}: ${rays(s.r[i])} of 6 rays`)}
          <div class="muted">${rays(s.r[i])} of 6 rays${s.r[i] === ALL && s.w < 0 ? ' · final!' : ''}</div>
        </div>`).join('')}</div>
      ${s.L.length && lastBy !== s.t || phase === 'ended' ? `
        <div class="card" style="margin-top:14px"><b>${esc(s.p[lastBy])}'s last turn</b>
          <ul class="log">${s.L.map(l => `<li><span class="dot" style="background:${cat(l.c).hex}"></span>${esc(cat(l.c).name)}: ${l.ok ? (l.fin ? 'won the final!' : l.ray ? 'right, new ray' : 'right') : 'missed'}</li>`).join('')}</ul></div>` : ''}
      <div id="stage" style="margin-top:16px"></div>
      <div class="center" style="margin-top:28px"><button class="link" id="delGame" style="color:var(--bad)">Delete this game</button></div>`;
    view.querySelector('#back').onclick = onExit;
    view.querySelector('#delGame').onclick = async () => {
      if (!confirm(`Delete this game with ${s.p.find(n => n !== me()) || s.p[1]}? It disappears from both phones.`)) return;
      if (poll) { clearInterval(poll); poll = null; }
      await deleteGame(s.id);
      toast('Game deleted');
      onExit();
    };
    const stage = view.querySelector('#stage');

    if (s.w >= 0) {
      stage.innerHTML = `<div class="card center"><h2 style="font-size:28px">${esc(s.p[s.w])} wins!</h2><p class="muted">After ${s.n + 1} turns. Rematch?</p>
        <div class="row" style="justify-content:center"><button class="btn sun" id="share">Send the result</button><button class="btn" id="again">Rematch</button></div></div>`;
      stage.querySelector('#share').onclick = () => shareText(`${s.p[s.w]} won Across the Pond!`, turnLink(s));
      stage.querySelector('#again').onclick = () => { const g = newGame(s.p.find(n => n !== me()) || otherName()); renderGame(view, g.id, { onExit }); };
      return;
    }
    if (!myTurn(s)) {
      stage.innerHTML = relayOn()
        ? `<div class="card center"><p><b>It's ${esc(turnName)}'s go.</b></p><p class="muted">Your turn has gone over automatically. This page updates when they've played.</p><button class="link" id="send">Send on WhatsApp too</button></div>`
        : `<div class="card center"><p><b>Waiting for ${esc(turnName)}.</b></p><p class="muted">If you haven't sent your turn yet, send it now.</p><button class="btn sun wide" id="send">Send to ${esc(turnName)}</button></div>`;
      stage.querySelector('#send').onclick = () => sendTurn();
      startPolling();
      return;
    }
    if (s.cur) return showCard(stage);
    const fin = s.r[s.t] === ALL;
    stage.innerHTML = `
      <div class="spinner"><div class="disc" id="disc" style="background:var(--sun);color:var(--ink)">${fin ? 'Final question' : 'Spin!'}</div></div>
      <button class="btn sun wide" id="spin">${fin ? 'Spin for the final question' : s.k ? 'Spin again' : `${esc(turnName)}, spin`}</button>`;
    stage.querySelector('#spin').onclick = e => spin(e.currentTarget);
  }

  function spin(btn) {
    btn.disabled = true;
    const r = rng(`${s.id}-${s.n}-${s.k}`);
    const c = CATS[Math.floor(r() * 6)];
    const fresh = pool.filter(q => q.c === c.id && !s.u.includes(q.id));
    const options = fresh.length ? fresh : pool.filter(q => q.c === c.id);
    const q = options[Math.floor(r() * options.length)];
    const disc = view.querySelector('#disc');
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let i = 0;
    const steps = reduce ? 0 : 14 + CATS.indexOf(c);
    const tickTo = () => {
      const k = CATS[i % 6];
      disc.style.background = k.hex; disc.style.color = '#fff'; disc.textContent = k.name;
      if (i++ < steps) setTimeout(tickTo, 50 + i * 6);
      else {
        disc.style.background = c.hex; disc.textContent = c.name;
        s.cur = { id: q.id, c: c.id, fin: s.r[s.t] === ALL };
        if (s.k === 0) s.L = [];
        s.u.push(q.id); s.k++;
        saveGame(s);
        setTimeout(() => draw(), reduce ? 0 : 450);
      }
    };
    tickTo();
  }

  function showCard(stage) {
    const q = byId.get(s.cur.id) || { q: 'Question missing', a: '?', c: s.cur.c };
    stage.innerHTML = `${s.cur.fin ? '<p class="center" style="font-weight:900;font-size:20px;margin:0 0 10px">Final question: get it right to win</p>' : ''}
      ${cardHtml({ ...q, c: s.cur.c }, { tag: s.cur.fin ? 'Final' : 'Turn ' + (s.n + 1) })}${marksHtml()}`;
    bindCard(stage, ok => mark(ok), q);
  }

  function mark(ok) {
    const { c, fin } = s.cur;
    const bit = 1 << CATS.findIndex(x => x.id === c);
    const ray = ok && !fin && !(s.r[s.t] & bit);
    s.L.push({ p: s.t, c, ok, ray, fin });
    s.cur = null;
    if (ok && fin) { s.w = s.t; saveGame(s); confetti(); draw('ended'); return; }
    if (ray) { s.r[s.t] |= bit; toast(`New ray: ${cat(c).name}`); }
    if (ok) { saveGame(s); draw(); return; }
    // missed: turn passes
    s.t = 1 - s.t; s.n++; s.k = 0;
    saveGame(s);
    draw('ended');
    const stage = view.querySelector('#stage');
    stage.innerHTML = relayOn()
      ? `<div class="card center"><p><b>Turn over.</b> It's gone straight to ${esc(s.p[s.t])}, and they'll get a nudge.</p><button class="link" id="send">Send on WhatsApp too</button></div>`
      : `<div class="card center"><p><b>Turn over.</b> Now send it to ${esc(s.p[s.t])}.</p><button class="btn sun wide" id="send">Send to ${esc(s.p[s.t])}</button></div>`;
    stage.querySelector('#send').onclick = () => sendTurn();
    startPolling();
  }

  // While waiting for the other player, check the relay every 20 seconds.
  let poll = null;
  function startPolling() {
    if (!relayOn() || poll) return;
    poll = setInterval(async () => {
      if (!document.body.contains(view.querySelector('.players'))) { clearInterval(poll); return; }
      const before = JSON.stringify(store.get().games[id]);
      await syncGames();
      const after = store.get().games[id];
      if (JSON.stringify(after) !== before) { Object.assign(s, after); clearInterval(poll); poll = null; draw(); if (myTurn(s)) toast('Your turn!'); }
    }, 20000);
  }

  function sendTurn() {
    const a = s.p[1 - s.t], b = s.p[s.t];
    shareText(`Your turn in Across the Pond, ${b}! ${a} has ${rays(s.r[1 - s.t])} rays, you have ${rays(s.r[s.t])}.`, turnLink(s));
  }

  draw();
}

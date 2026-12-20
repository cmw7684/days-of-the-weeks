// The Weekly Weeks: a news podcast player that remembers where you got to.
import { store, esc, fmtTime, toast } from './util.js';

export async function loadEpisodes() {
  try {
    const r = await fetch('podcast/episodes.json', { cache: 'no-cache' });
    return r.ok ? (await r.json()).episodes || [] : [];
  } catch { return []; }
}

// Where Jeff Questions go. Kept lightly scrambled so the address isn't sitting in plain text in a public repo.
const INBOX = () => atob('bW9jLmxpYW1nQDZza2Vld3Npcmhj').split('').reverse().join('');

export const askHtml = () => `
  <div class="card ask" id="ask" style="margin-top:14px">
    <b>Ask a Jeff Question</b>
    <p class="muted" style="margin:6px 0 10px">Anything in the news puzzling you? Type it, or tap the microphone on the keyboard and just say it. It'll be answered on air next Saturday.</p>
    <textarea id="askText" rows="3" placeholder="Your question" aria-label="Your question"></textarea>
    <button class="btn sun wide" id="askSend" style="margin-top:10px">Send it to C-boy</button>
    <p class="muted" id="askNote" style="font-size:14px;margin:8px 0 0"></p>
  </div>`;

export function bindAsk(root) {
  const s = store.get();
  const ta = root.querySelector('#askText'), note = root.querySelector('#askNote');
  if (!ta) return;
  ta.value = s.askDraft || '';
  const sent = (s.asked || []).filter(t => Date.now() - t < 7 * 864e5).length;
  if (sent) note.textContent = `You've sent ${sent} question${sent > 1 ? 's' : ''} this week. Up to five get answered each Saturday; any extras roll over.`;
  ta.addEventListener('input', () => { s.askDraft = ta.value; store.save(); });
  root.querySelector('#askSend').onclick = () => {
    const q = ta.value.trim();
    if (!q) { ta.focus(); toast('Type or say your question first'); return; }
    const body = `${q}\n\n(Sent from Days of the Weeks)`;
    location.href = `mailto:${INBOX()}?subject=${encodeURIComponent('Jeff Question')}&body=${encodeURIComponent(body)}`;
    (s.asked ??= []).push(Date.now()); s.askDraft = ''; store.save();
    setTimeout(() => { ta.value = ''; note.textContent = 'Your email is ready: just tap Send in Mail. If Mail didn\'t open, check a mail account is set up on this phone.'; }, 600);
  };
}

const nice = d => new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });

export async function renderPodcast(view, onExit, pick) {
  const eps = await loadEpisodes();
  const s = store.get();
  s.pod ??= {};
  if (!eps.length) {
    view.innerHTML = `<button class="back" id="back">‹ Today</button>
      <div class="pagehead"><h1>The Weekly Weeks</h1></div>
      <div class="card"><p style="margin:0">The first episode is on its way. A new one arrives every Saturday morning.</p></div>`;
    view.querySelector('#back').onclick = onExit;
    return () => {};
  }
  const ep = eps.find(e => e.date === pick) || eps[0];
  const saved = s.pod[ep.date] || {};
  view.innerHTML = `
    <button class="back" id="back">‹ Today</button>
    <div class="pod-hero">
      <div class="pod-art" aria-hidden="true"><span>The<br>Weekly<br>Weeks</span></div>
      <div>
        <div class="muted" style="font-weight:800">${esc(nice(ep.date))}</div>
        <h1 style="font-size:26px;margin:4px 0 6px">${esc(ep.title)}</h1>
        <div class="muted" style="font-size:15px">${esc(ep.hosts || '')}${ep.duration ? ` · ${Math.round(ep.duration / 60)} min` : ''}</div>
      </div>
    </div>
    <p>${esc(ep.summary || '')}</p>
    <div class="card player">
      <input type="range" id="seek" min="0" max="${ep.duration || 1}" value="${saved.t || 0}" step="1" aria-label="Position">
      <div class="times"><span id="cur">${fmtTime(Math.floor(saved.t || 0))}</span><span id="dur">${fmtTime(ep.duration || 0)}</span></div>
      <div class="ctrls">
        <button id="back15" aria-label="Back 15 seconds">−15</button>
        <button id="play" class="playbtn" aria-label="Play">Play</button>
        <button id="fwd30" aria-label="Forward 30 seconds">+30</button>
      </div>
      <div class="row" style="justify-content:center;margin-top:10px"><button class="link" id="speed">Speed 1×</button></div>
      <audio id="aud" preload="metadata" src="${esc(ep.file)}"></audio>
    </div>
    ${askHtml()}
    ${eps.length > 1 ? `<h2 class="sect">Earlier episodes</h2><div class="tiles">${eps.filter(e => e !== ep).map(e => `
      <button class="tile" data-ep="${esc(e.date)}" style="grid-template-columns:minmax(0,1fr) auto"><span><h3 style="font-size:18px">${esc(e.title)}</h3><p>${esc(nice(e.date))}</p></span><span class="st ${s.pod[e.date]?.done ? 'done' : ''}">${s.pod[e.date]?.done ? 'Played' : 'Play'}</span></button>`).join('')}</div>` : ''}`;

  const a = view.querySelector('#aud'), play = view.querySelector('#play'), seek = view.querySelector('#seek');
  const speeds = [1, 1.25, 1.5, 0.9];
  let sp = speeds.indexOf(s.podSpeed || 1); if (sp < 0) sp = 0;
  const setSpeed = () => { a.playbackRate = speeds[sp]; view.querySelector('#speed').textContent = `Speed ${speeds[sp]}×`; };
  setSpeed();
  let started = false;
  a.addEventListener('loadedmetadata', () => {
    seek.max = Math.floor(a.duration); view.querySelector('#dur').textContent = fmtTime(Math.floor(a.duration));
    if (saved.t && saved.t < a.duration - 5) a.currentTime = saved.t;
  });
  a.addEventListener('timeupdate', () => {
    if (!seek.matches(':active')) seek.value = Math.floor(a.currentTime);
    view.querySelector('#cur').textContent = fmtTime(Math.floor(a.currentTime));
    s.pod[ep.date] = { ...s.pod[ep.date], t: Math.floor(a.currentTime) };
    if (Math.floor(a.currentTime) % 5 === 0) store.save();
  });
  a.addEventListener('play', () => { play.textContent = 'Pause'; play.setAttribute('aria-label', 'Pause'); });
  a.addEventListener('pause', () => { play.textContent = 'Play'; play.setAttribute('aria-label', 'Play'); store.save(); });
  a.addEventListener('ended', () => { s.pod[ep.date] = { t: 0, done: true }; store.save(); toast('That\'s the episode. See you next Saturday.'); });
  a.addEventListener('error', () => toast('Couldn\'t load the episode. Check your connection.'));
  play.onclick = () => {
    if (!started && saved.t) a.currentTime = saved.t;
    started = true;
    if (a.paused) a.play().catch(() => toast('Tap Play again to start')); else a.pause();
  };
  seek.oninput = () => { a.currentTime = +seek.value; };
  view.querySelector('#back15').onclick = () => { a.currentTime = Math.max(0, a.currentTime - 15); };
  view.querySelector('#fwd30').onclick = () => { a.currentTime = Math.min(a.duration || 1e9, a.currentTime + 30); };
  view.querySelector('#speed').onclick = () => { sp = (sp + 1) % speeds.length; s.podSpeed = speeds[sp]; store.save(); setSpeed(); };
  bindAsk(view);
  view.querySelector('#back').onclick = onExit;
  view.querySelectorAll('[data-ep]').forEach(b => (b.onclick = () => { a.pause(); renderPodcast(view, onExit, b.dataset.ep); }));

  if ('mediaSession' in navigator) {
    try {
      navigator.mediaSession.metadata = new MediaMetadata({ title: ep.title, artist: 'The Weekly Weeks', album: nice(ep.date),
        artwork: [{ src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' }] });
      navigator.mediaSession.setActionHandler('seekbackward', () => view.querySelector('#back15').click());
      navigator.mediaSession.setActionHandler('seekforward', () => view.querySelector('#fwd30').click());
    } catch { /* not supported */ }
  }
  return () => { a.pause(); store.save(); };
}

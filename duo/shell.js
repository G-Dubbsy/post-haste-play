// duo/shell.js — the page round a two-player game. It holds the link, so the link lives on while the game inside it changes
// neighbourhood. The codes are swapped here, one step at a time; then the game opens in a frame that fills the window.
// ?career=1: the host's Career (play/careerplay.js). The game is in the frame from the start and the friend comes into it. The page
// inside tells its day (api.day), changes Project by itself (api.turn), and a new morning is a new page for both (api.morning).
// More than two: the host has a seat for each friend, 1 to 3, with a link of its own. Every invite is for one friend, and the reply to it goes back on the same card.
// A friend has one link, to the host. In a game of two only seat 1 is ever used.
import { makeLink } from './link.js';
import { VERSION } from '../shared/version.js';
import { makePeer } from '../shared/net.js';
import { RELAY } from '../shared/relay.js';
import { makePadCard } from '../play/padcard.js';

const $ = (id) => document.getElementById(id), Q = new URLSearchParams(location.search), esc = (s) => String(s).replace(/[<>&"]/g, (c) => `&#${c.charCodeAt(0)};`);
const line = { lag: Number(Q.get('lag')) || 0, late: Number(Q.get('late')) || 0 };
/** One friend each. code: the invite that is out and not answered yet, at: since when. on: he is in. */
const seats = [1, 2, 3].map((n) => ({ n, link: makeLink(n === 1 ? line : { ...line, net: makePeer() }), pal: '', on: false, gone: false, code: '', at: 0, reply: '', copied: false, tries: 0, late: 0 })), one = seats[0], link = one.link;
const MOST = Q.get('four') === '0' ? 1 : 3, STALE = 10 * 60000, anyOpen = () => seats.some((s) => s.link.open), others = (s) => seats.some((q) => q !== s && (q.link.open || q.code)), keep = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch { return null; } };
let frame = null, role = null, yard = null, name = keep('ph3d.name') || '', busy = false, shown = null;      // shown: whose invite is on the card
const CAREER = Q.get('career') === '1';
const palName = (s = one) => s.pal || (s.n > 1 ? 'the next friend' : 'your friend'), Pal = (s = one) => s.pal || 'Your friend';

const card = (html, over = !!frame) => { shown = null; const c = $('card'); c.innerHTML = `<div class="sheet">${html}</div>`; c.hidden = false; c.classList.toggle('over', over); if (over) document.exitPointerLock?.(); return c; };
const hide = () => { shown = null; $('card').hidden = true; frame?.contentWindow?.focus(); };
const bar = (html) => { const b = $('bar'); b.hidden = !html; b.innerHTML = html || ''; };
const say = (text, good = false) => { const e = $('msg'); if (e) { e.textContent = text; e.className = good ? 'good' : 'bad'; } };
/** Any trouble with a code, in plain words. */
function plain(e, what) {
  const m = String(e?.message || e); if (/PHI\d|PHR\d|wrong way/.test(m)) return what === 'invite' ? 'That is not an invite code. It starts with PHI2. Ask for the whole code and paste it again.' : 'That is not a reply code. It starts with PHR2. Ask for the whole code and paste it again.';
  if (/state|stable|fingerprint|ufrag|set remote/i.test(m)) return 'That reply goes with an older invite. Make a new invite and start again.'; return 'That code is cut short or mixed up. Copy all of it and paste it again.';
}
// What this computer found out about its own way to the internet: a line under a code only when something is in the way, and one on the card when it did not work
const BLOCKED = 'This computer could not find its internet address. A VPN, a work network or a strict firewall is in the way: turn it off, or try another network.', blocked = (s = one) => { const f = s.link.found(); return !!f && !f.public && !f.relay; }, under = (s) => (blocked(s) ? `<p class="small" id="net">${BLOCKED}</p>` : '');
const why = (s = one) => (!s.link.found() ? '' : `<p class="small" id="net">${blocked(s) ? BLOCKED : 'This computer is fine. The other one’s network, or the pairing of the two routers, refuses a direct link.'}${RELAY.length && !s.link.found().relay ? ' The relay server did not answer.' : ''}</p>`);
async function copy(box, button) { let ok = false; try { await navigator.clipboard.writeText(box.value); ok = true; } catch { box.select(); try { ok = document.execCommand('copy'); } catch { /* by hand */ } } button.textContent = ok ? 'Copied' : 'Press Ctrl + C'; }

// ── The first card ──
function first() {
  card(`<h1>POST HASTE</h1><h2>Two people, one fence</h2><p>You each play on your own computer. One of you starts the game, the other joins.</p><p><input id="name" maxlength="16" placeholder="Your name" value="${esc(name)}"></p><div class="row"><button class="go" id="host">Start a game</button><button class="go" id="join">Join a game</button></div><p class="small"><a href="index.html?${Q.get('seed') ? `seed=${Q.get('seed')}` : ''}">Back to one player</a></p>`);
  $('name').oninput = () => { name = $('name').value.trim().slice(0, 16); keep('ph3d.name', name); }; $('host').onclick = () => host(); $('join').onclick = join;
}
/** Career: one company, the host's. The card before the first invite. */
function office() {
  card(`<h1>POST HASTE</h1><h2>Career with a friend</h2><p>It is your company: your truck, your money, your save. Your friend works for it today, on their own computer. They open the same game, pick “Play with a friend”, then “Join a game”.</p><p><input id="name" maxlength="16" placeholder="Your name" value="${esc(name)}"></p><div class="row"><button class="go" id="host">Make the invite</button><button id="close">Not now</button></div>`);
  $('name').oninput = () => { name = $('name').value.trim().slice(0, 16); keep('ph3d.name', name); }; $('host').onclick = () => host(); $('close').onclick = hide;
}
/** The seat the next invite is for: one whose invite is still out, else the first empty one. null: everybody is here. */
const spare = () => { const L = seats.slice(0, MOST).filter((s) => !s.link.open); return L.find((s) => s.code) || L[0] || null; };
async function host(s = spare(), fresh = true) {
  if (busy || !s) return; if (!fresh && s.code && performance.now() - s.at < STALE) return sheet(s); busy = true; const mine = ++s.tries;
  card(`<h1>POST HASTE</h1><p>Making your invite…</p>`); let code; s.code = ''; try { code = await s.link.invite(); } catch (e) { busy = false; console.warn(e); return failed(s); } busy = false; if (mine !== s.tries) return; role = 'host';
  Object.assign(s, { code, at: performance.now(), reply: '', copied: false }); sheet(s);
}
/** The card with one friend's invite, and the place for his reply. */
function sheet(s) {
  const back = frame ? '<button id="close">Keep playing</button>' : '', rest = seats.slice(0, MOST).filter((q) => q !== s && q.code && !q.link.open), empty = seats.slice(0, MOST).find((q) => q !== s && !q.code && !q.link.open);
  const more = rest.length || empty ? `<p class="small">${rest.length ? 'Every friend has an invite of their own, and the reply goes with it.' : 'More than two of you? Every friend gets an invite of their own.'}</p><div class="row">${rest.map((q) => `<button data-seat="${q.n}">Invite ${q.n}</button>`).join('')}${empty ? `<button data-seat="${empty.n}">One more friend</button>` : ''}</div>` : '';
  card(`<span class="step">Step 1 of 2</span><h2>Send ${rest.length ? `invite ${s.n}` : 'this invite'} to ${esc(palName(s))}</h2><textarea id="code" readonly></textarea><div class="row"><button class="go" id="copy">Copy the invite</button>${back}</div><p>Paste it into a text, an email or a chat. They pick “Join a game”.</p>${under(s)}<div id="two" hidden><span class="step">Step 2 of 2</span><h2>Paste the reply you get back</h2><textarea id="reply" placeholder="PHR2…"></textarea><div class="row"><button class="go" id="link">Connect</button></div></div><p id="msg"></p>${more}`); shown = s;
  $('code').value = s.code; $('two').hidden = !s.copied; $('reply').value = s.reply; $('reply').oninput = () => { s.reply = $('reply').value; }; $('copy').onclick = async () => { await copy($('code'), $('copy')); s.copied = true; $('two').hidden = false; }; if (back) $('close').onclick = hide;
  for (const b of $('card').querySelectorAll('[data-seat]')) b.onclick = () => { const q = seats[b.dataset.seat - 1]; if (q.code) sheet(q); else host(q); };
  $('link').onclick = async () => {
    const reply = $('reply').value.trim(), mine = s.tries; if (!reply) return say('Paste the reply code first.'); if (seats.some((q) => q !== s && q.reply && q.reply.trim() === reply)) return say('That reply is already in, on another invite. Every friend sends a reply of their own.'); s.reply = reply; $('link').disabled = true; say('Connecting…', true);
    try { await s.link.accept(reply); } catch (e) { console.warn(e); s.reply = ''; if (shown !== s) return; $('link').disabled = false; return say(plain(e, 'reply')); }
    clearTimeout(s.late); s.late = setTimeout(() => { if (mine === s.tries && !s.link.open) failed(s); }, 42000);      // shared/net.js says so itself after 40 s
  };
}
function join() {
  card(`<span class="step">Step 1 of 2</span><h2>Paste the invite ${esc(palName())} sent you</h2><textarea id="inv" placeholder="PHI2…"></textarea><div class="row"><button class="go" id="next">Next</button></div><p id="msg"></p>`); $('inv').focus();
  $('next').onclick = async () => {
    const inv = $('inv').value.trim(); if (!inv) return say('Paste the invite code first.'); const mine = ++one.tries; $('next').disabled = true; say('Making your reply…', true); let code; try { code = await link.join(inv); } catch (e) { console.warn(e); $('next').disabled = false; return say(plain(e, 'invite')); } if (mine !== one.tries) return; role = 'guest';
    card(`<span class="step">Step 2 of 2</span><h2>Send this reply back</h2><textarea id="code" readonly></textarea><div class="row"><button class="go" id="copy">Copy the reply</button><button id="again">Start again</button></div><p id="msg">Keep this page open. The game opens by itself once they paste it.</p>${under()}`); $('again').onclick = () => { one.tries++; link.close(); if (frame) join(); else first(); }; $('code').value = code; $('copy').onclick = () => copy($('code'), $('copy'));
  };
}
function failed(s = one) {
  clearTimeout(s.late); s.link.close(); s.code = s.reply = ''; if (role === 'host' && shown !== s && (shown || frame || anyOpen())) { bar(`<span>${esc(Pal(s))} could not get in.</span><button id="back">New invite (I)</button>`); $('back').onclick = api.invite; return; }      // he is busy with something else
  card(`<h2>The two computers can’t reach each other</h2><p>Try both on home Wi-Fi, not a phone or office network. Then start again with a new code.</p>${why(s)}<div class="row"><button class="go" id="again">Start again</button>${frame && role === 'host' ? '<button id="close">Keep playing</button>' : ''}</div>`); $('again').onclick = () => (frame ? (role === 'host' ? host(s) : join()) : others(s) ? host(s) : first()); if ($('close')) $('close').onclick = hide;
}

// ── The link is up ──
function onState(s, q) {
  if (q === 'open') { clearTimeout(s.late); s.link.heard = performance.now(); s.gone = false; s.code = s.reply = ''; if (!frame && (!shown || shown === s)) card(`<h1>POST HASTE</h1><p class="good">Connected.</p>`); s.link.send({ t: 'Hi', v: VERSION, name }); }
  else if (q === 'failed' && (!frame || (role === 'host' && !s.on))) failed(s); else if ((q === 'closed' || q === 'failed') && frame) dropped(s);
}
function dropped(s = one) {
  const gone = s.gone; s.on = false; s.link.detach(); frame.contentWindow.PHDUO?.dropped(s.n); if (role === 'host') { if ($('card').hidden) bar(`<span>${esc(Pal(s))} ${gone ? 'left' : 'dropped off'}. You can keep building.</span><button id="back">Invite back (I)</button>`); if ($('back')) $('back').onclick = api.invite; return; }
  frame.contentWindow.PHDUO?.freeze(); bar('');
  card(gone ? `<h2>${esc(Pal())} ended the game</h2><p>Thanks for the help with the fence.</p><div class="row"><button class="go" id="alone">Play by yourself</button><button id="rejoin">Join again</button></div>` : `<h2>The link to ${esc(palName())} is gone</h2><p>Either their game was closed or the connection dropped. If their game is still open, so is the yard, with all your work in it. Ask for a new invite code and join again.</p><div class="row"><button class="go" id="rejoin">Join again</button><button id="alone">Play by yourself</button></div>`);
  $('alone').onclick = () => { location.href = yard.career ? 'index.html' : `index.html?seed=${yard.seed}`; }; $('rejoin').onclick = join;
}
for (const s of seats) { s.link.onState((q) => onState(s, q)); s.link.onShell((m) => heard(s, m)); }
function heard(s, m) {
  if (m.t === 'Hi') {
    s.pal = String(m.name || '').slice(0, 16); if (m.v !== VERSION) { s.link.send({ t: 'Hi', v: VERSION, name }); setTimeout(() => s.link.close(), 400); if (others(s)) { bar(`<span>${esc(Pal(s))} has a different version of the game. Close it, open it again and press Ctrl + F5.</span>`); return; } card(`<h2>You have different versions of the game</h2><p>Both of you: close the game, open it again and press Ctrl + F5. Then make a new code.</p><div class="row"><button class="go" id="again">Start again</button></div>`); $('again').onclick = () => location.reload(); return; }
    if (role === 'host') { yard ||= { seed: Number(Q.get('seed')) || Math.floor(Math.random() * 1e6), level: keep('ph3d.mayhem') || 'some', n: 1, want: Object.fromEntries(['shape', 'height', 'colour', 'weight', 'kind', 'style', 'stain', 'old', 'posts', 'gate', 'hot', 'point'].filter((k) => Q.get(k)).map((k) => [k, Q.get(k)])) }; /* want: the host's ?shape= and the like, so both build the same */ s.on = true; bar(''); if (yard.career) { if (!shown || shown === s) hide(); if (yard.co) { tell(s); attach(s); } return; } send(s); if (frame) { if (!shown || shown === s) hide(); attach(s); } else open(); }
  } else if (m.t === 'Yard') { yard = { seed: m.seed, at: m.at, from: m.from, level: m.level, n: m.n, you: m.you || 1, want: m.want || {}, ...(m.career ? { career: 1, co: String(m.co), done: m.done || {}, sites: m.sites || {} } : {}) }; open(); }
  else if (m.t === 'Next') { if (!yard?.career) next(m.at, m.seed, m.from); } else if (m.t === 'Bye') { s.gone = true; s.link.close(); dropped(s); }
}
/** Which yard it is, for one friend: his number in it goes along when it is not 1. */
const send = (s, more = {}) => s.link.send({ t: 'Yard', ...yard, ...more, name, ...(s.n > 1 ? { you: s.n } : {}) }), sendAll = (more) => { for (const s of seats) if (s.link.open) send(s, more); };

// ── The game inside ──
/** Invites that are out while the game goes on: how to get back to them. */
function pending() { const L = seats.filter((s) => s.code && !s.link.open); bar(role === 'host' && L.length ? `<span>${L.length > 1 ? `Invites ${L.map((s) => s.n).join(' and ')} are` : `Invite ${L[0].n} is`} still out.</span><button id="back">Paste the reply (I)</button>` : ''); if ($('back')) $('back').onclick = api.invite; }
function open() {
  for (const s of seats) s.link.detach(); frame?.remove(); frame = document.createElement('iframe'); frame.id = 'game'; frame.allow = 'autoplay; fullscreen; gamepad; clipboard-write'; const q = new URLSearchParams({ duo: role, seed: yard.seed, mayhem: yard.level }); for (const k of ['gfx', 'stats', 'still', ...(role === 'host' ? ['levels'] : [])]) if (Q.get(k)) q.set(k, Q.get(k)); for (const [k, v] of Object.entries(yard.want || {})) q.set(k, v); if (yard.career) { q.delete('seed'); q.set('career', '1'); } if (yard.at) q.set('at', yard.at); if (yard.from) q.set('from', yard.from);
  frame.src = `index.html?${q}`; document.body.prepend(frame); shown = null; $('card').hidden = true; pending(); frame.onload = () => { frame.contentWindow.focus(); frame.contentWindow.addEventListener('keydown', (e) => { if (e.code === 'KeyI' && !e.repeat && !$('bar').hidden && $('back')) $('back').click(); }); };
}
/** One friend's messages go into the game from here, or everybody's who is linked. */
function attach(s = null) { const g = frame.contentWindow.PHDUO; if (g) for (const q of s ? [s] : seats) if (q.link.open) { g.joined(q.n); q.link.attach((m) => g.take(m, q.n)); } }
/** Career: the company and its board as they were this morning, and the fences that went up since. */
function tell(s = null) { const now = frame?.contentWindow.PHDUO?.day?.() || {}; if (s) send(s, now); else sendAll(now); }
/** at: the next address in the same town, from: where the truck stands (play/nextyard.js). Without at: a new town. */
function next(at, seed, from) { const same = /^[a-z]\d$/.test(at || '') && Number.isInteger(seed); if (role !== 'host') return link.send(same ? { t: 'Next', at, seed, from } : { t: 'Next' }); yard = { seed: same ? seed : Math.floor(Math.random() * 1e6), at: same ? at : undefined, from: same ? from : undefined, level: yard.level, n: yard.n + 1 }; sendAll(); open(); }
const api = window.PHLINK = {
  link, /** Everybody the host can have, { n, link, pal, on }; a friend has the first one, the host. */ seats, get role() { return role; }, get yard() { return yard; }, get pal() { return one.pal; }, /** How many can still come in. */ get room() { return role === 'host' ? seats.slice(0, MOST).filter((s) => !s.link.open).length : 0; }, get name() { return name; }, town: null, attach, next,
  /** Career, host: today's company is known. Whoever is linked gets it now. */ day(co) { yard.co = co; if (anyOpen()) tell(); }, /** The next Project, in the same page: its number. */ turn: () => ++yard.n, /** A new morning. */ morning() { if (role !== 'host') return; yard = { ...yard, n: yard.n + 1, co: null }; open(); },
  get linked() { return anyOpen(); }, invite() { if (role === 'host' && api.room && $('card').hidden) { bar(''); if (CAREER && !name) office(); else host(spare(), false); } },
};
addEventListener('pagehide', () => { for (const s of seats) if (s.link.open) s.link.send({ t: 'Bye' }); }); addEventListener('focus', () => { if ($('card').hidden) frame?.contentWindow?.focus(); });
addEventListener('keydown', (e) => { if (e.code === 'Escape' && frame && role === 'host' && !$('card').hidden && $('close')) hide(); });
// a controller works these cards too. The game inside keeps still meanwhile (play/main.js, input.card)
{ const pad = makePadCard({ up: () => ($('card').hidden ? null : $('card')) }); let t = 0; const turn = (now) => { requestAnimationFrame(turn); const g = [...(navigator.getGamepads?.() || [])].find((p) => p && p.connected), dt = Math.min(0.05, (now - t) / 1000); t = now; if (g) pad(g, dt); }; requestAnimationFrame(turn); }
if (CAREER) { role = 'host'; yard = { seed: 0, level: keep('ph3d.mayhem') || 'some', n: 1, want: Q.get('point') ? { point: Q.get('point') } : {}, career: 1, co: null }; open(); office(); } else first();

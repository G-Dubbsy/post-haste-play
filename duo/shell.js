// duo/shell.js — the page round a two-player game. It holds the link, so the link lives on while the game inside it changes
// neighbourhood. The codes are swapped here, one step at a time; then the game opens in a frame that fills the window.
// ?career=1: the host's Career (play/careerplay.js). The game is in the frame from the start and the friend comes into it. The page
// inside tells its day (api.day), changes Project by itself (api.turn), and a new morning is a new page for both (api.morning).
import { makeLink } from './link.js';
import { VERSION } from '../shared/version.js';
import { netFound } from '../shared/net.js';
import { RELAY } from '../shared/relay.js';
import { makePadCard } from '../play/padcard.js';

const $ = (id) => document.getElementById(id), Q = new URLSearchParams(location.search), esc = (s) => String(s).replace(/[<>&"]/g, (c) => `&#${c.charCodeAt(0)};`);
const link = makeLink({ lag: Number(Q.get('lag')) || 0, late: Number(Q.get('late')) || 0 }), keep = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch { return null; } };
let frame = null, role = null, yard = null, gone = false, tries = 0, name = keep('ph3d.name') || '', pal = '', busy = false, late = 0;
const CAREER = Q.get('career') === '1';
const palName = () => pal || 'your friend', Pal = () => pal || 'Your friend';

const card = (html, over = !!frame) => { const c = $('card'); c.innerHTML = `<div class="sheet">${html}</div>`; c.hidden = false; c.classList.toggle('over', over); if (over) document.exitPointerLock?.(); return c; };
const hide = () => { $('card').hidden = true; frame?.contentWindow?.focus(); };
const bar = (html) => { const b = $('bar'); b.hidden = !html; b.innerHTML = html || ''; };
const say = (text, good = false) => { const e = $('msg'); if (e) { e.textContent = text; e.className = good ? 'good' : 'bad'; } };
/** Any trouble with a code, in plain words. */
function plain(e, what) {
  const m = String(e?.message || e); if (/PHI\d|PHR\d|wrong way/.test(m)) return what === 'invite' ? 'That is not an invite code. It starts with PHI2. Ask for the whole code and paste it again.' : 'That is not a reply code. It starts with PHR2. Ask for the whole code and paste it again.';
  if (/state|stable|fingerprint|ufrag|set remote/i.test(m)) return 'That reply goes with an older invite. Make a new invite and start again.'; return 'That code is cut short or mixed up. Copy all of it and paste it again.';
}
// What this computer found out about its own way to the internet: a line under a code only when something is in the way, and one on the card when it did not work
const BLOCKED = 'This computer could not find its internet address. A VPN, a work network or a strict firewall is in the way: turn it off, or try another network.', blocked = () => { const f = netFound(); return !!f && !f.public && !f.relay; }, under = () => (blocked() ? `<p class="small" id="net">${BLOCKED}</p>` : '');
const why = () => (!netFound() ? '' : `<p class="small" id="net">${blocked() ? BLOCKED : 'This computer is fine. The other one’s network, or the pairing of the two routers, refuses a direct link.'}${RELAY.length && !netFound().relay ? ' The relay server did not answer.' : ''}</p>`);
async function copy(box, button) { let ok = false; try { await navigator.clipboard.writeText(box.value); ok = true; } catch { box.select(); try { ok = document.execCommand('copy'); } catch { /* by hand */ } } button.textContent = ok ? 'Copied' : 'Press Ctrl + C'; }

// ── The first card ──
function first() {
  card(`<h1>POST HASTE</h1><h2>Two people, one fence</h2><p>You each play on your own computer. One of you starts the game, the other joins.</p><p><input id="name" maxlength="16" placeholder="Your name" value="${esc(name)}"></p><div class="row"><button class="go" id="host">Start a game</button><button class="go" id="join">Join a game</button></div><p class="small"><a href="index.html?${Q.get('seed') ? `seed=${Q.get('seed')}` : ''}">Back to one player</a></p>`);
  $('name').oninput = () => { name = $('name').value.trim().slice(0, 16); keep('ph3d.name', name); }; $('host').onclick = host; $('join').onclick = join;
}
/** Career: one company, the host's. The card before the first invite. */
function office() {
  card(`<h1>POST HASTE</h1><h2>Career with a friend</h2><p>It is your company: your truck, your money, your save. Your friend works for it today, on their own computer. They open the same game, pick “Play with a friend”, then “Join a game”.</p><p><input id="name" maxlength="16" placeholder="Your name" value="${esc(name)}"></p><div class="row"><button class="go" id="host">Make the invite</button><button id="close">Not now</button></div>`);
  $('name').oninput = () => { name = $('name').value.trim().slice(0, 16); keep('ph3d.name', name); }; $('host').onclick = host; $('close').onclick = hide;
}
async function host() {
  if (busy) return; busy = true; const mine = ++tries, back = frame ? '<button id="close">Keep playing</button>' : '';
  card(`<h1>POST HASTE</h1><p>Making your invite…</p>`); let code; try { code = await link.invite(); } catch (e) { busy = false; console.warn(e); return failed(); } busy = false; if (mine !== tries) return; role = 'host';
  card(`<span class="step">Step 1 of 2</span><h2>Send this invite to ${esc(palName())}</h2><textarea id="code" readonly></textarea><div class="row"><button class="go" id="copy">Copy the invite</button>${back}</div><p>Paste it into a text, an email or a chat. They pick “Join a game”.</p>${under()}<div id="two" hidden><span class="step">Step 2 of 2</span><h2>Paste the reply you get back</h2><textarea id="reply" placeholder="PHR2…"></textarea><div class="row"><button class="go" id="link">Connect</button></div></div><p id="msg"></p>`);
  $('code').value = code; $('copy').onclick = async () => { await copy($('code'), $('copy')); $('two').hidden = false; }; if (back) $('close').onclick = hide;
  $('link').onclick = async () => {
    const reply = $('reply').value.trim(); if (!reply) return say('Paste the reply code first.'); $('link').disabled = true; say('Connecting…', true);
    try { await link.accept(reply); } catch (e) { console.warn(e); $('link').disabled = false; return say(plain(e, 'reply')); }
    clearTimeout(late); late = setTimeout(() => { if (mine === tries && !link.open) failed(); }, 42000);      // shared/net.js says so itself after 40 s
  };
}
function join() {
  card(`<span class="step">Step 1 of 2</span><h2>Paste the invite ${esc(palName())} sent you</h2><textarea id="inv" placeholder="PHI2…"></textarea><div class="row"><button class="go" id="next">Next</button></div><p id="msg"></p>`); $('inv').focus();
  $('next').onclick = async () => {
    const inv = $('inv').value.trim(); if (!inv) return say('Paste the invite code first.'); const mine = ++tries; $('next').disabled = true; say('Making your reply…', true); let code; try { code = await link.join(inv); } catch (e) { console.warn(e); $('next').disabled = false; return say(plain(e, 'invite')); } if (mine !== tries) return; role = 'guest';
    card(`<span class="step">Step 2 of 2</span><h2>Send this reply back</h2><textarea id="code" readonly></textarea><div class="row"><button class="go" id="copy">Copy the reply</button><button id="again">Start again</button></div><p id="msg">Keep this page open. The game opens by itself once they paste it.</p>${under()}`); $('again').onclick = () => { tries++; link.close(); if (frame) join(); else first(); }; $('code').value = code; $('copy').onclick = () => copy($('code'), $('copy'));
  };
}
function failed() { clearTimeout(late); link.close(); card(`<h2>The two computers can’t reach each other</h2><p>Try both on home Wi-Fi, not a phone or office network. Then start again with a new code.</p>${why()}<div class="row"><button class="go" id="again">Start again</button>${frame && role === 'host' ? '<button id="close">Keep playing</button>' : ''}</div>`); $('again').onclick = () => (frame ? (role === 'host' ? host() : join()) : first()); if ($('close')) $('close').onclick = hide; }

// ── The link is up ──
function onState(s) {
  if (s === 'open') { clearTimeout(late); link.heard = performance.now(); gone = false; if (!frame) card(`<h1>POST HASTE</h1><p class="good">Connected.</p>`); link.send({ t: 'Hi', v: VERSION, name }); }
  else if (s === 'failed' && !frame) failed(); else if ((s === 'closed' || s === 'failed') && frame) dropped();
}
function dropped() {
  link.detach(); frame.contentWindow.PHDUO?.dropped(); if (role === 'host') { if ($('card').hidden) bar(`<span>${esc(Pal())} ${gone ? 'left' : 'dropped off'}. You can keep building.</span><button id="back">Invite back (I)</button>`); if ($('back')) $('back').onclick = api.invite; return; }
  frame.contentWindow.PHDUO?.freeze(); bar('');
  card(gone ? `<h2>${esc(Pal())} ended the game</h2><p>Thanks for the help with the fence.</p><div class="row"><button class="go" id="alone">Play by yourself</button><button id="rejoin">Join again</button></div>` : `<h2>The link to ${esc(palName())} is gone</h2><p>Either their game was closed or the connection dropped. If their game is still open, so is the yard, with all your work in it. Ask for a new invite code and join again.</p><div class="row"><button class="go" id="rejoin">Join again</button><button id="alone">Play by yourself</button></div>`);
  $('alone').onclick = () => { location.href = yard.career ? 'index.html' : `index.html?seed=${yard.seed}`; }; $('rejoin').onclick = join;
}
link.onState(onState);
link.onShell((m) => {
  if (m.t === 'Hi') {
    pal = String(m.name || '').slice(0, 16); if (m.v !== VERSION) { link.send({ t: 'Hi', v: VERSION, name }); setTimeout(() => link.close(), 400); card(`<h2>You have different versions of the game</h2><p>Both of you: close the game, open it again and press Ctrl + F5. Then make a new code.</p><div class="row"><button class="go" id="again">Start again</button></div>`); $('again').onclick = () => location.reload(); return; }
    if (role === 'host') { yard ||= { seed: Number(Q.get('seed')) || Math.floor(Math.random() * 1e6), level: keep('ph3d.mayhem') || 'some', n: 1, want: Object.fromEntries(['shape', 'height', 'colour', 'weight', 'kind', 'style', 'stain', 'old', 'posts', 'gate', 'hot', 'point'].filter((k) => Q.get(k)).map((k) => [k, Q.get(k)])) }; /* want: the host's ?shape= and the like, so both build the same */ bar(''); if (yard.career) { hide(); if (yard.co) { tell(); attach(); } return; } link.send({ t: 'Yard', ...yard, name }); if (frame) { hide(); attach(); } else open(); }
  } else if (m.t === 'Yard') { yard = { seed: m.seed, at: m.at, from: m.from, level: m.level, n: m.n, want: m.want || {}, ...(m.career ? { career: 1, co: String(m.co), done: m.done || {} } : {}) }; open(); }
  else if (m.t === 'Next') { if (!yard?.career) next(m.at, m.seed, m.from); } else if (m.t === 'Bye') { gone = true; link.close(); dropped(); }
});

// ── The game inside ──
function open() {
  link.detach(); frame?.remove(); frame = document.createElement('iframe'); frame.id = 'game'; frame.allow = 'autoplay; fullscreen; gamepad; clipboard-write'; const q = new URLSearchParams({ duo: role, seed: yard.seed, mayhem: yard.level }); for (const k of ['gfx', 'stats', 'still', ...(role === 'host' ? ['levels'] : [])]) if (Q.get(k)) q.set(k, Q.get(k)); for (const [k, v] of Object.entries(yard.want || {})) q.set(k, v); if (yard.career) { q.delete('seed'); q.set('career', '1'); } if (yard.at) q.set('at', yard.at); if (yard.from) q.set('from', yard.from);
  frame.src = `index.html?${q}`; document.body.prepend(frame); $('card').hidden = true; bar(''); frame.onload = () => frame.contentWindow.focus();
}
function attach() { const g = frame.contentWindow.PHDUO; if (g) { g.joined(); link.attach(g.take); } }
/** Career: the company and its board as they were this morning, and the fences that went up since. */
function tell() { const now = frame?.contentWindow.PHDUO?.day?.() || {}; link.send({ t: 'Yard', ...yard, ...now, name }); }
/** at: the next address in the same town, from: where the truck stands (play/nextyard.js). Without at: a new town. */
function next(at, seed, from) { const same = /^[abfw]\d$/.test(at || '') && Number.isInteger(seed); if (role !== 'host') return link.send(same ? { t: 'Next', at, seed, from } : { t: 'Next' }); yard = { seed: same ? seed : Math.floor(Math.random() * 1e6), at: same ? at : undefined, from: same ? from : undefined, level: yard.level, n: yard.n + 1 }; link.send({ t: 'Yard', ...yard, name }); open(); }
const api = window.PHLINK = {
  link, get role() { return role; }, get yard() { return yard; }, get pal() { return pal; }, get name() { return name; }, town: null, attach, next,
  /** Career, host: today's company is known. A friend who is linked gets it now. */ day(co) { yard.co = co; if (link.open) tell(); }, /** The next Project, in the same page: its number. */ turn: () => ++yard.n, /** A new morning. */ morning() { if (role !== 'host') return; yard = { ...yard, n: yard.n + 1, co: null }; open(); },
  get linked() { return link.open; }, invite() { if (role === 'host' && !link.open && $('card').hidden) { bar(''); if (CAREER && !name) office(); else host(); } },
};
addEventListener('pagehide', () => { if (link.open) link.send({ t: 'Bye' }); }); addEventListener('focus', () => { if ($('card').hidden) frame?.contentWindow?.focus(); });
addEventListener('keydown', (e) => { if (e.code === 'Escape' && frame && role === 'host' && !$('card').hidden && $('close')) hide(); });
// a controller works these cards too. The game inside keeps still meanwhile (play/main.js, input.card)
{ const pad = makePadCard({ up: () => ($('card').hidden ? null : $('card')) }); let t = 0; const turn = (now) => { requestAnimationFrame(turn); const g = [...(navigator.getGamepads?.() || [])].find((p) => p && p.connected), dt = Math.min(0.05, (now - t) / 1000); t = now; if (g) pad(g, dt); }; requestAnimationFrame(turn); }
if (CAREER) { role = 'host'; yard = { seed: 0, level: keep('ph3d.mayhem') || 'some', n: 1, want: Q.get('point') ? { point: Q.get('point') } : {}, career: 1, co: null }; open(); office(); } else first();

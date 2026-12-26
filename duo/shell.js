// duo/shell.js — the page round a two-player game. It holds the link, so the link lives on while the game inside it changes
// neighbourhood. The codes are swapped here, one step at a time; then the game opens in a frame that fills the window.
// ?career=1: the host's Career (play/careerplay.js). The game is in the frame from the start and the friend comes into it. The page
// inside tells its day (api.day), changes Project by itself (api.turn), and a new morning is a new page for both (api.morning).
// More than two: the host has a seat for each friend, 1 to 3, with a link of its own. Every invite is for one friend. A reply says itself which invite it answers
// (shared/codes.js), so it can be pasted on any of the cards. The list on the card says how each friend stands; one whose code fails touches nobody else.
// A friend has one link, to the host. In a game of two only seat 1 is ever used.
// The lobby: a host who asks for a second invite before anybody has begun gathers them first. Whoever is in waits, the host presses Start, and the yard (Career: the day) opens on every
// page at once. A game of two has no lobby: it opens when the reply links. Who comes after the start drops into the yard that is there.
import { makeLink } from './link.js';
import { VERSION } from '../shared/version.js';
import { makePeer } from '../shared/net.js';
import { read, markOf } from '../shared/codes.js';
import { RELAY } from '../shared/relay.js';
import { thePad } from '../shared/pads.js';
import { makePadCard } from '../play/padcard.js';

const $ = (id) => document.getElementById(id), Q = new URLSearchParams(location.search), esc = (s) => String(s).replace(/[<>&"]/g, (c) => `&#${c.charCodeAt(0)};`);
const line = { lag: Number(Q.get('lag')) || 0, late: Number(Q.get('late')) || 0 };
/** One friend each. code: the invite that is out and not answered yet, at: since when, mark: what the reply to it carries. try: he is being connected. how: how it ended, when he is not in. on: he is in. */
const seats = [1, 2, 3].map((n) => ({ n, link: makeLink(n === 1 ? line : { ...line, net: makePeer() }), pal: '', on: false, gone: false, code: '', mark: -1, at: 0, try: false, how: '', copied: false, tries: 0, late: 0 })), one = seats[0], link = one.link;
const MOST = Q.get('four') === '0' ? 1 : 3, STALE = 10 * 60000, anyOpen = () => seats.some((s) => s.link.open), used = (s) => s.link.open || !!s.code || !!s.how, others = (s) => seats.some((q) => q !== s && (q.link.open || q.code)), keep = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch { return null; } };
let frame = null, role = null, yard = null, name = keep('ph3d.name') || '', busy = false, shown = null;      // shown: whose invite is on the card
/** gather: more than one friend was asked for. going: the yard (Career: the day) is open to friends. waiting: on a friend's page, he is in and the host has not started. NOBODY: the card with only the list on it. */
let gather = false, going = false, waiting = false; const NOBODY = { n: 0, link: { open: true } }, lobby = () => role === 'host' && gather && !going, here = () => seats.filter((s) => s.on && s.link.open);
const CAREER = Q.get('career') === '1';
/** His name, or his number once there is more than one of them. */
const several = (s) => seats.some((q) => q !== s && used(q)) || s.n > 1, palName = (s = one) => s.pal || (role === 'host' && several(s) ? `friend ${s.n}` : 'your friend'), Pal = (s = one) => { const t = palName(s); return t[0].toUpperCase() + t.slice(1); };

const card = (html, over = !!frame) => { shown = null; const c = $('card'); c.innerHTML = `<div class="sheet">${html}</div>`; c.hidden = false; c.classList.toggle('over', over); if (over) document.exitPointerLock?.(); return c; };
const hide = () => { shown = null; $('card').hidden = true; pending(); frame?.contentWindow?.focus(); };
const bar = (html) => { const b = $('bar'); b.hidden = !html; b.innerHTML = html || ''; };
const say = (text, good = false) => { const e = $('msg'); if (e) { e.textContent = text; e.className = good ? 'good' : 'bad'; } };
/** Any trouble with a code, in plain words. what: the one that was asked for. */
function plain(e, what) {
  const inv = what === 'invite', n = e?.short; switch (e?.why) {
    case 'none': return inv ? 'That is not an invite code. It starts with PHI3. Copy the whole code and paste it again.' : 'That is not a reply code. It starts with PHR3. Copy the whole code and paste it again.';
    case 'way': return inv ? 'That is a reply. It goes to the one who started the game. An invite starts with PHI3.' : 'That is an invite, not a reply. Your friend pastes it on their own page, and gets a reply for you that starts with PHR3.';
    case 'old': return 'That code is from an older version of the game. Both of you: press Ctrl + F5, then make a new code.';
    case 'cut': return n ? `The end of that code is missing, ${n} ${n === 1 ? 'letter' : 'letters'}. Copy all of it and paste it again.` : 'Only the start of that code came along. Copy all of it and paste it again.';
    case 'mixed': return 'Something in that code changed on the way. Copy it again with the Copy button, and paste it again.';
    case 'older': return 'That reply goes with an older invite. Send your friend the invite on this card.';
  } return 'This browser could not use that code. Make a new one and try again.';
}
// What this computer found out about its own way to the internet: a line under a code only when something is in the way, and one on the card when it did not work
const BLOCKED = 'This computer could not find its internet address. A VPN, a work network or a strict firewall is in the way: turn it off, or try another network.', blocked = (s = one) => { const f = s.link.found(); return !!f && !f.public && !f.relay; }, under = (s) => (blocked(s) ? `<p class="small" id="net">${BLOCKED}</p>` : '');
const why = (s = one) => (!s.link.found() ? '' : `<p class="small" id="net">${blocked(s) ? BLOCKED : 'This computer is fine. The other one’s network, or the pairing of the two routers, refuses a direct link.'}${RELAY.length && !s.link.found().relay ? ' The relay server did not answer.' : ''}</p>`);
async function copy(box, button) { let ok = false; try { await navigator.clipboard.writeText(box.value); ok = true; } catch { box.select(); try { ok = document.execCommand('copy'); } catch { /* by hand */ } } button.textContent = ok ? 'Copied' : 'Press Ctrl + C'; }

// ── The first card ──
function first() {
  card(`<h1>POST HASTE</h1><h2>${MOST > 1 ? 'Two to four people' : 'Two people'}, one fence</h2><p>You each play on your own computer. One of you starts the game, the ${MOST > 1 ? 'others join' : 'other joins'}.</p><p><input id="name" maxlength="16" placeholder="Your name" value="${esc(name)}"></p><div class="row"><button class="go" id="host">Start a game</button><button class="go" id="join">Join a game</button></div><p class="small"><a href="index.html?${Q.get('seed') ? `seed=${Q.get('seed')}` : ''}">Back to one player</a></p>`);
  $('name').oninput = () => { name = $('name').value.trim().slice(0, 16); keep('ph3d.name', name); }; $('host').onclick = () => { gather = false; for (const s of seats) if (!s.link.open) s.how = s.code = ''; host(); }; $('join').onclick = join;
}
/** Career: one company, the host's. The card before the first invite. */
function office() {
  card(`<h1>POST HASTE</h1><h2>Career with a friend</h2><p>It is your company: your truck, your money, your save. ${MOST > 1 ? 'Up to three friends work for it today, each on their own computer' : 'Your friend works for it today, on their own computer'}. They open the same game, pick “Play with a friend”, then “Join a game”.</p><p><input id="name" maxlength="16" placeholder="Your name" value="${esc(name)}"></p><div class="row"><button class="go" id="host">Make the invite</button><button id="close">Not now</button></div>`);
  $('name').oninput = () => { name = $('name').value.trim().slice(0, 16); keep('ph3d.name', name); }; $('host').onclick = () => host(); $('close').onclick = hide;
}
/** The seat the next invite is for: one whose invite is still out, else the first empty one. null: everybody is here. */
const spare = () => { const L = seats.slice(0, MOST).filter((s) => !s.link.open); return L.find((s) => s.code) || L[0] || null; };
async function host(s = spare(), fresh = true) {
  if (busy || !s) return; if (!fresh && s.code && performance.now() - s.at < STALE) return sheet(s); busy = true; role = 'host'; if (!going && others(s)) gather = true; const mine = ++s.tries; clearTimeout(s.late);
  card(`<h1>POST HASTE</h1><p>Making the invite…</p>`); let code; s.code = ''; s.try = false; try { code = await s.link.invite(); } catch (e) { busy = false; console.warn(e); return failed(s); } busy = false; if (mine !== s.tries) return;
  Object.assign(s, { code, mark: markOf(code), at: performance.now(), how: '', copied: false }); sheet(s); tellLobby();
}
/** How one friend stands, for the list on the card. */
const stands = (s) => (s.link.open ? 'is in' : s.try ? 'connecting…' : s.code ? (s.copied ? 'waiting for the reply' : 'invite not copied yet') : s.how);
/** The list of friends on the card that is up, and the button for one more. Drawn again whenever one of them comes, goes or fails, and what is in the boxes stays. */
function list() {
  const s = shown, L = seats.slice(0, MOST), W = $('who'), M = $('more'), B = $('start'); if (!s || !W) return; const rows = lobby() ? L.filter(used) : L.some((q) => q !== s && used(q)) ? L.filter((q) => q === s || used(q)) : [], empty = L.find((q) => q !== s && !used(q));
  W.innerHTML = rows.map((q) => `<div class="seat${q === s ? ' on' : ''}${q.link.open ? ' in' : ''}"><span><b>${q.pal ? `${q.n}. ${esc(q.pal)}` : `Friend ${q.n}`}</b> ${stands(q)}</span>${q === s ? '<i>this card</i>' : q.link.open ? '' : `<button data-seat="${q.n}">${q.code ? `Show invite ${q.n}` : 'New invite'}</button>`}</div>`).join('');
  if (M) M.innerHTML = empty ? `<div class="seat"><span class="small">${rows.length ? 'One more can join, with an invite of their own.' : going ? 'Up to three friends can join. Each one needs an invite of their own.' : 'More than one friend? Make all the invites first, then you start together.'}</span><button data-seat="${empty.n}">One more friend</button></div>` : '';
  const many = here().length, late = L.some((q) => q.code && !q.link.open); B.innerHTML = !lobby() ? '' : many ? `<button class="go" id="begin">Start with ${many + 1}</button><p class="small">${late ? 'Whoever is not in yet can still join later.' : empty ? 'You all start at the same moment.' : 'Everybody is in.'}</p>` : '<p class="small">You all start together. The Start button comes up when the first friend is in.</p>'; if ($('begin')) $('begin').onclick = start;
  for (const b of $('card').querySelectorAll('[data-seat]')) b.onclick = () => { const q = seats[b.dataset.seat - 1]; if (q.code) sheet(q); else host(q); };
}
/** The lobby's card: the next invite that is not answered yet, or, when none is out, only the list and the Start button. */
function gathering() {
  const q = seats.find((s) => s.code && !s.link.open && !s.try) || seats.find((s) => s.code && !s.link.open); if (q) return sheet(q);
  card(`<h1>POST HASTE</h1><div id="who" class="wait"></div><div id="start"></div><p id="msg"></p><div id="more"></div>${frame ? '<div class="row"><button id="close">Back to the shop</button></div>' : ''}`); shown = NOBODY; list(); if (frame) $('close').onclick = hide;
}
/** Every friend who is in and waits hears who else is there. */
function tellLobby() { if (!lobby()) return; const who = seats.slice(0, MOST).filter((s) => s.on || s.code).map((s) => [s.n, s.pal, s.on ? 1 : 0]); for (const s of here()) s.link.send({ t: 'Lobby', you: s.n, who }); }
/** The host starts: everybody who is in gets the yard now, and it opens on every page. In Career the day opens for them. */
function start() {
  const L = here(); if (!lobby() || !L.length) return; going = true; if (!yard.career) { for (const s of L) send(s); return open(); }
  hide(); if (yard.co) for (const s of L) { tell(s); attach(s); }      // not known yet: api.day tells them
}
/** A friend's page: he is in, the host has not started yet. */
function waits(m) {
  waiting = true; const row = (t, w, on) => `<div class="seat${on ? ' in' : ''}"><span><b>${esc(t)}</b> ${w}</span></div>`, L = Array.isArray(m.who) ? m.who.slice(0, 3) : [];
  card(`<h1>POST HASTE</h1><h2>You are in</h2><p>Waiting for ${one.pal ? esc(one.pal) : 'the host'} to start. The game opens by itself.</p><div id="who" class="wait">${row(one.pal || 'The host', 'starts the game', 1)}${L.map(([n, t, on]) => row(String(t || `Friend ${Number(n)}`), n === m.you ? 'that is you' : on ? 'is in' : 'not in yet', on)).join('')}</div><div class="row"><button id="leave">Leave</button></div>`);
  $('leave').onclick = () => { one.tries++; waiting = false; link.send({ t: 'Bye' }); setTimeout(() => link.close(), 250); if (frame) join(); else first(); };
}
/** The card with one friend's invite, and the place for a reply. */
function sheet(s) {
  const back = frame ? `<div class="row"><button id="close">${lobby() ? 'Back to the shop' : 'Keep playing'}</button></div>` : '', many = several(s), typed = $('reply')?.value || '';
  card(`<div id="who"></div><div id="start" class="flat"></div><span class="step">Step 1 of 2</span><h2>Send this invite to ${esc(palName(s))}</h2><div class="side"><textarea id="code" readonly></textarea><button class="go" id="copy">${many ? `Copy invite ${s.n}` : 'Copy the invite'}</button></div><p>Paste it into a text, an email or a chat. They pick “Join a game”.</p>${under(s)}<div id="two" hidden><span class="step">Step 2 of 2</span><h2>Paste the reply you get back</h2>${many ? '<p>Any friend’s reply works here, in any order.</p>' : ''}<div class="side"><textarea id="reply" placeholder="PHR3…"></textarea><button class="go" id="link">Connect</button></div></div><p id="msg"></p><div id="more"></div>${back}`); shown = s; list(); $('reply').value = typed;
  $('code').value = s.code; $('two').hidden = !s.copied && !seats.some((q) => q.copied && q.code); $('copy').onclick = async () => { await copy($('code'), $('copy')); s.copied = true; if (shown !== s) return; $('two').hidden = false; list(); }; if (back) $('close').onclick = hide; $('link').onclick = () => take($('reply').value.trim());
}
/** A reply is pasted. It says which invite it answers, so it finds its own friend, whichever card is up. */
async function take(text) {
  if (!text) return say('Paste the reply code first.'); let d; try { d = await read('answer', text); } catch (e) { if (!e.why) console.warn(e); return say(plain(e, 'reply')); }
  const s = seats.find((q) => q.mark === d.to), up = shown; if (!s) return say(plain({ why: 'older' })); if (!s.link.open && !s.code) return say(`That reply goes with an invite that has ended. Make ${palName(s)} a new one.`); if (s.link.open) return say(`${Pal(s)} is already in with that invite. Every friend needs an invite of their own${up && !up.link.open ? ': send this one the invite on this card' : ''}.`); if (s.try) return say('That one is already connecting. Give it a moment.', true);
  const mine = s.tries; s.try = true; say(s === up ? 'Connecting…' : `That is the reply to invite ${s.n}. Connecting…`, true); if ($('reply')) $('reply').value = ''; list();
  try { await s.link.accept(d.code); } catch (e) { console.warn(e); s.try = false; if (mine === s.tries) { say(plain(e, 'reply')); list(); } return; }
  clearTimeout(s.late); s.late = setTimeout(() => { if (mine === s.tries && !s.link.open) failed(s); }, 42000);      // shared/net.js says so itself after 40 s
}
function join() {
  card(`<span class="step">Step 1 of 2</span><h2>Paste the invite ${esc(palName())} sent you</h2><textarea id="inv" placeholder="PHI3…"></textarea><div class="row"><button class="go" id="next">Next</button></div><p id="msg"></p>`); $('inv').focus();
  $('next').onclick = async () => {
    const inv = $('inv').value.trim(); if (!inv) return say('Paste the invite code first.'); const mine = ++one.tries; $('next').disabled = true; say('Making your reply…', true); let code; try { code = await link.join(inv); } catch (e) { if (!e.why) console.warn(e); $('next').disabled = false; return say(plain(e, 'invite')); } if (mine !== one.tries) return; role = 'guest';
    card(`<span class="step">Step 2 of 2</span><h2>Send this reply back to ${esc(palName())}</h2><textarea id="code" readonly></textarea><div class="row"><button class="go" id="copy">Copy the reply</button><button id="again">Start again</button></div><p id="msg">Keep this page open. The game opens by itself once they paste it.</p>${under()}`); $('again').onclick = () => { one.tries++; link.close(); if (frame) join(); else first(); }; $('code').value = code; $('copy').onclick = () => copy($('code'), $('copy'));
  };
}
function failed(s = one) {
  clearTimeout(s.late); s.link.close(); s.try = false; s.code = ''; s.how = 'could not get in';
  if (role === 'host' && (frame || others(s))) { tellLobby();      // the rest play on, or are still on their way
    if ($('card').hidden) return pending(); if (shown !== s && shown) { list(); return say(`${Pal(s)} could not get in. Make them a new invite. Nobody else has to do anything.`); }
    const rest = seats.filter((q) => q !== s && q.link.open).map((q) => esc(Pal(q))), out = seats.filter((q) => q !== s && q.code && !q.link.open);
    card(`${lobby() ? '<div id="who"></div><div id="start" class="flat"></div>' : ''}<h2>${esc(Pal(s))} could not get in</h2><p>Make a new invite for this friend only.${rest.length ? ` ${rest.join(' and ')} ${rest.length > 1 ? 'stay' : 'stays'} in${lobby() ? '' : ' the game'}.` : ''}${out.length ? ` ${out.length > 1 ? `Invites ${out.map((q) => q.n).join(' and ')} still work` : `Invite ${out[0].n} still works`}.` : ''}</p><p>If it fails again, they should try home Wi-Fi, not a phone or office network.</p>${why(s)}<div class="row"><button class="go" id="again">New invite</button>${out.length ? `<button id="rest">Show invite ${out[0].n}</button>` : ''}${frame ? `<button id="close">${lobby() ? 'Back to the shop' : 'Keep playing'}</button>` : ''}</div><p id="msg"></p>`);
    if (lobby()) { shown = s; list(); } $('again').onclick = () => host(s); if ($('rest')) $('rest').onclick = () => (out[0].code ? sheet(out[0]) : host(out[0])); if ($('close')) $('close').onclick = hide; return;
  }
  card(`<h2>The two computers can’t reach each other</h2><p>Try both on home Wi-Fi, not a phone or office network. Then start again with a new code.</p>${why(s)}<div class="row"><button class="go" id="again">Start again</button></div>`); $('again').onclick = () => (frame ? join() : first());
}

// ── The link is up ──
function onState(s, q) {
  if (q === 'open') { clearTimeout(s.late); s.link.heard = performance.now(); s.gone = s.try = false; s.code = s.how = ''; if (!frame && !lobby() && (!shown || shown === s)) card(`<h1>POST HASTE</h1><p class="good">Connected.</p>`); s.link.send({ t: 'Hi', v: VERSION, name }); }
  else if ((q === 'closed' || q === 'failed') && (waiting || (lobby() && s.on))) dropped(s);
  else if (q === 'failed' && (!frame || (role === 'host' && !s.on))) { if (role !== 'host' || s.code) failed(s); } else if ((q === 'closed' || q === 'failed') && frame) dropped(s);
}
function dropped(s = one) {
  const gone = s.gone; s.on = false; s.link.detach(); if (!lobby()) frame?.contentWindow.PHDUO?.dropped(s.n); if (role === 'host') { s.how = gone ? 'left' : 'dropped off'; tellLobby(); if ($('card').hidden) pending(); else list(); return; }
  frame?.contentWindow.PHDUO?.freeze(); bar(''); const early = waiting; waiting = false;
  card(gone ? `<h2>${esc(Pal())} ended the game</h2><p>${early ? 'It had not started yet.' : 'Thanks for the help with the fence.'}</p><div class="row"><button class="go" id="alone">Play by yourself</button><button id="rejoin">Join again</button></div>` : `<h2>The link to ${esc(palName())} is gone</h2><p>Either their game was closed or the connection dropped. ${early ? '' : 'If their game is still open, so is the yard, with all your work in it. '}Ask for a new invite code and join again.</p><div class="row"><button class="go" id="rejoin">Join again</button><button id="alone">Play by yourself</button></div>`);
  $('alone').onclick = () => { location.href = early || !yard || yard.career ? 'index.html' : `index.html?seed=${yard.seed}`; }; $('rejoin').onclick = join;
}
for (const s of seats) { s.link.onState((q) => onState(s, q)); s.link.onShell((m) => heard(s, m)); }
function heard(s, m) {
  if (m.t === 'Hi') {
    s.pal = String(m.name || '').slice(0, 16); if (m.v !== VERSION) { s.link.send({ t: 'Hi', v: VERSION, name }); setTimeout(() => { s.link.close(); if (role === 'host') { s.how = 'has a different version'; if (lobby() && shown === s) gathering(); else list(); } }, 400); if (others(s)) { bar(`<span>${esc(Pal(s))} has a different version of the game. Close it, open it again and press Ctrl + F5.</span>`); return; } card(`<h2>You have different versions of the game</h2><p>Both of you: close the game, open it again and press Ctrl + F5. Then make a new code.</p><div class="row"><button class="go" id="again">Start again</button></div>`); $('again').onclick = () => location.reload(); return; }
    if (role === 'host') { yard ||= { seed: Number(Q.get('seed')) || Math.floor(Math.random() * 1e6), level: keep('ph3d.mayhem') || 'some', n: 1, want: Object.fromEntries(['shape', 'height', 'colour', 'weight', 'kind', 'style', 'stain', 'old', 'posts', 'gate', 'hot', 'point'].filter((k) => Q.get(k)).map((k) => [k, Q.get(k)])) }; /* want: the host's ?shape= and the like, so both build the same */ s.on = true;
      if (lobby()) { tellLobby(); if ($('card').hidden) return pending(); if (busy) return; if (!shown || shown === s) gathering(); else list(); return say(`${Pal(s)} is in.`, true); }
      going = true; pending(); if (shown && shown !== s) { list(); say(`${Pal(s)} is in.`, true); } if (yard.career) { if (!shown || shown === s) hide(); if (yard.co) { tell(s); attach(s); } return; } send(s); if (frame) { if (!shown || shown === s) hide(); attach(s); } else open(); }
  } else if (m.t === 'Lobby') { if (role === 'guest') waits(m); }
  else if (m.t === 'Yard') { waiting = false; yard = { seed: m.seed, at: m.at, from: m.from, level: m.level, n: m.n, you: m.you || 1, want: m.want || {}, ...(m.career ? { career: 1, co: String(m.co), done: m.done || {}, sites: m.sites || {} } : {}) }; open(); }
  else if (m.t === 'Next') { if (!yard?.career) next(m.at, m.seed, m.from); } else if (m.t === 'Bye') { s.gone = true; s.link.close(); dropped(s); }
}
/** Which yard it is, for one friend: his number in it goes along when it is not 1. */
const send = (s, more = {}) => s.link.send({ t: 'Yard', ...yard, ...more, name, ...(s.n > 1 ? { you: s.n } : {}) }), sendAll = (more) => { for (const s of seats) if (s.link.open) send(s, more); };

// ── The game inside ──
/** The line at the top while the game goes on: who could not get in, left or dropped off, which invites are still out, and the way back to them. */
let quiet = 0;
function pending() {
  clearTimeout(quiet); if (role !== 'host' || !frame || !$('card').hidden) return bar('');
  const W = lobby() ? here() : []; if (W.length) { bar(`<span>${W.map((s) => esc(Pal(s))).join(' and ')} ${W.length > 1 ? 'are' : 'is'} in, waiting for you to start.</span><button id="back">Show the list (I)</button>`); $('back').onclick = () => api.invite(); return; }
  const L = seats.filter((s) => !s.link.open), off = L.filter((s) => s.how), out = L.filter((s) => s.code && s.copied); if (!off.length && !out.length) return bar('');
  const s = off[0] || out[0]; bar(`<span>${off.map((q) => `${esc(Pal(q))} ${q.how}.`).join(' ')}${off.length ? ' You can keep building.' : ''} ${out.length ? `${out.length > 1 ? `Invites ${out.map((q) => q.n).join(' and ')} are` : several(out[0]) ? `Invite ${out[0].n} is` : 'Your invite is'} still out.` : ''}</span><button id="back">${!off.length ? 'Paste the reply (I)' : s.how === 'could not get in' ? 'New invite (I)' : 'Invite back (I)'}</button>`); $('back').onclick = () => api.invite(s);
  quiet = setTimeout(() => { if ($('card').hidden) bar(''); }, STALE);      // a friend's page waits ten minutes for the host, no longer
}
function open() {
  for (const s of seats) s.link.detach(); frame?.remove(); frame = document.createElement('iframe'); frame.id = 'game'; frame.allow = 'autoplay; fullscreen; gamepad; clipboard-write'; const q = new URLSearchParams({ duo: role, seed: yard.seed, mayhem: yard.level }); for (const k of ['gfx', 'stats', 'still', ...(role === 'host' ? ['levels'] : [])]) if (Q.get(k)) q.set(k, Q.get(k)); for (const [k, v] of Object.entries(yard.want || {})) q.set(k, v); if (yard.career) { q.delete('seed'); q.set('career', '1'); } if (yard.at) q.set('at', yard.at); if (yard.from) q.set('from', yard.from);
  frame.src = `index.html?${q}`; document.body.prepend(frame); shown = null; $('card').hidden = true; pending(); frame.onload = () => { frame.contentWindow.focus(); frame.contentWindow.addEventListener('keydown', (e) => { if (e.code === 'KeyI' && !e.repeat && !$('bar').hidden && $('back')) $('back').click(); }); };
}
/** One friend's messages go into the game from here, or everybody's who is linked. */
function attach(s = null) { if (lobby()) return; const g = frame.contentWindow.PHDUO; if (g) for (const q of s ? [s] : seats) if (q.link.open) { g.joined(q.n); q.link.attach((m) => g.take(m, q.n)); } }
/** Career: the company and its board as they were this morning, and the fences that went up since. */
function tell(s = null) { const now = frame?.contentWindow.PHDUO?.day?.() || {}; if (s) send(s, now); else sendAll(now); }
/** at: the next address in the same town, from: where the truck stands (play/nextyard.js). Without at: a new town. */
function next(at, seed, from) { const same = /^[a-z]\d$/.test(at || '') && Number.isInteger(seed); if (role !== 'host') return link.send(same ? { t: 'Next', at, seed, from } : { t: 'Next' }); yard = { seed: same ? seed : Math.floor(Math.random() * 1e6), at: same ? at : undefined, from: same ? from : undefined, level: yard.level, n: yard.n + 1 }; sendAll(); open(); }
const api = window.PHLINK = {
  link, /** Everybody the host can have, { n, link, pal, on }; a friend has the first one, the host. */ seats, get role() { return role; }, get yard() { return yard; }, get pal() { return one.pal; }, /** How many can still come in. */ get room() { return role === 'host' ? seats.slice(0, MOST).filter((s) => !s.link.open).length : 0; }, get name() { return name; }, town: null, attach, next,
  /** Career, host: today's company is known. Whoever is linked gets it now. */ day(co) { yard.co = co; if (anyOpen() && !lobby()) tell(); }, /** The host has begun to play. Whoever still waits in the lobby comes along now, and nobody waits after this. */ begun() { if (role !== 'host') return; if (lobby() && here().length) start(); going = true; }, /** The next Project, in the same page: its number. */ turn: () => ++yard.n, /** A new morning. */ morning() { if (role !== 'host') return; if (!anyOpen()) going = gather = false; yard = { ...yard, n: yard.n + 1, co: null }; open(); },
  get linked() { return anyOpen() && !lobby(); }, get lobby() { return lobby(); }, invite(s = null) { if (lobby() && here().length && $('card').hidden) { bar(''); gathering(); } else if (role === 'host' && api.room && $('card').hidden) { bar(''); if (CAREER && !name) office(); else host(s?.n && !s.link.open ? s : spare(), false); } },
};
addEventListener('pagehide', () => { for (const s of seats) if (s.link.open) s.link.send({ t: 'Bye' }); }); addEventListener('focus', () => { if ($('card').hidden) frame?.contentWindow?.focus(); });
addEventListener('keydown', (e) => { if (e.code === 'Escape' && frame && role === 'host' && !$('card').hidden && $('close')) hide(); });
// a controller works these cards too. The game inside keeps still meanwhile (play/main.js, input.card)
{ const pad = makePadCard({ up: () => ($('card').hidden ? null : $('card')) }); let t = 0; const turn = (now) => { requestAnimationFrame(turn); const g = thePad(), dt = Math.min(0.05, (now - t) / 1000); t = now; if (g) pad(g, dt); }; requestAnimationFrame(turn); }
if (CAREER) { role = 'host'; yard = { seed: 0, level: keep('ph3d.mayhem') || 'some', n: 1, want: Q.get('point') ? { point: Q.get('point') } : {}, career: 1, co: null }; open(); office(); } else first();

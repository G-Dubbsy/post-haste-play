// duo/shell.js — the front door of the game, and the page round a game with friends. The menu is one question on a screen (play/front.js): alone or with friends, host or join, and so on.
// Alone it goes on to index.html. With friends it stays: it holds the link, so the link lives on while the game inside it changes
// neighbourhood. Invites and replies are swapped here, one friend on a screen; then the game opens in a frame that fills the window.
// ?career=1: the host's Career (play/careerplay.js). The game is in the frame from the start and the friend comes into it. The page
// inside tells its day (api.day), changes Project by itself (api.turn), and a new morning is a new page for both (api.morning).
// More than two: the host has a seat for each friend, 1 to 3, with a link of its own. Every invite is for one friend. A reply says itself which invite it answers
// (shared/codes.js), so it can be pasted on the screen of any of them. The lobby says how each friend stands; one whose code fails touches nobody else.
// A friend has one link, to the host. In a game of two only seat 1 is ever used.
// The lobby: a host who said two or three friends gathers them first. Whoever is in waits, the host presses Start, and the yard (Career: the day) opens on every
// page at once. A game of two has no lobby: it opens when the reply links. Who comes after the start drops into the yard that is there.
import { makeLink } from './link.js';
import { VERSION } from '../shared/version.js';
import { makePeer } from '../shared/net.js';
import { read, markOf } from '../shared/codes.js';
import { RELAY } from '../shared/relay.js';
import { thePad } from '../shared/pads.js';
import { makePadCard, nextOf } from '../play/padcard.js';
import { makeScreens, makeSolo } from '../play/front.js';

const $ = (id) => document.getElementById(id), Q = new URLSearchParams(location.search), esc = (s) => String(s).replace(/[<>&"]/g, (c) => `&#${c.charCodeAt(0)};`);
const line = { lag: Number(Q.get('lag')) || 0, late: Number(Q.get('late')) || 0 };
/** One friend each. code: the invite that is out and not answered yet, at: since when, mark: what the reply to it carries. try: he is being connected. how: how it ended, when he is not in. on: he is in. */
const seats = [1, 2, 3].map((n) => ({ n, link: makeLink(n === 1 ? line : { ...line, net: makePeer() }), pal: '', on: false, gone: false, code: '', mark: -1, at: 0, try: false, how: '', copied: false, tries: 0, late: 0 })), one = seats[0], link = one.link;
const MOST = Q.get('four') === '0' ? 1 : 3, STALE = 10 * 60000, anyOpen = () => seats.some((s) => s.link.open), used = (s) => s.link.open || !!s.code || !!s.how, others = (s) => seats.some((q) => q !== s && (q.link.open || q.code)), keep = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch { return null; } };
let frame = null, role = null, yard = null, name = keep('ph3d.name') || '', busy = null, want = 1;      // busy: whose invite is being made. want: how many friends he asked for
/** gather: more than one friend was asked for, so they wait for each other. going: the yard (Career: the day) is open to friends. waiting: on a friend's page, he is in and the host has not started. */
let gather = false, going = false, waiting = false; const lobby = () => role === 'host' && gather && !going, here = () => seats.filter((s) => s.on && s.link.open);
const CAREER = Q.get('career') === '1';
/** His name, or his number once there is more than one of them. */
const several = (s) => want > 1 || seats.some((q) => q !== s && used(q)) || s.n > 1, palName = (s = one) => s.pal || (role === 'host' && several(s) ? `friend ${s.n}` : 'your friend'), Pal = (s = one) => { const t = palName(s); return t[0].toUpperCase() + t.slice(1); };

const card = (html, over = !!frame) => { const c = $('card'); c.innerHTML = `<div class="sheet">${html}</div>`; c.hidden = false; c.classList.toggle('over', over); if (over) document.exitPointerLock?.(); return c; };
const hide = () => { M.clear(); $('card').hidden = true; pending(); frame?.contentWindow?.focus(); };
/** The screens. The first one has a way back only when a game is behind it. */
const M = makeScreens({ card: (html) => card(html), out: () => (!frame || role !== 'host' ? '' : yard?.career && !going ? 'Back to the shop' : 'Keep playing'), hide });
const bar = (html) => { const b = $('bar'); b.hidden = !html; b.innerHTML = html || ''; };
const say = (text, good = false) => { const e = $('msg'); if (e) { e.textContent = text; e.className = good ? 'good' : 'bad'; } };
/** Any trouble with a code, in plain words. what: the one that was asked for. */
function plain(e, what) {
  const inv = what === 'invite', n = e?.short; switch (e?.why) {
    case 'none': return inv ? 'That is not an invite. An invite starts with PHI3. Copy all of it and paste it again.' : 'That is not a reply. A reply starts with PHR3. Copy all of it and paste it again.';
    case 'way': return inv ? 'That is a reply. It goes back to the host. An invite starts with PHI3.' : 'That is an invite, not a reply. Your friend pastes it on their screen, and gets a reply for you that starts with PHR3.';
    case 'old': return 'That is from an older version of the game. Both of you: press Ctrl + F5, then start with a new invite.';
    case 'cut': return n ? `The end of it is missing, ${n} ${n === 1 ? 'letter' : 'letters'}. Copy all of it and paste it again.` : 'Only the start of it came along. Copy all of it and paste it again.';
    case 'mixed': return 'Something in it changed on the way. Copy it again with the Copy button, and paste it again.';
    case 'older': return 'That reply goes with an older invite. Send your friend the one on this screen.';
  } return 'This browser could not use that. Start again with a new invite.';
}
// What this computer found out about its own way to the internet: a line under a code only when something is in the way, and one on the card when it did not work
const BLOCKED = 'This computer could not find its internet address. A VPN, a work network or a strict firewall is in the way: turn it off, or try another network.', blocked = (s = one) => { const f = s.link.found(); return !!f && !f.public && !f.relay; }, under = (s) => (blocked(s) ? `<p class="small" id="net">${BLOCKED}</p>` : '');
const why = (s = one) => (!s.link.found() ? '' : `<p class="small" id="net">${blocked(s) ? BLOCKED : 'This computer is fine. The trouble is on the other network, or between the two.'}${RELAY.length && !s.link.found().relay ? ' The relay server did not answer.' : ''}</p>`);
async function copy(box, button) { let ok = false; try { await navigator.clipboard.writeText(box.value); ok = true; } catch { box.select(); try { ok = document.execCommand('copy'); } catch { /* by hand */ } } button.textContent = ok ? 'Copied' : 'Press Ctrl + C'; return ok; }

// ── The screens ──
const solo = makeSolo({ M, Q });
/** Which steps there are on the way to the first invite: his name when it is not known yet, which game when the link does not say, how many. */
let path = []; const step = (k) => { const i = path.indexOf(k); return i < 0 || path.length < 2 || going ? '' : `Step ${i + 1} of ${path.length}`; }, seatUp = () => M.top?.seat || null; let typed = '', note = null, inv = '', reply = '';
const title = () => { M.ask({ title: true, body: '<button class="little" id="set">Controls and settings</button>' }, [{ say: 'Play alone', do: () => M.go(solo.solo) }, { say: 'Play with friends', do: () => M.go(friends) }], 'tall'); $('set').onclick = () => M.go(solo.set); };
const friends = () => { M.ask({ h: 'Play with friends', body: known() ? `<button class="little" id="me">${name ? `Your name: ${esc(name)}` : 'Add your name'}</button>` : '' }, [{ say: 'Host a game', note: MOST > 1 ? 'Up to three friends play with you' : 'A friend plays with you', do: hosting }, { say: 'Join a game', note: 'You got an invite from a friend', do: joining }]); if ($('me')) $('me').onclick = () => { path = []; M.go(naming(() => M.back(), 'Done')); }; };
const setName = (v) => { name = v.trim().slice(0, 16); keep('ph3d.name', name); };
/** His name. An empty one is fine. */
const naming = (then, words = 'Next') => () => { M.sheet({ step: step('name'), h: 'What is your name?', help: 'Your friends see it in the game.', body: `<input id="myname" maxlength="16" value="${esc(name)}" autocomplete="off">`, at: 'myname', go: { say: words, do: () => { asked = true; then(); } } }); $('myname').oninput = () => setName($('myname').value); };
let asked = false;      // his name was asked for on this visit: not again, also when he left it empty
const known = () => !!name || asked, way = (L) => { path = [...(known() ? [] : ['name']), ...L]; }, crowd = MOST > 1 ? ['many', 'invite'] : ['invite'];
function hosting() { way(['game', ...crowd]); M.go(known() ? which : naming(() => M.go(which))); }
/** Career's own way in, over the shop: which game is known. */
function crew() { way(crowd); M.set([known() ? (MOST > 1 ? many : one.screen) : naming(on2)]); }
/** He hosts now. Was he on his way into somebody else's game: that ends. */
function asHost() { if (role === 'host') return; if (role === 'guest') { one.tries++; link.close(); answered = reply = ''; unload(); } role = 'host'; }
function joining() { way(['paste', 'reply']); M.go(known() ? paste : naming(() => M.go(paste))); }
/** The host: which game. Another choice puts away what was loading behind the first one. */
const which = () => M.ask({ step: step('game'), h: 'What do you want to play?' }, [{ say: 'Quick Build', note: 'Build one fence together', on: role === 'host' && !!yard && !yard.career, do: () => { asHost(); if (yard?.career) unload(); yard ||= quick(); on2(); } }, { say: 'Career', note: 'Your fence company. Your friends work for it', on: !!yard?.career, do: () => { asHost(); if (!yard?.career) { unload(); yard = work(); load(); } on2(); } }]); function on2() { if (MOST > 1) M.go(many); else first(); }
const many = () => M.ask({ step: step('many'), h: 'How many friends?', help: yard?.career ? 'It is your company. Your friends work for it today.' : '' }, [1, 2, 3].map((n) => ({ say: String(n), note: n > 1 ? 'friends' : 'friend', on: n === want, do: () => { want = Math.max(n, ...here().map((s) => s.n)); gather = want > 1 || here().length > 0; first(); } })), 'three');
/** On to one friend's screen. An invite that is too old by now is made again, one that ended as well when that is what he asked for. */
const stale = (s) => !!s.code && !s.try && performance.now() - s.at > STALE, visit = (s, fresh = false) => { note = null; M.go(s.screen); if (stale(s) || (fresh && !s.code && s.how)) host(s, true); };
const first = () => { const s = seats.slice(0, want).find((q) => !q.link.open); if (s) visit(s); else M.go(room); }, quick = () => ({ seed: Number(Q.get('seed')) || Math.floor(Math.random() * 1e6), level: keep('ph3d.mayhem') || 'some', n: 1, want: Object.fromEntries(['shape', 'height', 'colour', 'weight', 'kind', 'style', 'stain', 'old', 'posts', 'gate', 'hot', 'point'].filter((k) => Q.get(k)).map((k) => [k, Q.get(k)])) }) /* want: the host's ?shape= and the like, so both build the same */, work = () => ({ seed: 0, level: keep('ph3d.mayhem') || 'some', n: 1, want: Q.get('point') ? { point: Q.get('point') } : {}, career: 1, co: null });
function unload() { frame?.remove(); frame = null; yard = null; }
/** The seat the next invite is for: one whose invite is still out, else the first empty one. null: everybody is here. */
const spare = () => { const L = seats.slice(0, MOST).filter((s) => !s.link.open); return L.find((s) => s.code) || L[0] || null; };
/** Makes the invite for one friend. The one that is out stays good for ten minutes. */
async function host(s, fresh = false) {
  if (!fresh && s.code && !stale(s)) return; asHost(); const mine = ++s.tries; clearTimeout(s.late); busy = s; s.code = s.how = ''; s.try = false; if (fresh) note = null; let code = ''; draw();
  try { code = await s.link.invite(); } catch (e) { console.warn(e); } if (busy === s) busy = null; if (mine !== s.tries) return; if (!code) return failed(s);
  Object.assign(s, { code, mark: markOf(code), at: performance.now(), how: '', copied: false }); draw(); tellLobby();
}
/** What is up, once more: somebody came, went or failed. What was typed stays. */
function draw() { if (!$('card').hidden && (seatUp() || M.top === room)) M.draw(); }
/** How one friend stands. */
const stands = (s) => (s.link.open ? 'is in' : s.try ? 'connecting…' : s.code ? (s.copied ? 'waiting for the reply' : 'invite not sent yet') : s.how || 'no invite yet');
/** One friend: the invite to send, and the reply that comes back. */
function invite(s) {
  const n = s.n, L = seats.slice(0, want), next = L.find((q) => q.n > n && !q.link.open), pill = [step('invite'), several(s) ? `Friend ${n}${going ? '' : ` of ${want}`}` : ''].filter(Boolean).join(' &nbsp; '), on = !several(s) ? null : next && !going ? { say: 'Next friend', id: 'on', do: () => visit(next) } : { say: 'Who is in', id: 'on', do: () => (M.has(room) ? M.to(room) : M.go(room)) }, msg = `<p id="msg"${note ? ` class="${note[1] ? 'good' : 'bad'}"` : ''}>${note ? esc(note[0]) : ''}</p>`;
  if (s.link.open) return M.sheet({ step: pill, h: `${esc(Pal(s))} is in`, body: msg, go: on }); if (busy === s) return M.sheet({ step: pill, h: 'Making the invite…' });
  if (s.how) return M.sheet({ step: pill, h: `${esc(Pal(s))} ${s.how}`, help: s.how === 'could not get in' ? 'Send a new invite. Home Wi-Fi works best, not a phone or an office network.' : s.how === 'has a different version' ? 'Both of you: press Ctrl + F5. Then send a new invite.' : 'Send a new invite to bring them back.', body: `${s.how === 'could not get in' ? why(s) : ''}${msg}`, go: { say: 'New invite', id: 'again', do: () => host(s, true) } });
  if (!s.code) { $('card').hidden = false; return host(s); } const two = s.copied || seats.some((q) => q.copied && q.code);
  M.sheet({ step: pill, h: several(s) ? `Invite friend ${n}` : 'Invite your friend', help: 'Send this to them. They open the game and pick “Join a game”.', at: s.copied ? 'reply' : 'copy',
    body: `<div class="side"><textarea id="code" readonly></textarea><button class="${s.copied ? '' : 'go'}" id="copy">${s.copied ? 'Copy again' : 'Copy the invite'}</button></div>${under(s)}<div id="two"${two ? '' : ' hidden'}><h3>Paste the reply they send back</h3><div class="side"><textarea id="reply" placeholder="PHR3…"></textarea><button class="go" id="link">Connect</button></div></div>${msg}`, go: on && { ...on, quiet: true } });
  $('code').value = s.code; $('reply').value = typed; $('reply').oninput = () => { typed = $('reply').value; }; $('reply').onpaste = () => setTimeout(() => { if ($('reply')?.value.trim()) take($('reply').value.trim()); }, 0); $('link').onclick = () => take($('reply').value.trim());
  $('copy').onclick = async () => { const done = await copy($('code'), $('copy')); s.copied = true; if (seatUp() !== s || !$('two')) return; $('copy').classList.remove('go'); $('two').hidden = false; if (done) $('reply').focus({ preventScroll: true }); };
}
for (const s of seats) { s.screen = () => invite(s); s.screen.seat = s; }
/** Who is in. Before the start this is the lobby, with the Start button. */
const room = () => {
  const L = seats.slice(0, MOST).filter((s) => s.n <= want || used(s)), many = here().length, wait = lobby(), empty = seats.slice(0, MOST).find((s) => !L.includes(s));
  M.sheet({ h: wait && many && many === L.length ? 'Everybody is in' : 'Who is in', help: !wait ? '' : many ? (many < L.length ? 'Whoever is late can still join after you start.' : 'You all start at the same moment.') : 'You can start when the first friend is in.', at: wait && many ? 'begin' : '',
    body: `<div id="who"><div class="seat in"><span><b>${esc(name || 'You')}</b> ${name ? 'that is you' : ''}</span></div>${L.map((s) => `<div class="seat${s.link.open ? ' in' : ''}"><span><b>${esc(s.pal || `Friend ${s.n}`)}</b> ${stands(s)}</span>${s.link.open ? '' : `<button data-seat="${s.n}">${s.try ? 'Show' : s.code ? (s.copied ? 'Paste the reply' : 'Show the invite') : 'New invite'}</button>`}</div>`).join('')}${empty ? `<div class="seat"><span class="small">Room for one more</span><button data-seat="${empty.n}">One more friend</button></div>` : ''}</div>`,
    go: wait && many ? { say: `Start with ${many + 1}`, id: 'begin', do: start } : null });
  for (const b of $('card').querySelectorAll('[data-seat]')) b.onclick = () => { const s = seats[b.dataset.seat - 1]; want = Math.max(want, s.n); if (!going) gather = want > 1; visit(s, true); };
};
/** A friend is in, and the others are waited for: the next one who has no invite yet, else the list. */
function came(s) {
  tellLobby(); if ($('card').hidden) return pending(); if (seatUp() !== s) { note = [`${Pal(s)} is in.`, true]; return draw(); }
  note = [`${Pal(s)} is in.`, true]; const q = seats.slice(0, want).find((o) => !o.link.open && !o.code && !o.how && !o.try); if (q && !M.has(room)) M.swap(q.screen); else M.to(room);
}
/** Every friend who is in and waits hears who else is there. */
function tellLobby() { if (!lobby()) return; const who = seats.slice(0, MOST).filter((s) => s.on || s.code).map((s) => [s.n, s.pal, s.on ? 1 : 0]); for (const s of here()) s.link.send({ t: 'Lobby', you: s.n, who }); }
/** The host starts: everybody who is in gets the yard now, and it opens on every page. In Career the day opens for them. */
function start() {
  const L = here(); if (!lobby() || !L.length) return; going = true; if (!yard.career) { for (const s of L) send(s); return open(); }
  hide(); if (yard.co) for (const s of L) { tell(s); attach(s); }      // not known yet: api.day tells them
}
/** A reply is pasted. It says which invite it answers, so it finds its own friend, whichever card is up. */
async function take(text) {
  if (!text) return say('Paste the reply first.'); let d; try { d = await read('answer', text); } catch (e) { if (!e.why) console.warn(e); return say(plain(e, 'reply')); }
  const s = seats.find((q) => q.mark === d.to), up = seatUp(); if (!s) return say(plain({ why: 'older' })); if (!s.link.open && !s.code) return say(`That reply goes with an invite that has ended. Make ${palName(s)} a new one.`); if (s.link.open) return say(`${Pal(s)} is already in with that invite. Every friend needs an invite of their own${up && !up.link.open ? ': send this one the invite on this screen' : ''}.`); if (s.try) return say('That one is already connecting. Give it a moment.', true);
  const mine = s.tries; s.try = true; note = [s === up ? 'Connecting…' : `That is the reply to invite ${s.n}. Connecting…`, true]; typed = ''; draw();
  try { await s.link.accept(d.code); } catch (e) { console.warn(e); s.try = false; if (mine === s.tries) { note = [plain(e, 'reply'), false]; draw(); } return; }
  clearTimeout(s.late); s.late = setTimeout(() => { if (mine === s.tries && !s.link.open) failed(s); }, 42000);      // shared/net.js says so itself after 40 s
}
/** A friend: the invite he got. The one he had stays in the box, and so does the reply to it. */
const paste = () => {
  M.sheet({ step: step('paste'), h: 'Paste the invite', help: 'Your friend sent it to you. It starts with PHI3.', body: '<textarea id="inv" placeholder="PHI3…"></textarea><p id="msg"></p>', at: 'inv', go: { say: 'Next', id: 'next', do: () => answer() } });
  $('inv').value = inv; $('inv').oninput = () => { inv = $('inv').value; }; $('inv').onpaste = () => setTimeout(() => { if ($('inv')?.value.trim() && !$('next').disabled) answer(); }, 0);
};
let answered = '';
async function answer() {
  const t = $('inv').value.trim(); inv = t; if (!t) return say('Paste the invite first.'); if (t === answered && reply && role === 'guest' && link.state === 'waiting') return M.go(back);
  leaveHost(); const mine = ++one.tries; $('next').disabled = true; say('One moment…', true); let code; try { code = await link.join(t); } catch (e) { if (!e.why) console.warn(e); if (mine !== one.tries) return; if ($('next')) $('next').disabled = false; return say(plain(e, 'invite')); }
  if (mine !== one.tries) return; role = 'guest'; reply = code; answered = t; if (M.top === paste) M.go(back);
}
/** He was a host a moment ago and joins somebody else now. */
function leaveHost() { if (role !== 'host') return; for (const s of seats) { s.tries++; clearTimeout(s.late); if (s.link.open) s.link.send({ t: 'Bye' }); Object.assign(s, { on: false, try: false, code: '', how: '', pal: '' }); if (s !== one) s.link.close(); } gather = going = false; want = 1; busy = null; role = null; unload(); }
const back = () => {
  M.sheet({ step: step('reply'), h: 'Send this reply back', help: 'Then keep this page open. The game opens by itself.', body: `<div class="side"><textarea id="code" readonly></textarea><button class="go" id="copy">Copy the reply</button></div>${under()}<p id="msg" class="good"></p>`, at: 'copy' });
  $('code').value = reply; $('copy').onclick = async () => { await copy($('code'), $('copy')); if (M.top === back) say('Now send it to your friend. Waiting for them…', true); };
};
/** A friend's page: he is in, the host has not started yet. */
let seen = null; const inside = () => {
  const m = seen, row = (t, w, on) => `<div class="seat${on ? ' in' : ''}"><span><b>${esc(t)}</b> ${w}</span></div>`, L = Array.isArray(m.who) ? m.who.slice(0, 3) : [];
  M.sheet({ h: 'You are in', help: `Waiting for ${one.pal ? esc(one.pal) : 'the host'} to start. The game opens by itself.`, body: `<div id="who">${row(one.pal || 'The host', 'starts the game', 1)}${L.map(([n, t, on]) => row(String(t || `Friend ${Number(n)}`), n === m.you ? 'that is you' : on ? 'is in' : 'not in yet', on)).join('')}</div><div class="nav"><button id="leave">Leave</button></div>` }); $('leave').onclick = () => M.go(sure);
}, sure = () => M.sheet({ h: 'Leave the game?', help: 'To come back you need a new invite.', at: 'back1', back: 'Stay', go: { say: 'Leave', do: () => { one.tries++; waiting = false; answered = inv = ''; link.send({ t: 'Bye' }); setTimeout(() => link.close(), 250); M.set([title, friends]); } } });
function waits(m) { waiting = true; seen = m; if (M.top === sure && M.has(inside)) return; M.set([inside]); }
const again = () => { inv = answered = ''; path = ['paste', 'reply']; M.set([title, friends, paste]); };
function failed(s = one) {
  clearTimeout(s.late); s.link.close(); s.try = false; s.code = ''; s.how = 'could not get in';
  if (role === 'host') { tellLobby(); if ($('card').hidden) return pending(); note = seatUp() && seatUp() !== s ? [`${Pal(s)} could not get in and needs a new invite. Nobody else has to do anything.`, false] : null; return draw(); }
  s.how = ''; M.clear(); M.sheet({ h: 'You could not get in', help: 'Ask your friend for a new invite. Home Wi-Fi works best, not a phone or an office network.', body: why(s), go: { say: 'Try again', id: 'again', do: again } });
}

// ── The link is up ──
function onState(s, q) {
  if (q === 'open') { clearTimeout(s.late); s.link.heard = performance.now(); s.gone = s.try = false; s.code = s.how = ''; if (role === 'guest' && !frame) { M.clear(); card('<h1 class="name">POST HASTE</h1><p class="good">You are in. One moment…</p>'); } s.link.send({ t: 'Hi', v: VERSION, name }); }
  else if ((q === 'closed' || q === 'failed') && (waiting || (lobby() && s.on))) dropped(s);
  else if (q === 'failed' && (!frame || (role === 'host' && !s.on))) { if (role !== 'host' || s.code) failed(s); } else if ((q === 'closed' || q === 'failed') && frame) dropped(s);
}
function dropped(s = one) {
  const gone = s.gone; s.on = false; s.link.detach(); if (!lobby()) frame?.contentWindow.PHDUO?.dropped(s.n); if (role === 'host') { s.how = gone ? 'left' : 'dropped off'; tellLobby(); if ($('card').hidden) pending(); else draw(); return; }
  frame?.contentWindow.PHDUO?.freeze(); bar(''); const early = waiting; waiting = false;
  M.clear(); const alone = () => { location.href = early || !yard || yard.career ? 'friend.html' : `index.html?seed=${yard.seed}`; }, L = [{ say: 'Join again', note: 'With a new invite', do: again }, early ? { say: 'Main menu', do: () => { M.set([title]); } } : { say: 'Play alone', note: yard?.career ? 'Your own company, or one fence' : 'The same street, by yourself', do: alone }];
  M.ask({ h: gone ? `${esc(Pal())} ended the game` : `The link to ${esc(palName())} is gone`, help: gone ? (early ? 'It had not started yet.' : 'Thanks for the help with the fence.') : `${early ? '' : 'The yard is still there while their game is open. '}Ask for a new invite.` }, L);
}
for (const s of seats) { s.link.onState((q) => onState(s, q)); s.link.onShell((m) => heard(s, m)); }
function heard(s, m) {
  if (m.t === 'Hi') {
    s.pal = String(m.name || '').slice(0, 16); if (m.v !== VERSION) { s.link.send({ t: 'Hi', v: VERSION, name }); setTimeout(() => { s.link.close(); if (role === 'host') { s.how = 'has a different version'; if ($('card').hidden) pending(); else draw(); } }, 400); if (role === 'host') return; M.clear(); M.sheet({ h: 'You have different versions of the game', help: 'Both of you: press Ctrl + F5, then start with a new invite.', go: { say: 'Start again', id: 'again', do: () => location.reload() } }); return; }
    if (role === 'host') { yard ||= quick(); s.on = true; if (lobby()) return came(s);
      going = true; const mine = seatUp() ? seatUp() === s : M.top !== room; if (!mine) { note = [`${Pal(s)} is in.`, true]; draw(); } if (yard.career) { if (mine) hide(); else pending(); if (yard.co) { tell(s); attach(s); } return; } send(s); if (frame) { if (mine) hide(); else pending(); attach(s); } else open(); }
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
/** The game goes into its frame. load: behind the menu that is still up. */
function open() { load(); M.clear(); $('card').hidden = true; pending(); }
function load() {
  for (const s of seats) s.link.detach(); frame?.remove(); frame = document.createElement('iframe'); frame.id = 'game'; frame.allow = 'autoplay; fullscreen; gamepad; clipboard-write'; const q = new URLSearchParams({ duo: role, seed: yard.seed, mayhem: yard.level }); for (const k of ['gfx', 'stats', 'still', ...(role === 'host' ? ['levels'] : [])]) if (Q.get(k)) q.set(k, Q.get(k)); for (const [k, v] of Object.entries(yard.want || {})) q.set(k, v); if (yard.career) { q.delete('seed'); q.set('career', '1'); } if (yard.at) q.set('at', yard.at); if (yard.from) q.set('from', yard.from);
  frame.src = `index.html?${q}`; document.body.prepend(frame); frame.onload = () => { if ($('card').hidden) frame.contentWindow.focus(); frame.contentWindow.addEventListener('keydown', (e) => { if (e.code === 'KeyI' && !e.repeat && !$('bar').hidden && $('back')) $('back').click(); }); };
}
/** One friend's messages go into the game from here, or everybody's who is linked. */
function attach(s = null) { if (lobby()) return; const g = frame.contentWindow.PHDUO; if (g) for (const q of s ? [s] : seats) if (q.link.open) { g.joined(q.n); q.link.attach((m) => g.take(m, q.n)); } }
/** Career: the company and its board as they were this morning, and the fences that went up since. */
function tell(s = null) { const now = frame?.contentWindow.PHDUO?.day?.() || {}; if (s) send(s, now); else sendAll(now); }
/** at: the next address in the same town, from: where the truck stands (play/nextyard.js). Without at: a new town. */
function next(at, seed, from) { const same = /^[a-z]\d$/.test(at || '') && Number.isInteger(seed); if (role !== 'host') return link.send(same ? { t: 'Next', at, seed, from } : { t: 'Next' }); yard = { seed: same ? seed : Math.floor(Math.random() * 1e6), at: same ? at : undefined, from: same ? from : undefined, level: yard.level, n: yard.n + 1 }; sendAll(); open(); }
const api = window.PHLINK = {
  link, /** Everybody the host can have, { n, link, pal, on }; a friend has the first one, the host. */ seats, get role() { return role; }, get yard() { return yard; }, get pal() { return one.pal; }, /** How many can still come in. */ get room() { return role === 'host' ? seats.slice(0, MOST).filter((s) => !s.link.open).length : 0; }, get name() { return name; }, town: null, attach, next,
  /** Career, host: today's company is known. Whoever is linked gets it now. */ day(co) { yard.co = co; if (anyOpen() && !lobby()) tell(); }, /** The host has begun to play. Whoever still waits in the lobby comes along now, and nobody waits after this. */ begun() { if (role !== 'host') return; if (lobby() && here().length) start(); going = true; }, /** The next Project, in the same page: its number. */ turn: () => ++yard.n, /** A new morning. */ morning() { if (role !== 'host') return; if (!anyOpen()) { going = gather = false; want = 1; } yard = { ...yard, n: yard.n + 1, co: null }; open(); },
  get linked() { return anyOpen() && !lobby(); }, get lobby() { return lobby(); }, /** I in the yard, and the buttons of Career's own cards. */ invite(s = null) {
    if (role !== 'host' || !$('card').hidden) return; note = null; bar(''); if (lobby() && here().length) return M.set([room]); if (!api.room) return pending(); if (yard?.career && !going && !s && !seats.some(used)) return crew();
    const q = s?.n && !s.link.open ? s : spare(); if (going) want = Math.max(want, q.n); M.clear(); visit(q, true);
  },
  /** For the checks: straight to a screen. */ menu: { M, name: setName, host(n = 1) { want = n; gather = n > 1; asHost(); path = ['invite']; M.set([one.screen]); }, friend(n) { M.go(seats[n - 1].screen); }, join() { path = ['paste', 'reply']; M.set([paste]); }, room() { M.go(room); } },
};
addEventListener('pagehide', () => { for (const s of seats) if (s.link.open) s.link.send({ t: 'Bye' }); }); addEventListener('focus', () => { if ($('card').hidden) frame?.contentWindow?.focus(); });
// the keyboard on the screens: arrows to the next button that way, Enter goes on, Esc is Back. What is typed in a box keeps its left and right
addEventListener('keydown', (e) => {
  const c = $('card'), a = document.activeElement; if (c.hidden || e.ctrlKey || e.altKey || e.metaKey) return; if (e.code === 'Enter' && e.repeat) { e.preventDefault(); return; } if (e.code === 'Escape') { c.querySelector('[data-back]')?.click(); return; }
  const box = a && /^(INPUT|TEXTAREA)$/.test(a.tagName) && !a.readOnly, d = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.code]; if (e.code === 'Enter' && box) { e.preventDefault(); (a.id === 'reply' ? $('link') : c.querySelector('.nav .go'))?.click(); return; } if (!d || (box && d[0] && a.value)) return; e.preventDefault();
  const L = [...c.querySelectorAll('button,input,textarea')].filter((o) => !o.disabled && o.offsetParent !== null), from = L.includes(a) ? a : null, to = from ? nextOf(from.getBoundingClientRect(), L.filter((o) => o !== from).map((o) => ({ o, r: o.getBoundingClientRect() })), ...d)?.o : L[0]; if (to) { to.focus({ preventScroll: true }); to.scrollIntoView({ block: 'nearest' }); }
});
// a controller works these cards too. The game inside keeps still meanwhile (play/main.js, input.card)
{ const pad = makePadCard({ up: () => ($('card').hidden ? null : $('card')) }); let t = 0; const turn = (now) => { requestAnimationFrame(turn); const g = thePad(), dt = Math.min(0.05, (now - t) / 1000); t = now; if (g) pad(g, dt); }; requestAnimationFrame(turn); }
// ── Which screen comes first ── ?career=1: from Career's own card, or a link to it: his company loads behind the invite. ?seed= or ?with=1: he comes from a yard and wants friends in it. Anything else: the front door
if (CAREER) { role = 'host'; yard = work(); load(); crew(); }
else M.set(Q.get('seed') || Q.get('with') ? [title, friends] : [title]);

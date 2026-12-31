// duo/game.js — two to four players in one yard. This sits between the game (play/main.js) and the link (duo/shell.js holds it).
//   Your own person, machine and camera run here, at once, whatever the link is doing.
//   The host also runs the fence book-keeping, the crew, the loose things, the cars, the dog and the clock.
//   20 times a second each side sends what changed (duo/tree.js); the other side plays it back about a tenth of a second behind.
// Messages: ready, go, s (what changed), do (a request to the host), end. n on each is the number of the yard.
// Everybody else has a seat here: { n, id, pal, body, now, ... }. The host has one for each friend, and each of those has a link, a clock and a list of what he already
// knows. A friend has the host's, and one without a link for every other friend: what those do comes in the host's packets (now.o). one is the first seat: the friend in
// a game of two, or the host. n: his number, 0 the host. Newer code goes through D.mates and never asks for "the" friend.
// Career (play/careerplay.js) stays in one page all day: turn() and retarget() put the next Project in place of the last one on both sides.
// Two more messages for it: call (the host took the next call), day (the day sheet).
import { crewTook } from './drivework.js';
import { makePerson } from '../actors/person.js';
import { emit, on } from '../shared/bus.js';
import { diff, merge, makeClock } from './tree.js';
import { makeFenceSync } from './fencesync.js';
import { makeTearSync } from './tearsync.js';
import { makeWork } from './work.js';
import { VARY } from '../fence/vary.js';
import { asks } from './asks.js';
import { makeBody, makeGuide, sayBody, sayPipe, hearPipe, sayMachine, hearMachine } from './puppet.js';
import { makeTeller, makeMirror, trackFor, rename, namesFor, PLAYERS } from './wire.js';
import { awardsFor, resultsCard } from './awards.js';
import { lift } from '../shared/rise.js';
import { goes, comes as takesSeat, works, away, columns } from './seats.js';

const { hypot, sin, cos, round } = Math, same = (a, b) => !!a && a.length === b.length && a.every((v, i) => v === b[i]);
// what the other one should see and hear. One of each a packet is plenty for the streaming ones.
const MINE = new Set('twang crooked postHit blow dirt hole rock root bite postDrop pour postSet railStep railJoin tie meshSnap meshStep pull hammer passDone horn bump door starter clang whoosh wrap wrapOff hoseClear gateSwing gateRedo nail saw knockNail handSaw splash screw ratchet bandSaw hackSaw zap hotOn wireHum boing shovel forks squeeze ringShut clang slap pawl'.split(' ')), HOSTS = new Set('backup fenceDone knock thud bonk smash screech rollStop rollLoose panel carAlarm hat trip airBrake binTip busDoor carDoor dogMark shake sniff woof bark holeTrap holePop barrowTip concreteWarn concreteSet carryTip carryGrab ghPop ghPlug sprinklerOn tapShut gloveSteal gloveBack gooseHonk gooseCharge gooseShoo ghOut soak slip gooseHiss gooseHit gooseNip gooseLand gooseWhack sorry spill screenDoor bikeBell moo cowOut cowHome cowStuck'.split(' ')), STREAM = new Set(['dirt', 'shovel', 'pour', 'pull', 'meshStep', 'bite']);
const LOOKS = [{ seed: 7, role: 'foreman' }, { seed: 12, role: 'crew', colours: { vest: '#d8f020', hatC: '#2f7bd0', top: '#7a3b34' } }, { seed: 23, role: 'crew', colours: { vest: '#ff8a2a', hatC: '#8a4fd0', top: '#2f5a49' } }, { seed: 31, role: 'crew', colours: { vest: '#d8f020', hatC: '#d8475f', top: '#3a4a6b' } }];
/** Everybody's colour once there are more than two: his name, his dot on the plan. In a game of two the other one is always the blue one. */
const COLOURS = ['#ffc45e', '#6fb7ff', '#d79bff', '#ff9db0'];

/** How his work was graded, for the friend's page: what bad work cost and how much of it, what the grades came to, and his fines (play/paid.js). */
const NONE = [], gradesOf = (B) => [Math.round(B.cost || 0), B.bads || 0, B.awfuls || 0, Math.round(B.work || 0), Math.round(Math.max(0, (B.drops || 0) - (B.graded || 0)))];
/** Under what name a machine's numbers go down the link: m and its first letter. The lift would be a second ml, next to the loader. */
const road = (m) => (m.kind === 'lift' ? 'mu' : `m${m.kind[0]}`);
export function makeDuo(role) {
  const up = parent.PHLINK, link = up.link, boss = role === 'host', no = boss ? 0 : up.yard.you || 1, { out, inn } = namesFor(no), me0 = PLAYERS[no];
  /** A place for somebody else. from: the seat whose packets tell of him, when he has no link to this page. */
  function makeSeat(n, line, from = null) {
    const S = { n, id: PLAYERS[n], local: inn[PLAYERS[n]], link: line, from, nm: '', clock: from?.clock || makeClock(), guides: from?.guides || new Map(), now: from ? null : {}, queue: [], told: [], body: null, rec: null, sync: null, tsync: null, tag: null, ready: false, sent: {}, known: {}, lastK: '', grab: 0, hold: false, down: false, held: null, full: false, back: null, last: null, whose: '', had: false, ack: 0, /** Host: seconds since anything came from him. */ quiet: 0, /** The machines the yard crew just took, by kind, until he has heard it. */ no: '', by: null, kicks: boss ? 0 : null };
    S.pal = { n, hw: undefined, on: false, c: '', w: 0, cp: -1, ph: '', h: 0, T: 0, hp: 0, mode: 'walk', x: 0, z: 0, get name() { return (n > 0 && !boss ? S.nm : boss ? up.seats[n - 1].pal : up.pal) || (n > 0 ? 'Your friend' : 'The host'); } };
    /** What he says of himself: { m, p, c, w, d ... }. */ S.me = () => (from ? from.now.o?.[n] : S.now.me);
    S.track = (k) => { let g = S.guides.get(k); if (!g) S.guides.set(k, g = makeGuide(trackFor[k[0]] || {})); return g; }; S.time = () => S.clock.t; S.send = (m) => line.send({ ...m, n: N }); S.clear = () => { S.guides.clear(); for (const k in S.now) delete S.now[k]; }; return S;
  }
  const seats = boss ? up.seats.map((s) => Object.assign(makeSeat(s.n, s.link), { up: s })) : [makeSeat(0, link)], one = seats[0]; if (!boss) for (let n = 1; n < PLAYERS.length; n++) if (n !== no) seats.push(makeSeat(n, null, one));
  const { now, clock, pal } = one, linked = seats.filter((S) => S.link), here = () => seats.filter((S) => S.pal.on), crowd = [], toAll = (m) => { for (const S of linked) if (S.link.open) S.send(m); };
  let N = up.yard.n, turning = 0, told2 = false, chain = Promise.resolve(), folk = [], P = null, mh = null, you = null, level = 0, playing = false, tick = 0, replay = false, asked = 0, ended = null, sheet = null, idle = 0, secs = 0, tellT = 0, frozen = false, wasOn = false, idled = false, cold = false; const offAt = {}, past = [], stat = { pulls: 0, holes: 0 };
  const track = one.track, send = one.send, T = () => round(performance.now()) / 1000, time = () => clock.t;
  /** The one he works with: the only other one, or with more of you whoever helps him, whoever he helps, else the nearest. duo/work.js sees this one as pal and the rest as a list. */
  let mate = one; const partner = new Proxy({}, { get: (_, k) => (k === 'hp' ? (mate.pal.hw === undefined || mate.pal.hw === no ? mate.pal.hp : 0) : mate.pal[k]), set: (_, k, v) => { mate.pal[k] = v; return true; } });
  function pair() {
    const L = here(); if (L.length < 2) { mate = L[0] || one; return; } if (P.build.help && mate.pal.on) return; const s = P.me.state, idle = !P.build.pass && !P.me.on, d = (S) => hypot(S.pal.x - s.x, S.pal.z - s.z) - (S === mate ? 8 : 0) - (idle && asks(S.pal) && hypot(S.pal.x - s.x, S.pal.z - s.z) < 40 ? 60 : 0) - (S.pal.hp && S.pal.hw === no ? 1e6 : 0); mate = L.reduce((a, b) => (d(b) < d(a) ? b : a));
  }
  const D = { /** Who of them has come in, for the card before the start. */ get hereWords() { const L = linked.filter((S) => S.link.open), a = L.filter((S) => S.ready).map((S) => S.pal.name), b = (L.length ? L : [one]).filter((S) => !S.ready).map((S) => S.pal.name), is = (q) => `${q.length > 1 ? `${q.slice(0, -1).join(', ')} and ${q.at(-1)} are` : `${q[0]} is`}`; return [a.length ? `${is(a)} here and ready.` : '', b.length ? `${is(b)} still loading. You can start now, they will drop in.` : ''].filter(Boolean).join(' '); }, ask: (w, v) => send({ t: 'do', w, v }), boss, guest: !boss, pal, /** What the one he works with says of himself (pair). */ get with() { return mate.pal; }, link, no, get now() { return now; }, get playing() { return playing; }, get mateReady() { return linked.some((S) => S.ready); }, get delay() { return clock.delay; }, onGo: null, /** Career: what play/careerplay.js gives and takes (null in Quick Build), and what to do when the host took a call. */ career: null, onCall: null, onDay: null, had: false, get ended() { return ended; }, /** Dollars the friends have earned on this Project. */ get earned() { return D.works.reduce((a, o) => a + (o.d || 0), 0); }, /** What every friend did here so far, also one who has left. */ get works() { return boss ? works(seats, past) : [...works(seats), ...Object.values(now.aw || {})]; }, get lastMe() { return one.last; }, /** Somebody by the letter he has on the line, his own body too. */ stateOf: (id) => (id === me0 ? P.me.state : seats.find((S) => S.id === id && S.pal.on)?.body?.state) || null, nameOf: (id) => seats.find((S) => S.id === id)?.pal.name || 'Your friend', id: me0, colour: (n) => (here().length > 1 ? COLOURS[n] : COLOURS[1]) || COLOURS[1], get name() { return up.name || 'You'; }, next: (at, seed, from) => up.next(at, seed, from), look: LOOKS[no] };

  // ── The others' bodies ──
  /** He says he sits on a machine and it is not his (somebody was there first), or nothing has come from him for a while: he is seen on his feet beside it, never in the air. */
  function besides(S, m) {
    if (S.by) return S.by;
    const s = m.state, c = cos(s.heading), n = sin(s.heading), a = (m.solid?.hx || 3) + 1.6, b = (m.solid?.hz || 4) + 1.8, L = [[-a, 0], [a, 0], [0, b], [0, -b]].map(([x, z]) => [s.x + x * c + z * n, s.z - x * n + z * c, s.heading, 0]); return (S.by = L.find(([x, z]) => !P.world || P.world.free(x, z, 0.8)) || L[0]);
  }
  function makePuppet(S) {
    const { pal } = S, key = `p${S.id}`, person = makePerson(LOOKS[S.n]), b = makeBody({ person, x: P.me.state.x, z: P.me.state.z, heading: P.me.state.heading, y: P.place.y }), st = b.state; st.mode = 'away'; person.obj.visible = false;
    person.onStep = (side, x, z, v) => { if (pal.on && !b.machine) emit('step', { surface: P.place.surface(x, z), x, y: 0, z, q: Math.max(0.1, Math.min(1, v / 16)), side, far: 1, by: S.local }); };
    return Object.assign(b, {
      step() {
        b.keep(); const o = S.me(), { rec, track, time } = S; if (!pal.on || !o) return; if (boss && S.hold) { S.held = null; if (S.now.g !== S.grab || rec.mode !== 'free') return; S.hold = false; track(key).from(time(), st.x, st.z, st.heading); }
        b.riding = o.m === 'ride' ? P.machines.find((m) => m.kind === 'truck') || null : null; b.place = o.o || 1; person.obj.visible = pal.on && (o.m !== 'ride' || b.boards); const want = o.m === 'walk' || o.m === 'ride' ? null : P.machines.find((m) => m.kind === o.m), m = want && !quiet(S) && P.me.on !== want && (boss ? !S.no.includes(want.kind) && !seats.some((Q) => Q !== S && Q.pal.on && Q.body?.machine === want) : !now.own || now.own[want.kind] === S.id) ? want : null, beside = !m && want ? besides(S, want) : (S.by = null); if (S.no && o.ka === S.kicks) S.no = ''; if (m !== b.machine) { b.machine = m; if (m) track(road(m)).from(time(), m.state.x, m.state.z, m.state.heading); else track(key).from(time(), st.x, st.z, st.heading); }
        const a = beside || track(key).at(time(), 1 / 60); if (m) { st.x = m.state.x; st.z = m.state.z; st.heading = m.state.heading; st.speed = m.state.speed; } else if (a) { st.x = a[0]; st.z = a[1]; st.heading = a[2]; st.speed = a[3]; }
        st.fly = (!m && a?.[5]) || 0; st.tip = (!m && a?.[6]) || 0; st.gas = (!m && a?.[7]) || 0; st.up = (!m && a?.[8]) || 0; st.back = (!m && a?.[9]) || 0; st.mode = m ? m.kind : o.m === 'ride' ? 'truck' : o.m === 'forks' ? 'forks' : 'walk'; st.pose = o.p === 'ride' || beside ? 'idle' : o.p; st.prop = o.t || null; st.carry = !boss || o.w || !level || o.n ? o.c || null : S.held; S.full = !!o.n; st.armful = o.n || 0; P.haul?.arms(person, o.c, o.n); if (rec) { rec.working = !!o.w; if (!boss) rec.y = a?.[4] || 0; } const l = b.pipe(); b.steer = l ? Math.max(-1, Math.min(1, l.om / 6)) : 0; st.lad = pal.la; pal.mode = st.mode; pal.x = st.x; pal.z = st.z;
      },
      pipe() { const o = S.me(); if (o?.w || !o?.l) return null; const a = S.track(`l${S.id}`).T.at(S.time()); return a ? hearPipe(a) : null; },
    });
  }
  // ── Who sits on what ── One rule for every machine, whatever it wears: whoever gets on it first on the host's page has it, and the host says who (own). The one with the post pounder is one of them.
  const QUIET = 2.2, /** Host: nothing has come from him for this long: his seat is free. */ quiet = (S) => boss && S.quiet > QUIET;
  /** Host: the yard crew takes machine m from under whoever sits on it. His own page puts him on his feet and tells him. Gives back his name, or ''.
   *  Everybody is told which it was, since somebody can have got on it a moment ago with his word still on the way: he is off it too when he hears, and until he has said that he heard (ka), nobody here takes his word that he sits on it. */
  D.kick = (m) => { if (!boss) return ''; const S = seats.find((Q) => Q.body?.machine === m); for (const Q of here()) { Q.kicks++; Q.no += ` ${m.kind}`; } if (!S) return ''; m.puppet = null; m.taken = false; S.body.machine = null; return S.pal.name; };

  /** Somebody takes his seat: a body for him, if he has none yet. */
  function sit(S) {
    if (!S.body) { S.body = makePuppet(S); P.scene.add(S.body.person.obj); crowd.push(S.body.state); if (mh) S.rec = mh.pal(S.body, S.local); if (S !== one) S.body.jump(P.me.state.x, P.me.state.z, P.me.state.heading); }
  }
  const comes = (S) => { if (S.pal.on || !P) return; sit(S); S.pal.on = S.had = D.had = true; S.body.person.obj.visible = true; };
  /** What he had goes back where it belongs. */
  function leaves(S) {
    const { pal } = S; Object.assign(pal, { on: false, c: '', w: 0, cp: -1, ph: '', hp: 0, hw: undefined, tk: '', ta: 0, mode: 'walk' }); const b = S.body; if (!b) return; if (S.rec) mh?.leave?.(S.rec); S.hold = S.down = false; S.no = ''; S.by = null; if (b.machine && boss) { b.machine.puppet = null; b.machine.taken = false; } b.machine = null; b.state.mode = 'away'; b.state.carry = null; b.person.obj.visible = false; b.riding = null; S.held = null; S.tag?.classList.add('off');
  }

  /** Everything the game has, once it is built. */
  D.wire = (parts) => {
    P = parts; P.machines = [P.truck, P.auger, P.loader, P.ex, P.lift].filter(Boolean); sit(one); const { life } = P; life.set({ others: crowd });
    if (!boss) { D.mirror = makeMirror({ no, track, now, ask: (w, v) => { asked = 1.2; send({ t: 'do', w, v }); }, time, crew: (folk = [...P.help.crew]), y: P.place.y }); D.mirror.street(life); for (const m of P.machines) m.puppet = (dt) => { if (offAt[m.kind] > 0 || now.own?.[m.kind] === me0) { offAt[m.kind] = Math.max(0, (offAt[m.kind] || 0) - dt); if (now.own?.[m.kind] === me0) offAt[m.kind] = Math.max(offAt[m.kind], 0.02); if (!(offAt[m.kind] > 0)) track(road(m)).from(time(), m.state.x, m.state.z, m.state.heading); m.follow(dt, m.state.x, m.state.z, m.state.heading, 0, ...(m.kind === 'truck' ? [0, false, 0, false] : !m.bit ? [false, null] : [false, { depth: m.bit.depth > 0 ? 0 : -0.6, spin: 0, load: 0, lean: 0 }])); return; } const a = track(road(m)).at(time(), dt); if (a) hearMachine(m, dt, a); }; }
    on('*', (type, d) => { if (replay || d.far || !playing || !(MINE.has(type) || (boss && HOSTS.has(type))) || (type === 'hammer' && d.y == null)) return; const o = {}; for (const k in d) { const v = d[k]; if (typeof v === 'number') o[k] = round(v * 100) / 100; else if (typeof v === 'string') o[k] = k === 'who' || k === 'by' ? rename(out, v) : v; else if (v === true) o[k] = 1; } for (const S of linked) if (S === one || S.pal.on) tellOf(S, type, o); });
    on('hole', (d) => { if (!d.far && !d.splash) stat.holes++; });
    on('meshSnap', (d) => { if (d.two > 0.3) { if (!d.far) stat.pulls++; tipOver(d); } });
  };
  /** For his next packet: something to see or hear. */
  const tellOf = ({ told }, type, o) => { if (STREAM.has(type)) { const i = told.findIndex((e) => e[0] === type); if (i >= 0) told.splice(i, 1); } if (told.length <= 40) told.push([type, o]); };
  function tagOf(S) { const e = S.tag = document.createElement('div'); e.className = 'soft off'; e.style.cssText = 'position:fixed;left:0;top:0;font-weight:800;font-size:16px;pointer-events:none;white-space:nowrap;transition:opacity .25s'; (document.getElementById('view') || document.body).append(e); return e; }      // in #view, with the picture: every word and board of the page lies over it
  /** Not the host: everybody on the crew, the third man and the hired ones too, as bodies the host moves. */
  D.crew = (list) => { folk.splice(0, folk.length, ...list); return D.mirror.crew(); };

  // ── Career: the next Project in the same page ──
  /** Before the old yard is put away. The host says where to; the friend's page is told the number by the host. */
  D.turn = (call) => { hush(); if (!boss) return; for (const S of linked) S.ready = false; N = up.turn(); toAll({ t: 'call', call }); };
  function hush() { turning++; playing = false; for (const S of linked) { S.queue.length = S.told.length = 0; S.clear(); } }
  /** The new yard is here. */
  D.retarget = ({ yard, build, fence, help }) => {
    Object.assign(P, { yard, build, fence, help }); ended = sheet = null; past.length = 0; secs = 0; cold = false; stat.pulls = stat.holes = 0; asked = 0; D.had = here().length > 0;
    for (const S of seats) { Object.assign(S, { sent: {}, known: {}, lastK: '', last: null, held: null, hold: false, down: false, had: S.pal.on, quiet: 0, by: null });      /* not no: a machine the crew took as the next Project began is still told to whoever sat on it */
      if (boss) S.back = null; Object.assign(S.pal, { c: '', w: 0, cp: -1, ph: '', hp: 0, tk: '', ta: 0 }); if (S.body) S.body.state.carry = null; }
    if (!boss) { folk.splice(0, folk.length, ...help.crew); D.mirror.reset(); }
  };

  // ── Knocking each other about ──
  D.begin = (m, y, lv) => {
    mh = m; you = y; level = lv; for (const S of seats) if (S.body) S.rec = mh.pal(S.body, S.local); turning = Math.max(0, turning - 1); playing = !turning; teller = boss ? makeTeller({ mh, crew: P.help.crew, life: P.life, pals: () => [one, ...seats.slice(1).filter((S) => S.pal.on)].map((S) => S.body.state), me: P.me }) : null;
    if (mh.M) { mh.M.two = true; mh.M.spare = boss ? (p, by) => !!p.working && by !== 'pull' && (by === p.id || !/^(you|pal\d?)$/.test(by || '')) : () => true; }          // at work you only go down to each other. On Calm there is no mayhem, and the friend is still told to start
    if (boss) for (const S of linked) { if (S.link.open) S.send({ t: 'go', level: up.yard.level, call: D.career?.call }); if (S.ready) hello(S); } if (!boss && told2 && !turning) { told2 = false; send({ t: 'ready' }); } if (boss) up.begun?.();
  };
  let teller = null, stood = null;
  /** Where he stands. Getting onto something his own place jumps there at once, and the word that he is on it goes another way and comes later: until it is there, the place he started from. */
  const standing = (s) => { const G = P.me.person.going, here = sayBody(s); if (stood && G && G.dir > 0 && !G.still && (P.me.hopping || s.mode === 'ride' || G.t < 0.15)) return stood; return (stood = here); };
  /** Two on the pull and it lets go: you both end up on your backs. */
  function tipOver(d) {
    if (!boss || !level || !one.rec || !(level > 0.9 || Math.random() < 0.6)) return; const B = P.build, at = here().filter((S) => S.pal.w && S.pal.c?.startsWith('mesh')).sort((a, b) => hypot(a.pal.x - d.x, a.pal.z - d.z) - hypot(b.pal.x - d.x, b.pal.z - d.z))[0], own = B.tasks.find((k) => k.kind === 'mesh' && k === B.pass?.task), q = own || B.tasks.find((k) => k.id === at?.pal.c) || (here().length < 2 && B.tasks.find((k) => k.kind === 'mesh' && k.id === pal.c)); if (!q) return;
    // who had hold of it: the one it was and the one who helped him
    const helper = (n) => here().find((S) => S.pal.hp && S.pal.hw === n)?.rec, two = here().length < 2 ? [you, mate.rec] : own ? [you, helper(0) || mate.rec] : [at.rec, helper(at.n) || you]; const s = q.run.mesh.from === 1 ? -1 : 1, ux = q.side.ux * s, uz = q.side.uz * s;
    for (const p of two) mh.knock(p, { v: [ux * 8, 7, uz * 8], spin: [uz * 4, 0, -ux * 4], by: 'pull', how: 'pull', speed: 14 });
  }

  // ── Sending ──
  /** What goes to every friend alike: the host's world. { meta, tr: [[key, numbers]] } */
  function world(slowly) {
    const o = { meta: {}, tr: [], track(k, a) { o.tr.push([k, a]); } }, { meta } = o, B = P.build; meta.own = Object.fromEntries(P.machines.map((m) => [m.kind, P.me.on === m ? 'h' : seats.find((S) => S.body?.machine === m)?.id || ''])); meta.ck = Math.floor(secs);
    if (P.yard.hand) meta.td = P.yard.hand.pack(); if (P.haul) Object.assign(meta, P.haul.pack()); if (P.folks) Object.assign(meta, P.folks.pack()); if (B.kit) Object.assign(meta, B.kit.pack()); if (P.wrap?.own) Object.assign(meta, P.wrap.pack()); if (P.ready) Object.assign(meta, P.ready.pack()); if (P.weather) Object.assign(meta, P.weather.pack()); if (D.career) Object.assign(meta, D.career.pack()); teller?.(o, slowly); const aw = away(seats, past); if (aw) meta.aw = aw; return o;
  }
  /** One friend as the others get him: what he says of himself, his name, what he is at. */
  const tellMate = (S, o) => { const st = S.body.state, l = S.body.pipe(); if (!S.rec?.mode || S.rec.mode === 'free') { if (!S.body.machine) o.track(`p${S.id}`, [...sayBody(st), 0, ...['fly', 'tip', 'gas', 'up', 'back'].map((k) => round((st[k] || 0) * 100) / 100)]); if (l) o.track(`l${S.id}`, sayPipe(l)); } return { ...S.me(), nm: S.pal.name, k: S.k || {} }; };
  function pack(S, all = false, W = boss ? world(all || tick % 2 === 0) : null) {
    const { link } = S, st = P.me.state, B = P.build, tr = {}, meta = {}, o = { meta, track(k, a) { if (all || !same(S.sent[k], a)) tr[k] = S.sent[k] = a; } }, w = B.working ? 1 : 0, long = !w && you?.pipe && st.carry;
    meta.me = { m: st.mode, p: st.pose || 'idle', c: st.carry || '', t: st.prop || '', n: P.haul?.load?.arm?.n, w, l: long ? 1 : 0, d: round(B.money), b: round(B.best), h: B.hits || 0, q: round((B.sumQ || 0) * 100) / 100, u: stat.pulls, v: stat.holes, x: gradesOf(B), ...(st.mode === 'ride' && P.haul?.place > 1 ? { o: P.haul.place } : null) }; o.track(`p${me0}`, [...standing(st), boss ? round((you?.y || 0) * 100) / 100 : 0, round((st.fly || 0) * 100) / 100, round((st.tip || 0) * 100) / 100, round((st.gas || 0) * 100) / 100, round((st.up || 0) * 100) / 100, round((st.back || 0) * 100) / 100]); if (long) o.track(`l${me0}`, sayPipe(you.pipe));
    for (const m of P.machines) if (boss ? S.body.machine !== m : P.me.on === m) o.track(road(m), sayMachine(m));
    if (boss) { Object.assign(meta, W.meta); meta.gr = S.grab; meta.kk = [S.kicks, S.no]; meta.lo = S.held || ''; for (const [k, a] of W.tr) o.track(k, a); const L = here().filter((Q) => Q !== S && Q.me()); if (L.length) meta.o = Object.fromEntries(L.map((Q) => [Q.n, tellMate(Q, o)])); } else { meta.g = S.ack; if (one.kicks) meta.me.ka = one.kicks; if (D.career) meta.fz = D.career.fined; }
    if (all) S.known = {}; const m = { t: 's', T: T() }, d = diff(S.known, meta), f = all ? S.sync.all() : S.sync.take(), wire = here().length > 1 && B.help ? { ...B.wire, hw: mate.n } : B.wire, k = JSON.stringify(wire); if (Object.keys(tr).length) m.m = tr; if (d) m.d = d; if (f) m.f = f; const ot = S.tsync && (all ? S.tsync.all() : S.tsync.take()); if (ot) m.o = ot; if (S.told.length) m.e = S.told.splice(0); if (k !== S.lastK || all) { S.lastK = k; m.k = wire; } S.send(m); void link;
  }
  /** Somebody has just come in: tell them everything. */
  function hello(S) { S.sent = {}; S.known = {}; S.lastK = ''; if (S !== one) sit(S); pack(S, true); if (ended) S.send({ t: 'end', r: ended, f: S.sync.all() }); }

  // ── Hearing ──
  /** from: the number of who sent it, on the host's page. */
  function take(m, from = 1) {
    const S = boss ? seats[from - 1] : one, { queue, clock } = S;
    if (m.t === 'call' && !boss && m.n > N) { N = up.yard.n = m.n; if (!D.gone) { send({ t: 'ready' }); return; } hush(); told2 = true; chain = chain.then(() => D.onCall?.(m.call)).catch((e) => console.error(e)); return; }      // not begun here yet: the 'go' that follows says where
    if (m.n !== N) return; switch (m.t) {
      case 'ready': clock.reset(); queue.length = 0; S.clear(); S.ready = true; D.onMate?.(); if (playing) { takesSeat(S, seats, past, P.fence.posts, !!up.seats[S.n - 1].pal); S.send({ t: 'go', level: up.yard.level, back: S.back, at: S.back?.at, call: D.career?.call, day: D.career?.day?.() }); hello(S); if (sheet) S.send({ t: 'day', d: sheet }); } break;
      case 'go': if (!playing && !D.gone) { D.gone = true; S.back = m.back || null; if (D.career) { hush(); chain = chain.then(() => D.onGo?.(m.level, m.at, m.call, m.day)).catch((e) => console.error(e)); } else D.onGo?.(m.level, m.at); } break;
      case 'day': chain = chain.then(() => D.onDay?.(m.d)).catch((e) => console.error(e)); break;
      case 'do': queue.push([clock.t, m]); break;
      case 's': S.quiet = 0; clock.heard(m.T); for (const k in m.m) S.track(k).push(m.T, m.m[k]); if (m.k) { if (m.k.hw === undefined) m.k.hw = undefined; Object.assign(S.pal, m.k); S.k = m.k; } queue.push([m.T, m]); comes(S); break;
      case 'end': queue.push([m.T || clock.t, m]); break;
    }
  }
  /** The other friends, as the host tells it: who is here and what they are at. */
  function mates() {
    for (const S of seats) if (S.from) { const o = now.o?.[S.n]; if (!o) { if (S.pal.on) leaves(S); continue; } S.nm = o.nm || ''; Object.assign(S.pal, { hw: undefined }, o.k); comes(S); }
  }
  /** A name out of a message of his, in this page's words. */
  const heardName = (S, id) => rename(inn, rename(namesFor(S.n).out, id));
  function apply(m, S) {
    if (m.t === 'do') {
      if (!boss) return; const { v } = m; switch (m.w) {
        case 'shop': D.career?.remote(v, S); return;      // Career: he loads up at the shop
        case 'tool': P.build.kit?.remote(v, S.id); return;      // the big tools (play/tools.js)
        case 'hose': P.wrap?.apply(v, S.n); return;      // the number of who asks: the host is 0 (play/hoselay.js)
        case 'folk': P.folks?.act(v, S.n, S.id); return;      // the customer, the neighbours, the ball (play/folks.js)
        case 'haul': P.haul?.remote(v, S.n); return;
      }
      if (S.rec && mh.act) { S.body.state.carry = S.held; mh.act(S.rec, m.w, m.w === 'pullOut' ? heardName(S, v) : v?.s ? { ...v, s: heardName(S, v.s) } : v); S.held = S.body.state.carry; } return;
    }
    if (m.t === 'end') { S.sync.put(m.f); ended = m.r; secs = m.r.secs; if (m.r.told) P.build.told = 1; P.build.finish(); P.yard.getOut?.(); return; }
    if (m.d) merge(S.now, m.d); if (m.f) { if (S.sync.put(m.f)) S.lastK = ''; } if (m.o && S.tsync?.put(m.o)) S.lastK = '';
    if (m.e) { if (boss) for (const Q of linked) if (Q !== S && Q.pal.on) for (const [type, d] of m.e) tellOf(Q, type, { ...d }); replay = true; for (const [type, d] of m.e) { for (const k of ['who', 'by']) if (d[k] && inn[d[k]]) d[k] = inn[d[k]]; else if (/^c\d$/.test(d[k])) d[k] = d[k].replace('c', 'crew'); d.far = 1; emit(type, d); if (d.two > 0 && type === 'postSet' && (P.build.fence.t || 0) - (P.build.heldAt ?? -9) < 1.5 && hypot(d.x - P.me.state.x, d.z - P.me.state.z) < VARY.two.near) emit('grade', { step: d.two - 1, when: d.two > 3 ? 'two on it' : '', x: d.x, y: 6, z: d.z, far: 1 }); felt(type, d); } replay = false; }
  }
  /** What you feel of it yourself. */
  function felt(type, d) { if (boss) return; if (type === 'knock' && d.who === 'you') P.view.shake(0.5); else if (type === 'clang' && d.by !== 'you' && d.who === 'you') { P.view.shake(0.15 + (d.q || 0) * 0.5); if (you?.pipe) { you.pipe.om *= 0.76; you.pipe.bendV += Math.sign(you.pipe.om) * 12 * (d.q || 0.3); } } }

  // ── One step ── pre: what the others did. post: what you did.
  D.pre = (dt) => {
    for (const S of linked) S.clock.step(dt); if (turning) return; for (const S of linked) { const { queue } = S, t = S.clock.t; let i = 0; while (i < queue.length && (queue[i][0] <= t || t < 0)) apply(queue[i++][1], S); if (i) queue.splice(0, i); } if (!playing) return; asked = Math.max(0, asked - dt); if (!boss) mates();
    if (boss) for (const S of linked) S.quiet += dt; for (const S of here()) S.pal.mode = S.body.state.mode; pair();
    const A = P.me.on?.digs ? P.me.on : P.auger, W = P.build, on = P.me.on === A, him = here().find((S) => S.me()?.m === A.kind), his = !!him; if (!on || !his) W.seize = false; else if (!wasOn && idled) W.seize = true; wasOn = on; idled = !!W.idle;        // he sat on it and did nothing: you got on, and it's yours
    { const who = him || mate; if (on && who.pal.ta && !W.seize) { P.me.eject(); P.hud.say(`${who.pal.name} took over the ${A.name || 'auger'}`, 3); } }
    for (const m of P.machines) { const Q = seats.find((S) => S.body?.machine === m); m.taken = !!Q && !(m === A && idled); if (boss) m.puppet = Q ? (s) => { const a = Q.track(road(m)).at(Q.time(), s); if (a) hearMachine(m, s, a); } : null; else if (P.me.on === m) offAt[m.kind] = 0.5; }
    if (!boss) {
      if (now.tl) P.build.kit?.unpack(now.tl, now.tv); if (now.kk && now.kk[0] !== one.kicks) { const [k, his] = now.kk, n = P.me.on && his.includes(P.me.on.kind) ? P.me.on.name || 'auger' : '', first = one.kicks === null; one.kicks = k; if (n && !first) { P.me.eject(); P.hud.say(crewTook(n), 4); } }
      const has = P.me.on && now.own?.[P.me.on.kind];
      if (has && has !== me0 && !(W.seize && on)) { P.me.eject(); P.hud.say(`${D.nameOf(has)} got there first`, 2); } if (now.who?.[me0]?.m === 'free' || !now.who) one.ack = now.gr ?? 0;
      const s = P.me.state, lo = now.lo || null; if (level && !P.build.working && asked <= 0 && you.mode === 'free' && s.mode === 'walk' && s.carry !== lo && !P.haul?.load?.arm) { s.carry = lo; you.pipe = null; }
    }
  };
  D.post = (dt) => {
    if (boss) for (const S of linked) { const { rec } = S; if (!rec?.mode) continue; if (rec.mode !== 'free') { if (!S.down) { S.down = true; S.grab++; } S.hold = true; S.held = null; } else { S.down = false; if (!S.hold && !rec.working) S.held = S.full ? null : rec.st.carry || null; } }
    if (!linked.some((S) => S.link.open) || frozen || turning || (D.career && !playing)) return; if ((idle += dt) < 0.0499) return; idle = 0; const L = linked.filter((S) => S.link.open && !S.link.slow && S.ready); if (L.length) { const W = boss ? world(tick % 2 === 0) : null; for (const S of L) pack(S, false, W); tick++; } if (!boss && !one.ready) { one.ready = true; }
  };

  // ── The fence ──
  D.work = (fence, me, auger, free, ex = null) => {
    const digs = (m) => !!m?.digs, pounds = (m) => !!m?.pounds && P.machines.includes(m) && !me.hopping && !(m.hold > 0) /* the piece is still being changed */ && !P.fence.rig?.aboard /* on the trailer or at the shop */; let lastRig = auger; void ex;
    const hand = { st: me.state, get onAuger() { return digs(me.on); }, /** He sits on the one that wears the post pounder. */ get onPound() { return pounds(me.on); }, /** The lift he stands on (actors/lift.js), for the higher parts of a tall fence. */ lift: () => me.lift?.() || null, rig: () => (digs(me.on) ? (lastRig = me.on) : digs(D.body?.machine) ? (lastRig = D.body.machine) : digs(seats.find((S) => digs(S.body?.machine))?.body.machine) ? (lastRig = seats.find((S) => digs(S.body?.machine)).body.machine) : digs(lastRig) ? lastRig : auger), get hopping() { return me.hopping; }, get full() { return !B.pass && !!me.state.carry; } };
    const B = makeWork({ fence, hand, auger, pal: partner, no, others: () => { const L = here(); return L.length > 1 ? L.filter((S) => S !== mate).map((S) => S.pal) : NONE; }, boss, shout: emit, free });
    for (const S of linked) { S.sync = makeFenceSync(fence, { boss, like: S === one ? null : one.sync }); S.tsync = makeTearSync(fence, { boss, who: no, from: S.n, like: S === one ? null : one.tsync }); } D.sync = one.sync; D.tsync = one.tsync; B.settle = () => { D.sync.settle(); D.tsync?.settle(); }; B.ctx.who = no; return B;
  };
  /** Everybody else in the yard, as a list: { n, id, name, state, machine, person, pal, me }. n: his number, 0 the host. pal: the work he is at. Newer code goes through this and never asks for "the" friend. */
  Object.defineProperty(D, 'mates', { get: () => here().filter((S) => S.body).map((S) => ({ n: S.n, id: S.id, local: S.local, name: S.pal.name, state: S.body.state, machine: S.body.machine, person: S.body.person, pal: S.pal, me: S.me() })) });
  /** play/yard.js, for more than one: same names, other rules. */
  D.yard = (G, { solid, parking }) => {
    const { build, fence } = G; const duo = {
      get clock() { return secs; }, wind(t) { secs = t; cold = true; }, choices: () => build.choices(), get lacking() { return build.lacking || null; }, get waiting() { return false; }, get working() { return build.working && !build.done; }, get aim() { const m = build.tell((k, w) => w)?.mark, s = P.me.state; return m && hypot(m[0] - s.x, m[2] - s.z) > 4 ? Math.atan2(-(m[0] - s.x), -(m[2] - s.z)) : null; }, get far() { return false; }, get ready() { return null; }, get atStart() { return !!build.atStart; },
      tell: (K) => (!build.pass && ((G.ray?.st && G.ray.tell(P.me.state)) || G.hand?.tell())) || build.tell(K),
      step(dt, input) {
        for (const S of linked) { S.sync.step(dt); S.tsync?.step(dt); } if (!build.pass && G.byHand) build.hands = !!G.byHand() && !P.me.on?.digs; if (!build.done && !G.hand?.still && ((secs > 0 && !cold) || build.pass || here().some((S) => S.pal.w))) { cold = false; secs += dt; if (!boss && now.ck !== undefined && Math.abs(secs - now.ck - 0.5) > 1.2) secs = now.ck + 0.5; } else if (!boss && G.hand?.still && now.ck !== undefined && Math.abs(secs - now.ck) > 1.2) secs = now.ck; /* came in when it was all up: the clock stands, at the host's time */ build.update(dt, input, { down: !!you && you.mode !== 'free' });
        if ((tellT -= dt) > 0) return; tellT = 0.25; const all = build.tally();
        solid();
        if (!boss) G.hand?.hear(now.td); if (G.hand?.step(0.25, all, !!build.pass || here().some((S) => S.pal.w))) finish();      // play/handover.js: once somebody has told the customer, and not in the middle of somebody's piece
        void parking;                                         // the machine stays where whoever drove it left it
      },
    }; Object.defineProperties(G, Object.getOwnPropertyDescriptors(duo)); if (!boss && G.hand) G.hand.send = () => D.ask('folk', { told: 1 }); P ||= {}; return G;
  };
  function score() {
    const n = mh?.count || { by: {}, downs: {}, gnomesBy: {} }, f = P.fence, tally = (who, id, o, name) => ({ name, money: o.d, best: o.b || 0, work: o.x?.[3] || 0, fined: o.x?.[4] || 0, lost: { cost: o.x?.[0] || 0, bad: o.x?.[1] || 0, awful: o.x?.[2] || 0 }, posts: f.posts.filter((p) => p.who === who).length, holes: o.v || 0, q: o.h ? o.q / o.h : 0, knocks: n.by?.[id] || 0, downs: n.downs?.[id] || 0, gnomes: n.gnomesBy?.[id] || 0, stuck: n.holesBy?.[id] || 0, rescues: n.rescuesBy?.[id] || 0, spills: n.spillsBy?.[id] || 0, tips: n.tipsBy?.[id] || 0, troubles: n.troublesBy?.[id] || 0, gooseHits: n.gooseHitsBy?.[id] || 0, sorry: P.life?.knocks?.tab.by[id]?.sorry || 0, pulls: o.u }), B = P.build;
    const a = tally(0, 'you', { d: B.money, h: B.hits || 0, q: B.sumQ || 0, u: stat.pulls, v: stat.holes, b: B.best, x: gradesOf(B) }, up.name || 'Host'), L = [a, ...columns(seats, past, !D.career).map((q) => tally(q.n, q.local, q.o, q.name))], tip = Math.round((P.folks?.settle(L.reduce((v, p) => v + p.money, 0)) || 0) / L.length); for (const p of L) { p.tip = tip; p.money += tip; } awardsFor(L).forEach((w, i) => { L[i].prize = w; }); return { secs, q: B.quality, feet: P.yard.feet, par: P.yard.par, words: P.yard.project?.words, posts: f.posts.length, level, two: L, ...(B.told ? { told: 1 } : null) };
  }
  function finish() { P.build.finish(); P.yard.getOut?.(); ended = score(); const p = P.fence.posts[0]; emit('fenceDone', { x: p.x, y: 3, z: p.z, q: P.build.quality, money: P.build.money }); for (const S of linked) if (S.link.open) S.send({ t: 'end', T: T(), r: ended, f: S.sync.all() }); }
  /** pay: Career's, { shares, rows } (play/careerplay.js). */
  D.results = (medals, pay = null) => { const R = pay ? { ...ended, pay } : ended; return resultsCard(R, medals.find((m) => R.secs / (R.par || R.feet * 2.6) <= m.secs && R.q >= m.q) || medals[2]); };

  // ── Picture ──
  /** What somebody is at, for the picture: { player, pass, n }, or null. */
  const workOf = (S) => { const { pal } = S, q = pal.on && pal.w && P.build.task(pal.c); return q ? { n: S.n, player: S.body.state, pass: { kind: q.kind === 'dig' && pal.mode === 'walk' ? 'handdig' : q.kind, run: q.run, side: q.side, phase: pal.ph, hand: pal.h, byHand: q.kind === 'drive' && pal.h > 0, post: pal.cp, T: pal.T, beat: true } } : null; };
  /** The one he works with, or else somebody who is at work; all: everybody who is. */
  Object.defineProperty(D, 'others', { get() { const all = seats.map(workOf).filter(Boolean), o = all.find((q) => q.n === mate.n) || all[0]; return o ? { ...o, all } : null; } });
  /** Everybody else's body with what it is at: fn(key, person, state, pass). For what they have in their hands. */
  D.each = (fn) => { const o = seats.map((S) => S.body && (S === one || S.pal.on) && [S.local, S.body.person, S.body.state, workOf(S)?.pass || null]); for (const q of o) if (q) fn(...q); };
  D.draw = (cam) => {
    for (const S of seats) if (S.body) nameTag(S, cam);
  };
  function nameTag(S, cam) {
    const { pal, body } = S, tag = S.tag || tagOf(S), s = body.person.obj, show = playing && pal.on && !P.build.done; const col = here().length > 1 ? COLOURS[S.n] : ''; if (S.col !== col) { S.col = col; tag.style.borderBottom = col && `4px solid ${col}`; } tag.classList.toggle('off', !show); if (!show) return; const v = lift((D.v ||= cam.position.clone()).set(s.position.x, s.position.y + (body.machine ? 7 : 7.1), s.position.z)).applyMatrix4(cam.matrixWorldInverse); if (v.z > -1) { tag.classList.add('off'); return; }
    const f = 1 / Math.tan(cam.fov * Math.PI / 360), x = v.x * f / cam.aspect / -v.z, y = v.y * f / -v.z; if (Math.abs(x) > 1 || Math.abs(y) > 1) { tag.classList.add('off'); return; } if (tag.textContent !== pal.name) tag.textContent = pal.name; tag.style.transform = `translate(${((x + 1) / 2 * innerWidth).toFixed(1)}px,${((1 - y) / 2 * innerHeight).toFixed(1)}px) translate(-50%,-100%)`;
  }

  // ── Coming and going ──
  /** Host: everything he sent before he went counts, also what is still waiting for its moment. Then what he had in his arms lies where he stood, and the machine he drove stands where he left it with what is on it. */
  function lastOf(S) {
    for (const [, q] of S.queue.splice(0)) apply(q, S); const m = P.machines.find((q) => q.kind === S.now.me?.m && P.me.on !== q && !seats.some((Q) => Q !== S && Q.pal.on && Q.body?.machine === q)), a = m && S.track(road(m)).T.last; if (a) { hearMachine(m, 1 / 60, a); S.body.machine = m; }
    const st = S.body.state; P.haul?.left?.(S.n, st.x, st.z, st.heading);
  }
  const hook = {
    take, joined() { if (!boss) { one.ready = true; send({ t: 'ready' }); } },
    /** The friend is gone. What they had goes back where it belongs, and you play on. */
    dropped(n = 1) { if (!boss) return; const S = seats[n - 1], m = S.body?.machine; S.ready = false; if (S.pal.on) { if (P && playing && !turning) lastOf(S); const o = S.now.me; goes(S, o); if (o) S.back = { ...o, at: [S.body.state.x, S.body.state.z, S.body.state.heading] }; } if (!P) return; leaves(S); for (const q of here().length ? [m] : P.machines) if (q) { q.puppet = null; q.taken = false; } for (const q of [P.auger, P.ex, P.loader]) if (q && (!here().length || q === m)) q.still = false; /* he was in the middle of a post: the tool lets go of it, on both machines */ for (const q of [P.auger, P.ex, P.loader]) if (q?.bit?.depth > 0 && (!here().length || q === m)) q.bit.depth = 0; S.clear(); if (mate === S) pair(); P.build.release(); D.sync.settle(); D.onMate?.(); },
    /** Career: for whoever comes in now. */ day: () => D.career?.day?.() || {},
    freeze() { frozen = true; playing = false; D.onFreeze?.(); },
  };
  /** Career, host: the day is over. */
  D.dayDone = (d) => { sheet = d; toAll({ t: 'day', d }); };
  /** The page is ready to play. */
  D.ready = () => { window.PHDUO = hook; if (up.linked) up.attach(); else if (boss) D.onMate?.(); };
  /** The friend comes back with what they had earned. */
  D.restore = () => { const { back } = one; if (!back) return; const B = P.build; Object.assign(B, { money: back.d, best: back.b, hits: back.h, sumQ: back.q, cost: back.x?.[0] || 0, bads: back.x?.[1] || 0, awfuls: back.x?.[2] || 0, work: back.x?.[3] || 0, drops: back.x?.[4] || 0, graded: 0 }); stat.pulls = back.u || 0; stat.holes = back.v || 0; };

  // ── A hidden tab keeps working, it just stops drawing ──
  D.whileHidden = (fn) => { const w = new Worker(URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 50)'], { type: 'text/javascript' }))); let last = 0; w.onmessage = () => { const t = performance.now(); if (document.hidden && !frozen && last) fn(Math.min(0.4, (t - last) / 1000)); last = t; }; };
  void sin; void cos; return D;
}

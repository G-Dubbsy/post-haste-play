// duo/game.js — two players in one yard. This sits between the game (play/main.js) and the link (duo/shell.js holds it).
//   Your own person, machine and camera run here, at once, whatever the link is doing.
//   The host also runs the fence book-keeping, the crew, the loose things, the cars, the dog and the clock.
//   20 times a second each side sends what changed (duo/tree.js); the other side plays it back about a tenth of a second behind.
// Messages: ready, go, s (what changed), do (a request to the host), end. n on each is the number of the yard.
// Career (play/careerplay.js) stays in one page all day: turn() and retarget() put the next Project in place of the last one on both sides.
// Two more messages for it: call (the host took the next call), day (the day sheet).
import { makePerson } from '../actors/person.js';
import { emit, on } from '../shared/bus.js';
import { diff, merge, makeClock } from './tree.js';
import { makeFenceSync } from './fencesync.js';
import { makeTearSync } from './tearsync.js';
import { makeWork } from './work.js';
import { makeBody, makeGuide, sayBody, sayPipe, hearPipe, sayMachine, hearMachine } from './puppet.js';
import { makeTeller, makeMirror, trackFor, rename, OUT, IN } from './wire.js';
import { awards, resultsCard } from './awards.js';

const { hypot, sin, cos, round } = Math, same = (a, b) => !!a && a.length === b.length && a.every((v, i) => v === b[i]);
// what the other one should see and hear. One of each a packet is plenty for the streaming ones.
const MINE = new Set('twang crooked postHit blow dirt hole rock root bite postDrop pour postSet railStep railJoin tie meshSnap meshStep pull hammer passDone horn bump door starter clang whoosh wrap wrapOff hoseClear gateSwing gateRedo nail saw knockNail handSaw splash screw ratchet bandSaw hackSaw zap hotOn wireHum boing shovel forks'.split(' ')), HOSTS = new Set('backup fenceDone knock thud bonk smash screech rollStop rollLoose panel carAlarm hat trip airBrake binTip busDoor carDoor dogMark shake sniff woof bark holeTrap holePop barrowTip concreteWarn concreteSet carryTip carryGrab ghPop ghPlug sprinklerOn tapShut gloveSteal gloveBack gooseHonk gooseCharge gooseShoo ghOut soak slip gooseHiss gooseHit gooseNip gooseLand gooseWhack sorry spill screenDoor bikeBell moo cowOut cowHome cowStuck'.split(' ')), STREAM = new Set(['dirt', 'shovel', 'pour', 'pull', 'meshStep', 'bite']);
const LOOKS = { host: { seed: 7, role: 'foreman' }, guest: { seed: 12, role: 'crew', colours: { vest: '#d8f020', hatC: '#2f7bd0', top: '#7a3b34' } } };

/** How his work was graded, for the friend's page: what bad work cost and how much of it, what the grades came to, and his fines (play/paid.js). */
const gradesOf = (B) => [Math.round(B.cost || 0), B.bads || 0, B.awfuls || 0, Math.round(B.work || 0), Math.round(Math.max(0, (B.drops || 0) - (B.graded || 0)))];
export function makeDuo(role) {
  const up = parent.PHLINK, link = up.link, boss = role === 'host', out = OUT[role], inn = IN[role], me0 = boss ? 'h' : 'g', you0 = boss ? 'g' : 'h', clock = makeClock(), guides = new Map(), now = {}, queue = [], told = [];
  const pal = { on: false, c: '', w: 0, cp: -1, ph: '', h: 0, T: 0, hp: 0, mode: 'walk', x: 0, z: 0, get name() { return up.pal || (boss ? 'Your friend' : 'The host'); } };
  let N = up.yard.n, turning = 0, told2 = false, chain = Promise.resolve(), folk = [], P = null, mh = null, you = null, rec = null, level = 0, playing = false, mateReady = false, tick = 0, sent = {}, known = {}, lastK = '', replay = false, grab = 0, hold = false, down = false, held = null, asked = 0, full = false, ended = null, idle = 0, secs = 0, parked = -1, sayLeft = 0, tellT = 0, frozen = false, back = null, wasOn = false, idled = false, cold = false; const offAt = {}, stat = { pulls: 0, holes: 0 };
  const track = (k) => { let g = guides.get(k); if (!g) guides.set(k, g = makeGuide(trackFor[k[0]] || {})); return g; };
  const send = (m) => link.send({ ...m, n: N }), T = () => round(performance.now()) / 1000, time = () => clock.t;
  const D = { ask: (w, v) => send({ t: 'do', w, v }), boss, guest: !boss, pal, link, get now() { return now; }, get playing() { return playing; }, get mateReady() { return mateReady; }, get delay() { return clock.delay; }, onGo: null, /** Career: what play/careerplay.js gives and takes (null in Quick Build), and what to do when the host took a call. */ career: null, onCall: null, onDay: null, had: false, get ended() { return ended; }, /** Dollars the friend has earned on this Project. */ get earned() { return now.me?.d ?? D.lastMe?.d ?? 0; }, get name() { return up.name || 'You'; }, next: (at, seed, from) => up.next(at, seed, from), look: LOOKS[role] };

  // ── The other one's body ──
  function makePuppet() {
    const person = makePerson(LOOKS[boss ? 'guest' : 'host']), b = makeBody({ person, x: P.me.state.x, z: P.me.state.z, heading: P.me.state.heading, y: P.place.y }), st = b.state; st.mode = 'away'; person.obj.visible = false;
    person.onStep = (side, x, z, v) => { if (pal.on && !b.machine) emit('step', { surface: P.place.surface(x, z), x, y: 0, z, q: Math.max(0.1, Math.min(1, v / 16)), side, far: 1 }); };
    return Object.assign(b, {
      step() {
        b.keep(); const o = now.me; if (!pal.on || !o) return; if (boss && hold) { held = null; if (now.g !== grab || rec.mode !== 'free') return; hold = false; track(`p${you0}`).from(time(), st.x, st.z, st.heading); }
        b.riding = o.m === 'ride' ? P.machines.find((m) => m.kind === 'truck') || null : null; person.obj.visible = pal.on && (o.m !== 'ride' || b.boards); const want = o.m === 'walk' || o.m === 'ride' ? null : P.machines.find((m) => m.kind === o.m), m = want && P.me.on !== want ? want : null; if (m !== b.machine) { b.machine = m; if (m) track(`m${m.kind[0]}`).from(time(), m.state.x, m.state.z, m.state.heading); else track(`p${you0}`).from(time(), st.x, st.z, st.heading); }
        const a = track(`p${you0}`).at(time(), 1 / 60); if (m) { st.x = m.state.x; st.z = m.state.z; st.heading = m.state.heading; st.speed = m.state.speed; } else if (a) { st.x = a[0]; st.z = a[1]; st.heading = a[2]; st.speed = a[3]; }
        st.fly = (!m && a?.[5]) || 0; st.tip = (!m && a?.[6]) || 0; st.gas = (!m && a?.[7]) || 0; st.up = (!m && a?.[8]) || 0; st.back = (!m && a?.[9]) || 0; st.mode = m ? m.kind : o.m === 'ride' ? 'truck' : o.m === 'forks' ? 'forks' : 'walk'; st.pose = o.p; st.prop = o.t || null; st.carry = !boss || o.w || !level || o.n ? o.c || null : held; full = !!o.n; st.armful = o.n || 0; P.haul?.arms(person, o.c, o.n); if (rec) { rec.working = !!o.w; if (!boss) rec.y = a?.[4] || 0; } const l = b.pipe(); b.steer = l ? Math.max(-1, Math.min(1, l.om / 6)) : 0; pal.mode = st.mode; pal.x = st.x; pal.z = st.z;
      },
      pipe() { if (now.me?.w || !now.me?.l) return null; const a = track(`l${you0}`).T.at(time()); return a ? hearPipe(a) : null; },
    });
  }

  /** Everything the game has, once it is built. */
  D.wire = (parts) => {
    P = parts; P.machines = [P.truck, P.auger, P.loader, P.ex].filter(Boolean); D.body = makePuppet(); P.scene.add(D.body.person.obj); const { life } = P; life.set({ others: [D.body.state] });
    if (!boss) { D.mirror = makeMirror({ track, now, ask: (w, v) => { asked = 1.2; send({ t: 'do', w, v }); }, time, crew: (folk = [...P.help.crew]), y: P.place.y }); D.mirror.street(life); for (const m of P.machines) m.puppet = (dt) => { if (offAt[m.kind] > 0 || now.own?.[m.kind] === 'g') { offAt[m.kind] = Math.max(0, (offAt[m.kind] || 0) - dt); if (now.own?.[m.kind] === 'g') offAt[m.kind] = Math.max(offAt[m.kind], 0.02); if (!(offAt[m.kind] > 0)) track(`m${m.kind[0]}`).from(time(), m.state.x, m.state.z, m.state.heading); m.follow(dt, m.state.x, m.state.z, m.state.heading, 0, ...(m.kind === 'truck' ? [0, false, 0, false] : [false, { depth: m.bit.depth > 0 ? 0 : -0.6, spin: 0, load: 0, lean: 0 }])); return; } const a = track(`m${m.kind[0]}`).at(time(), dt); if (a) hearMachine(m, dt, a); }; }
    on('*', (type, d) => { if (replay || d.far || !playing || !(MINE.has(type) || (boss && HOSTS.has(type))) || (type === 'hammer' && d.y == null)) return; if (STREAM.has(type)) { const i = told.findIndex((e) => e[0] === type); if (i >= 0) told.splice(i, 1); } if (told.length > 40) return; const o = {}; for (const k in d) { const v = d[k]; if (typeof v === 'number') o[k] = round(v * 100) / 100; else if (typeof v === 'string') o[k] = k === 'who' || k === 'by' ? rename(out, v) : v; else if (v === true) o[k] = 1; } told.push([type, o]); });
    on('hole', (d) => { if (!d.far && !d.splash) stat.holes++; });
    on('meshSnap', (d) => { if (d.two > 0.3) { if (!d.far) stat.pulls++; tipOver(d); } });
    tag = document.createElement('div'); tag.className = 'soft off'; tag.style.cssText = 'position:fixed;left:0;top:0;font-weight:800;font-size:16px;pointer-events:none;white-space:nowrap;transition:opacity .25s'; document.body.append(tag);
  };
  /** Not the host: everybody on the crew, the third man and the hired ones too, as bodies the host moves. */
  D.crew = (list) => { folk.splice(0, folk.length, ...list); return D.mirror.crew(); };
  let tag = null;

  // ── Career: the next Project in the same page ──
  /** Before the old yard is put away. The host says where to; the friend's page is told the number by the host. */
  D.turn = (call) => { hush(); if (!boss) return; mateReady = false; N = up.turn(); if (link.open) send({ t: 'call', call }); };
  function hush() { turning++; playing = false; queue.length = 0; told.length = 0; guides.clear(); for (const k in now) delete now[k]; }
  /** The new yard is here. */
  D.retarget = ({ yard, build, fence, help }) => {
    Object.assign(P, { yard, build, fence, help }); ended = null; secs = 0; cold = false; stat.pulls = stat.holes = 0; sent = {}; known = {}; lastK = ''; if (boss) back = null; D.lastMe = null; asked = 0; held = null; hold = down = false; D.had = pal.on; Object.assign(pal, { c: '', w: 0, cp: -1, ph: '', hp: 0, tk: '', ta: 0 }); if (D.body) D.body.state.carry = null;
    if (!boss) { folk.splice(0, folk.length, ...help.crew); D.mirror.reset(); }
  };

  // ── Knocking each other about ──
  D.begin = (m, y, lv) => {
    mh = m; you = y; level = lv; rec = mh.pal(D.body); turning = Math.max(0, turning - 1); playing = !turning; teller = boss ? makeTeller({ mh, crew: P.help.crew, life: P.life, pal: D.body, me: P.me }) : null;
    if (mh.M) { mh.M.two = true; mh.M.spare = boss ? (p, by) => !!p.working && by !== 'pull' && by !== (p.id === 'you' ? 'pal' : 'you') : () => true; }          // at work you only go down to each other. On Calm there is no mayhem, and the friend is still told to start
    if (boss) send({ t: 'go', level: up.yard.level, call: D.career?.call }); if (boss && mateReady) hello(); if (!boss && told2 && !turning) { told2 = false; send({ t: 'ready' }); }
  };
  let teller = null, stood = null;
  /** Where he stands. Getting onto something his own place jumps there at once, and the word that he is on it goes another way and comes later: until it is there, the place he started from. */
  const standing = (s) => { const G = P.me.person.going, here = sayBody(s); if (stood && G && G.dir > 0 && !G.still && (P.me.hopping || s.mode === 'ride' || G.t < 0.15)) return stood; return (stood = here); };
  /** Two on the pull and it lets go: you both end up on your backs. */
  function tipOver(d) {
    if (!boss || !level || !rec || !(level > 0.9 || Math.random() < 0.6)) return; const q = P.build.tasks.find((k) => k.kind === 'mesh' && (k === P.build.pass?.task || k.id === pal.c)); if (!q) return; const s = q.run.mesh.from === 1 ? -1 : 1, ux = q.side.ux * s, uz = q.side.uz * s; void d;
    for (const p of [you, rec]) mh.knock(p, { v: [ux * 8, 7, uz * 8], spin: [uz * 4, 0, -ux * 4], by: 'pull', how: 'pull', speed: 14 });
  }

  // ── Sending ──
  function pack(all = false) {
    const st = P.me.state, B = P.build, tr = {}, meta = {}, o = { meta, track(k, a) { if (all || !same(sent[k], a)) tr[k] = sent[k] = a; } }, w = B.working ? 1 : 0, long = !w && you?.pipe && st.carry;
    meta.me = { m: st.mode, p: st.pose || 'idle', c: st.carry || '', t: st.prop || '', n: P.haul?.load?.arm?.n, w, l: long ? 1 : 0, d: round(B.money), b: round(B.best), h: B.hits || 0, q: round((B.sumQ || 0) * 100) / 100, u: stat.pulls, v: stat.holes, x: gradesOf(B) }; o.track(`p${me0}`, [...standing(st), boss ? round((you?.y || 0) * 100) / 100 : 0, round((st.fly || 0) * 100) / 100, round((st.tip || 0) * 100) / 100, round((st.gas || 0) * 100) / 100, round((st.up || 0) * 100) / 100, round((st.back || 0) * 100) / 100]); if (long) o.track(`l${me0}`, sayPipe(you.pipe));
    for (const m of P.machines) if (boss ? D.body.machine !== m : P.me.on === m) o.track(`m${m.kind[0]}`, sayMachine(m));
    if (boss) { meta.own = Object.fromEntries(P.machines.map((m) => [m.kind, P.me.on === m ? 'h' : D.body.machine === m ? 'g' : ''])); meta.gr = grab; meta.lo = held || ''; meta.ck = Math.floor(secs); if (P.haul) Object.assign(meta, P.haul.pack()); if (P.folks) Object.assign(meta, P.folks.pack()); if (B.kit) Object.assign(meta, B.kit.pack()); if (P.wrap?.own) Object.assign(meta, P.wrap.pack()); if (P.ready) Object.assign(meta, P.ready.pack()); if (P.weather) Object.assign(meta, P.weather.pack()); if (D.career) Object.assign(meta, D.career.pack()); teller?.(o, all || tick % 2 === 0); } else { meta.g = D.ack; if (D.career) meta.fz = D.career.fined; }
    if (all) known = {}; const m = { t: 's', T: T() }, d = diff(known, meta), f = all ? D.sync.all() : D.sync.take(), k = JSON.stringify(B.wire); if (Object.keys(tr).length) m.m = tr; if (d) m.d = d; if (f) m.f = f; const ot = D.tsync && (all ? D.tsync.all() : D.tsync.take()); if (ot) m.o = ot; if (told.length) m.e = told.splice(0); if (k !== lastK || all) { lastK = k; m.k = B.wire; } send(m); tick++;
  }
  /** Somebody has just come in: tell them everything. */
  function hello() { sent = {}; known = {}; lastK = ''; pack(true); if (ended) send({ t: 'end', r: ended, f: D.sync.all() }); }

  // ── Hearing ──
  function take(m) {
    if (m.t === 'call' && !boss && m.n > N) { N = up.yard.n = m.n; if (!D.gone) { send({ t: 'ready' }); return; } hush(); told2 = true; chain = chain.then(() => D.onCall?.(m.call)).catch((e) => console.error(e)); return; }      // not begun here yet: the 'go' that follows says where
    if (m.n !== N) return; switch (m.t) {
      case 'ready': clock.reset(); queue.length = 0; guides.clear(); for (const k in now) delete now[k]; mateReady = true; D.onMate?.(); if (playing) { send({ t: 'go', level: up.yard.level, back, at: back?.at, call: D.career?.call }); hello(); } break;
      case 'go': if (!playing && !D.gone) { D.gone = true; back = m.back || null; if (D.career) { hush(); chain = chain.then(() => D.onGo?.(m.level, m.at, m.call)).catch((e) => console.error(e)); } else D.onGo?.(m.level, m.at); } break;
      case 'day': D.onDay?.(m.d); break;
      case 'do': queue.push([clock.t, m]); break;
      case 's': clock.heard(m.T); for (const k in m.m) track(k).push(m.T, m.m[k]); if (m.k) Object.assign(pal, m.k); queue.push([m.T, m]); if (!pal.on) { pal.on = D.had = true; D.body.person.obj.visible = true; } break;
      case 'end': queue.push([m.T || clock.t, m]); break;
    }
  }
  function apply(m) {
    if (m.t === 'do' && m.w === 'shop') { if (boss) D.career?.remote(m.v); return; }      // Career: he loads up at the shop
    if (m.t === 'do' && m.w === 'tool') { if (boss) P.build.kit?.remote(m.v); return; }      // the big tools (play/tools.js)
    if (m.t === 'do' && m.w === 'hose') { if (boss) P.wrap?.apply(m.v, 1); return; }      // the number of who asks: the host is 0 (play/hoselay.js)
    if (m.t === 'do' && m.w === 'folk') { if (boss) P.folks?.act(m.v, 1); return; }      // the customer, the neighbours, the ball (play/folks.js)
    if (m.t === 'do' && m.w === 'haul') { if (boss) P.haul?.remote(m.v); return; }
    if (m.t === 'do') { if (boss && rec && mh.act) { D.body.state.carry = held; mh.act(rec, m.w, m.v); held = D.body.state.carry; } return; }
    if (m.t === 'end') { D.sync.put(m.f); ended = m.r; secs = m.r.secs; P.build.finish(); P.yard.getOut?.(); return; }
    if (m.d) merge(now, m.d); if (m.f) { if (D.sync.put(m.f)) lastK = ''; } if (m.o && D.tsync?.put(m.o)) lastK = '';
    if (m.e) { replay = true; for (const [type, d] of m.e) { for (const k of ['who', 'by']) if (d[k] && inn[d[k]]) d[k] = inn[d[k]]; else if (/^c\d$/.test(d[k])) d[k] = d[k].replace('c', 'crew'); d.far = 1; emit(type, d); felt(type, d); } replay = false; }
  }
  /** What you feel of it yourself. */
  function felt(type, d) { if (boss) return; if (type === 'knock' && d.who === 'you') P.view.shake(0.5); else if (type === 'clang' && d.by !== 'you' && d.who === 'you') { P.view.shake(0.15 + (d.q || 0) * 0.5); if (you?.pipe) { you.pipe.om *= 0.76; you.pipe.bendV += Math.sign(you.pipe.om) * 12 * (d.q || 0.3); } } }

  // ── One step ── pre: what the other one did. post: what you did.
  D.pre = (dt) => {
    const t = clock.step(dt); if (turning) return; let i = 0; while (i < queue.length && (queue[i][0] <= t || t < 0)) apply(queue[i++][1]); if (i) queue.splice(0, i); if (!playing) return; asked = Math.max(0, asked - dt);
    if (pal.on) pal.mode = D.body.state.mode;
    const A = P.me.on?.digs ? P.me.on : P.auger, W = P.build, on = P.me.on === A, his = now.me?.m === A.kind && pal.on; if (!on || !his) W.seize = false; else if (!wasOn && idled) W.seize = true; wasOn = on; idled = !!W.idle;        // he sat on it and did nothing: you got on, and it's yours
    if (on && pal.ta && !W.seize) { P.me.eject(); P.hud.say(`${pal.name} took over the ${A.name || 'auger'}`, 3); }
    for (const m of P.machines) { const his = D.body.machine === m; m.taken = his && !(m === A && idled); if (boss) m.puppet = his ? (s) => { const a = track(`m${m.kind[0]}`).at(time(), s); if (a) hearMachine(m, s, a); } : null; else if (P.me.on === m) offAt[m.kind] = 0.5; }
    if (!boss) {
      if (now.tl) P.build.kit?.unpack(now.tl, now.tv);
      if (P.me.on && now.own?.[P.me.on.kind] === 'h' && !(W.seize && on)) { P.me.eject(); P.hud.say(`${pal.name} got there first`, 2); } if (now.who?.g?.m === 'free' || !now.who) D.ack = now.gr ?? 0;
      const s = P.me.state, lo = now.lo || null; if (level && !P.build.working && asked <= 0 && you.mode === 'free' && s.mode === 'walk' && s.carry !== lo && !P.haul?.load?.arm) { s.carry = lo; you.pipe = null; }
    }
  };
  D.post = (dt) => {
    if (boss && rec?.mode) { if (rec.mode !== 'free') { if (!down) { down = true; grab++; } hold = true; held = null; } else { down = false; if (!hold && !rec.working) held = full ? null : rec.st.carry || null; } }
    if (!link.open || frozen || turning || (D.career && !playing)) return; if ((idle += dt) < 0.0499) return; idle = 0; if (!link.slow && mateReady) pack(); if (!boss && !mateReady) { mateReady = true; }
  };

  // ── The fence ──
  D.work = (fence, me, auger, free, ex = null) => {
    const digs = (m) => !!m?.digs; let lastRig = auger; void ex;
    const hand = { st: me.state, get onAuger() { return digs(me.on); }, rig: () => (digs(me.on) ? (lastRig = me.on) : digs(D.body?.machine) ? (lastRig = D.body.machine) : digs(lastRig) ? lastRig : auger), get hopping() { return me.hopping; }, get full() { return !B.pass && !!me.state.carry; } };
    const B = makeWork({ fence, hand, auger, pal, boss, shout: emit, free }); D.sync = makeFenceSync(fence, { boss }); D.tsync = makeTearSync(fence, { boss }); B.settle = () => { D.sync.settle(); D.tsync?.settle(); }; B.ctx.who = boss ? 0 : 1; return B;
  };
  /** Everybody else in the yard, as a list: { n, name, state, machine }. One today. Newer code goes through this and never asks for "the" friend. */
  Object.defineProperty(D, 'mates', { get: () => (pal.on && D.body ? [{ n: 0, name: pal.name, state: D.body.state, machine: D.body.machine, person: D.body.person }] : []) });
  /** play/yard.js, for two: same names, other rules. */
  D.yard = (G, { solid, parking }) => {
    const { build, fence } = G; let last = null, lone = 0; const duo = {
      get clock() { return secs; }, wind(t) { secs = t; cold = true; }, choices: () => build.choices(), get lacking() { return build.lacking || null; }, get waiting() { return false; }, get working() { return build.working && !build.done; }, get aim() { const m = build.tell((k, w) => w)?.mark, s = P.me.state; return m && hypot(m[0] - s.x, m[2] - s.z) > 4 ? Math.atan2(-(m[0] - s.x), -(m[2] - s.z)) : null; }, get far() { return false; }, get ready() { return null; }, get atStart() { return !!build.atStart; },
      tell: (K) => build.tell(K),
      step(dt, input) {
        D.sync.step(dt); D.tsync?.step(dt); if (!build.pass && G.byHand) build.hands = !!G.byHand() && !P.me.on?.digs; if (!build.done && ((secs > 0 && !cold) || build.pass || pal.w)) { cold = false; secs += dt; if (!boss && now.ck !== undefined && Math.abs(secs - now.ck - 0.5) > 1.2) secs = now.ck + 0.5; } build.update(dt, input, { down: !!you && you.mode !== 'free' });
        if ((tellT -= dt) > 0) return; tellT = 0.25; const all = build.tally();
        solid();
        if (!boss) return; if (all && !build.done) finish();
        void last; void lone; void parking;                                         // the machine stays where whoever drove it left it
      },
    }; Object.defineProperties(G, Object.getOwnPropertyDescriptors(duo)); P ||= {}; return G;
  };
  function score() {
    const n = mh?.count || { by: {}, downs: {}, gnomesBy: {} }, f = P.fence, one = (who, id, o, name) => ({ name, money: o.d, best: o.b || 0, work: o.x?.[3] || 0, fined: o.x?.[4] || 0, lost: { cost: o.x?.[0] || 0, bad: o.x?.[1] || 0, awful: o.x?.[2] || 0 }, posts: f.posts.filter((p) => p.who === who).length, holes: o.v || 0, q: o.h ? o.q / o.h : 0, knocks: n.by?.[id] || 0, downs: n.downs?.[id] || 0, gnomes: n.gnomesBy?.[id] || 0, stuck: n.holesBy?.[id] || 0, rescues: n.rescuesBy?.[id] || 0, spills: n.spillsBy?.[id] || 0, tips: n.tipsBy?.[id] || 0, troubles: n.troublesBy?.[id] || 0, gooseHits: n.gooseHitsBy?.[id] || 0, sorry: P.life?.knocks?.tab.by[id]?.sorry || 0, pulls: o.u }), B = P.build;
    const a = one(0, 'you', { d: B.money, h: B.hits || 0, q: B.sumQ || 0, u: stat.pulls, v: stat.holes, b: B.best, x: gradesOf(B) }, up.name || 'Host'), b = one(1, 'pal', now.me || D.lastMe || { d: 0, h: 0, q: 0, u: 0, v: 0 }, up.pal || 'Friend'), tip = Math.round((P.folks?.settle(a.money + b.money) || 0) / 2); for (const p of [a, b]) { p.tip = tip; p.money += tip; } const w = awards(a, b); a.prize = w[0]; b.prize = w[1]; return { secs, q: B.quality, feet: P.yard.feet, par: P.yard.par, words: P.yard.project?.words, posts: f.posts.length, level, two: [a, b] };
  }
  function finish() { P.build.finish(); P.yard.getOut?.(); ended = score(); const p = P.fence.posts[0]; emit('fenceDone', { x: p.x, y: 3, z: p.z, q: P.build.quality, money: P.build.money }); if (link.open) send({ t: 'end', T: T(), r: ended, f: D.sync.all() }); }
  /** pay: Career's, { shares, rows } (play/careerplay.js). */
  D.results = (medals, pay = null) => { const R = pay ? { ...ended, pay } : ended; return resultsCard(R, medals.find((m) => R.secs / (R.par || R.feet * 2.6) <= m.secs && R.q >= m.q) || medals[2]); };

  // ── Picture ──
  Object.defineProperty(D, 'others', { get() { const q = pal.on && pal.w && P.build.task(pal.c); return q ? { player: D.body.state, pass: { kind: q.kind === 'dig' && pal.mode === 'walk' ? 'handdig' : q.kind, run: q.run, side: q.side, phase: pal.ph, hand: pal.h, byHand: q.kind === 'drive' && pal.h > 0, post: pal.cp, T: pal.T, beat: true } } : null; } });
  D.draw = (cam) => {
    if (!tag) return; const s = D.body.person.obj, show = playing && pal.on && !P.build.done; tag.classList.toggle('off', !show); if (!show) return; const v = (D.v ||= cam.position.clone()).set(s.position.x, s.position.y + (D.body.machine ? 7 : 7.1), s.position.z).applyMatrix4(cam.matrixWorldInverse); if (v.z > -1) { tag.classList.add('off'); return; }
    const f = 1 / Math.tan(cam.fov * Math.PI / 360), x = v.x * f / cam.aspect / -v.z, y = v.y * f / -v.z; if (Math.abs(x) > 1 || Math.abs(y) > 1) { tag.classList.add('off'); return; } if (tag.textContent !== pal.name) tag.textContent = pal.name; tag.style.transform = `translate(${((x + 1) / 2 * innerWidth).toFixed(1)}px,${((1 - y) / 2 * innerHeight).toFixed(1)}px) translate(-50%,-100%)`;
  };

  // ── Coming and going ──
  const hook = {
    take, joined() { if (!boss) { mateReady = true; send({ t: 'ready' }); } },
    /** The friend is gone. What they had goes back where it belongs, and you play on. */
    dropped() { if (!boss) return; mateReady = false; if (pal.on) { const o = now.me; if (o) D.lastMe = o; if (o) back = { ...o, at: [D.body.state.x, D.body.state.z, D.body.state.heading] }; } Object.assign(pal, { on: false, c: '', w: 0, cp: -1, ph: '', hp: 0, tk: '', ta: 0, mode: 'walk' }); const b = D.body; if (!b) return; mh?.leave?.(rec); hold = down = false; b.machine = null; for (const m of P.machines) { m.puppet = null; m.taken = false; } b.state.mode = 'away'; b.state.carry = null; b.person.obj.visible = false; held = null; if (P.auger.bit.depth > 0) P.auger.bit.depth = 0; if (P.ex && P.ex.bit.depth > 0) P.ex.bit.depth = 0; P.build.release(); D.sync.settle(); D.onMate?.(); },
    /** Career: for whoever comes in now. */ day: () => D.career?.day?.() || {},
    freeze() { frozen = true; playing = false; D.onFreeze?.(); },
  };
  /** Career, host: the day is over. */
  D.dayDone = (d) => send({ t: 'day', d });
  /** The page is ready to play. */
  D.ready = () => { window.PHDUO = hook; if (up.linked) up.attach(); else if (boss) D.onMate?.(); };
  /** The friend comes back with what they had earned. */
  D.restore = () => { if (!back) return; const B = P.build; Object.assign(B, { money: back.d, best: back.b, hits: back.h, sumQ: back.q, cost: back.x?.[0] || 0, bads: back.x?.[1] || 0, awfuls: back.x?.[2] || 0, work: back.x?.[3] || 0, drops: back.x?.[4] || 0, graded: 0 }); stat.pulls = back.u || 0; stat.holes = back.v || 0; };

  // ── A hidden tab keeps working, it just stops drawing ──
  D.whileHidden = (fn) => { const w = new Worker(URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 50)'], { type: 'text/javascript' }))); let last = 0; w.onmessage = () => { const t = performance.now(); if (document.hidden && !frozen && last) fn(Math.min(0.4, (t - last) / 1000)); last = t; }; };
  void sin; void cos; void sayLeft; return D;
}

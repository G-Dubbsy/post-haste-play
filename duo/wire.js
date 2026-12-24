// duo/wire.js — the world the host runs, told in plain numbers, and the same world put back together on the friend's computer.
// People on their feet and off them, loose things, the neighbours' cars, the dog. say(): what the host sends. makeMirror(): the
// friend's side of it, which stands in for the physics in mayhem/ so the same pictures come out.
// Ids on the line: h the host, g g2 g3 the friends, c1 c2 c3 the crew. On your own page you are you, and the others are pal, pal2, pal3 in the order of their numbers.
import { stock } from '../shared/stock.js';
import { KINDS, rollRadius } from '../mayhem/world.js';
import { KINDS as CARS } from '../life/cars.js';
import { emit } from '../shared/bus.js';
import { tellFolk, hearFolk, FOLK } from './folksync.js';
import { r2, r3, sayBody, sayPipe, hearPipe, makeBody } from './puppet.js';

const { min, hypot } = Math, r1 = (v) => Math.round(v * 10) / 10;
/** The players by number: 0 the host, then the friends as they sit. */
export const PLAYERS = ['h', 'g', 'g2', 'g3'];
/** What the names of one page are on the line, and the other way round. no: the number of who plays on it. */
export function namesFor(no) { const out = { you: PLAYERS[no] }, inn = { [PLAYERS[no]]: 'you' }; PLAYERS.filter((id, n) => n !== no).forEach((id, k) => { const own = k ? `pal${k + 1}` : 'pal'; out[own] = id; inn[id] = own; }); return { out, inn }; }
const isPlayer = (id) => id[0] === 'h' || id[0] === 'g';
export const rename = (map, id) => (typeof id === 'string' ? map[id] || id.replace(/^crew(\d)$/, 'c$1').replace(/^c(\d)$/, (m, n) => (map.h || map.g ? `crew${n}` : m)) : id);
const DOG = ['x', 'z', 'h', 'v', 'sit', 'lie', 'nose', 'leg', 'up', 'wag', 'look', 'lookUp', 'pant', 'bark', 'shake', 'kick', 'strut'];

// ── The host ──
/** out: { track(key, numbers), meta } to fill. slowly: also the things that only need ten a second. */
export function makeTeller({ mh, crew, life, pals, me }) {
  const turns = new Map(), M = namesFor(0).out, cars = life.state.cars, dog = life.state.dog.d, name = (id) => rename(M, id);
  /** How often he has changed what he is doing, so the same thing twice in a row still starts over. */
  const turnOf = (p) => { let q = turns.get(p); if (!q) turns.set(p, q = { m: 'free', t: 0, n: 0 }); if (q.m !== p.mode || p.t < q.t) { q.n++; q.m = p.mode; } q.t = p.t; return q.n; };
  function man(out, id, p, st) {
    const o = out.meta.who[id] = { m: p?.mode || 'free' }; if (!isPlayer(id)) { o.p = st.pose || 'idle'; o.c = st.carry || ''; } if (!p?.v) { if (!isPlayer(id)) out.track(`p${id}`, sayBody(st)); return; }
    o.k = turnOf(p); o.hat = p.hat ? 1 : 0; if (p.dur && p.mode !== 'free') o.d = r2(p.dur); if (p.holding) o.hold = 1; if (p.mud.n) o.mud = { n: p.mud.n, f: r2(p.mud.front), b: r2(p.mud.back) }; if (p.mode === 'inHole') o.rk = r2(p.rock || 0); if (st.steer) o.st = r2(st.steer);
    if (p.mode === 'floppy' && p.doll) { const c = p.doll.cur, a = [r2(c[0]), r2(c[1]), r2(c[2])]; for (let i = 0; i < 11; i++) for (let j = 3; j < 7; j++) a.push(r2(c[i * 7 + j])); out.track(`d${id}`, a); if (id !== 'h') out.track(`p${id}`, [r2(st.x), r2(st.z), r3(st.heading), 0, 0]); return; }
    if (p.mode === 'rise') o.up = p.faceUp ? 1 : 0; if (p.eye && p.mode !== 'free') o.eye = p.eye.map(r1); if (id === 'h' || (id[0] === 'g' && p.mode === 'free')) return; out.track(`p${id}`, [...sayBody(st), r2((p.y || 0) + (id[0] === 'c' ? st.up || 0 : 0))]); if (id !== 'h' && p.pipe) out.track(`l${id}`, sayPipe(p.pipe));
  }
  return (out, slowly) => {
    out.meta.who = {}; const at = new Map((mh.people || []).map((p) => [p.id, p])); man(out, 'h', at.get('you'), me.state); for (const [k, p] of at) if (/^pal/.test(k)) man(out, name(k), p, p.st); crew.forEach((c, i) => man(out, `c${i + 1}`, at.get(`crew${i + 1}`), c.state));
    const T = out.meta.it = {}; for (const t of mh.things.values()) {
      const D = t.data, o = T[t.id] = { k: t.kind }; if (D.owner) o.o = name(D.owner); if (D.tall) o.l = r2(D.tall); if (D.piece !== undefined) o.i = D.piece; if (t.kind === 'roll') { o.r = r1(D.left ?? 50); if (D.loose) o.go = 1; if (D.trail?.length) { o.w = {}; D.trail.forEach((a, i) => { o.w[i] = a.q ||= a.map(r2); }); } }
      if (t.kind === 'barrow') { o.cf = r2(D.fill ?? 1); o.cs = r2(D.set ?? 0); o.ct = r2(D.tilt || 0); if (D.out) o.co = 1; if (D.pusher) o.pu = name(D.pusher.id); }
      out.track(`t${t.id}`, [r2(t.cur[0]), r2(t.cur[1]), r2(t.cur[2]), r3(t.cur[3]), r3(t.cur[4]), r3(t.cur[5]), r3(t.cur[6])]);
    }
    life.crash?.say(out); const near = [me.state, ...pals()]; if (slowly) tellFolk(out, life.state, near, life.knocks?.tab);
    const SP = out.meta.sp = {}; for (const sp of mh.splats || []) SP[sp.id] = [r2(sp.x), r2(sp.z), r2(sp.r), r2(sp.wet)];
    const C2 = out.meta.c2 = {}; for (const pr of mh.pairs || []) C2[pr.id] = [pr.kind, name(pr.a.id), pr.b ? name(pr.b.id) : '', r2(pr.x), r2(pr.y), r2(pr.z), r3(pr.heading), r2(pr.tilt || 0), r1(pr.left ?? 50)];
    const TR = mh.troubles?.serialize?.(name); if (TR) out.meta.tr = TR;
    const n = mh.count || {}, swap = (o = {}) => Object.fromEntries(Object.entries(o).map(([k, v]) => [name(k), v])); out.meta.n = { knocks: n.knocks, gnomes: n.gnomes, cans: n.cans, smashed: n.smashed, trips: n.trips, holes: n.holes || 0, rescues: n.rescues || 0, spills: n.spills || 0, tips: n.tips || 0, gh: n.groundhogs || 0, tp: n.taps || 0, gl: n.gloves || 0, gs: n.gooseHits || 0, by: swap(n.by), downs: swap(n.downs), gb: swap(n.gnomesBy), hb: swap(n.holesBy), rb: swap(n.rescuesBy), sb: swap(n.spillsBy), tb: swap(n.tipsBy), trb: swap(n.troublesBy), gsb: swap(n.gooseHitsBy), ft: n.longest?.ft || 0, fw: name(n.longest?.who || ''), fb: name(n.longest?.by || '') };
    const C = out.meta.car = {}; for (const c of cars.cars) {
      if (c.mode === 'away' || c.gone || min(...near.map((q) => hypot(c.x - q.x, c.z - q.z))) > 520) continue; const o = C[c.id] = { k: c.kind, o: c.col }; if (c.mode === 'parked') o.p = 1; if (c.sig) o.s = c.sig; if (c.brake) o.b = 1; if (c.back || c.rev) o.r = 1; if (c.flash) o.f = 1; if (c.hold === 'work') o.w = 1; if (c.show < 0.995) o.a = r1(c.show); if (c.kind === 'garbage' && c.arm) o.m = r2(c.arm);
      if (slowly) out.track(`v${c.id}`, [r2(c.x), r2(c.z), r3(c.h), r1(c.v), r2(c.steer), r2(c.y)]);
    }
    if (slowly) { cars.bins.forEach((b, i) => out.track(`b${i}`, [r2(b.x), r2(b.z), r2(b.rot), r2(b.y), r2(b.tip)])); out.track('Dog', DOG.map((k) => r2(k === 'h' ? Math.atan2(Math.sin(dog.h), Math.cos(dog.h)) : Number(dog[k]) || 0))); }
  };
}

// ── The friend ──
/** no: the number of who plays here. tracks: key -> guide. now: the host's plain facts as of the moment on screen. tell(what, value): ask the host to do something. */
export function makeMirror({ track, now, ask, time, crew, y, no = 1 }) {
  const things = new Map(), splats = [], pairs = [], off = { set() {}, off() {} }, hidden = new Map(), bodies = new Map(), cars = new Map(); let W = null; const { out: ID, inn: N } = namesFor(no), own = ID.you;
  const world = (ground) => (W = { gy: ground || (() => 0), wall() {}, things, splats, pairs, add: () => ({ gone: true, cur: [0, 0, 0], data: {} }), remove(t) { things.delete(t.id); t.gone = true; hidden.set(t.id, 1.3); }, machine: () => off, stander: () => off, step() {}, dispose() {} });

  function loose(dt) {
    const all = now.it || {}; for (const [id, s] of hidden) if (s - dt <= 0 || !all[id]) hidden.delete(id); else hidden.set(id, s - dt);
    for (const [id, t] of things) if (!all[id]) { things.delete(id); t.gone = true; if (t.data.trail?.length) emit('rollUp', { trail: t.data.trail, x: t.cur[0], y: 1, z: t.cur[2], far: 1 }); }
    for (const k in all) {
      const id = Number(k), o = all[k]; if (hidden.has(id)) continue; const a = track(`t${id}`)?.T.at(time()); if (!a) continue; let t = things.get(id);
      if (!t) { t = { id, kind: o.k, K: KINDS[o.k], cur: a.slice(0, 7), prev: a.slice(0, 7), vel: [0, 0, 0], awake: true, age: 0, cool: 0, bang: 0, home: [a[0], a[2]], still: 0, data: { owner: rename(N, o.o), tall: o.l, piece: o.i, trail: [], left: 50 } }; things.set(id, t); }
      const c = t.prev; t.prev = t.cur; t.cur = c; let d = 0; for (let i = 0; i < 7; i++) { c[i] = a[i]; d += Math.abs(c[i] - t.prev[i]); } t.age += dt; for (let i = 0; i < 3; i++) t.vel[i] = (c[i] - t.prev[i]) / dt; t.still = d > 1e-5 ? 0 : t.still + 1; t.awake = t.still < 3;
      if (o.k === 'roll') { t.data.left = o.r; t.data.r = rollRadius(o.r); t.data.loose = !!o.go; for (const i in o.w || {}) t.data.trail[i] ||= o.w[i]; }
      if (o.k === 'barrow') { t.data.fill = o.cf ?? 1; t.data.set = o.cs ?? 0; t.data.tilt = o.ct || 0; t.data.out = !!o.co; t.data.pusher = o.pu ? rename(N, o.pu) : null; }
    }
    splats.length = 0; for (const k in now.sp || {}) { const a = now.sp[k]; splats.push({ id: Number(k), x: a[0], z: a[1], r: a[2], wet: a[3] }); }
    pairs.length = 0; for (const k in now.c2 || {}) { const a = now.c2[k]; pairs.push({ id: Number(k), kind: a[0], a: rename(N, a[1]), b: a[2] ? rename(N, a[2]) : null, x: a[3], y: a[4], z: a[5], heading: a[6], tilt: a[7], left: a[8] }); }
  }
  /** Somebody's mode as the host has it, with the same clockwork inside as mayhem/people.js keeps. */
  function mode(p, o, id, dt) {
    const was = p.mode, fresh = p.seen !== o.k; p.seen = o.k; if (fresh || was !== o.m) { p.t = 0; p.mode = o.m; p.dur = o.d || 0; if (o.m === 'rise') { p.riseN = (p.riseN || 0) + 1; p.faceUp = !!o.up; p.fall = p.doll ? p.doll.cur.slice() : null; } if (o.m !== 'floppy') p.doll = null; if (was === 'floppy' && o.m !== 'floppy') track(`d${id}`).clear(); if (o.m === 'free' && id === own) track(`p${own}`).clear(); if (was !== 'free' && o.m === 'free') { p.eye = null; p.y = 0; if (was === 'rise') { p.dustT = 0.9; p.st.pose = 'dust'; } else if (p.st.pose !== 'idle') p.st.pose = 'idle'; } }
    p.t += dt; p.u = p.dur ? min(1, p.t / p.dur) : 0; p.hat = o.hat !== 0; p.holding = !!o.hold; p.eye = o.eye || null; p.rock = o.rk || 0; if (o.st !== undefined) p.st.steer = o.st; if (o.mud && o.mud.n !== p.mud.n) { p.mud.n = o.mud.n; p.mud.front = o.mud.f; p.mud.back = o.mud.b; }
    if (p.mode === 'floppy') {
      const a = track(`d${id}`)?.T.at(time()); if (!a) return; if (!p.doll) { p.doll = { cur: new Array(77).fill(0), prev: null, hips: [0, 0, 0], t: 0, landed: false }; } const D = p.doll, c = D.prev && D.prev !== D.cur ? D.prev : new Array(77).fill(0); D.prev = D.prev ? D.cur : null; for (let i = 0; i < 11; i++) { c[i * 7] = a[0]; c[i * 7 + 1] = a[1]; c[i * 7 + 2] = a[2]; for (let j = 0; j < 4; j++) c[i * 7 + 3 + j] = a[3 + i * 4 + j]; } D.cur = c; D.prev ||= c.slice(); D.t += dt; D.hips = [a[0], a[1], a[2]]; p.faceUp = true;
    }
  }
  function people(dt, F, you) {
    for (const b of bodies.values()) b.keep(); const who = now.who || {}; for (const p of F.list) {
      const id = ID[p.id] || p.id.replace('crew', 'c'), o = who[id]; if (!o) continue; mode(p, o, id, dt); const s = p.st; if (p === you && p.mode === 'free') continue; const a = (!/^pal/.test(p.id) || p.mode !== 'free') && track(`p${id}`)?.at(time(), dt);
      if (a) { s.x = a[0]; s.z = a[1]; s.heading = a[2]; s.speed = a[3]; p.y = a[4] || 0; if (p === you) s.vx = s.vz = 0; } if (id[0] === 'c') { if (a) s.up = p.mode === 'free' ? a[4] || 0 : 0; if (p.mode !== 'free' || o.p !== 'idle' || s.pose !== 'dust') s.pose = o.p; s.carry = o.c || null; const l = o.c === 'rail' && track(`l${id}`)?.T.at(time()); pipe(p, l ? hearPipe(l) : null); }
    }
  }
  /** Their long pipe, for the picture. */
  function pipe(p, r) { if (!r) { p.pipe = null; return; } const P = p.pipe ||= { half: stock.rail / 2, slope: 0, pth: r.th, py: r.y, pb: 0, th: r.th, y: r.y, bend: 0 }; P.pth = P.th; P.py = P.y; P.pb = P.bend; Object.assign(P, r); P.half = p.st.carry === 'post' || p.st.carry === 'posts' ? 4.5 : stock.rail / 2; }

  // ── The street ──
  function street(life) {
    hearFolk({ track, now, time }, life.state);
    const A = life.state.cars, dog = life.state.dog, list = A.cars; list.length = 0; A.update = (dt) => {
      const all = now.car || {}; for (const k in all) { const o = all[k], a = track(`v${k}`)?.T.at(time()); if (!a) continue; let c = cars.get(k); if (!c) { const K = CARS[o.k]; c = { id: Number(k), kind: o.k, K, L: K.L, W: K.W, col: o.o, spin: 0, pitch: 0, roll: 0, show: 1, arm: 0, acc: 0, x: 0, y: 0, z: 0, h: 0, v: 0, steer: 0, stops: [], lat: 0 }; cars.set(k, c); list.push(c); }
        c.acc = (a[3] - c.v) / dt * 0.1 + c.acc * 0.9; [c.x, c.z, c.h, c.v, c.steer, c.y] = a; c.spin += c.v * dt * (o.r ? -1 : 1); c.mode = o.p ? 'parked' : 'drive'; c.sig = o.s || 0; c.brake = !!o.b; c.back = !!o.r; c.flash = o.f || 0; c.hold = o.w ? 'work' : ''; c.show = o.a ?? 1; c.arm = o.m || 0; }
      for (const [k, c] of cars) if (!all[k]) { c.gone = true; track(`v${k}`).clear(); cars.delete(k); list.splice(list.indexOf(c), 1); } A.bins.forEach((b, i) => { const a = track(`b${i}`)?.T.at(time()); if (a) [b.x, b.z, b.rot, b.y, b.tip] = a; });
    };
    dog.update = (dt) => { const a = track('Dog')?.T.at(time()); if (!a) return; DOG.forEach((k, i) => { dog.d[k] = a[i]; }); dog.d.gait += dog.d.v * dt; dog.d.y = life.state.T.ground(dog.d.x, dog.d.z); };
  }
  return {
    world, tell: ask, pipe, street, troubles: () => now.tr || null, name: (id) => rename(N, id), get hit() { return now.hit; }, prop: (n) => track(`k${n}`)?.T.at(time()), step(dt, F, you) { loose(dt); people(dt, F, you); }, draw() {},
    /** Career: another Project, other people at work. */
    reset() { bodies.clear(); things.clear(); hidden.clear(); splats.length = pairs.length = 0; },
    /** The crew as bodies somebody else moves. */
    crew() { return crew.map((c, i) => { const b = bodies.get(i) || makeBody({ person: c.person, ...c.state, y }); bodies.set(i, b); return { state: b.state, person: c.person, step() {}, draw(dt, a) { b.draw(dt, a); }, body: b }; }); },
  };
}
/** How each kind of number list is played back, by the first letter of its name. */
export const trackFor = { ...FOLK, t: { quat: [3] }, d: { quat: Array.from({ length: 11 }, (_, i) => 3 + i * 4) }, l: { turn: [0] }, b: {}, p: { turn: [2] }, v: { turn: [2] }, k: { turn: [3] }, m: { turn: [2] }, D: { turn: [2] } };

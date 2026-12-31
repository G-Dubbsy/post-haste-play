// life/index.js — the neighbourhood, in one call.
//   const life = makeLife({ street, seed, player, truck, sound, makePerson, dress });
//   scene.add(life.obj);  each frame: life.update(dt);   now and then: life.set({ time, weather, level, fence });
// player and truck are the live objects other sessions own: this only reads them. Everything
// that happens is plain data stepped at 1/60 s; the drawing just reads it.
import * as THREE from 'three';
import { emit as shout, on } from '../shared/bus.js';
import { makeTown, stream, headTo, wrap, clamp, smooth, lotToWorld } from './town.js';
import { makeCars, KINDS, PAINT } from './cars.js';
import { makePeople } from './people.js';
import { makeDog } from './dog.js';
import { makeAnimals } from './animals.js';
import { makeHerd, cowWalls } from './herd.js';
import { makeCattle } from './cattle.js';
import { makeMats } from './view/mat.js';
import { makeCarView } from './view/cars.js';
import { beastParts, makeBeast, COATS, PETS } from './view/beast.js';
import { makePersonWith, makeBike, mowerGeo } from './view/person.js';
import { makeBirdView, makeSquirrelView, makeDoorView, makeWindowView, makeLawnView, makeLeashView } from './view/small.js';
import { makeRain } from './view/rain.js';
import { makeCowView } from './view/cows.js';
import { drawFall } from './view/fall.js';
import { whom, here } from './whom.js';
import { makeOurs } from './ours.js';
import { showTo } from './steer.js';

const STEP = 1 / 60;
/** Only what moves, no drawing: for checks in node. */
export function makeLifeState({ street, seed = 1, player, truck = null, emit = shout, hidden = null }) {
  const T = makeTown(street), R = stream(seed, 'life'); let people = null, quiet = false;
  const tell = (name, d = {}) => { if (name === 'busDoor') people.busDoor(d.bus, d.home); else if (name === 'arrived') people.arrived(d.car); if (!quiet) emit(name, name === 'busDoor' || name === 'arrived' ? { x: (d.bus || d.car).x, z: (d.bus || d.car).z } : d); };
  let t = 0;
  /** world: what is solid now (actors/collide.js). stood: () => the fences that stand finished or half built in town (play/standing.js all). low: () => the piles that are too low to be in the world (play/loosebox.js). All for the birds (life/perch.js). */
  const opt = { time: 15, weather: 'clear', wx: null, level: 1, fence: null, things: [], others: [], world: null, stood: null, low: null }, all = () => { const L = []; for (const f of [opt.fence, ...(opt.stood?.() || [])]) { if (!f?.sides) continue; L.push(f); if (f.old?.sides && f.old.posts.some((p) => p.state !== 'out')) L.push(f.old); } return L; };
  /** What lies on the grass, for the birds: the low piles, and each tool or loose thing by itself (opt.lying). Looked up twice a second. */
  let lies = [], liesAt = -9; const low = () => { const L = opt.low?.() || []; if (!opt.lying) return L; if (Math.abs(t - liesAt) >= 0.5) { liesAt = t; lies = opt.lying().filter((o) => !/^(pile|pull)/.test(o.id || '')); } return lies.length ? [...L, ...lies] : L; };
  /** Whoever else drives by himself (opt.movers): the same thing from one step to the next, on the move or standing in the road. Nobody drives through it (life/cars.js). */
  const drivers = []; const others = () => { const L = opt.movers?.() || [], was = drivers.splice(0); for (const o of L) { let i = was.findIndex((q) => q.W === o.W && q.L === o.L && Math.hypot(q.x - o.x, q.z - o.z) < 9); const q = i < 0 ? { id: `self${o.L}` } : was.splice(i, 1)[0], v = o.back ? -Math.abs(o.v || 0) : o.v || 0; drivers.push(Object.assign(q, o, { mine: true, big: true, self: true, hx: o.W / 2, hz: o.L / 2, rot: o.h, vx: -Math.sin(o.h) * v, vz: -Math.cos(o.h) * v })); } return drivers; };
  const cars = makeCars(T, seed, { emit: tell, hidden }), dog = makeDog(T, seed, { emit: tell }), animals = makeAnimals(T, seed, { emit: tell, fences: all, world: () => opt.world, low }); people = makePeople(T, seed, { emit: tell }); cars.driver = (c) => people.driver(c);
  let left = 0, wet = 0, blockKey = '', farAt = 12, bang = 0, bangAt = null, ran = null;
  const mine = makeOurs(T), S = () => truck?.state || truck, W = { blocks: [], trucks: [], walkers: [], cars: cars.cars, player, /** Everybody who plays, and which of them q has to do with (life/whom.js). */ all: [player], whom: (q, L = W.all) => whom(q, L), dog: dog.d, truck: null, threats: [], posts: [], fence: null, squirrel: animals.squirrel, time: 15, night: 0, wet: 0 };
  /** The truck, the fence and any piles change where people and the dog can walk. */
  function blocks() {
    const K = S(), F = opt.fence, list = [...(opt.things || [])], slow = K && Math.abs(K.speed || 0) < 0.6; if (K && slow) list.push({ x: K.x, z: K.z, hx: K.hx || 3.7, hz: K.hz || 10.2, rot: K.heading || 0 }); const stood = [...cars.cars.filter((c) => c.mode === 'parked' && !c.gone).map((c) => cars.box(c)), ...(opt.parked?.() || [])]; list.push(...stood);      // whatever stands parked: the cars of the town, and the trailer and a crew's truck (opt.parked, play/folks.js)
    const posts = F?.posts || [], bays = F?.bays || [], at = new Map(posts.map((p) => [p.id, p])); let up = 0;
    for (const p of posts) if (p.state && !/^(todo|none|mark|planned|flag)/.test(p.state)) { list.push({ x: p.x, z: p.z, r: 0.2 }); up++; }
    for (const b of bays) { const p = at.get(b.a) ?? posts[b.a], q = at.get(b.b) ?? posts[b.b]; if (!p || !q) continue; if (b.mesh) { up++; list.push({ x: (p.x + q.x) / 2, z: (p.z + q.z) / 2, hx: Math.hypot(q.x - p.x, q.z - p.z) / 2, hz: 0.15, rot: -Math.atan2(q.z - p.z, q.x - p.x) }); } }
    const key = `${K && slow ? `${K.x.toFixed(0)},${K.z.toFixed(0)},${(K.heading || 0).toFixed(1)}` : '-'}|${up}|${list.length}|${stood.map((o) => `${o.x.toFixed(0)},${o.z.toFixed(0)},${(o.rot || 0).toFixed(1)}`).join(';')}`; if (key !== blockKey) { blockKey = key; T.nav.block(list); }
  }
  // The cows, in a town with a field: street.field says where. They only get out on the farm fence Project (herdHold) (life/herd.js). A new Project, new cows or none.
  let herd = null, field = null; const newHerd = () => { if (street.field === field) return; field = street.field; herd = field ? makeHerd(street, { rng: stream(seed, 'herd'), blockers: () => cowWalls(opt.fence), fence: () => opt.fence, emit: tell }) : null; };
  function cows(dt) {
    newHerd(); if (!herd || quiet) return; if (opt.herdFrom) { opt.herdFrom(herd, dt); return; } const F = opt.fence, busy = (s) => !!(s.path || s.busy || (s.pose && s.pose !== 'idle' && Math.abs(s.speed || 0) < 0.6)), P = player, L = [{ x: P.x, z: P.z, busy: P.mode !== 'walk' || busy(P), who: 'you' }];
    for (const o of here(opt.others)) L.push({ x: o.x, z: o.z, busy: o.mode !== 'walk' || busy(o), who: 'pal' }); for (const o of opt.crew?.() || []) L.push({ x: o.x, z: o.z, busy: true }); herd.update(dt, { people: L, movers: opt.boxes?.() || [], pulling: !!F?.runs?.some((r) => r.mesh?.state === 'pull'), hold: !!opt.herdHold?.() });
  }
  function step(dt) {
    t += dt; const K = S(), P = player; W.all = here([P, ...opt.others]); if (opt.wx) wet = opt.wx.rain; else wet += clamp((opt.weather === 'rain' ? 1 : 0) - wet, -dt / 14, dt / 10); W.time = opt.time; W.night = 1 - smooth(5.6, 7, opt.time) * (1 - smooth(19.4, 20.8, opt.time)); W.wet = wet > 0.4 || opt.wx?.snow > 0.4 || street.seasonName === 'winter' ? 1 : 0; cars.level = people.level = opt.level;
    const inTruck = P.mode === 'truck'; W.truck = K ? { x: K.x, z: K.z } : null; const own = mine.look(dt, opt); W.blocks = [...own.put]; W.trucks = [...own.go];      // his machines, the trailer, what lies on the road (life/ours.js)
    if (K && !own.truck) { const v = K.speed || 0; if (Math.abs(v) < 0.6) W.blocks.push({ x: K.x, z: K.z, hx: K.hx || 3.7, hz: K.hz || 10.2, rot: K.heading || 0, mine: true }); else W.trucks.push({ x: K.x, z: K.z, h: K.heading || 0, v, W: 7.4, L: 20.4, mine: true }); } for (const o of opt.things || []) if (Math.abs(o.z) < 16) { o.mine = o.big = true; W.blocks.push(o); } for (const o of others()) (Math.abs(o.v || 0) < 0.6 ? W.blocks : W.trucks).push(o);
    W.walkers = people.people.filter((p) => !p.hidden); if (!inTruck) W.walkers.push({ x: P.x, z: P.z, vx: -Math.sin(P.heading || 0) * (P.speed || 0), vz: -Math.cos(P.heading || 0) * (P.speed || 0), r: 1.2, mine: true }); for (const o of opt.others) if (o.mode === 'walk') W.walkers.push({ x: o.x, z: o.z, vx: -Math.sin(o.heading) * o.speed, vz: -Math.cos(o.heading) * o.speed, r: 1.2, mine: true }); W.walkers.push(...own.folk, dog.d);
    W.threats = [...W.all.map((q) => ({ x: q.x, z: q.z, r: q.mode === 'truck' ? 20 : 8 + clamp((q.speed || 0) * 0.5, 0, 7) })), { x: dog.d.x, z: dog.d.z, r: 12, dog: true }, ...W.walkers.filter((p) => p.role).map((p) => ({ x: p.x, z: p.z, r: 6 }))]; for (const c of cars.cars) if (c.v > 3 && c.mode !== 'away') W.threats.push({ x: c.x, z: c.z, r: 13 }); if (bang > 0) { bang -= dt; W.threats.push(bangAt); }
    W.fence = opt.fence ? { points: opt.fence.points, closed: opt.fence.closed, done: opt.fence.done || ran === opt.fence } : null; if (W.fence) { if (!step.f || step.f.src !== opt.fence || step.f.done !== W.fence.done) step.f = Object.assign(W.fence, { src: opt.fence }); W.fence = step.f; } W.posts = opt.fence?.posts || [];
    if (Math.floor(t * 4) !== Math.floor((t - dt) * 4)) blocks(); cars.update(dt, W); people.update(dt, W); dog.update(dt, W); animals.update(dt, W); cows(dt);
    // Life further off, that you only hear.
    if ((farAt -= dt) < 0) { farAt = R.range(9, 26); const day = opt.time > 7.5 && opt.time < 20, a = R.range(0, 6.28), d = R.range(110, 260), x = P.x + Math.cos(a) * d, z = P.z + Math.sin(a) * d, r = R.next(); if (r < 0.3 && day && !wet) tell('hammer', { x, z, gain: 0.8 }); else if (r < 0.5 && day && !wet) tell('ball', { x: P.x + Math.cos(a) * 95, z: P.z + Math.sin(a) * 95 }); else if (r < 0.62) tell('woof', { x, z, gain: 0.8, rate: R.range(0.75, 1.3) }); else if (r < 0.74) { const h = R.pick(T.homes); tell('chime', { x: h.door[0], z: h.door[1] }); } else if (r < 0.82) tell('carDoor', { x, z, gain: 0.7 }); else if (r < 0.86) tell('trainHorn', { x: -900, z: 600 }); }
  }
  const A = { T, cars, people, dog, animals, opt, W, get herd() { newHerd(); return herd; }, get t() { return t; }, get wet() { return wet; }, set(o) { Object.assign(opt, o); if (o.world) showTo(o.world, sight); return A; },
    update(dt) { left = Math.min(left + dt, 0.1); let n = 0; while (left >= STEP - 1e-9) { step(STEP); left -= STEP; n++; } opt.guard?.(); return n; },
    /** Run some seconds without a sound, so the street is already busy when you arrive. */
    settle(sec) { quiet = true; for (let i = 0; i < sec * 30; i++) step(1 / 30); quiet = false; },
    /** A loud noise at (x, z): birds go up. */
    noise(x, z, r = 34) { bang = 0.1; bangAt = { x, z, r }; }, fenceDone() { ran = opt.fence; people.cheer(); }, passDone() { people.cheer(); }, crooked(d) { people.tut(d); } };
  const sight = { W, T, still: cars.still, fixed: (T.solids || []).filter((o) => /^(pole|hydrant|sign|tree|mailbox)$/.test(o.tag || '') && T.onRoad(o.x, o.z) < 34) }; showTo(dog.d, sight); people.kid.home = null; return A;
}

export function makeLife({ street, seed = 1, player, truck = null, sound = null, makePerson = null, dress = undefined, low = false, settle = 35, hidden = null }) {
  const life = makeLifeState({ street, seed, player, truck, hidden }), { T, cars, people, dog, animals, opt } = life; if (settle) life.settle(settle); const M = makeMats(dress || undefined), obj = new THREE.Group(); obj.name = 'life';
  const V = { cars: makeCarView(M), birds: makeBirdView(M), squirrel: makeSquirrelView(M), doors: makeDoorView(M), window: makeWindowView(M, people.window, people.customer.seed, people.customer.cast), lawns: makeLawnView(M, people.lawns, lotToWorld, street.season?.grass || '#6c9a3f', low ? 0.4 : 1), leash: makeLeashView(M), rain: makeRain(M, T, seed, low), cows: makeCowView(M), cattle: makeCowView(M) }, cattle = makeCattle(street, seed);
  for (const v of Object.values(V)) obj.add(v.obj); const person = makePerson || makePersonWith(M.solid), coat = stream(seed, 'coat').pick(['gold', 'gold', 'black', 'brown', 'patch']);
  const pup = makeBeast(beastParts({}, COATS[coat], { collar: '#e8641c', scarf: true }), M.solid), puss = makeBeast(beastParts(PETS.cat.spec, PETS.cat.coat), M.solid); obj.add(pup.obj, puss.obj); const mower = new THREE.Mesh(mowerGeo(), M.solid); mower.castShadow = mower.receiveShadow = true; mower.visible = false; obj.add(mower); const bike = makeBike(M.solid, stream(seed, 'bike').pick(['#d0402f', '#2f62a8', '#3d8a4a', '#d98a1f'])); obj.add(bike.obj);
  // Bodies are kept and used again for the next person who comes out, so nobody is built mid-walk.
  const bodies = new Map(), spare = new Map(), pets = new Map(), petSpare = []; const body = (p) => { const role = p.cast || p.role, l = spare.get(role) || []; const k = l.length > 2 || ((p.fromCar || p.cast) && l.length) ? l.splice((p.seed >>> 3) % l.length, 1)[0] : person({ seed: p.seed % 40, role }); k.role = role; if (!k.obj.parent) obj.add(k.obj); k.obj.visible = true; return k; };
  for (const [role, n] of low ? [['walker', 2], ['jogger', 1], ['kid', 1]] : [['walker', 4], ['jogger', 1], ['kid', 1]]) spare.set(role, Array.from({ length: n }, (_, i) => { const k = person({ seed: (seed * 3 + i * 11) % 40, role }); k.role = role; k.obj.visible = false; obj.add(k.obj); return k; }));
  const pet = (d) => { const i = petSpare.findIndex((q) => q.kind === d.kind); if (i >= 0) return petSpare.splice(i, 1)[0]; const b = makeBeast(beastParts(PETS[d.kind], COATS[{ small: 'patch', long: 'brown', curly: 'black', beagle: 'beagle' }[d.kind]], { collar: '#2c5f8a' }), M.solid); b.kind = d.kind; obj.add(b.obj); return b; };
  for (const kind of ['small', 'long', 'curly']) { const b = pet({ kind }); b.obj.visible = false; petSpare.push(b); }
  /** Whoever comes out next has a body before the door opens: a little of the work every ten frames. */
  const ahead = () => { const s = people.nextSeed % 40; for (const role of ['walker', people.people.some((p) => p.role === 'jogger') ? null : 'jogger', cars.cars.some((c) => c.kind === 'bus') ? 'kid' : null]) if (role && !(spare.get(role)?.length > 2) && person.ready(s, role)) return; for (const l of street.lots) if (l.who && person.ready(s, l.who)) return; };
  let frame = 0, clock = 0, ears = null, earH = 0; const eye = new THREE.Vector3();

  function drawPeople(dt) {
    const lines = []; mower.visible = false;
    for (const p of people.people) {
      let k = bodies.get(p); if (p.hidden) { if (k) k.obj.visible = false; continue; } if (!k) bodies.set(p, k = body(p)); const far = Math.hypot(p.x - eye.x, p.z - eye.z), o = k.obj; o.visible = far < 620; if (!o.visible) continue;
      o.rotation.order = 'YXZ'; o.position.set(p.x, p.y, p.z); o.rotation.set(0, p.h, p.bike ? p.lean || 0 : 0); k.skip = (k.skip || 0) + dt; const slow = far > 260 ? 4 : far > 150 ? 2 : 1;
      if (p.fall || (frame + p.id) % slow === 0) { const a = p.lookAt; k.update(k.skip, { speed: p.v, pose: p.pose, carry: p.carry, t: clock, look: a ? clamp(wrap(headTo(a.x - p.x, a.z - p.z) - p.h), -1.3, 1.3) : 0, hips: p.hips || 0, spin: p.spin || 0, steer: p.steer || 0, foot: p.foot || 0 }); k.skip = 0; } if (p.fall) drawFall(k, p, clock);
      if (p.bike) { bike.obj.position.set(p.x, p.y, p.z); bike.obj.rotation.set(0, p.h, 0); bike.set(p.spin, p.steer, p.lean); bike.obj.visible = far < 620; }
      if (p.dog) { const d = p.dog; let b = pets.get(p); if (!b) pets.set(p, b = pet(d)); b.obj.visible = far < 400; if (b.obj.visible) { b.draw({ x: d.x, y: d.y || 0, z: d.z, h: d.h, v: d.v, nose: d.sniff > 0 ? 1 : 0, wag: 0.7, tailUp: 0.8 }, dt); if (far < 200) { const s = PETS[d.kind].size; b.obj.updateWorldMatrix(true, true); const c = b.B.neck.localToWorld(new THREE.Vector3(0, 0.2, 0)); k.obj.updateWorldMatrix(true, true); const hd = k.hand(1); lines.push([[hd.x, hd.y, hd.z], [c.x, c.y, c.z]]); void s; } } }
    }
    for (const [p, k] of bodies) if (!people.people.includes(p)) { k.obj.visible = false; (spare.get(k.role) || spare.set(k.role, []).get(k.role)).push(k); bodies.delete(p); } for (const [p, b] of pets) if (!people.people.includes(p)) { b.obj.visible = false; petSpare.push(b); pets.delete(p); }
    const m = people.mowHand.mow?.mower; if (m && people.mowHand.mode !== 'wait') { mower.visible = true; mower.position.set(m.x, m.on ? Math.sin(clock * 90) * 0.012 : 0, m.z); mower.rotation.y = m.h; } V.leash.draw(lines);
  }

  // ── Sound that follows things about ──
  const engines = new Map(), beds = {}; let earAt = 0; const bed = (name, o) => { if (!sound) return; if (o.gain > 0.01) { (beds[name] ||= sound.loop(name, o)).set(o); } else if (beds[name]) { beds[name].stop(0.8); delete beds[name]; } };
  function hum(dt) {
    if (!sound || (earAt -= dt) > 0) return; earAt = 0.05; const e = ears || player, want = cars.cars.filter((c) => c.mode !== 'away' && c.mode !== 'parked' && !c.gone).map((c) => ({ c, d: Math.hypot(c.x - e.x, c.z - e.z) - (engines.has(c) ? 12 : 0) - (c.K.L > 22 ? 40 : 0) })).filter((q) => q.d < 230).sort((a, b) => a.d - b.d).slice(0, low ? 3 : 5);
    const keep = new Set(want.map((q) => q.c)); for (const [c, l] of engines) if (!keep.has(c)) { l.stop(0.4); engines.delete(c); }
    for (const c of keep) { let l = engines.get(c); const big = c.kind === 'bus' || c.kind === 'garbage' || c.kind === 'courier', o = { x: c.x, z: c.z, rate: clamp(0.12 + (c.v / 34) * 0.55 + clamp(c.acc, 0, 7) * 0.035, 0, 1), load: clamp(0.15 + c.acc / 9, 0.05, 1), speed: c.v, wet: life.wet }; if (!l) engines.set(c, l = sound.loop(big ? 'diesel' : 'car', o)); l.set(o); }
    const jk = cars.cars.find((c) => c.kind === 'garbage' && c.arm > 0.01 && c.arm < 0.99); bed('hydraulic', { x: jk?.x, z: jk?.z, gain: jk ? 1 : 0, load: 0.7, rate: 0.5 }); const m = people.mowHand.mow?.mower; bed('mower', { x: m?.x, z: m?.z, gain: m?.on ? 1 : 0, load: m?.load ?? 0.5, rate: 0.6 }); const k = people.kid; bed('bike', { x: k.x, z: k.z, gain: k.v > 1 ? 1 : 0, speed: k.v, rate: clamp(k.v / 12, 0, 1) });
    const n = life.W.night, w = life.wet, X = opt.wx, blow = X ? X.wind - 1 : 0, lie = X?.lying || 0; bed('wind', { gain: clamp(0.5 + w * 0.25 + blow * 0.4, 0.2, 1.1), rate: clamp(0.35 + 0.25 * Math.sin(clock * 0.11) + w * 0.25 + blow * 0.3, 0, 1), load: clamp(0.5 + blow * 0.35, 0.2, 1) }); bed('farRoad', { gain: (0.6 - n * 0.3) * (1 - 0.5 * lie), rate: 0.5 }); bed('crickets', { gain: n > 0.3 && w < 0.3 && !lie ? n : 0, rate: 0.5 }); bed('rain', { gain: w, rate: w, load: w });
  }
  const off = [on('fenceDone', () => life.fenceDone()), on('passDone', () => life.passDone()), on('crooked', (d) => life.crooked(d)), ...['rock', 'postDrop', 'meshSnap', 'binTip', 'horn'].map((n) => on(n, (d) => d.x !== undefined && life.noise(d.x, d.z, n === 'meshSnap' ? 60 : 34)))];

  const A = { obj, state: life, views: V, materials: M, dog: dog.d, dogObj: pup.obj, set(o) { life.set(o); return A; },
    /** Call every frame. camera helps it skip what is far away. */
    update(dt, camera = null) { dt = Math.min(dt, 0.1); life.update(dt); clock += dt; A.draw(dt, camera); hum(dt); },
    draw(dt, camera = null) {
      frame++; if (camera) camera.getWorldPosition(eye); else eye.set(player.x, 5.6, player.z); const W = life.W; V.cars.draw(cars.cars, cars.bins, { night: W.night, t: clock, wet: life.wet }); drawPeople(dt); pup.draw(dog.d, dt); const ct = animals.cat; puss.obj.visible = Math.hypot(ct.x - eye.x, ct.z - eye.z) < 260; if (puss.obj.visible) puss.draw(ct, dt); V.birds.draw([animals.birds, animals.high, animals.geese.list]); const sq = animals.squirrel; V.squirrel.obj.visible = Math.hypot(sq.x - eye.x, sq.z - eye.z) < 200; if (V.squirrel.obj.visible) V.squirrel.draw(sq); V.doors.draw(people.doors.values()); if (people.window) V.window.draw(people.window, dt); V.lawns.obj.visible = street.seasonName !== 'winter'; V.lawns.draw(); V.cows.draw(life.herd, dt, eye); cattle.update(clock, eye.x, eye.z); V.cattle.draw(cattle, dt, eye); V.rain.draw(dt, eye, life.wet, opt.wx?.snow || 0, opt.wx ? opt.wx.wet : null); if (person.ready && frame % 10 === 0) ahead();
    },
    /** Where the ears are. Also moves sound's listener. */
    listen(x, z, heading) { ears = { x, z }; earH = heading; sound?.listener(x, z, earH); },
    dispose() { off.forEach((f) => f()); for (const l of engines.values()) l.stop(); for (const l of Object.values(beds)) l.stop(); obj.removeFromParent(); } };
  V.cars.warm(Object.entries(KINDS).map(([k, K]) => [k, { bus: '#e8a317', garbage: '#e9ebe6', courier: '#f1f1ee' }[k] || PAINT[0], K])); void opt; A.T = T; return A;
}

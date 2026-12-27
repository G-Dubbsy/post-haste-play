// mayhem/crash.js — what happens when something drives into something. Works on every mayhem level, no physics file needed.
//   A car hit by the truck or the auger is shoved, slides to a stop and rocks. Its driver sits there a moment, honks, drives on.
//   Parked cars slide too, and may set their alarm off. Mailboxes, signs and bins fly. Cars stop for people; a slow one can
//   sit you down when people are allowed to fall. Run into a car and you land on your behind. Nobody is ever run over.
// The host works it all out. The friend's computer only starts a mailbox he hits himself, and makes the noises at once.
//
//   const crash = makeCrash({ S, world, town, life, sound, me, machines, seed, guest });
//   crash.box(b, c)      give a car's solid the speed it has, so a hit is measured right (play/main.js cars())
//   crash.step(H, mh, duo);  crash.draw();
//   crash.say(out)       host -> friend (duo/wire.js)
import * as THREE from 'three';
import { on, emit } from '../shared/bus.js';
import { stream } from '../gen/rand.js';
import { LIGHT, smallThings } from './small.js';
import { gapOf } from './knock.js';

const { sin, cos, abs, min, max, hypot, atan2, sqrt, exp, round, PI } = Math, clamp = (v, a, b) => v < a ? a : v > b ? b : v, r2 = (v) => round(v * 100) / 100, r3 = (v) => round(v * 1000) / 1000;
const CAR = { car: 1, traffic: 1 }, METAL = { car: 1, traffic: 1, truck: 1, auger: 1, loader: 1, ex: 1, powerbox: 1 }, POST = { sign: 1, flag: 1, hoop: 1, ac: 1, bbq: 1, bike: 1, lounger: 1, wheelbarrow: 1, yardpost: 1, yardleaf: 1, yardcart: 1, oldpost: 1, oldgate: 1 }, PLASTIC = { bin: 1, bins: 1, rainbarrel: 1, composter: 1, chairs: 1, kidpool: 1 }, STONE = { hydrant: 1, birdbath: 1, edge: 1, planter: 1 }, SOFT = { yardfence: 1, yardgate: 1 };
const BIN = 100000;                                                            // the bins at the curb are numbered from here on the line, after everything in the street
const GRIP = 30, MOST = 27;                                                  // ft/s² a sliding car loses, and the fastest a hit can send it

export function makeCrash({ S, world, town, life, sound, me, machines, seed, guest = false, trailer = null, roomFor = () => true }) {
  const R = stream(seed, 'crash'), cars = life.state.cars, props = new Map(), lights = [], rolling = new Set(), later = [], people = new Map(); let t = 0;
  S.solids.forEach((o, n) => { if (!o.of) return; o.n = n; if (LIGHT[o.tag]) { o.light = 1; lights.push(o); } else if (o.tag === 'car') { o.give = 0.38; o.vx = o.vz = 0; } });
  const all = [...S.solids], street = all.length; for (const o of smallThings(S)) { o.n = all.length; all.push(o); if (roomFor(o.x, o.z)) { o.light = 1; lights.push(o); world.add(o); } }      // counted before any is left out: both computers number them the same
  /** Career: the next Project in the same page. The small things near its fence line get out of your way, the ones near the last one are solid again. */
  function makeRoom(room) {
    for (let n = street; n < all.length; n++) { const o = all[n]; if (props.has(n)) continue; const i = lights.indexOf(o), ok = room(o.x, o.z); if (ok && i < 0) { o.light = 1; lights.push(o); world.add(o); } else if (!ok && i >= 0) { lights.splice(i, 1); world.remove(o); } }
  }
  let mates = () => []; const kind = (o) => o.what || o.tag, wild = () => (api.level <= 0 ? 0.5 : api.level < 0.8 ? 0.85 : 1.2), driver = (m) => (me.on === m ? 'you' : m.taken ? mates().find((q) => q.machine === m)?.local || 'pal' : null);
  const binBox = cars.bins.map((b, i) => world.add({ x: b.x, z: b.z, r: 1.2, top: 3.5, tag: 'yardthing', what: 'bin', light: 1, n: BIN + i, b }));
  const at = (fn, wait) => later.push([t + wait, fn]), height = (x, z) => world.y?.(x, z) || 0;

  // ── Noise ──
  function noise(d) {
    const v = d.v ?? d.q * 40, Q = clamp(v / 42, 0.05, 1), p = (name, o) => sound.play(name, { x: d.x, z: d.z, q: Q, ...o }), g = 0.35 + Q * 0.9, T = d.tag;
    if (METAL[T]) { if (v < 8) p('panel', { gain: 0.5 + Q }); else { p('crunch', { gain: g, rate: 1.2 - Q * 0.4 }); p('panel', { gain: 0.5 + Q * 0.5, rate: 0.8 }); if (v > 20) p('glass', { gain: 0.35 + Q * 0.6 }); } }
    else if (POST[T]) p('railJoin', { gain: g, rate: 0.9 }); else if (PLASTIC[T]) p('plastic', { gain: g }); else if (T === 'ball') p('ball', { gain: g }); else if (SOFT[T]) { p('meshStep', { gain: g * 1.3 }); p('railStep', { gain: g }); }
    else if (STONE[T]) p('rock', { gain: g, rate: 0.8 }); else { p('woodHit', { gain: g, rate: T === 'tree' ? 0.75 : T === 'mailbox' ? 1.35 : 1.05 - Q * 0.2 }); if (T === 'tree') p('flutter', { gain: g * 0.7, rate: 0.6 }); else if (T === 'house' && v > 20) p('glass', { gain: 0.3 }); }
    if (v > 8) life.state.noise(d.x, d.z, 40);
  }

  // ── Things knocked loose from the street ── n is the place in S.solids, the same on both computers.
  function loosen(n) {
    let p = props.get(n); if (p) return p; const o = all[n], light = LIGHT[kind(o)], lift = o.of.y || 0; p = { n, o, light, x: o.x, z: o.z, h: 0, y: 0, a: 0, ax: 0, vx: 0, vy: 0, vz: 0, va: 0, w: 0, rot: o.rot || 0, L: (o.hz || 1) * 2, W: (o.hx || 1) * 2, rock: [0, 0, 0, 0], mine: 0, i: light || o.lot ? -1 : S.cars.indexOf(o.of) };
    p.mid = light ? light[0] : 0; p.y = height(o.x, o.z) + p.mid + (light ? lift : 0); props.set(n, p); p.obj = town.pluck(o); p.obj.matrixAutoUpdate = false; for (const m of p.obj.children) m.position.y -= p.mid + (light ? lift : 0); if (light) { world.remove(o); o.off = true; lights.splice(lights.indexOf(o), 1); } return p;
  }
  function fling(p, vx, vz) {
    const s = hypot(vx, vz) || 1, easy = s < 7, k = min(0.9, 42 / s) * (easy ? 1 : wild()), up = p.a; unrest(p); p.vx = vx * k; p.vz = vz * k; p.vy = easy ? 1.5 : (5 + min(13, s * 0.3)) * min(1.1, wild()); p.va = easy ? (abs(up) < 0.3 ? 2.4 : 0) : min(10, 3.5 + s * 0.2); if (abs(up) < 0.3) p.ax = atan2(-vx, vz); p.w = easy ? 0.5 : 1.2; p.fly = true; p.bounces = 0;      // a shove only tips it
  }
  /** Where it came to rest it is in your way again, and can be kicked again. */
  function rest(p) { if (p.box || !p.light) return; const o = p.o; p.box = world.add({ x: p.x, z: p.z, r: clamp(p.light[2] ? (o.r ?? min(o.hx, o.hz)) : p.light[1], 0.4, 1.6), top: max(0.8, p.light[1] * 2), tag: 'yardthing', what: kind(o), light: 1, n: p.n, p }); lights.push(p.box); }
  function unrest(p) { if (!p.box) return; world.remove(p.box); const i = lights.indexOf(p.box); if (i >= 0) lights.splice(i, 1); p.box = null; }
  function flight(p, dt) {
    const rad = p.light[1], lie = abs(cos(p.a)) * p.mid + abs(sin(p.a)) * rad, g = height(p.x, p.z) + lie; p.vy -= 32.2 * dt; p.x += p.vx * dt; p.z += p.vz * dt; p.y += p.vy * dt; p.a += p.va * dt; p.h += p.w * dt; api.turn?.(p, max(rad, 0.6));
    if (p.y <= g) {
      p.y = g; if (p.vy < -5) { if (p.bounces++ < 3 && !guest) emit(p.o.tag === 'sign' || POST[kind(p.o)] ? 'clang' : 'thud', { what: kind(p.o), x: p.x, y: 1, z: p.z, q: clamp(-p.vy / 50, 0.12, 0.6) }); p.vy *= -0.32; p.va *= 0.6; p.vx *= 0.7; p.vz *= 0.7; } else p.vy = 0;
      if (!p.spilt && !guest && abs(p.a) > 0.9 && kind(p.o) === 'bins') { p.spilt = true; emit('spill', { x: p.x, y: 0.6, z: p.z, n: p.n, h: atan2(p.vx, p.vz) }); }
      const k = exp(-dt * 3.5), flat = p.light[2] ? round(p.a / PI) * PI : (round(p.a / PI - 0.5) + 0.5) * PI; p.vx *= k; p.vz *= k; p.w *= k; p.va = p.va * exp(-dt * 5) + (flat - p.a) * 60 * dt; if (hypot(p.vx, p.vz) < 0.25 && abs(flat - p.a) < 0.02 && abs(p.va) < 0.1) { p.fly = false; p.a = flat; p.y = height(p.x, p.z) + rad; p.vx = p.vz = p.vy = p.va = p.w = 0; rest(p); }
    }
  }
  /** Anything light in front of this machine. */
  function sweep(m, far, by = driver(m)) {
    const s = m.whereNow?.() || m.state, v = s.speed, sn = sin(s.heading), cs = cos(s.heading), hx = m.solid.hx, hz = m.solid.hz + (m.kind === 'trailer' ? 0.2 : m.kind === 'auger' ? 2 : m.kind === 'loader' ? 4.6 : m.kind === 'ex' ? 0.9 : 0); if (abs(v) < 0.8) return;
    const hit = (x, z, r) => { const dx = x - s.x, dz = z - s.z; return abs(dx) < 16 && abs(dz) < 16 && abs(dx * cs - dz * sn) < hx + r && abs(dx * sn + dz * cs) < hz + r; }, vx = -sn * v, vz = -cs * v, side = (x, z) => { const l = (x - s.x) * cs - (z - s.z) * sn; return [vx + cs * l * 2, vz - sn * l * 2]; };
    const reach = hypot(hx, hz) + 4, hits = lights.filter((o) => abs(o.x - s.x) < reach && abs(o.z - s.z) < reach && hit(o.x, o.z, min(1.6, o.r ?? min(o.hx, o.hz)))); for (const o of hits) { const p = loosen(o.n), [a, b] = side(o.x, o.z); fling(p, a, b); s.speed *= 0.985; p.mine = 1.4; api.paid?.(by, o.n, kind(o)); if (!far) emit('bump', { who: m.kind, x: o.x, y: 2, z: o.z, q: min(0.4, abs(v) / 60), v: abs(v), tag: kind(o), n: o.n, vx: a, vz: b }); }
    if (guest) return; cars.bins.forEach((b, i) => { if (b.fly || (b.y > 0.3 && !b.hit) || !hit(b.x, b.z, 1)) return; const [p, q] = side(b.x, b.z); toss(b, p, q); api.paid?.(by, BIN + i, 'bin'); emit('bump', { who: m.kind, x: b.x, y: 2, z: b.z, q: min(0.4, abs(v) / 60), v: abs(v), tag: 'bin' }); });
  }
  function toss(b, vx, vz) {
    const l = hypot(vx, vz) || 1, easy = l < 7, k = easy ? 1 : 0.85 * wild(); b.hit = true; b.fly = { vx: vx * k, vz: vz * k, vy: easy ? 1.2 : (4 + min(11, l * 0.28)) * min(1.1, wild()) }; if (b.tip < 0.3) b.rot = atan2(vx, vz);
  }
  /** The bins at the curb are in your way wherever they are now. Not the one the garbage truck has hold of. */
  function boxes() { for (const o of binBox) { const b = o.b; o.off = !!b.fly || (b.y > 0.3 && b.tip < 0.7); if (o.x === b.x && o.z === b.z) continue; world.remove(o); o.x = b.x; o.z = b.z; o.top = b.tip > 0.5 ? 1.8 : 3.5; world.add(o); } }
  /** On foot: a shove tips it, a run at it sends it. The one who does it says so, the host does the rest. */
  let pace = 0; function foot(dt, press) {
    const s = me.state; pace = max(s.speed || 0, pace - 45 * dt); if (me.on || s.busy || (s.mode && s.mode !== 'walk') || s.path || !press) return; const fx = -sin(s.heading), fz = -cos(s.heading);
    for (const L of [lights, binBox]) for (const o of L) {
      if (o.off || abs(o.x - s.x) > 6 || abs(o.z - s.z) > 6) continue; const g = gapOf(o, s.x, s.z, o.x, o.z, o.rot || 0); if (g.gap > 1.05 || -(g.nx * fx + g.nz * fz) < 0.45) { o.push = 0; continue; }
      const run = pace > 11, what = kind(o), ball = what === 'ball'; o.push = (o.push || 0) + dt; if (!run && !ball && o.push < 0.22) continue; if (what === 'kidpool' && !run) continue; o.push = -0.5; const v = ball ? max(9, pace * 1.7) : run ? 11 : 4.2, vx = fx * v, vz = fz * v;
      if (o.n < BIN) { const p = loosen(o.n); fling(p, vx, vz); p.mine = 1.4; } else if (!guest) toss(o.b, vx, vz); api.paid?.('you', o.n, what); emit('bump', { who: 'foot', x: o.x, y: 1.5, z: o.z, q: run ? 0.16 : 0.05, v: run ? 14 : 5, tag: what, n: o.n, vx, vz }); return;
    }
  }
  function bins(dt) {
    for (const b of cars.bins) { const f = b.fly; if (!f) continue; f.vy -= 32.2 * dt; b.y += f.vy * dt; b.x += f.vx * dt; b.z += f.vz * dt; b.tip = min(0.714, b.tip + dt * 1.7); f.x = b.x; f.z = b.z; if (api.turn?.(f, 1.2)) { b.x = f.x; b.z = f.z; } const g = 0.9 * b.tip / 0.714 + height(b.x, b.z) - height(b.x0, b.z0); if (b.y < g) { b.y = g; if (!b.spilt && b.tip > 0.5) { b.spilt = true; if (!b.done) emit('spill', { x: b.x, y: 0.8, z: b.z, n: b.x0, h: atan2(f.vx, f.vz) }); } if (f.vy < -6) emit('thud', { what: 'bin', x: b.x, y: 1, z: b.z, q: 0.3 }); f.vy *= f.vy < -5 ? -0.3 : 0; const k = exp(-dt * 3); f.vx *= k; f.vz *= k; if (hypot(f.vx, f.vz) < 0.3 && b.tip >= 0.714) b.fly = null; } }
  }

  // ── Cars ── a body is one of the moving ones (c) or a parked one out of the street (a prop).
  const whole = (b) => ({ x: b.x, z: b.z, h: b.o ? b.rot + b.h : b.h });
  function nearest(d) {
    let best = null, bd = 10; for (const c of cars.cars) { if (c.mode === 'away' || c.gone) continue; const g = gap(c.x, c.z, c.h, c.W, c.L, d.x, d.z); if (g < bd) { bd = g; best = c; } }
    if (d.tag === 'car') { best = null; bd = 8; for (const o of S.solids) { if (o.tag !== 'car' || abs(o.x - d.x) > 20 || abs(o.z - d.z) > 20) continue; const g = gap(o.x, o.z, o.rot || 0, o.hx * 2, o.hz * 2, d.x, d.z); if (g < bd) { bd = g; best = o; } } return best && loosen(best.n); } return best;
  }
  const gap = (x, z, h, W, L, px, pz) => { const c = cos(h), s = sin(h), dx = px - x, dz = pz - z; return hypot(max(0, abs(dx * c - dz * s) - W / 2), max(0, abs(dx * s + dz * c) - L / 2)); };
  function rock(b, fx, fz, v) {                                                // the body stays behind when the wheels are knocked away
    const { h } = whole(b), c = cos(h), s = sin(h), k = min(1.5, v * 0.03), r = (fx * c - fz * s) * k, p = -(fx * s + fz * c) * k * 0.55; if (!b.o && !guest && b.mode !== 'parked') { b.rollV += r; b.pitchV += p; return; } b.rock ||= [0, 0, 0, 0]; b.rock[1] += p; b.rock[3] += r;
  }
  function shove(b, d) {
    const fx = -d.nx, fz = -d.nz, J = min(MOST, d.v * 0.77), H = whole(b), rx = d.x - H.x, rz = d.z - H.z, go = (b.o ? 0 : b.v) * (b.back ? -1 : 1), m = b.kv ||= { x: 0, z: 0, w: 0 };
    m.x += fx * J - sin(H.h) * go * 0.9; m.z += fz * J - cos(H.h) * go * 0.9; const l = hypot(m.x, m.z); if (l > MOST) { m.x *= MOST / l; m.z *= MOST / l; } m.w = clamp(m.w + (rz * fx - rx * fz) * J / 60, -2.6, 2.6); rolling.add(b);
    if (!b.o && b.mode !== 'parked') { b.v = 0; b.hurt = cars.t + 2.6 + R.range(0, 1.2); if (!(b.cross > t)) { b.cross = t + 5; for (const w of [0.9, 1.25]) at(() => !b.gone && emit('horn', { who: 'car', x: b.x, y: 3, z: b.z }), w); } }
    else if (d.v > 13 && !(b.alarm > t) && R.chance(0.65)) { b.alarm = t + 12; at(() => { const q = whole(b); emit('carAlarm', { x: q.x, y: 3, z: q.z }); }, 0.35); }
  }
  function slide(b, dt) {
    const m = b.kv, v = hypot(m.x, m.z), k = v > 0 ? max(0, v - GRIP * dt) / v : 0; m.x *= k; m.z *= k; m.w *= exp(-dt * 3.2); const H = whole(b); let x = H.x + m.x * dt, z = H.z + m.z * dt; const h = H.h + m.w * dt, own = (s) => s === b.o || s.car === b || s.light;
    for (const o of [-0.27, 0.27]) {                                           // and it can't be pushed through a house
      const ox = sin(h) * b.L * o, oz = cos(h) * b.L * o, r = world.slide(x + ox, z + oz, b.W / 2, own); if (!r.hit) continue; const { nx, nz, hit } = r; x += r.x - x - ox; z += r.z - z - oz; const into = -(m.x * nx + m.z * nz);
      if (into > 0) { m.x += nx * into * 1.1; m.z += nz * into * 1.1; m.w *= 0.6; if (into > 5 && hit.tag !== 'truck' && hit.tag !== 'auger' && hit.tag !== 'loader' && hit.tag !== 'ex') emit('bump', { who: 'car', x: r.x - nx * b.W / 2, y: 2, z: r.z - nz * b.W / 2, q: min(1, into / 40), v: into, tag: hit.tag, nx, nz }); }
    }
    place(b, x, z, h); if (hypot(m.x, m.z) < 0.15 && abs(m.w) < 0.03) { b.kv = null; rolling.delete(b); if (b.o) b.o.vx = b.o.vz = 0; }
  }
  function place(b, x, z, h) {
    if (!b.o) { const q = b.off ||= { x: 0, z: 0, h: 0 }; q.x += x - b.x; q.z += z - b.z; q.h += h - b.h; b.x = x; b.z = z; b.h = h; return; }
    const o = b.o; b.x = x; b.z = z; b.h = h - b.rot; if (o.x === x && o.z === z && o.rot === h) return; world.remove(o); o.x = x; o.z = z; o.rot = h; if (b.kv) { o.vx = b.kv.x; o.vz = b.kv.z; } world.add(o); if (b.i >= 0 && !guest) cars.moved(b.i, x, z, h);
  }
  const springs = (b, dt) => { const q = b.rock; if (!q) return; q[1] -= (q[0] * 90 + q[1] * 5.5) * dt; q[0] += q[1] * dt; q[3] -= (q[2] * 78 + q[3] * 5) * dt; q[2] += q[3] * dt; if (!b.o) { b.pitch = q[0]; b.roll = q[2]; if (abs(q[0]) + abs(q[2]) + abs(q[1]) + abs(q[3]) < 0.004) { b.pitch = b.roll = 0; b.rock = null; } } };

  on('bump', (d) => {
    noise(d); if (d.n !== undefined && (LIGHT[d.tag] || d.tag === 'bin')) { if (!d.far) return; if (d.n >= BIN) { const b = cars.bins[d.n - BIN]; if (guest || !b || b.fly || (b.y > 0.3 && !b.hit)) return; toss(b, d.vx, d.vz); } else { const p = props.get(d.n); if (p?.fly || p?.mine > 0) return; fling(loosen(d.n), d.vx, d.vz); if (guest) p || (props.get(d.n).mine = 0.6); } if (!guest) api.paid?.('pal', d.n, d.tag); return; }
    if (!CAR[d.tag] || d.nx === undefined) return; const b = nearest(d); if (!b) return; rock(b, -d.nx, -d.nz, d.v); if (!guest) shove(b, d);
  });

  // ── People and cars ──
  function folk(dt, mh, duo) {
    const list = mh.people.length ? mh.people : [{ id: 'you', st: me.state }, ...mates().filter((q) => q.state.mode === 'walk').map((q) => ({ id: q.local, st: q.state }))];
    for (const p of list) {
      const s = p.st; let q = people.get(p.id); if (!q) people.set(p.id, q = { x: s.x, z: s.z, vx: 0, vz: 0 }); const vx = (s.x - q.x) / dt, vz = (s.z - q.z) / dt, px = q.vx, pz = q.vz, quick = hypot(px, pz); q.x = s.x; q.z = s.z; q.vx = vx; q.vz = vz; if ((s.mode && s.mode !== 'walk') || s.busy || hypot(vx, vz) > 60 || quick > 60) { q.vx = q.vz = 0; continue; }
      const F = mh.folk, down = F && F.DOWN.has(p.mode), able = F && !p.working && F.canFall(p);
      for (const c of cars.cars) {                                             // it stops for him, whatever he does
        if (c.mode === 'away' || c.gone || c.v < 0.4) continue; const dx = s.x - c.x, dz = s.z - c.z; if (abs(dx) > 70 || abs(dz) > 70) continue; const k = c.back ? -1 : 1, sn = sin(c.h), cs = cos(c.h), lx = dx * cs - dz * sn, f = -(dx * sn + dz * cs) * k, g = f - c.L / 2, half = c.W / 2 + 0.8; if (abs(lx) > half + (down ? 1 : 0) || f < -c.L / 2 || g > c.v * c.v / 90 + 4) continue;
        const most = sqrt(2 * 45 * max(0, g - (able ? 0.4 : down ? 3 : 1.6))); if (c.v > most) { if (c.v - most > 2 && !(c.squeal > t)) { c.squeal = t + 2; emit('screech', { who: 'car', x: c.x, y: 1, z: c.z, q: clamp(c.v / 35, 0.2, 1) }); } c.v = most; }
        if (able && g < 1 && c.v > 1.5) { const a = 4.5 * (lx < 0 ? -1 : 1), v = 4 + c.v * 0.4, kx = -sn * k * v + cs * a, kz = -cs * k * v - sn * a, l = hypot(kx, kz) || 1; emit('panel', { x: s.x, y: 2, z: s.z, q: 0.5 }); if (mh.knock(p, { v: [kx, 5, kz], spin: [kz / l * 2.4, 0, -kx / l * 2.4], by: 'car', how: 'machine', speed: c.v + 6 })) { c.v = 0; c.hurt = cars.t + 2.2; at(() => !c.gone && emit('horn', { who: 'car', x: c.x, y: 3, z: c.z }), 0.7); } }
      }
      if (quick < 9.5 || down) continue; const r = world.slide(s.x + px / quick * 0.2, s.z + pz / quick * 0.2, 0.85); if (!r.hit || !(METAL[r.hit.tag])) continue; const { nx, nz } = r, into = -(px * nx + pz * nz), left = -(vx * nx + vz * nz); if (into < 9 || left > into * 0.6 || q.ouch > t) continue; q.ouch = t + 0.8;   // ran smack into it
      emit('panel', { x: s.x, y: 3, z: s.z, q: clamp(into / 16, 0.4, 1) }); if (able) mh.knock(p, { v: [nx * into * 0.55, 5.5, nz * into * 0.55], spin: [nz * 2.6, 0, -nx * 2.6], by: 'car', how: 'machine', speed: into });
    }
  }

  const towed = trailer && { kind: 'trailer', solid: trailer.solid, whereNow: () => ({ x: trailer.solid.x, z: trailer.solid.z, heading: trailer.state.heading, speed: trailer.state.speed || 0 }) };
  function step(dt, mh, duo, press = false) {
    if (duo) mates = () => duo.mates;
    t += dt; for (let i = later.length - 1; i >= 0; i--) if (later[i][0] <= t) later.splice(i, 1)[0][1]();
    for (const m of machines) if (guest ? me.on === m : true) sweep(m, !!m.taken); if (trailer && (guest ? me.on?.kind === 'truck' : true)) { const q = machines.find((m) => m.kind === 'truck'); sweep(towed, !!q.taken, driver(q)); } boxes(); foot(dt, press);
    if (!guest) { bins(dt); for (const b of [...rolling]) { if (b.gone || b.mode === 'away') { rolling.delete(b); b.kv = null; } else slide(b, dt); } folk(dt, mh, duo); }
    else hear(dt, duo?.mirror);
    for (const p of props.values()) { if (p.fly && (!guest || p.mine > 0)) flight(p, dt); springs(p, dt); } for (const c of cars.cars) if (c.rock) springs(c, dt);
  }
  /** What the host says about the loose things. One he hit himself flies at once here and settles where the host has it. */
  function hear(dt, M) {
    for (const n in M?.hit || {}) { const p = loosen(Number(n)), a = M.prop(n); if (p.mine > 0) p.mine -= dt; if (!a || p.mine > 0) continue; const k = p.mine === 0 ? 1 : 1 - exp(-dt * 8), x = p.x + (a[0] - p.x) * k, z = p.z + (a[2] - p.z) * k; p.fly = false; p.y += (a[1] - p.y) * k; if (p.light) { if (hypot(x - p.x, z - p.z) > 0.004 || abs(p.y - a[1]) > 0.01) { p.quiet = 0; unrest(p); } else if ((p.quiet = (p.quiet || 0) + dt) > 0.3) rest(p); p.x = x; p.z = z; p.h = a[3]; p.a += (a[4] - p.a) * k; p.ax = a[5]; } else place(p, x, z, p.rot + a[3]); }
  }
  const Qa = new THREE.Quaternion(), Qb = new THREE.Quaternion(), Qc = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), V = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), ONE = new THREE.Vector3(1, 1, 1);
  function draw() {
    for (const p of props.values()) {
      if (p.light) Qa.setFromAxisAngle(V.set(cos(p.ax), 0, sin(p.ax)), p.a).multiply(Qb.setFromAxisAngle(UP, p.h)); else { p.y = height(p.x, p.z); Qa.setFromAxisAngle(UP, p.h + p.rot).multiply(Qb.setFromEuler(E.set(p.rock[0], 0, p.rock[2]))).multiply(Qc.setFromAxisAngle(UP, -p.rot)); }
      p.obj.matrix.compose(V.set(p.x, p.y, p.z), Qa, ONE); p.obj.matrixWorldNeedsUpdate = true;
    }
  }
  const api = {
    makeRoom,
    props, step, draw, at, rolling, whole, /** how wild (play/main.js), who pays (who, n, kind), and what a flying thing has to go round (mayhem/street.js) */ level: 1, paid: null, turn: null,
    box(b, c) { b.car = c; b.give = 0.38; const v = c.v * (c.back ? -1 : 1), m = c.kv; b.vx = m ? m.x : -sin(c.h) * v; b.vz = m ? m.z : -cos(c.h) * v; },
    say(out) { const h = out.meta.hit = {}; for (const p of props.values()) { h[p.n] = 1; out.track(`k${p.n}`, [r2(p.x), r2(p.y), r2(p.z), r3(p.h), r3(p.a), r3(p.ax)]); } },
  }; return api;
}

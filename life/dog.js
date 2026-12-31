// life/dog.js — the dog. Follows you, checks everything with its nose, sits when you stand
// still, barks at the bus, runs a finished fence end to end, and has opinions about your posts.
// Plain data; life/view/dog.js draws it.
import { mover, go, walk, face } from './mover.js';
import { clamp, stream, wrap, headTo, WALK1 } from './town.js';
import { whom } from './whom.js';

const WALKS = 3.6, TROT = 8, RUN = 17, SPRINT = 27;
export const NAMES = ['Digger', 'Tank', 'Maple', 'Rivet', 'Moose', 'Dozer', 'Timber', 'Pickles'];

/** With more than one of you the dog goes round: how long it stays with somebody, and how far off the next one may be. visit: nearer than this much of the way counts as nearer, or its own one has gone off (feet). */
const ROUND = { stay: [45, 100], reach: 160, near: 0.45, gone: 60 };

export function makeDog(T, seed, { emit = () => {} } = {}) {
  const R = stream(seed, 'dog'), C = T.customer, at = T.nav.nearest(C.foot[0] + 8, C.foot[1]) || C.foot;
  const d = Object.assign(mover(at[0], at[1], 0), { who: 'dog', r: 1.1, name: R.pick(NAMES), mode: 'idle', mt: 0, until: 1, sit: 0, lie: 0, nose: 0, leg: 0, bark: 0, shake: 0, kick: 0, up: 0, wag: 0.5, look: 0, lookUp: 0, pant: 0, gait: 0, tail: 0.5, target: null, y: 0 });
  const cool = { bus: 0, mark: 25, squirrel: 8, shake: 0 }, seen = new Set(); let t = 0, planAt = 0, barkAt = 0, still = 0, fenceRuns = 0, lastFence = null, barks = 0;
  const set = (mode, o = {}) => { d.mode = mode; d.mt = 0; Object.assign(d, { target: null, done: false }, o); };
  const say = (name = 'bark', g = 1) => { d.bark = 1; emit(name, { x: d.x, z: d.z, y: 1.5, gain: g }); };
  const near = (o, r) => o && Math.hypot(o.x - d.x, o.z - d.z) < r;
  /** Head for a spot, looking for the way again when it moves. no: where there was no way to just now. A yard with its mesh up all round shuts it out, and then it looked through the whole street sixty times a second. */
  const no = { x: 0, z: 0, till: -1 };
  function chase(x, z, speed, dt, stop = 1) { if (!d.path && t < no.till && Math.hypot(no.x - x, no.z - z) < 2.5) return true; if (!d.path || (t > planAt && d.goal && Math.hypot(d.goal[0] - x, d.goal[1] - z) > 2.5)) { planAt = t + 0.35; if (Math.hypot(x - d.x, z - d.z) > stop && !go(T, d, x, z)) { no.x = x; no.z = z; no.till = t + 1; return true; } } return walk(T, d, dt, speed, { turn: speed > 12 ? 6.5 : 5, acc: 26, stop }) && Math.hypot(x - d.x, z - d.z) < stop + 2; }

  // Whose heel it is at. The one it is with, until that one drives off or somebody else is a lot nearer; and now and then it looks the next one up.
  const V = stream(seed, 'dog/round'); let mate = null, turnAt = V.range(...ROUND.stay);
  function person(W) {
    const L = W.all; if (L.length < 2) return (mate = L[0] || W.player); const feet = L.filter((q) => !/^(truck|ride)$/.test(q.mode)), list = feet.length ? feet : L; if (!list.includes(mate)) mate = null; const far = (q) => Math.hypot(q.x - d.x, q.z - d.z);
    if (!mate || far(mate) > ROUND.gone) { const n = whom({ x: d.x, z: d.z }, list); if (!mate || n.d < far(mate) * ROUND.near) { mate = n.s; turnAt = t + V.range(...ROUND.stay); } }
    if (t > turnAt) { turnAt = t + V.range(...ROUND.stay); const o = list.filter((q) => q !== mate && far(q) < ROUND.reach); if (o.length && /^(idle|follow|sit|lie)$/.test(d.mode)) { mate = V.pick(o); if (d.mode !== 'follow' && far(mate) > 11) { d.path = null; set('follow'); } } } return mate;
  }
  function smells(W, range = 26) {                    // things worth a sniff
    const P = mate || W.player, out = []; for (const s of T.solids) if (s.tag === 'tree' || s.tag === 'pole') if (Math.hypot(s.x - P.x, s.z - P.z) < range) out.push({ x: s.x, z: s.z, r: s.r + 1.6 });
    for (const p of W.posts || []) if (Math.hypot(p.x - P.x, p.z - P.z) < range) out.push({ x: p.x, z: p.z, r: 1.7, post: p });
    if (W.truck && Math.hypot(W.truck.x - P.x, W.truck.z - P.z) < range && T.onRoad(W.truck.x, W.truck.z) > 16) out.push({ x: W.truck.x, z: W.truck.z, r: 5 });
    for (let k = 0; k < 4; k++) { const a = R.range(0, 6.28), q = R.range(6, 17); const x = P.x + Math.cos(a) * q, z = P.z + Math.sin(a) * q; if (T.nav.open(x, z) && T.onRoad(x, z) > 20) out.push({ x, z, r: 0.4 }); }
    return out;
  }
  const beside = (s) => { const a = Math.atan2(d.z - s.z, d.x - s.x); for (const k of [0, 0.7, -0.7, 1.5, -1.5, 3.1]) { const x = s.x + Math.cos(a + k) * s.r, z = s.z + Math.sin(a + k) * s.r; if (T.nav.open(x, z)) return [x, z]; } return null; };

  /** Cars are solid, and nobody runs out in front of one. */
  function traffic(x0, z0, dt, W) {
    if (T.onRoad(x0, z0) > 15.5 && T.onRoad(d.x, d.z) <= 15.5 && W.cars.some((c) => { if (c.mode === 'away' || c.v < 3) return false; const fx = -Math.sin(c.h), fz = -Math.cos(c.h), f = (d.x - c.x) * fx + (d.z - c.z) * fz; return f > -c.L && f < 24 + c.v * 2.2 && Math.abs((d.x - c.x) * fz - (d.z - c.z) * fx) < 22; })) { d.x = x0; d.z = z0; d.v = 0; return; }
    for (const c of W.cars) {
      if (c.mode === 'away' || c.gone || Math.abs(c.x - d.x) > 24 || Math.abs(c.z - d.z) > 24) continue; const co = Math.cos(c.h), si = Math.sin(c.h), dx = d.x - c.x, dz = d.z - c.z, hx = c.W / 2 + 1.5, hz = c.L / 2 + 1.5; let lx = dx * co - dz * si, lz = dx * si + dz * co; if (Math.abs(lx) >= hx || Math.abs(lz) >= hz) continue;
      const g = d.goal || [d.x, d.z], gz = (g[0] - c.x) * si + (g[1] - c.z) * co, gx = (g[0] - c.x) * co - (g[1] - c.z) * si, step = Math.max(d.v, d.path ? 5 : 0) * dt, out = Math.max(14, d.v + 8) * dt; if (hx - Math.abs(lx) < hz - Math.abs(lz)) { lx += clamp((lx < 0 ? -1 : 1) * hx - lx, -out, out); if (d.path && Math.sign(gx) !== Math.sign(lx)) lz += (Math.abs(gz - hz) < Math.abs(gz + hz) ? 1 : -1) * step; } else { lz += clamp((lz < 0 ? -1 : 1) * hz - lz, -out, out); if (d.path && Math.sign(gz) !== Math.sign(lz)) lx += (gx < 0 ? -1 : 1) * step; }
      const nx = c.x + lx * co + lz * si, nz = c.z - lx * si + lz * co; d.x = nx; d.z = nz; const mv = Math.hypot(d.x - x0, d.z - z0), k = Math.min(1, Math.max(14, Math.min(d.v + 8, 30)) * dt / (mv || 1)); d.x = x0 + (d.x - x0) * k; d.z = z0 + (d.z - z0) * k;
    }
  }

  function update(dt, W) { if (d.mode === 'glove') { d.gait += d.v * dt; d.y = T.ground(d.x, d.z); return; } const x0 = d.x, z0 = d.z; if (!(d.shoo > 0 && aside(dt, W))) act(dt, W); traffic(x0, z0, dt, W); }
  /** Somebody has waited for it long enough: off the road at a trot, and it sits there till he is by. d.shoo: seconds that still counts (life/cars.js). True while it is at it. */
  function aside(dt, W) {
    d.shoo -= dt; if (!d.off) { d.off = way(W); if (!d.off) { d.shoo = 0; return false; } d.path = null; d.spot = null; set('idle', { until: 1 }); }
    t += dt; if (Math.hypot(d.off[0] - d.x, d.off[1] - d.z) > 1.2) { d.shoo = Math.max(d.shoo, 3); d.offT = (d.offT || 0) + dt; const [x, z] = d.off, l = Math.hypot(x - d.x, z - d.z), s = Math.min(l, TROT * dt), h = headTo(x - d.x, z - d.z); d.h += clamp(wrap(h - d.h), -9 * dt, 9 * dt); d.x += (x - d.x) / l * s; d.z += (z - d.z) / l * s; d.v = TROT; d.sit = d.lie = d.nose = d.leg = d.up = 0; } else walk(T, d, dt, 0);
    d.gait += d.v * dt; d.y = T.ground(d.x, d.z); if (d.shoo <= 0 || d.offT > 8) { d.shoo = 0; d.off = null; d.offT = 0; } return true;
  }
  /** Where to: off the road, a few steps from whoever asks, and round his truck, his machines and the parked cars, not through them. */
  function way(W) {
    const L = [...W.cars.filter((c) => c.mode !== 'away' && !c.gone), ...(W.trucks || []), ...(W.blocks || [])].filter((o) => Math.abs(o.x - d.x) < 60 && Math.abs(o.z - d.z) < 60).map((o) => ({ x: o.x, z: o.z, hx: (o.r ?? o.hx ?? o.W / 2) + 0.9, hz: (o.r ?? o.hz ?? o.L / 2) + 0.9, c: Math.cos(o.rot ?? o.h ?? 0), s: Math.sin(o.rot ?? o.h ?? 0) }));
    /** How deep in one of them. Its middle line reaches 14 ft further at both ends: that is where it drives. */
    const deep = (o, x, z, m = 0) => { const a = x - o.x, b = z - o.z; return Math.min(o.hx - Math.abs(a * o.c - b * o.s), o.hz + m - Math.abs(a * o.s + b * o.c)); }, from = L.map((o) => Math.max(0, deep(o, d.x, d.z)));
    const clear = (x, z) => { const n = Math.ceil(Math.hypot(x - d.x, z - d.z)); for (let i = 1; i <= n; i++) if (L.some((o, k) => deep(o, d.x + (x - d.x) * i / n, d.z + (z - d.z) * i / n) > from[k] + 1e-3)) return false; return true; };
    let best = null; for (const r of [8, 13, 19, 26, 34]) for (let a = 0; a < 16; a++) { const q = T.nav.nearest(d.x + Math.sin(a * 0.3927) * r, d.z + Math.cos(a * 0.3927) * r, 3); if (!q || T.onRoad(q[0], q[1]) < 17.5 || L.some((o) => deep(o, q[0], q[1], 14) > 0)) continue; const l = Math.hypot(q[0] - d.x, q[1] - d.z); if (l > 6 && (!best || l < best[2]) && clear(q[0], q[1])) best = [q[0], q[1], l]; } return best;
  }
  function act(dt, W) {
    t += dt; d.mt += dt; const P = person(W), far = Math.hypot(P.x - d.x, P.z - d.z), moving = P.speed > 0.8; still = moving ? 0 : still + dt; let sit = 0, lie = 0, nose = 0, leg = 0, up = 0, wag = 0.45, lookAt = null, pant = 0.3;
    for (const k in cool) cool[k] -= dt;

    // Things that beat following you around.
    const bus = W.cars.find((c) => c.kind === 'bus' && c.mode === 'drive' && Math.hypot(c.x - d.x, c.z - d.z) < 130 && c.x * 0 === 0);
    if (bus && cool.bus < 0 && d.mode !== 'bus' && !seen.has(bus.id)) { seen.add(bus.id); barks = 0; set('bus', { bus, home: [d.x, d.z], side: Math.sign(d.z - T.bend(d.x)) || 1 }); }
    if (W.fence?.done && W.fence !== lastFence && W.fence.points?.length > 1) { lastFence = W.fence; fenceRuns = 0; set('fence', { leg0: 0, dir: 1 }); }
    if (W.squirrel && W.squirrel.mode !== 'tree' && cool.squirrel < 0 && near(W.squirrel, 42) && !['bus', 'fence', 'mark'].includes(d.mode)) { cool.squirrel = R.range(40, 75); barks = 0; set('squirrel'); }
    if (W.wet && cool.shake < 0 && d.mode === 'idle') { cool.shake = R.range(30, 60); set('shake'); }

    if (d.mode === 'follow') {
      const h = P.heading, k = Math.sin(t * 0.13) > 0 ? 1 : -1, x = P.x + Math.sin(h) * 4.5 + Math.cos(h) * 3.2 * k, z = P.z + Math.cos(h) * 4.5 - Math.sin(h) * 3.2 * k; wag = 0.7; pant = clamp(d.v / 14, 0.2, 1);
      const v = far > 45 ? SPRINT : far > 20 ? RUN : far > 9 ? TROT * 1.25 : Math.max(WALKS, P.speed * 1.05); chase(x, z, v, dt, 1.4); lookAt = far < 12 ? P : null;
      if (still > 1.4 && far < 11) { d.path = null; set('idle', { until: R.range(0.5, 1.5) }); }
    } else if (d.mode === 'idle') {
      walk(T, d, dt, 0); lookAt = P; wag = far < 9 ? 0.8 : 0.4; if (far > (moving ? 11 : 24)) set('follow');
      else if (d.mt > d.until) {
        const post = (W.posts || []).filter((p) => p.state === undefined || /set|done|stand|plumb|pour/i.test(p.state) || p.done); const r = R.next();
        if (cool.mark < 0 && (post.length > 2 || t > 70)) { const poles = T.solids.filter((s) => (s.tag === 'pole' || s.tag === 'tree') && Math.hypot(s.x - d.x, s.z - d.z) < 60), p = post.length > 2 ? R.pick(post) : poles.length ? R.pick(poles) : null; cool.mark = R.range(90, 160); if (p) { set('mark', { target: { x: p.x, z: p.z, r: 1.5 + (p.r > 0.4 ? p.r : 0) } }); return; } }
        if (r < 0.5) { const s = R.pick(smells(W)); if (s) set('sniff', { target: s, hold: R.range(1.6, 3.4) }); else d.until = d.mt + 1; }
        else if (r < 0.82) set('sit', { hold: R.range(5, 12) }); else if (still > 15) set('lie', { hold: R.range(10, 22) }); else set('sit', { hold: R.range(4, 8) });
      }
    } else if (d.mode === 'sniff') {
      const s = d.target; if (!d.done) { const q = d.spot || (d.spot = beside(s)); wag = 0.6; if (!q || chase(q[0], q[1], WALKS * 1.35, dt, 0.7) || d.mt > 9) { d.done = true; d.mt = 0; emit('sniff', { x: d.x, z: d.z }); } nose = d.path && d.mt > 0.6 ? 0.55 : 0.2; } else { face(d, s.x, s.z, dt, 3); walk(T, d, dt, 0); nose = 1; wag = 0.9; if (d.mt > d.hold) { d.spot = null; set('idle', { until: R.range(0.4, 2) }); } }
      if (moving && far > 18) { d.spot = null; set('follow'); }
    } else if (d.mode === 'sit' || d.mode === 'lie') {
      walk(T, d, dt, 0); if (d.mt < 1.2) face(d, P.x, P.z, dt, 2.5); sit = d.mode === 'sit' ? 1 : 0; lie = d.mode === 'lie' ? 1 : 0; lookAt = W.cars.find((c) => c.v > 8 && Math.hypot(c.x - d.x, c.z - d.z) < 45) || P; wag = far < 8 ? 0.7 : 0.15; pant = 0.6;
      if (d.mt > d.hold || (moving && far > 13)) set(moving ? 'follow' : 'idle', { until: 0.6 });
    } else if (d.mode === 'bus') {                    // the sworn enemy
      const b = d.bus, line = d.side * (WALK1 + 2.5), gone = b.gone || Math.hypot(b.x - d.x, b.z - d.z) > 170 || d.mt > 26, lim = clamp(b.x, d.home[0] - 48, d.home[0] + 48), q = T.nav.nearest(lim, T.bend(lim) + line, 10); wag = 0.1; pant = 1; d.tailUp = true;
      if (gone) { cool.bus = 20; d.tailUp = false; set('proud'); } else { const close = Math.hypot(b.x - d.x, b.z - d.z) < 75; if (q) { if (Math.hypot(q[0] - d.x, q[1] - d.z) > 2.2) chase(q[0], q[1], close ? SPRINT * 0.85 : RUN, dt, 1.5); else { walk(T, d, dt, 0, { acc: 30 }); face(d, b.x, b.z, dt, 8); } } lookAt = b; if (close && t > barkAt && barks < 14) { barkAt = t + R.range(0.45, 0.95); barks++; say(); } }
    } else if (d.mode === 'proud') {                  // it left, so the dog won
      const s = chase(P.x + 4, P.z + 3, TROT, dt, 3); wag = 1; d.strut = 1; lookAt = P; if (s || d.mt > 8) { d.strut = 0; set('shake'); }
    } else if (d.mode === 'fence') {
      const F = W.fence, pts = F.points, n = pts.length, end = F.closed ? n : n - 1; pant = 1; wag = 0.3; const i = d.dir > 0 ? d.leg0 : end - d.leg0, p = pts[((i % n) + n) % n], px = p.x ?? p[0], pz = p.z ?? p[1], mx = pts.reduce((s, q) => s + (q.x ?? q[0]), 0) / n, mz = pts.reduce((s, q) => s + (q.z ?? q[1]), 0) / n, L = Math.hypot(mx - px, mz - pz) || 1;
      if (chase(px + (mx - px) / L * 5, pz + (mz - pz) / L * 5, SPRINT, dt, 3.5) || d.mt > 14) { d.mt = 0; d.path = null; if (++d.leg0 > end) { d.leg0 = 0; d.dir *= -1; say('bark'); if (++fenceRuns >= 2) set('proud'); } }
    } else if (d.mode === 'mark') {                   // quality control
      const s = d.target, q = d.spot || (d.spot = beside(s)); d.strut = 0.5;
      if (!d.done) { wag = 0.5; nose = 0.3; if (!q || d.mt > 14) { d.spot = null; set('idle', { until: 1 }); } else if (chase(q[0], q[1], TROT * 0.7, dt, 0.6)) { d.done = true; d.mt = 0; emit('sniff', { x: d.x, z: d.z }); } }
      else if (d.mt < 1.8) { face(d, s.x, s.z, dt, 4); nose = 1; walk(T, d, dt, 0); } else if (d.mt < 2.7) { walk(T, d, dt, 0); d.h += clamp(wrap(headTo(s.x - d.x, s.z - d.z) + Math.PI / 2 - d.h), -3 * dt, 3 * dt); }       // side on
      else if (d.mt < 5.4) { walk(T, d, dt, 0); leg = 1; wag = 0; lookAt = P; } else if (d.mt < 6.7) { walk(T, d, dt, 0); d.kick = 1; nose = 0; } else { d.kick = 0; d.strut = 0; d.spot = null; d.marked = (d.marked || 0) + 1; emit('dogMark', { x: d.x, z: d.z }); set('proud'); }
    } else if (d.mode === 'squirrel') {
      const q = W.squirrel; pant = 1; if (!q || d.mt > 12) { d.up = 0; set('idle', { until: 1 }); } else if (q.mode === 'tree' || q.mode === 'climb') { const gap = Math.hypot(q.x - d.x, q.z - d.z); if (gap > 3.4) chase(q.x, q.z, RUN, dt, 3.2); else { walk(T, d, dt, 0); face(d, q.x, q.z, dt, 7); up = d.mt < 7 ? 1 : 0; lookAt = { x: q.x, z: q.z, y: 16 }; if (t > barkAt && barks < 4) { barkAt = t + R.range(0.7, 1.3); barks++; say(); } if (d.mt > 8) { emit('woof', { x: d.x, z: d.z }); set('sit', { hold: 5 }); } } } else { chase(q.x, q.z, SPRINT, dt, 2); lookAt = q; }
    } else if (d.mode === 'shake') { walk(T, d, dt, 0); if (d.mt < dt * 1.5) emit('shake', { x: d.x, z: d.z }); d.shake = d.mt < 0.9 ? 1 : 0; if (d.mt > 1.2) set('idle', { until: 0.5 }); }

    // Ease every part of the pose toward what it should be.
    const e = (k, v, r) => { d[k] += (v - d[k]) * Math.min(1, dt * r); }; e('sit', sit, 4); e('lie', lie, 2.6); e('nose', nose, 6); e('leg', leg, 5); e('up', up, 7); e('wag', wag, 4); e('pant', pant, 3); d.bark = Math.max(0, d.bark - dt * 5); if (d.mode !== 'mark') d.kick = 0; if (d.mode !== 'shake') d.shake = 0;
    let ly = 0, lu = 0; if (lookAt) { ly = clamp(wrap(headTo(lookAt.x - d.x, lookAt.z - d.z) - d.h), -1.25, 1.25); lu = clamp(Math.atan2((lookAt.y ?? (lookAt === P ? 4.6 : 2)) - 2, Math.max(3, Math.hypot(lookAt.x - d.x, lookAt.z - d.z))), -0.3, 0.85); } e('look', ly, 5); e('lookUp', lu, 5);
    d.gait += d.v * dt; d.y = T.ground(d.x, d.z);
  }
  return { d, update, set, /** Whose heel it is at (play/, dev/). */ get mate() { return mate; } };
}

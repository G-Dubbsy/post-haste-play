// mayhem/pipe.js — a long pipe on somebody's shoulder. It has weight: it turns late, swings past, bends at the ends, and
// takes out whoever it meets. Walls and trees stop it dead and throw you round the other way.
//
// p.pipe = { th, om, y, half, low, loose, bend, revs }   th: heading the pipe points, om: how fast it turns (rad/s),
//   y: height of the middle, low: 0 on the shoulder .. 1 swung at the hip, loose: seconds you've lost hold of the turn.
// The person turns with the pipe, not the other way round: that's where the weight comes from.
import { stock } from '../shared/stock.js';
import { H } from './world.js';
import { clamp, lerp, wrap } from './people.js';
import { emit } from '../shared/bus.js';

const { sin, cos, abs, min, max, hypot, sign, PI } = Math;
export const LONG = { get rail() { return stock.rail; }, get sticks() { return stock.rail; }, post: 9, posts: 9 };
const INERTIA = 12, BOUNCE = 0.6, SWING = 7.2;

export function makePipes(M) {
  const F = M.folk, { W } = M, skipY = { y: 0 };
  /** Height of the pipe above the grass at s feet from the middle (+ is ahead). */
  const heightAt = (P, s) => P.y - P.sag * (s / P.half) ** 2 + P.tip * s;
  const skip = (o) => !!o.lies || (o.top ?? 9) + W.gy(o.x, o.z) < skipY.y - 0.1;

  function step(p, want, swing, dir) {
    const len = LONG[p.st.carry]; if (!len || !F.standing(p) || p.mode === 'dizzy') { p.pipe = null; return; }
    const s = p.st, P = p.pipe ||= { th: s.heading, om: 0, y: 5.02 * p.tall, half: len / 2, low: 0, loose: 0, bend: 0, bendV: 0, revs: 0, sag: 0, tip: 0, t: 0, way: 1, pth: s.heading, py: 5, pb: 0 };
    P.pth = P.th; P.py = P.y; P.pb = P.bend; P.t += H; const heavy = len > 12 ? 1 : 0.35, om0 = P.om;
    if (P.loose > 0) { P.loose -= H; P.om *= Math.exp(-H * 0.9); }
    else if (swing) { if (dir) P.way = -sign(dir); else if (P.revs === 0 && abs(P.om) > 0.6) P.way = sign(P.om); P.om += clamp(P.way * SWING - P.om, -H * 15, H * 15); P.revs += abs(P.om) * H / (2 * PI); P.stuck = abs(om0) < 0.5 ? (P.stuck || 0) + H : 0; if (P.stuck > 0.2) { P.way = -P.way; P.stuck = 0; } }   // leaning on something: wind up the other way
    else { const e = want == null ? 0 : wrap(want - P.th); P.om += clamp(e * 40 - P.om * (want == null ? 5 : 7.6), -1, 1) * min(abs(e * 40 - P.om * (want == null ? 5 : 7.6)), 19 / lerp(0.45, 1, heavy)) * H; P.om = clamp(P.om, -5.8, 5.8); }
    P.low += ((swing ? 1 : 0) - P.low) * min(1, H * (swing ? 9 : 5)); const v = hypot(p.vx, p.vz), bob = sin(P.t * (6 + v * 0.9)) * min(1, v / 8);
    P.y = lerp(5.02, 3.25, P.low) * p.tall + bob * 0.05; P.sag = lerp(1.15, 0.95, P.low) * (P.half / 10.5) ** 2 + bob * 0.25 * (P.half / 10.5); P.tip = (lerp(0.035, 0, P.low) + 0.03 * sin(P.t * 3.3) * min(1, v / 8 + abs(P.om) / 4)) - 0;
    const sx = -sin(P.th), sz = -cos(P.th); P.slope = (W.gy(s.x + sx * P.half, s.z + sz * P.half) - W.gy(s.x - sx * P.half, s.z - sz * P.half)) / (2 * P.half);

    // ── Turn it, in three bites, and see what stops it ──
    let bang = 0, bx = 0, bz = 0;
    for (let k = 0; k < 3; k++) {
      P.th += P.om * H / 3; if (!M.world) continue; const fx = -sin(P.th), fz = -cos(P.th), gy = W.gy(s.x, s.z); let worst = null;
      for (let a = -P.half; a <= P.half + 0.01; a += P.half / Math.round(P.half / 0.7)) { if (abs(a) < 1) continue; const x = s.x + fx * a, z = s.z + fz * a; skipY.y = gy + heightAt(P, a) + P.slope * a; const r = M.world.slide(x, z, 0.14, skip); if (r.hit && (!worst || r.depth > worst.d)) worst = { d: min(0.6, r.depth), nx: r.nx, nz: r.nz, rx: fx * a, rz: fz * a, x, z, tag: r.hit.tag }; }
      if (!worst) continue; const c = worst.nx * worst.rz - worst.nz * worst.rx, im = 1 + c * c / INERTIA, push = worst.d / im; s.x += worst.nx * push; s.z += worst.nz * push; P.th += c * push / INERTIA;
      const vn = (p.vx + P.om * worst.rz) * worst.nx + (p.vz - P.om * worst.rx) * worst.nz; if (vn < -0.2) { const j = -(1 + (vn < -6 ? BOUNCE : 0)) * vn / im; P.om += c * j / INERTIA; if (s.vx != null) { s.vx += worst.nx * j * 0.6; s.vz += worst.nz * j * 0.6; } if (-vn > bang) { bang = -vn; bx = worst.x; bz = worst.z; P.tag = worst.tag; } }
    }
    P.om = clamp(P.om, -8, 8); s.heading = wrap(P.th);
    if (bang > 7 && !(p.hits.get('wall') > 0)) { p.hits.set('wall', 0.22); P.loose = min(0.95, 0.22 + bang * 0.013); P.revs = 0; if (abs(P.om) > 0.4) P.way = sign(P.om); P.om += P.way * min(2.2, bang * 0.05); P.bendV += (P.om > 0 ? 1 : -1) * bang * 0.9; M.count.add('clangs'); emit('clang', { who: p.id, what: P.tag || 'wall', x: bx, y: P.y, z: bz, q: clamp(bang / 50, 0.15, 1) }); M.jolt?.(p, bang); }
    P.bendV += (-P.bend * 320 - P.bendV * 5.5 - (P.om - om0) / H * 1.1) * H; P.bend = clamp(P.bend + P.bendV * H, -2.2, 2.2);   // the ends lag, then whip
    hitPeople(p, P); hitThings(p, P);
    if (!swing && P.revs) { const n = P.revs; P.revs = 0; if (n > 3.2 && F.standing(p) && p.mode === 'free') { p.drift = P.om * 0.8; if (n > 6) F.knock(p, { v: [p.vx * 0.4 + 2, 4, p.vz * 0.4 + 2], spin: [2, P.om * 0.5, 2], by: p.id, how: 'dizzy', speed: 8 }); else { F.dropLoad(p, [0, 0, 0]); F.go(p, 'dizzy', min(1.9, 0.4 + n * 0.22)); } } }
  }

  /** Somebody else's computer swings it: take what they say, and see who it meets. r: { th, om, y, low, bend, sag, tip }. */
  function follow(p, r) {
    const len = LONG[p.st.carry]; if (!len || !r || !F.standing(p)) { p.pipe = null; return; } const P = p.pipe ||= { half: len / 2, slope: 0, bendV: 0, revs: 0, loose: 0, pth: r.th, py: r.y, pb: 0, th: r.th, y: r.y, bend: 0 };
    P.pth = P.th; P.py = P.y; P.pb = P.bend; Object.assign(P, r); P.half = len / 2; hitPeople(p, P); hitThings(p, P);
  }
  const c = { x: 0, z: 0, s: 0, d: 0, vx: 0, vz: 0, y: 0 };
  function closest(p, P, x, z) {                                              // nearest spot on the pipe, and how fast it's going there
    const fx = -sin(P.th), fz = -cos(P.th), k = clamp((x - p.st.x) * fx + (z - p.st.z) * fz, -P.half, P.half); c.s = k; c.x = p.st.x + fx * k; c.z = p.st.z + fz * k; c.d = hypot(x - c.x, z - c.z); c.vx = p.vx + P.om * fz * k; c.vz = p.vz - P.om * fx * k; c.y = W.gy(p.st.x, p.st.z) + heightAt(P, k) + P.slope * k; return c;
  }
  function hitPeople(p, P) {
    if (M.remote) return;                                                   // the host says who it met
    for (const q of F.list) {
      if (q === p || F.driving(q) || q.mode === 'rise' || hypot(q.st.x - p.st.x, q.st.z - p.st.z) > P.half + 1.4 || q.hits.get(p.id) > 0) continue; const air = q.mode === 'floppy';
      if (air && (q.doll.landed || q.doll.t < 0.3)) continue;
      closest(p, P, q.st.x, q.st.z); if (c.d > 0.8 * q.tall + 0.1 || abs(c.s) < 1.1) continue; const g = W.gy(q.st.x, q.st.z), up = c.y - g; if (air ? abs(q.doll.hips[1] - c.y) > 2.4 : up > F.top(q) + 0.15 || up < q.y - 0.1) continue;
      let nx = (q.st.x - c.x) / (c.d || 1), nz = (q.st.z - c.z) / (c.d || 1); const rx = c.vx - q.vx, rz = c.vz - q.vz, sp = hypot(rx, rz); if (c.d < 0.05) { nx = rx / (sp || 1); nz = rz / (sp || 1); } const closing = rx * nx + rz * nz; if (closing < 0.8) continue;
      const dx = (rx / (sp || 1) * 0.75 + nx * 0.25), dz = (rz / (sp || 1) * 0.75 + nz * 0.25), n = M.need;
      if (air) { q.doll.push(dx * min(18, sp * 0.4), 10 + min(6, sp * 0.1), dz * min(18, sp * 0.4)); q.hits.set(p.id, 0.6); M.count.add('juggles'); emit('clang', { who: p.id, what: 'person', x: c.x, y: c.y, z: c.z, q: 0.5 }); M.punch?.(p, q, sp); continue; }
      if (closing > n.knock) {
        const high = up > 3.1 * q.tall, R = q.rng, far = clamp(3 + sp * 0.46, 8, 25), lift = clamp(6 + sp * 0.17, 7, 14.5) + (high ? 0 : 1.5), w = clamp(2.2 + sp * 0.12, 3, 8.5) * (high ? 1 : -1.15);
        q.hits.set(p.id, 0.7); emit('clang', { who: p.id, what: 'person', x: c.x, y: c.y, z: c.z, q: clamp(sp / 55, 0.2, 1) });
        F.knock(q, { v: [dx * far + R.range(-2, 2), lift, dz * far + R.range(-2, 2)], spin: [dz * w, P.om * 0.35 + R.range(-1.5, 1.5), -dx * w], by: p.id, how: 'pipe', speed: sp }); P.om *= 0.74; P.bendV += sign(P.om) * sp * 0.6; M.punch?.(p, q, sp);
      } else if (closing > n.stumble) { q.hits.set(p.id, 0.45); F.stumble(q, dx * closing * 0.85, dz * closing * 0.85, { by: p.id }); P.om *= 0.8; P.bendV += sign(P.om) * 6; emit('clang', { who: p.id, what: 'person', x: c.x, y: c.y, z: c.z, q: 0.15 }); }
      else { F.shove(q, nx * 0.5, nz * 0.5); q.hits.set(p.id, 0.12); P.om *= 0.9; }
    }
  }
  function hitThings(p, P) {
    if (M.remote) return;
    for (const t of W.things.values()) {
      const K = t.K; if (!K.r || K.lite || t.cool > 0 || (t.kind === 'roll' && abs(t.cur[1] - W.gy(t.cur[0], t.cur[2])) < 1.8)) continue; const x = t.cur[0], z = t.cur[2]; if (hypot(x - p.st.x, z - p.st.z) > P.half + K.r + 0.5) continue; closest(p, P, x, z); if (c.d > K.r * 0.85 + 0.1 || abs(c.s) < 1) continue;
      const tall = t.cur[1] - W.gy(x, z) + (K.boxes && !K.half ? K.h : K.h / 2); if (c.y - W.gy(x, z) > tall + 0.6) continue; const sp = hypot(c.vx, c.vz); if (sp < 5) continue; t.cool = 0.4;
      const dx = c.vx / sp, dz = c.vz / sp, R = M.rng; if (t.kind === 'roll') { const k = clamp(sp * 0.2, 3, 10); t.body.setAngularDamping(0.4); t.body.setTranslation({ x, y: t.cur[1] + 0.15, z }, true); t.body.setLinvel({ x: dx * k, y: 3, z: dz * k }, true); t.body.setAngvel({ x: dz * 3.2, y: R.range(-3, 3), z: -dx * 3.2 }, true); t.data.lay = false; t.data.by = p.id; P.om *= 0.55; P.bendV += sign(P.om) * sp * 0.4; emit('clang', { who: p.id, what: 'roll', x, y: c.y, z, q: 0.5 }); continue; }   // over it goes
      const f = clamp(sp * 0.72, 5, K.mass > 20 ? 20 : 36), up = 5 + sp * R.range(0.14, 0.3); t.body.setLinvel({ x: dx * f, y: up, z: dz * f }, true); t.body.setAngvel({ x: R.range(-9, 9), y: R.range(-9, 9), z: R.range(-9, 9) }, true); P.om *= K.mass > 12 ? 0.9 : 0.96; P.bendV += sign(P.om) * sp * 0.25;
      t.data.by = p.id; M.count.hit(t, p.id); emit('clang', { who: p.id, what: t.kind, x, y: c.y, z, q: clamp(sp / 50, 0.2, 1) });
    }
  }
  return { step, follow, heightAt };
}
void max;

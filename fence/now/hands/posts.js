// fence/now/hands/posts.js: hands for the posts: the auger, digging by hand, concrete, driving. K: fence/now/hands.js. No three.js.
// Posts are not one press after another, so these go by the pass (P.phase, how it leans, how full it is) like the pretend players of fence/bots.js, a moment late and with shaky hands, and by now for what
// is new: the ring of the blow, the arc of a root, the string that waits for the first nudge.

import { mastTo } from '../../passes/drive.js';
const { abs, sign, min, max, hypot, atan2, sin, cos, floor } = Math;
export function postHands(K) {
  const L = min(1, K.spread / 120), lag = 0.15 + 0.27 * L, dead = 0.4 + 3.4 * L ** 1.6, firm = 1 - 0.55 * L, jit = () => K.off() / 1000; let t = 0, of = null, seen = [], goal = null, lineT = 0, ease = 0, aim = null, root = null, soft = null, stop = 0, tap = 0, tapN = 0, nudges = 0, ring = null, skip = false, when = 0;
  const steer = (v, k) => (abs(v || 0) > dead * k ? -sign(v) * firm : 0), blink = (n) => floor(t * n) % 2 === 0;

  /** The machine to a mark: round in front of it, face it, creep up. */
  function lineUp(P, st, out, dt) {
    const p = P.post, f = P.fence; if (!p || P.check || P.phase !== 'drive' || !f || !st) return; const sd = f.sides.find((s) => s.posts.includes(p.id)), i = sd.posts.indexOf(p.id), e = i === 0 ? 1 : i === sd.posts.length - 1 ? -1 : 0, l = hypot(1, e), wx = (sd.nx + sd.ux * e) / l, wz = (sd.nz + sd.uz * e) / l;
    if (!goal || goal.p !== p || P.lined !== goal.n) { goal = { p, n: P.lined, go: true }; lineT = 0; } lineT += dt; const turn = (x, z) => { const d = atan2(-(x - st.x), -(z - st.z)) - st.heading; return atan2(sin(d), cos(d)); }, dx = st.x - p.mx, dz = st.z - p.mz, D = hypot(dx, dz);
    if (goal.go && (dx * wx + dz * wz) / D > 0.82 && D > 5.2 && D < 14) goal.go = false;
    if (goal.go) { const x = p.mx + wx * 9.5, z = p.mz + wz * 9.5, h = turn(x, z); out.mx = abs(h) > 0.08 ? -sign(h) : 0; out.my = abs(h) < 0.5 ? 1 : 0; if (hypot(x - st.x, z - st.z) < 1.8 || lineT > 14) { goal.go = false; lineT = 0; } return; }
    const h = turn(p.mx, p.mz), off = D - 5.5; out.mx = abs(h) > 0.035 ? -sign(h) * max(0.4, min(1, abs(h) * 4)) : 0; out.my = abs(h) < 0.2 && abs(off) > 0.1 ? sign(off) * max(0.4, min(1, abs(off) * 0.4)) : 0;
    out.act = P.near < 0.33 + 0.4 * L || (lineT > 9 && P.near < 1.4); if (out.act) out.mx = out.my = 0; else if (lineT > 12) { goal.go = true; lineT = 0; }
  }
  function dig(dt, now, out, P, player, S) {
    if (P.kind === 'handdig') { out.act = true; return; } if (P.phase !== 'drill') { lineUp(P, player, out, dt); if (P.check) out.act = false; return; }
    if (P.fence?.snag) { out.act = blink(9); return; } if (now.hold !== null) { root ??= 1 + (K.bias / 1000 + jit()) / 0.62; out.act = now.hold < root; if (!out.act) ease = 0.12; return; } root = null;
    if ((S.load || 0) > 0.74 + 0.5 * L && ease <= 0) ease = 0.2 + K.R.range(0, 0.06); ease -= dt; out.act = ease <= 0; out.mx = P.short && !P.live ? 0 : steer(S.lean, 1); if (P.lets) { if (soft !== P.post) { soft = P.post; stop = jit() * 2; } if (P.depth >= P.target + stop) out.act = false; }
  }
  /** Down the string: one press, a look, the next. In line: Space. */
  function string(dt, out, P, S) {
    tapN -= dt; tap -= dt; if (tapN > 0.13 + lag * 0.5) { out.mx = nudges; return; } if (tapN > 0) return; const v = S.side || 0;
    if (abs(v) > 0.45 + dead * 0.35) { tapN = 0.17 + lag; nudges = -sign(v); out.mx = nudges; } else if (tap < -0.25) tap = 0.07; out.act = tap > 0;
  }
  function set(dt, now, out, P, player, S) {
    if (P.phase === 'brace') { out.act = true; return; } if (P.phase === 'walk') { out.my = 1; out.act = abs(P.near) < 0.6; aim = null; return; } if (P.phase === 'wait') { out.my = 1; return; }
    aim ??= 1.02 + jit() * 1.4; if (P.phase === 'plumb') { if (P.sight) string(dt, out, P, S); else out.mx = steer(S.lean, 0.8); } else out.act = P.fill < aim;
  }
  function drive(dt, now, out, P, player, S) {
    if (P.phase === 'climb') { out.my = 1; out.mx = steer(S.lean, 0.9); return; } if (P.phase === 'ride') { const q = P.post, f = P.rig?.(); if (!q || !f) return; const o = q.state === 'post' ? mastTo(f, player, q.x, q.z) : mastTo(f, player, q.mx, q.mz); out.mx = o.mx; out.my = o.my; out.act = o.act && !!P.can && blink(5); return; }      // he drives the mast to the mark
    if (L < 0.9 && P.deep > P.target + (P.phase === 'deep' ? 0.02 : 0.12)) { out.alt = true; return; }      // too low: back up to the mark
    if (P.phase === 'lset') { tap -= dt; if (tap < -0.5 && P.err != null && P.err >= jit() * 0.6 && P.err < 0.4) tap = 0.06; out.act = tap > 0; return; }
    if (P.phase === 'walk' || P.phase === 'stand' || P.phase === 'mount') { out.act = P.near < 0.3 && blink(6); stop = jit() * 1.2; tap = 0; return; }
    out.act = P.deep < P.target + stop - (P.rock ? 0.05 : 0.2) * lag * 0.7; out.mx = steer(S.lean, 0.9); if (!out.act) { out.my = 1; return; }      // it is finished when he walks on
    const m = now.marks[0]; tap -= dt; if (!m) { ring = null; return; } if (ring === null || m.to > ring + 0.2) { when = K.bias / 1000 + jit(); skip = K.R.chance(K.skip); tap = 0; } ring = m.to; if (skip) return;      // on the ring: up a moment before, and down as it closes
    if (tap > 0) out.act = true; else if (-m.to >= when - dt / 2) tap = 0.08; else if (-m.to >= when - 0.1) out.act = false;
  }
  return (dt, now, out, P, player) => {
    t += dt; out.my = 0; if (of !== P) { of = P; seen.length = 0; goal = aim = root = soft = ring = null; ease = tap = tapN = stop = 0; }
    seen.push({ t, lean: P.lean, load: P.load, side: P.sight ? (P.post?.off || 0) * (P.lane?.inR || 1) : 0, phase: P.phase, post: P.post }); while (seen.length > 1 && seen[1].t <= t - lag) seen.shift(); const S = seen[0].phase === P.phase && seen[0].post === P.post ? seen[0] : {};
    if (P.kind === 'dig' || P.kind === 'handdig') dig(dt, now, out, P, player, S); else if (P.kind === 'set') set(dt, now, out, P, player, S); else drive(dt, now, out, P, player, S);
  };
}

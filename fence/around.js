// fence/around.js — the machine stays where whoever drove it left it, and the work goes round it. No three.js.
//
// The auger is a box 3.5 x 5.2 ft. Walking (fence/route.js) treats it as four more walls. Working along a line, the
// lane steps out round it on the same side of the fence. If it sits on the line itself there is no way round: the work
// waits and says "Move the auger". Nobody moves it but a player.
const { cos, sin, abs, min, max, hypot } = Math, HX = 1.75, HZ = 2.6;

/** The four corners of the machine, grown by g feet all round. */
export function corners(m, g = 0) {
  const s = m.state, c = cos(s.heading), n = sin(s.heading), hx = (m.solid?.hx ?? HX) + g, hz = (m.solid?.hz ?? HZ) + g;
  return [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]].map(([lx, lz]) => [s.x + lx * c + lz * n, s.z - lx * n + lz * c]);
}
/** The machine's edges as walls for fence/route.js. */
export const edges = (m, g = 0.35) => { const k = corners(m, g); return k.map((p, i) => [...p, ...k[(i + 1) % 4]]); };
/** Where the box lies against a straight line from (ax, az) along (ux, uz): s along it, r to its right (r = -uz, ux). */
function span(m, ax, az, ux, uz, g) {
  let s0 = 1e9, s1 = -1e9, r0 = 1e9, r1 = -1e9; for (const [x, z] of corners(m, g)) { const dx = x - ax, dz = z - az, s = dx * ux + dz * uz, r = -dx * uz + dz * ux; s0 = min(s0, s); s1 = max(s1, s); r0 = min(r0, r); r1 = max(r1, r); }
  return { s0, s1, r0, r1 };
}
/** Where on a side a pass works, in feet along it. */
const reachOf = (f, P) => (P.run ? [P.run.s0, P.run.s0 + P.run.len] : [0, P.side.len]);

/** mine(): the machines that stay put (not the one you are driving yourself). */
export function makeAround(f, machines) {
  const still = () => machines().filter((m) => m && m.state);
  const A = {
    /** The machine sitting across this pass's line: no way round. */
    blocker(P) {
      if (!P || !P.side || P.kind === 'dig' || P.free) return null; const sd = P.side, [a, b] = reachOf(f, P);
      for (const m of still()) { const q = span(m, sd.ax, sd.az, sd.ux, sd.uz, 0.3), r0 = min(q.r0, q.r1), r1 = max(q.r0, q.r1); if (q.s1 > a - 1.5 && q.s0 < b + (P.kind === 'mesh' ? 4.5 : 1.5) && r0 < 0.9 && r1 > -0.9) return m; }
      return null;
    },
    /** The machine that stands right on this spot. */
    on(x, z, g = 1.2) { for (const m of still()) { const s = m.state, c = cos(s.heading), n = sin(s.heading), dx = x - s.x, dz = z - s.z; if (abs(dx * c - dz * n) < (m.solid?.hx ?? HX) + g && abs(dx * n + dz * c) < (m.solid?.hz ?? HZ) + g) return m; } return null; },
    /** A walk to one spot (path.to, the farm passes) is no lane: he has to get there. Standing still at the work (no lane, no speed) is none either.
     *  Step the working lane out round the machine. Run after the pass has laid its path for this step. */
    adjust(st) {
      const p = st.path; if (!p || p.auto || p.to || (!p.side && !p.max)) return; const L = hypot(p.bx - p.ax, p.bz - p.az); if (L < 0.01) return; const ux = (p.bx - p.ax) / L, uz = (p.bz - p.az) / L, me = (st.x - p.ax) * ux + (st.z - p.az) * uz;
      for (const m of still()) {
        const q = span(m, p.ax, p.az, ux, uz, 0.9); if (q.s1 < me - 3.5 || q.s0 > me + 5.5) continue; if (p.side + 0.9 < q.r0 || p.side - 0.9 > q.r1) continue;
        // r is measured the way the lane's own side is (player.js follow): step out past the near or the far edge, never across the line
        const a = q.r0, b = q.r1, sgn = p.side >= 0 ? 1 : -1, c = [a - 0.2, b + 0.2].filter((v) => v * sgn > 0.8 && abs(v) < 10);
        if (!c.length) continue; p.side = c.reduce((x, y) => (abs(y - p.side) < abs(x - p.side) ? y : x));
      }
    },
  };
  return A;
}

/** Which end the mesh is pulled from: `rev` pulls at the run's start. Never from an end with a wall or a house right behind it,
 *  when the other end is clear. f.freeAt(x, z) is the yard's; without it the wish stands. */
export function pullRev(f, run, rev) {
  if (!f.freeAt) return rev; const sd = f.sides[run.side], at = (s) => f.freeAt(sd.ax + sd.ux * s - sd.nx * 1.4, sd.az + sd.uz * s - sd.nz * 1.4) && f.freeAt(sd.ax + sd.ux * s, sd.az + sd.uz * s);
  const a = at(run.s0 - 3.4), b = at(run.s0 + run.len + 3.4); return rev ? a || !b : !(b || !a);
}

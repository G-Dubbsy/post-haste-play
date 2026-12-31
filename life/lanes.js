// life/lanes.js — the list of lanes traffic follows, and routes through them. Uses the street's
// own S.roads when it has one ({ nodes, edges, lanes, lane }), otherwise makes the same shape
// from S.streets and S.crosses. Plain data, no three.js.
import { makeLine, lotToWorld, headTo } from './town.js';

const MOUTH = 22;
/** Every crossing joined to the next, one lane each way. The middle street and the near cross street never stop. */
export function simpleRoads(S, cross, lane = 4) {
  const xs = S.crosses, zs = S.streets, nodes = [], lanes = [], edge = (a, i) => i === 0 || i === a.length - 1;
  zs.forEach((z, r) => xs.forEach((x, c) => nodes.push({ id: nodes.length, x, z, row: r, col: c, rim: edge(zs, r) || edge(xs, c), out: [], in: [] })));
  const join = (a, b) => { for (const [p, q] of [[a, b], [b, a]]) {
    const L = Math.hypot(q.x - p.x, q.z - p.z), fx = (q.x - p.x) / L, fz = (q.z - p.z) / L, alongX = Math.abs(fx) > 0.5, sideRim = edge(xs, q.col), endRim = edge(zs, q.row);
    const stop = sideRim && endRim ? false : sideRim ? alongX : endRim ? !alongX : q.z === 0 ? !alongX : q.x === cross ? alongX : !alongX, l = { id: lanes.length, from: p.id, to: q.id, heading: headTo(fx, fz), x0: p.x + fx * MOUTH - fz * lane, z0: p.z + fz * MOUTH + fx * lane, x1: q.x - fx * MOUTH - fz * lane, z1: q.z - fz * MOUTH + fx * lane, len: L - 2 * MOUTH, stop }; lanes.push(l); p.out.push(l.id); q.in.push(l.id);
  } };
  for (const n of nodes) { if (n.col < xs.length - 1) join(n, nodes[n.id + 1]); if (n.row < zs.length - 1) join(n, nodes[n.id + xs.length]); }
  return { nodes, lanes, lane };
}

export function makeNet(T, R, seen = null) {
  const S = T.street, N = S.roads || simpleRoads(S, T.cross), lane = N.lane, L = N.lanes, flat = (l) => Math.abs(Math.sin(l.heading)) > 0.5, fwd = (l) => [-Math.sin(l.heading), -Math.cos(l.heading)];
  const next = (l) => N.nodes[l.to].out.map((i) => L[i]).filter((q) => q.to !== l.from), back = (l) => N.nodes[l.from].in.map((i) => L[i]).filter((q) => q.from !== l.to);
  const straight = (a, b) => Math.cos(a.heading - b.heading) > 0.5;
  /** The straight streets, for working out who fits where. */
  const strips = new Map(); for (const l of L) { const x = flat(l), n = N.nodes[l.from], at = x ? n.z : n.x, k = `${x}${at.toFixed(1)}`, q = strips.get(k) || { main: x, at, p0: 1e9, p1: -1e9 }; for (const id of [l.from, l.to]) { const m = N.nodes[id], p = x ? m.x : m.z; q.p0 = Math.min(q.p0, p - 20); q.p1 = Math.max(q.p1, p + 20); } strips.set(k, q); }

  const pick = (list, from, p = 0.6) => { const s = list.find((q) => straight(from, q)); return s && (list.length === 1 || R.chance(p)) ? s : R.pick(list); };
  /** Carry on from this lane, at random, until it is at least this long. Long ones (big) go straight wherever they can: turning, they would sweep over whoever waits at the corner. */
  function wander(lanes, len, p, big = false, ok = null) { const out = [...lanes]; let n = out.reduce((s, l) => s + l.len + 44, 0); while (n < len) { let o = next(out.at(-1)); if (!o.length) break; if (ok) { const e = o.filter(ok); if (e.length) o = e; } if (big) { const e = o.filter((q) => straight(out.at(-1), q)); if (e.length) o = e; } const l = pick(o, out.at(-1), p); out.push(l); n += l.len + 44; } return out; }
  /** Come to this lane from somewhere, at least this far back. */
  function arrive(l, len) { const out = [l]; let n = 0; while (n < len) { const o = back(out[0]).filter((q) => !out.includes(q)); if (!o.length) break; const q = pick(o, out[0], 0.5); out.unshift(q); n += q.len + 44; } return out; }
  /** One line through these lanes. tail = points to finish with, instead of the end of the last lane. */
  function lineOf(lanes, tail = null) {
    const pts = [[lanes[0].x0, lanes[0].z0]]; for (let i = 1; i < lanes.length; i++) { const a = lanes[i - 1], b = lanes[i]; if (straight(a, b)) continue; const right = Math.sin(b.heading - a.heading) < 0; pts.push(flat(a) ? [b.x0, a.z1, right ? 19 : 19] : [a.x1, b.z0, right ? 19 : 19]); }
    const e = lanes.at(-1); pts.push(...(tail || [[e.x1, e.z1]])); return makeLine(T, pts);
  }
  /** Where a car with this nose has to wait its turn, from lane k on. */
  function gates(lanes, line, K, k = 1) {
    const out = []; let from = 0; for (let i = 1; i < lanes.length; i++) {
      const a = lanes[i - 1], b = lanes[i], n = N.nodes[a.to], [fx, fz] = fwd(a), turn = straight(a, b) ? 0 : Math.sin(b.heading - a.heading) > 0 ? 1 : -1, d = a.stop ? 30 : turn < 0 ? 22 : 25, at = line.find(n.x - fx * d - fz * lane, n.z - fz * d + fx * lane, from, from + a.len + 90).s; from = at;
      if (i < k) continue; const g = { node: n, heading: a.heading, turn }; if (a.stop) out.push({ ...g, s: at - K.fo, end: at - K.fo + 78 + K.L, kind: 'stop' }); else if (turn) out.push({ ...g, s: at - K.fo, end: at - K.fo + (turn < 0 ? 46 : 59) + K.L, kind: 'left' });
    } return out;
  }
  /** Where along the line it comes to each corner: the front axle still in the street before, 30 ft from the middle. corners[i]: the corner before lane i. */
  function corners(lanes, line) { const out = [0]; let from = 0; for (let i = 1; i < lanes.length; i++) { const a = lanes[i - 1], n = N.nodes[a.to], [fx, fz] = fwd(a); from = line.find(n.x - fx * 30 - fz * lane, n.z - fz * 30 + fx * lane, from, from + a.len + 90).s; out.push(from); } return out; }
  /** The lane going this way past x = u on the main street. */
  const mainLane = (u, dir) => L.find((l) => flat(l) && N.nodes[l.from].z === 0 && Math.sign(-Math.sin(l.heading)) === dir && Math.min(l.x0, l.x1) - 23 <= u && Math.max(l.x0, l.x1) + 23 >= u);
  /** The whole main street from its far end, going this way. */
  const fromEnd = (dir, P = null) => { let l = L.find((q) => isMain(q) && Math.sign(-Math.sin(q.heading)) === dir); for (let b; l && (b = back(l).find((q) => straight(q, l)));) l = b;
    if (P) for (let b; l && (b = next(l).find((q) => straight(l, q))) && Math.hypot(b.x0 - P.x, b.z0 - P.z) > 1320 && (P.x - b.x0) * dir > 0;) l = b; return l; };      // a long way out: start him where nobody can see it yet, not a mile back
  const isMain = (l) => flat(l) && N.nodes[l.from].z === 0;

  // ── Out of sight ──
  const walls = S.lots.filter((l) => l.house?.main).map((l) => { const m = l.house.main, [x, z] = lotToWorld(l, (m.x0 + m.x1) / 2, (m.z0 + m.z1) / 2); return { x, z, r: Math.min(m.x1 - m.x0, m.z1 - m.z0) / 2 - 2 }; });
  /** Can nobody at (px, pz) see a car at (x, z)? Far away, or both ends of it are behind houses. */
  const hidden = seen ? (x, z, px, pz) => seen(S, x, z, px, pz) : (x, z, px, pz) => {
    const D = Math.hypot(x - px, z - pz); if (D > 780) return true; if (D < 160) return false; const nx = -(z - pz) / D * 8, nz = (x - px) / D * 8;
    return [1, -1].every((k) => { const ax = x + nx * k - px, az = z + nz * k - pz, d2 = ax * ax + az * az; return walls.some((w) => { const t = ((w.x - px) * ax + (w.z - pz) * az) / d2; return t > 0.02 && t < 0.98 && Math.hypot(px + ax * t - w.x, pz + az * t - w.z) < w.r; }); });
  };
  /** A spot on a lane that nobody at P can see. */
  function start(P, near = 340, far = 1000, ok = null) { for (let k = 0; k < 40; k++) { const l = R.pick(L), q = R.range(0.02, 0.9), x = l.x0 + (l.x1 - l.x0) * q, z = l.z0 + (l.z1 - l.z0) * q, d = Math.hypot(x - P.x, z - P.z); if (d > near && d < far && !(ok && !ok(l)) && hidden(x, z, P.x, P.z)) return { lane: l, s: q * l.len }; } return null; }
  /** How close this route comes to P, from s along the first lane. */
  const closest = (lanes, s, P) => Math.min(...lanes.map((l, i) => { const [fx, fz] = fwd(l), a = Math.max(i ? 0 : s, Math.min(l.len, (P.x - l.x0) * fx + (P.z - l.z0) * fz)); return a > l.len ? 1e9 : Math.hypot(l.x0 + fx * a - P.x, l.z0 + fz * a - P.z); }));
  return { N, lane, strips: [...strips.values()], flat, next, corners, wander, arrive, lineOf, gates, mainLane, isMain, hidden, start, fromEnd, closest, fwd };
}

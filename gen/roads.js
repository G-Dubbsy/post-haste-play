// gen/roads.js — the road network as plain data, so traffic can follow it. Ground feet.
// Headings: 0 faces -z, forward is (-sin h, -cos h). Traffic keeps right.
import { stream } from './rand.js';

export const LANE = 4.1, PARK = 11.3, HALF = 15, MOUTH = 22;   // from the centre line; MOUTH = where a lane ends short of a corner's middle

/**
 * S.roads = {
 *   nodes: [{ id, x, z, row, col, rim, stops: [heading], out: [lane id], in: [lane id] }],
 *   edges: [{ id, a, b, axis: 'x' | 'z', name, len }],
 *   lanes: [{ id, edge, from, to, heading, x0, z0, x1, z1, len, stop }],
 *   stubs: [{ node, x, z, side, kind }],     short dead ends at the closed crossings: no traffic
 *   entries: [{ node, x, z }],               rim corners where cars may appear and leave; check hidden() first
 * }
 */
export function makeRoads(S, xs, zs, names) {
  const nodes = [], edges = [], lanes = [], at = (r, c) => nodes[r * xs.length + c];
  zs.forEach((z, r) => xs.forEach((x, c) => nodes.push({ id: r * xs.length + c, x, z, row: r, col: c, rim: r === 0 || c === 0 || r === zs.length - 1 || c === xs.length - 1, stops: [], out: [], in: [] })));
  const main = zs.indexOf(0), mid = xs.indexOf(S.DIMcross), last = (a, i) => i === 0 || i === a.length - 1;
  const stops = (n, axis) => {                              // does someone driving this way have to stop here?
    const sideRim = last(xs, n.col), endRim = last(zs, n.row);
    if (sideRim && endRim) return false;                    // a bend, nothing to stop for
    if (sideRim) return axis === 'x'; if (endRim) return axis === 'z';
    if (n.row === main) return axis === 'z'; if (n.col === mid) return axis === 'x';
    return axis === 'z';
  };
  const net = { edges, lanes };
  zs.forEach((z, r) => { for (let c = 0; c < xs.length - 1; c++) link(net, at(r, c), at(r, c + 1), 'x', names.x[r], stops); });
  xs.forEach((x, c) => { for (let r = 0; r < zs.length - 1; r++) link(net, at(r, c), at(r + 1, c), 'z', names.z[c], stops); });
  const R = stream(S.seed, 'entries');
  return { nodes, edges, lanes, half: HALF, lane: LANE, park: PARK, stubs: [], entries: R.shuffle(nodes.filter((n) => n.rim && n.row !== main && n.col !== mid)).map((n) => ({ node: n.id, x: n.x, z: n.z })) };
}

/** One more stretch of road, from node a to node b, a lane each way. stops(node, axis): does someone coming along this way have to stop there? */
export function link(net, a, b, axis, name, stops) {
  const { edges, lanes } = net, e = { id: edges.length, a: a.id, b: b.id, axis, name, len: Math.hypot(b.x - a.x, b.z - a.z) }; edges.push(e);
  for (const [p, q] of [[a, b], [b, a]]) {
    const fx = Math.sign(q.x - p.x), fz = Math.sign(q.z - p.z), rx = -fz, rz = fx, h = Math.atan2(-fx, -fz), stop = stops(q, axis);
    const l = { id: lanes.length, edge: e.id, from: p.id, to: q.id, heading: h === 0 ? 0 : h, x0: p.x + fx * MOUTH + rx * LANE, z0: p.z + fz * MOUTH + rz * LANE, x1: q.x - fx * MOUTH + rx * LANE, z1: q.z - fz * MOUTH + rz * LANE, len: e.len - MOUTH * 2, stop };
    lanes.push(l); p.out.push(l.id); q.in.push(l.id); if (stop) q.stops.push(l.heading);
  }
}

/** Points through a corner, from the end of one lane to the start of the next. */
export function turn(a, b, n = 8) {
  const ax = -Math.sin(a.heading), az = -Math.cos(a.heading), bx = -Math.sin(b.heading), bz = -Math.cos(b.heading), d = Math.hypot(b.x0 - a.x1, b.z0 - a.z1) * 0.39, out = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, u = 1 - t, k0 = u * u * u, k1 = 3 * u * u * t, k2 = 3 * u * t * t, k3 = t * t * t;
    out.push([k0 * a.x1 + k1 * (a.x1 + ax * d) + k2 * (b.x0 - bx * d) + k3 * b.x0, k0 * a.z1 + k1 * (a.z1 + az * d) + k2 * (b.z0 - bz * d) + k3 * b.z0]);
  }
  return out;
}

/** The lanes a car may take at the end of this one. No U-turns. */
export const choices = (roads, lane) => roads.nodes[lane.to].out.map((i) => roads.lanes[i]).filter((l) => l.to !== lane.from);

/** True when someone standing at (px, pz) can't see a car at (x, z): far off, or a house is in the way. */
export function hidden(S, x, z, px, pz) {
  const d = Math.hypot(x - px, z - pz); if (d > 1300) return true; if (d < 160) return false;
  for (const l of S.lots) {
    if (!l.inner) continue; const m = l.house.main, r = Math.min(m.x1 - m.x0, m.z1 - m.z0) / 2 - 3, cx = l.x, cz = l.z + l.side * Math.abs((m.z0 + m.z1) / 2);
    const t = ((cx - px) * (x - px) + (cz - pz) * (z - pz)) / (d * d); if (t < 0.03 || t > 0.97) continue;
    if (Math.hypot(px + (x - px) * t - cx, pz + (z - pz) * t - cz) < r) return true;
  }
  return false;
}

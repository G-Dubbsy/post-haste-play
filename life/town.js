// life/town.js — what the living things need to know about the street: where the road, walks,
// doors and driveways are, what is solid, and how to get from A to B without walking through
// a house. Reads the street's plain data, never changes it. No three.js.
import { makeRng } from '../shared/rng.js';
import { roadOf } from '../gen/ways.js';

export const ROAD = 15, WALK0 = 21, WALK1 = 26, WALK = 23.5, CURB = 0.45, LANE = 4;
export const TAU = Math.PI * 2;
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const wrap = (a) => a - TAU * Math.round(a / TAU);
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** Heading to look from a toward b. 0 faces -z. */
export const headTo = (dx, dz) => Math.atan2(-dx, -dz);
export const toward = (a, b, max) => a + clamp(wrap(b - a), -max, max);
export function stream(seed, name) { let h = 2166136261; const s = `${seed}/${name}`; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15; return makeRng(h >>> 0); }
export function lotToWorld(lot, x, z) { const c = Math.cos(lot.rot), s = Math.sin(lot.rot); return [lot.x + x * c + z * s, lot.z - x * s + z * c]; }

/** How far a point is outside a solid (box {x,z,hx,hz,rot} or circle {x,z,r}). Below 0 = inside. */
export function gapTo(o, x, z) {
  const dx = x - o.x, dz = z - o.z; if (o.r !== undefined) return Math.hypot(dx, dz) - o.r;
  const c = Math.cos(o.rot || 0), s = Math.sin(o.rot || 0), a = Math.abs(dx * c - dz * s) - o.hx, b = Math.abs(dx * s + dz * c) - o.hz;
  return a > 0 || b > 0 ? Math.hypot(Math.max(a, 0), Math.max(b, 0)) : Math.max(a, b);
}
/** Do two turned boxes overlap? pad grows both. */
export function boxesHit(a, b, pad = 0) {
  for (const [p, q] of [[a, b], [b, a]]) {
    const c = Math.cos(p.rot), s = Math.sin(p.rot), dx = q.x - p.x, dz = q.z - p.z, r = q.rot - p.rot, C = Math.abs(Math.cos(r)), S = Math.abs(Math.sin(r));
    if (Math.abs(dx * c - dz * s) > p.hx + q.hx * C + q.hz * S + pad || Math.abs(dx * s + dz * c) > p.hz + q.hx * S + q.hz * C + pad) return false;
  }
  return true;
}

export function makeTown(street) {
  const S = street, land = S.land, bend = land?.bend || (() => 0), height = land?.height || (() => 0);
  const cross = S.crosses.reduce((m, c) => (Math.abs(c - 216) < Math.abs(m - 216) ? c : m), S.crosses[0]);
  const place = land?.place || ((u, v) => ({ x: u, y: 0, z: v, rot: 0 }));
  const ways = S.areas && roadOf(S), onRoad = (x, z) => { if (ways && x > S.inner.u0 - 20 && x < S.inner.u1 + 20 && Math.abs(z) < S.inner.v1 + 20) return ways.d(x, z); const v = z - bend(x); return Math.min(...S.streets.map((s) => Math.abs(v - s)), ...S.crosses.map((c) => Math.abs(x - c))); };
  /** Height underfoot. Roads sit a curb lower. */
  const ground = (x, z) => height(x, z) - CURB * (1 - smooth(ROAD - 0.6, ROAD + 0.6, onRoad(x, z)));
  const driveGround = (x, z) => height(x, z) - CURB * (1 - smooth(ROAD - 2, ROAD + 5, onRoad(x, z)));   // cars take the curb as a ramp

  // ── The part people walk in ──
  const X0 = Math.max(-310, S.bounds ? S.bounds.x0 - 90 : -310), X1 = Math.min(330, S.bounds ? S.bounds.x1 + 60 : 330), Z0 = -190, Z1 = 190, CELL = 2;
  const solids = [...(S.solids || [])];
  const lots = S.lots.filter((l) => l.onMain && !l.unit && l.u > X0 && l.u < X1);      // nobody lives in the industrial buildings
  for (const l of lots) if (!l.near) for (const v of l.house.vols) { const [x, z] = lotToWorld(l, (v.x0 + v.x1) / 2, (v.z0 + v.z1) / 2); solids.push({ x, z, hx: (v.x1 - v.x0) / 2, hz: (v.z1 - v.z0) / 2, rot: l.rot, top: 20, tag: 'house' }); }

  // ── Doors and driveways ──
  const homeOf = (lot, i) => {
    const H = lot.house, P = H.porch, d = H.drive, wide = d.x1 - d.x0 > 15, cars = (lot.items || []).filter((it) => it.t === 'car');
    const at = (x, z) => lotToWorld(lot, x, z), dx = wide ? d.x0 + (d.x1 - d.x0) * 0.75 : (d.x0 + d.x1) / 2;
    const bent = Math.abs(bend(lot.u)) > 0.01 || (land?.slope && Math.abs(land.slope(lot.u)) > 1e-4);
    return { i, lot, side: lot.side, u: lot.u, v: lot.v, door: at(H.door.x, H.door.z), inside: at(H.door.x, H.door.z - 3.5), sill: at(H.door.x, H.door.z + 1.8), top: at(P.stair ?? H.door.x, P.z1 - 0.6), foot: at(P.stair ?? H.door.x, P.z1 + 3.4), out: wrap(lot.rot + Math.PI), porchY: P.y, doorCol: H.doorCol || '#5c3a26', porch: P,
      drive: { x: at(dx, 0)[0], lx: dx, z0: d.z0, depth: -d.z0 }, carThere: cars.length > 0, bent };
  }, homes = lots.map(homeOf);

  const town = { street: S, place, ground, driveGround, bend, height, onRoad, cross, homes, solids, box: { X0, X1, Z0, Z1 }, customer: homes.find((h) => h.lot === S.customer) || homes[0] };
  const main = makeNav(town, X0, X1, Z0, Z1, CELL); town.nav = main;
  for (const h of homes) h.ok = !h.bent && town.nav.open(...h.foot) && !!town.nav.path(...h.foot, h.foot[0], h.side * WALK, 'person');
  // The farm, the industrial yard and the company's shop are far outside the part people walk in. Each has its own door and its own piece of ground to walk on, made when somebody first asks for it.
  const sites = (S.sites || []).filter((l) => (l.field || l.works || l.shop || l.place) && !lots.includes(l)).map((lot) => { const m = 50, wide = 170 /* along the street: as far as somebody parks and walks over (curb, play/rayman.js) */, P = [[-1, m], [1, m], [-1, -lot.depth - m], [1, -lot.depth - m]].map(([a, z]) => lotToWorld(lot, a * (lot.w / 2 + wide), z)), xs = P.map((p) => p[0]), zs = P.map((p) => p[1]); return { lot, box: [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)], nav: null, home: null }; }); let stood = [];
  const open1 = (s) => { if (!s.nav) { s.home = homeOf(s.lot, -1); const own = s.lot.house.vols.map((v) => { const [x, z] = lotToWorld(s.lot, (v.x0 + v.x1) / 2, (v.z0 + v.z1) / 2); return { x, z, hx: (v.x1 - v.x0) / 2, hz: (v.z1 - v.z0) / 2, rot: s.lot.rot, tag: 'house' }; }); s.nav = makeNav({ ...town, solids: [...solids, ...own], homes: [s.home] }, ...s.box, CELL); s.nav.block(stood); s.home.ok = !!s.nav.nearest(...s.home.foot, 6); } return s; };
  const here = (x, z) => { if (x >= X0 && x <= X1 && z >= Z0 && z <= Z1) return main; for (const s of sites) if (x > s.box[0] && x < s.box[1] && z > s.box[2] && z < s.box[3]) return open1(s).nav; return main; };
  /** The ground that has both ends of a walk on it. */
  const both = (ax, az, bx, bz) => { const a = here(ax, az); if (a === here(bx, bz) && a !== main) return a; const on = (x, z, b) => x > b[0] && x < b[1] && z > b[2] && z < b[3], M = [X0, X1, Z0, Z1]; if (on(ax, az, M) && on(bx, bz, M)) return main; const s = sites.find((q) => on(ax, az, q.box) && on(bx, bz, q.box)); return s ? open1(s).nav : a; };
  if (sites.length) town.nav = { open: (x, z) => here(x, z).open(x, z), sight: (ax, az, ...r) => here(ax, az).sight(ax, az, ...r), nearest: (x, z, r) => here(x, z).nearest(x, z, r), path: (ax, az, bx, bz, ...r) => both(ax, az, bx, bz).path(ax, az, bx, bz, ...r), cost: (x, z) => here(x, z).cost(x, z), block(list) { stood = list; main.block(list); for (const s of sites) s.nav?.block(list); } };
  /** The home of a lot, also one out of town. */
  town.homeOf = (lot) => { const s = sites.find((q) => q.lot === lot); return s ? open1(s).home : homes.find((h) => h.lot === lot) || null; };
  return town;
}

/** A grid of where you can stand. Paths hug sidewalks for people, go straight for the dog. */
function makeNav(T, X0, X1, Z0, Z1, cell) {
  const W = Math.ceil((X1 - X0) / cell), H = Math.ceil((Z1 - Z0) / cell), N = W * H, hard = new Uint8Array(N), cost = new Float32Array(N), extra = new Uint8Array(N);
  const ix = (x) => Math.floor((x - X0) / cell), iz = (z) => Math.floor((z - Z0) / cell), cx = (i) => X0 + (i + 0.5) * cell, cz = (j) => Z0 + (j + 0.5) * cell;
  const stamp = (arr, o, pad, val) => { const r = (o.r ?? Math.hypot(o.hx, o.hz)) + pad + cell; for (let j = Math.max(0, iz(o.z - r)); j <= Math.min(H - 1, iz(o.z + r)); j++) for (let i = Math.max(0, ix(o.x - r)); i <= Math.min(W - 1, ix(o.x + r)); i++) if (gapTo(o, cx(i), cz(j)) < pad) arr[j * W + i] = val; };
  for (const o of T.solids) if (o.tag !== 'porch' && !o.pass && !o.cam) stamp(hard, o, 1.35, 1);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const x = cx(i), z = cz(j), r = T.onRoad(x, z); cost[j * W + i] = r < ROAD ? 4.5 : r > WALK0 && r < WALK1 ? 1 : r < WALK0 ? 2.6 : 3.2;
  }
  for (const h of T.homes) {                          // driveways and front paths are for walking on
    const d = h.lot.house.drive, [x, z] = lotToWorld(h.lot, (d.x0 + d.x1) / 2, (d.z0 + 5) / 2); stamp(cost, { x, z, hx: (d.x1 - d.x0) / 2, hz: (5 - d.z0) / 2, rot: h.lot.rot }, 0, 1.3);
    const P = h.lot.house.porch, sx = P.stair ?? h.lot.house.door.x, [a, b] = lotToWorld(h.lot, sx, (P.z1 + 3) / 2); stamp(cost, { x: a, z: b, hx: 1.6, hz: Math.abs(P.z1 - 3) / 2, rot: h.lot.rot }, 0, 1.2);
  }
  const at = (x, z) => { const i = ix(x), j = iz(z); return i < 0 || j < 0 || i >= W || j >= H ? -1 : j * W + i; };
  const open = (x, z) => { const k = at(x, z); return k >= 0 && !hard[k] && !extra[k]; };
  function sight(ax, az, bx, bz, wide = 0) {
    const L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(L / (cell * 0.5))); const px = L ? -(bz - az) / L * wide : 0, pz = L ? (bx - ax) / L * wide : 0;
    for (let k = 0; k <= n; k++) { const x = ax + (bx - ax) * k / n, z = az + (bz - az) * k / n; if (!open(x, z) || (wide && (!open(x + px, z + pz) || !open(x - px, z - pz)))) return false; }
    return true;
  }
  const nearest = (x, z, r = 16) => { if (open(x, z)) return [x, z]; let best = null, bd = 1e9; for (let a = -r; a <= r; a += cell) for (let b = -r; b <= r; b += cell) { const d = a * a + b * b; if (d < bd && open(x + a, z + b)) { bd = d; best = [x + a, z + b]; } } return best; };
  const g = new Float32Array(N), from = new Int32Array(N), seen = new Uint32Array(N); let run = 0;
  const heapK = new Int32Array(N * 4), heapF = new Float32Array(N * 4);
  function path(ax, az, bx, bz, who = 'dog', limit = 60000) {
    const A = nearest(ax, az), B = nearest(bx, bz); if (!A || !B) return null;
    if (who === 'dog' && sight(...A, ...B)) return [[ax, az], B];
    const s = at(...A), t = at(...B); run += 2; let n = 0, pops = 0; const tx = t % W, tz = (t / W) | 0, flat = who === 'dog';
    const push = (k, f) => { let i = n++; while (i) { const p = (i - 1) >> 1; if (heapF[p] <= f) break; heapF[i] = heapF[p]; heapK[i] = heapK[p]; i = p; } heapF[i] = f; heapK[i] = k; };
    const pop = () => { const k = heapK[0], f = heapF[--n], q = heapK[n]; let i = 0; for (;;) { let c = i * 2 + 1; if (c >= n) break; if (c + 1 < n && heapF[c + 1] < heapF[c]) c++; if (heapF[c] >= f) break; heapF[i] = heapF[c]; heapK[i] = heapK[c]; i = c; } heapF[i] = f; heapK[i] = q; return k; };
    const est = (k) => { const a = Math.abs((k % W) - tx), b = Math.abs(((k / W) | 0) - tz); return Math.max(a, b) + 0.414 * Math.min(a, b); };
    g[s] = 0; from[s] = -1; seen[s] = run; push(s, est(s));
    while (n && pops++ < limit && n < N * 4 - 10) {
      const k = pop(); if (k === t) { const pts = []; for (let q = t; q >= 0; q = from[q]) pts.push([cx(q % W), cz((q / W) | 0)]); pts.reverse(); if (pts.length < 2) return [[ax, az], B]; pts[0] = [ax, az]; pts[pts.length - 1] = B; return tidy(pts, flat); }
      if (seen[k] === run + 1) continue; seen[k] = run + 1; const i = k % W, j = (k / W) | 0;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
        if (!a && !b) continue; const p = i + a, q = j + b; if (p < 0 || q < 0 || p >= W || q >= H) continue; const m = q * W + p; if (hard[m] || extra[m] || seen[m] === run + 1) continue;
        if (a && b && (hard[j * W + p] || hard[q * W + i] || extra[j * W + p] || extra[q * W + i])) continue;
        const c = g[k] + (a && b ? 1.414 : 1) * (flat ? 1 + (cost[m] > 4 ? 0.6 : 0) : cost[m]); if (seen[m] !== run || c < g[m]) { g[m] = c; from[m] = k; seen[m] = run; push(m, c + est(m)); }
      }
    }
    return null;
  }
  /** Take the stair-steps out: skip points you can see past without leaving the good footing. */
  function tidy(p, flat) {
    const fee = (ax, az, bx, bz) => { const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / cell)); let c = 0; for (let k = 0; k <= n; k++) { const q = at(ax + (bx - ax) * k / n, az + (bz - az) * k / n); c += q < 0 ? 9 : cost[q]; } return c / (n + 1) * Math.hypot(bx - ax, bz - az); };
    const cum = [0]; for (let i = 1; i < p.length; i++) cum.push(cum[i - 1] + fee(...p[i - 1], ...p[i])); const out = [p[0]]; let i = 0;
    while (i < p.length - 1) { let j = i + 1; for (let k = Math.min(p.length - 1, i + 60); k > i + 1; k--) if (sight(...p[i], ...p[k], 0.8) && (flat || fee(...p[i], ...p[k]) <= (cum[k] - cum[i]) * 1.04 + 0.5)) { j = k; break; } out.push(p[j]); i = j; }
    return out;
  }
  return { open, sight, nearest, path, cost: (x, z) => { const k = at(x, z); return k < 0 ? 9 : cost[k]; },
    /** Things that were not there when the street was made: fence, truck, piles. Replaces the last set. */
    block(list) { extra.fill(0); for (const o of list) stamp(extra, o, 1.1, 1); } };
}

/** A line to follow: corners rounded, a point every 2 ft. pts = [[u, v, radius], ...] on paper. */
export function makeLine(T, pts, { drive = true } = {}) {
  const raw = []; const add = (u, v) => raw.push([u, v]);
  for (let i = 0; i < pts.length; i++) {
    const [u, v, r] = pts[i]; if (i === 0 || i === pts.length - 1 || !r) { add(u, v); continue; }
    const [a, b] = pts[i - 1], [c, d] = pts[i + 1]; let ax = a - u, az = b - v, bx = c - u, bz = d - v; const la = Math.hypot(ax, az), lb = Math.hypot(bx, bz); ax /= la; az /= la; bx /= lb; bz /= lb;
    const t = Math.min(r, la * 0.98, lb * 0.98), n = 10;      // smooth corner: quarter turns here are all close to square
    for (let k = 0; k <= n; k++) { const q = k / n, p = 1 - q, w = 0.5523; const P0 = [u + ax * t, v + az * t], P1 = [u + ax * t * (1 - w), v + az * t * (1 - w)], P2 = [u + bx * t * (1 - w), v + bz * t * (1 - w)], P3 = [u + bx * t, v + bz * t]; add(p * p * p * P0[0] + 3 * p * p * q * P1[0] + 3 * p * q * q * P2[0] + q * q * q * P3[0], p * p * p * P0[1] + 3 * p * p * q * P1[1] + 3 * p * q * q * P2[1] + q * q * q * P3[1]); }
  }
  const step = 2, X = [], Z = [], H = [], K = []; let left = 0, total = 0;
  for (let i = 1; i < raw.length; i++) { const L = Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]); if (L < 1e-6) continue; let d = left; for (; d <= L; d += step) { const q = T.place(lerp(raw[i - 1][0], raw[i][0], d / L), lerp(raw[i - 1][1], raw[i][1], d / L)); X.push(q.x); Z.push(q.z); } left = d - L; total += L; }
  const n = X.length; for (let i = 0; i < n; i++) { const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1); let h = headTo(X[b] - X[a], Z[b] - Z[a]); if (i) h = H[i - 1] + wrap(h - H[i - 1]); H.push(h); }
  for (let i = 0; i < n; i++) K.push((H[Math.min(n - 1, i + 1)] - H[Math.max(0, i - 1)]) / (2 * step));
  void drive; void total;
  return { n, len: (n - 1) * step, at(s, o = {}) { const t = s / step, i = clamp(Math.floor(t), 0, n - 2), f = t - i; o.x = X[i] + (X[i + 1] - X[i]) * f; o.z = Z[i] + (Z[i + 1] - Z[i]) * f; const g = clamp(f, 0, 1); o.h = H[i] + (H[i + 1] - H[i]) * g; o.k = K[i] + (K[i + 1] - K[i]) * g; return o; },
    /** Along-the-line distance of the closest point, looking from s0 to s1. */
    find(x, z, s0 = 0, s1 = 1e9) { let b = 1e9, at = 0; for (let i = Math.max(0, Math.floor(s0 / step)); i < Math.min(n, s1 / step + 1); i++) { const d = (X[i] - x) ** 2 + (Z[i] - z) ** 2; if (d < b) { b = d; at = i; } } return { s: at * step, d: Math.sqrt(b) }; } };
}

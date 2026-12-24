// actors/collide.js — what you bump into. Same shapes as the street's S.solids:
//   box    { x, z, hx, hz, rot, top, tag }     half sizes, turned by rot like rotation.y
//   circle { x, z, r, top, tag }
// Anything lower than 0.6 ft is stepped over. Pushing out the short way means you always slide, never stick.

import { riseAt } from '../shared/rise.js';
const LOOSE = /^(yard(?!fence|gate|old)|traffic|delivery|truck|trailer|auger|loader|ex$|gear|bin|tree|pole|sign|hydrant)/, CELL = 24, key = (i, j) => i * 73856093 ^ j * 19349663;

/** y(x, z): height of the ground there. Only for drawing; everything moves on the flat. */
export function makeCollider(solids = [], y = () => 0) {
  const api = { /** The hill under a spot, and how steep (play/place.js), when there are hills. */ hill: null, grade: null }, grid = new Map(), where = new Map();
  let stamp = 0; const seen = new Map();
  function add(s) {
    const c = Math.abs(Math.cos(s.rot || 0)), n = Math.abs(Math.sin(s.rot || 0)), ex = s.r ?? s.hx * c + s.hz * n, ez = s.r ?? s.hx * n + s.hz * c, ks = [];
    for (let i = Math.floor((s.x - ex - 5) / CELL); i <= Math.floor((s.x + ex + 5) / CELL); i++) for (let j = Math.floor((s.z - ez - 5) / CELL); j <= Math.floor((s.z + ez + 5) / CELL); j++) { const k = key(i, j); (grid.get(k) || grid.set(k, new Set()).get(k)).add(s); ks.push(k); }
    where.set(s, ks); return s;
  }
  function remove(s) { for (const k of where.get(s) || []) grid.get(k)?.delete(s); where.delete(s); seen.delete(s); }
  solids.forEach(add);

  const out = { x: 0, z: 0, hit: null, nx: 0, nz: 0, depth: 0 };
  /** Move a circle of radius r (5 ft at most) out of everything it overlaps. skip: a solid, or fn(solid) -> true, to ignore. */
  function slide(x, z, r, skip = null) {
    out.hit = null; out.nx = out.nz = out.depth = 0;
    const list = grid.get(key(Math.floor(x / CELL), Math.floor(z / CELL)));
    if (list) for (let pass = 0; pass < 4; pass++) {
      let moved = false;
      for (const s of list) {
        if (s === skip || s.off || (s.top ?? 9) < 0.6 || (typeof skip === 'function' && skip(s))) continue;
        let nx, nz, d; const dx = x - s.x, dz = z - s.z;
        if (s.r != null) { const l = Math.hypot(dx, dz); d = s.r + r - l; if (d <= 0) continue; if (l > 1e-6) { nx = dx / l; nz = dz / l; } else { nx = 1; nz = 0; } }
        else {
          const c = Math.cos(s.rot || 0), n = Math.sin(s.rot || 0), lx = dx * c - dz * n, lz = dx * n + dz * c;
          const qx = Math.max(-s.hx, Math.min(s.hx, lx)), qz = Math.max(-s.hz, Math.min(s.hz, lz)); let ax = lx - qx, az = lz - qz; const l = Math.hypot(ax, az);
          if (l > r) continue;
          if (l > 1e-6) { d = r - l; ax /= l; az /= l; } else { const px = s.hx - Math.abs(lx), pz = s.hz - Math.abs(lz); if (px < pz) { ax = Math.sign(lx) || 1; az = 0; d = px + r; } else { ax = 0; az = Math.sign(lz) || 1; d = pz + r; } }
          nx = ax * c + az * n; nz = -ax * n + az * c; if (d <= 0) continue;
        }
        x += nx * d; z += nz * d; moved = true;
        if (d > out.depth) { out.hit = s; out.nx = nx; out.nz = nz; out.depth = d; }
      }
      if (!moved) break;
    }
    out.x = x; out.z = z; return out;
  }

  /** How far along a to b (0..1) a ball of radius pad can go before it meets something solid. Thin things are ignored. */
  function ray(ax, ay, az, bx, by, bz, pad = 0.35, skip = null) {
    let best = 1; stamp++;
    const L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(L / (CELL / 2)));
    for (let k = 0; k <= n; k++) {
      const gx = ax + (bx - ax) * k / n, gz = az + (bz - az) * k / n, list = grid.get(key(Math.floor(gx / CELL), Math.floor(gz / CELL)));
      if (list) for (const s of list) {
        if (seen.get(s) === stamp || s === skip || s.off || (typeof skip === 'function' && skip(s))) continue; seen.set(s, stamp);
        if ((s.r != null && s.r < 1.6) || (s.r == null && Math.min(s.hx, s.hz) < 0.25 && s.top < 7)) continue;
        const c = Math.cos(s.rot || 0), q = Math.sin(s.rot || 0), hx = (s.r ?? s.hx) + pad, hz = (s.r ?? s.hz) + pad, top = (s.top ?? 9) + pad + (api.hill ? api.hill(s.x, s.z) : 0) + riseAt(s.x, s.z);
        const ox = (ax - s.x) * c - (az - s.z) * q, oz = (ax - s.x) * q + (az - s.z) * c, dx = (bx - ax) * c - (bz - az) * q, dz = (bx - ax) * q + (bz - az) * c, dy = by - ay;
        let t0 = 0, t1 = 1, ok = true;
        for (const [o, d, lo, hi] of [[ox, dx, -hx, hx], [oz, dz, -hz, hz], [ay, dy, -99, top]]) {
          if (Math.abs(d) < 1e-9) { if (o < lo || o > hi) { ok = false; break; } continue; }
          let a = (lo - o) / d, b = (hi - o) / d; if (a > b) [a, b] = [b, a]; t0 = Math.max(t0, a); t1 = Math.min(t1, b); if (t0 > t1) { ok = false; break; }
        }
        if (ok && t0 > 1e-4 && t0 < best) best = t0;
      }
    }
    return best;
  }
  /** The first standing box the line from a to b goes through that counts(s) says yes to. out: one that a is in already doesn't count, out of it he may. */
  function through(ax, az, bx, bz, counts, out = false) {
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 4)); let done = null;
    for (let k = 0; k <= n; k++) {
      const g = key(Math.floor((ax + (bx - ax) * k / n) / CELL), Math.floor((az + (bz - az) * k / n) / CELL)); if (g === done) continue; done = g; const list = grid.get(g);
      if (list) for (const s of list) {
        if (s.r != null || s.off || !counts(s)) continue; const c = Math.cos(s.rot || 0), q = Math.sin(s.rot || 0), ox = (ax - s.x) * c - (az - s.z) * q, oz = (ax - s.x) * q + (az - s.z) * c; let t0 = 0, t1 = 1, ok = !(out && Math.abs(ox) < s.hx && Math.abs(oz) < s.hz);
        if (ok) for (const [o, d, h] of [[ox, (bx - ax) * c - (bz - az) * q, s.hx], [oz, (bx - ax) * q + (bz - az) * c, s.hz]]) { if (Math.abs(d) < 1e-9) { if (Math.abs(o) > h) { ok = false; break; } continue; } const a = (-h - o) / d, b = (h - o) / d; t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b)); if (t0 > t1) { ok = false; break; } }
        if (ok) return s;
      }
    }
    return null;
  }
  /** A step from a to b: the fence, wall or house it goes right through, or null. Never a machine: that moves. skip as in slide. */
  const crosses = (ax, az, bx, bz, skip = null) => through(ax, az, bx, bz, (s) => (s.top ?? 9) >= 2.5 && s.tag !== 'car' && !LOOSE.test(s.tag || '') && !(skip && skip(s)));
  /** Is there a fence or a wall between a and b, for reaching over or working there? What rolls away, lies loose or grows doesn't count. */
  const wall = (s) => (s.top ?? 9) >= 2 && !LOOSE.test(s.tag || ''), cross = (ax, az, bx, bz) => !!through(ax, az, bx, bz, wall, true);
  /** True when a circle fits here. */
  const free = (x, z, r, skip) => { slide(x, z, r, skip); return !out.hit; };
  return Object.assign(api, { add, remove, slide, ray, crosses, free, cross, y });
}

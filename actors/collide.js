// actors/collide.js — what you bump into. Same shapes as the street's S.solids:
//   box    { x, z, hx, hz, rot, top, tag }     half sizes, turned by rot like rotation.y
//   circle { x, z, r, top, tag }
// Anything lower than 0.6 ft is stepped over. Pushing out the short way means you always slide, never stick.

const MOVES = /^(car|traffic|truck|trailer|auger|loader|ex|delivery|yardthing|bin|yardrig)$/, CELL = 24, key = (i, j) => i * 73856093 ^ j * 19349663;

/** y(x, z): height of the ground there. Only for drawing; everything moves on the flat. */
export function makeCollider(solids = [], y = () => 0) {
  const grid = new Map(), where = new Map();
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
        const c = Math.cos(s.rot || 0), q = Math.sin(s.rot || 0), hx = (s.r ?? s.hx) + pad, hz = (s.r ?? s.hz) + pad, top = (s.top ?? 9) + pad;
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
  /** The first standing thing a step from a to b goes right through: a fence, a wall, a house. Never a machine: that moves. skip as in slide. */
  function crosses(ax, az, bx, bz, skip = null) {
    const L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(L / (CELL / 2)));
    for (let k = 0; k <= n; k++) {
      const list = grid.get(key(Math.floor((ax + (bx - ax) * k / n) / CELL), Math.floor((az + (bz - az) * k / n) / CELL)));
      if (list) for (const s of list) {
        if (s.r != null || s.off || (s.top ?? 9) < 2.5 || MOVES.test(s.tag || '') || (skip && skip(s))) continue; const c = Math.cos(s.rot || 0), q = Math.sin(s.rot || 0); let t0 = 0, t1 = 1, ok = true;
        for (const [o, d, h] of [[(ax - s.x) * c - (az - s.z) * q, (bx - ax) * c - (bz - az) * q, s.hx], [(ax - s.x) * q + (az - s.z) * c, (bx - ax) * q + (bz - az) * c, s.hz]]) { if (Math.abs(d) < 1e-9) { if (Math.abs(o) > h) { ok = false; break; } continue; } const a = (-h - o) / d, b = (h - o) / d; t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b)); if (t0 > t1) { ok = false; break; } }
        if (ok) return s;
      }
    }
    return null;
  }
  /** True when a circle fits here. */
  const free = (x, z, r, skip) => { slide(x, z, r, skip); return !out.hit; };
  /** Is there a fence or a wall between a and b, at the height of a man? What rolls away, lies loose or grows doesn't count. */
  const MOVES = /^(yard(?!fence|gate|old)|traffic|delivery|truck|trailer|auger|loader|ex$|gear|bin|tree|pole|sign|hydrant)/;
  function cross(ax, az, bx, bz) {
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 4)); let done = 0;
    for (let k = 0; k <= n; k++) {
      const g = key(Math.floor((ax + (bx - ax) * k / n) / CELL), Math.floor((az + (bz - az) * k / n) / CELL)); if (k && g === done) continue; done = g;
      for (const s of grid.get(g) || []) {
        if (s.r != null || s.off || (s.top ?? 9) < 2 || MOVES.test(s.tag || '')) continue;
        const c = Math.cos(s.rot || 0), q = Math.sin(s.rot || 0), ox = (ax - s.x) * c - (az - s.z) * q, oz = (ax - s.x) * q + (az - s.z) * c, dx = (bx - ax) * c - (bz - az) * q, dz = (bx - ax) * q + (bz - az) * c; let t0 = 0, t1 = 1, ok = true;
        if (Math.abs(ox) < s.hx && Math.abs(oz) < s.hz) continue;                 // he stands in it already: out he may
        for (const [o, d, h] of [[ox, dx, s.hx], [oz, dz, s.hz]]) {
          if (Math.abs(d) < 1e-9) { if (Math.abs(o) > h) ok = false; continue; }
          const a = (-h - o) / d, b = (h - o) / d; t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b)); if (t0 > t1) ok = false;
        }
        if (ok) return true;
      }
    }
    return false;
  }
  return { add, remove, slide, ray, crosses, free, cross, y };
}

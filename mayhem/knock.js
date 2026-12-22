// mayhem/knock.js: the rules for hitting things and people. Plain numbers, no three.js, so node can check it (dev/knock-check.mjs).
//   tierOf(speed, level, foot)   'aside' | 'bump' | 'launch': what happens to a grown-up you drive (or run) into
//   makeTab({ fine, tell })      the bill: a few dollars a thing, a small sorry for a person, never more than CAP on a Project
//   makeGuard({ open })          the dog and the kids: always out of the way, whatever comes and from wherever
// Speeds are ft/s (15 is about 10 mph). Numbers to tune after playing are all up here.

const { sin, cos, abs, min, max, hypot, sqrt, atan2, PI } = Math, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), wrap = (a) => atan2(sin(a), cos(a));

/** Slower than bump: they step aside. Slower than launch: down on their behind. Faster: up and away. Calm: everybody always gets clear. */
export const SCALE = { calm: { bump: Infinity, launch: Infinity }, some: { bump: 7, launch: 28 }, full: { bump: 5, launch: 17 } };
export const FOOT = { bump: 12.5, launch: Infinity };                          // on foot you can only sit somebody down, and only at a run
export const COST = { bin: 3, bins: 3, mailbox: 8, sign: 6, rainbarrel: 5, composter: 4, birdbath: 8, bbq: 9, table: 7, lounger: 4, chairs: 4, planter: 5, ball: 0, wheelbarrow: 4, kidpool: 5, bike: 6 }, SORRY = { bump: 2, launch: 5 }, CAP = 150;
export const scaleOf = (level) => (level <= 0 ? SCALE.calm : level < 0.8 ? SCALE.some : SCALE.full);
export function tierOf(speed, level, foot = false) { const s = scaleOf(level), v = abs(speed), b = foot ? max(s.bump, FOOT.bump) : s.bump, l = foot ? FOOT.launch : s.launch; return v < b ? 'aside' : v < l ? 'bump' : 'launch'; }
/** How he leaves the ground: ux, uz is the way it is going, side -1 or 1 the way he falls off it. */
export function throwOf(tier, speed, level, ux, uz, side = 1) {
  const v = abs(speed), far = tier === 'launch' ? min(46, v * 0.95 + 4) * (level < 0.8 ? 0.8 : 1) : min(13, 4 + v * 0.42), off = tier === 'launch' ? 3 + v * 0.1 : 3 + v * 0.12, up = tier === 'launch' ? min(level < 0.8 ? 15 : 23, 8 + v * 0.3) : 5 + min(3, v * 0.1);
  return [ux * far - uz * side * off, up, uz * far + ux * side * off];
}

// ── The bill ──
/** tell({ who, cost, people, things }): once the crashing stops for a moment, all of it in one go. */
export function makeTab({ fine = () => {}, tell = () => {} } = {}) {
  const T = { sorry: 0, things: 0, cost: 0, by: {} }, paid = new Set(), due = new Map();
  const mine = (id) => (T.by[id] ||= { sorry: 0, things: 0 });
  function add(who, cost, kind) { const c = min(cost, max(0, CAP - T.cost)); T.cost += c; if (c) fine(c); const d = due.get(who) || { who, cost: 0, people: 0, things: 0, quiet: 0, old: 0 }; d.cost += c; d[kind]++; d.quiet = 0.7; due.set(who, d); return c; }
  return {
    T,
    /** The next Project starts with an empty bill. What was paid for stays paid for. */
    reset() { T.sorry = T.things = T.cost = 0; for (const k in T.by) delete T.by[k]; },
    /** One thing is paid for once, however often it gets kicked after that. */
    thing(who, id, kind) { if (!who || paid.has(id)) return 0; paid.add(id); T.things++; mine(who).things++; return add(who, COST[kind] ?? 4, 'things'); },
    person(who, tier) { if (!who || !SORRY[tier]) return 0; T.sorry++; mine(who).sorry++; return add(who, SORRY[tier], 'people'); },
    step(dt) { for (const [k, d] of due) { d.quiet -= dt; d.old += dt; if (d.quiet <= 0 || d.old > 2.2) { due.delete(k); tell(d); } } },
  };
}
export const billText = (d) => { const c = d.cost ? ` -$${d.cost}` : ''; return d.people > 1 ? `Sorry! Sorry!${c}` : d.people ? `Sorry!${c}` : d.things > 1 ? `Sorry about the mess${c}` : c ? `Oops.${c}` : ''; };

// ── Boxes on the move ── { x, z, h, hx, hz } or { x, z, r }. rx, rz: how far a point is from the box, and the way out.
const out = { gap: 0, nx: 0, nz: 0 };
/** Distance from (x, z) to the box (below zero inside it), and the short way out. */
export function gapOf(b, x, z, bx = b.x, bz = b.z, bh = b.h || 0) {
  const dx = x - bx, dz = z - bz; if (b.r !== undefined) { const l = hypot(dx, dz) || 1e-6; out.gap = l - b.r; out.nx = dx / l; out.nz = dz / l; return out; }
  const c = cos(bh), s = sin(bh), lx = dx * c - dz * s, lz = dx * s + dz * c, ax = abs(lx) - b.hx, az = abs(lz) - b.hz; let nx, nz;
  if (ax > 0 && az > 0) { const l = hypot(ax, az); out.gap = l; nx = ax / l * (lx < 0 ? -1 : 1); nz = az / l * (lz < 0 ? -1 : 1); } else if (ax > az) { out.gap = ax; nx = lx < 0 ? -1 : 1; nz = 0; } else { out.gap = az; nx = 0; nz = lz < 0 ? -1 : 1; }
  out.nx = nx * c + nz * s; out.nz = -nx * s + nz * c; return out;
}
/** Remembers where every box was a step ago, so it knows how fast each one really goes: turning, sliding, backing up, towed. */
export function makeMovers() {
  const was = new Map(); let n = 0;
  return (list, dt) => {
    n++; for (const b of list) { const q = was.get(b.id); if (q && dt > 0) { b.vx = (b.x - q.x) / dt; b.vz = (b.z - q.z) / dt; b.w = b.r === undefined ? wrap((b.h || 0) - q.h) / dt : 0; if (hypot(b.vx, b.vz) > 110) b.vx = b.vz = b.w = 0; } else if (b.vx === undefined || !q) { b.vx ||= 0; b.vz ||= 0; b.w ||= 0; } b.v = hypot(b.vx, b.vz); was.set(b.id, { x: b.x, z: b.z, h: b.h || 0, n }); }
    for (const [k, q] of was) if (q.n !== n) was.delete(k); return list;
  };
}

// ── Never hit ──
const LOOK = 0.9, STEPS = 9, AIR = 1.1, KEEP = 0.35, RING = 20, OUT = 14;      // seconds ahead, looks in that time, feet it likes to have, feet it always has, ft/s back out of a wall's edge
/** open(x, z): can it stand there. guard(dt, movers, beings): moves every being out of the way. Clear of the boxes comes first: a shove may leave
 *  one in a spot open() says no to, and from there it runs back out over a few steps instead of blinking there.
 *  being: { at: { x, z, h, v }, r, top: fastest it can go, mem: {} kept between steps, look: false = no looking ahead, ahead: seconds it sees one coming (LOOK) } */
export function makeGuard({ open = () => true } = {}) {
  const stat = { saves: 0, jump: 0, last: 0 }, hard = new Set();                // hard: whatever had to shove somebody aside this step. It should stop
  const near = (m, a, r, ahead) => { const R = (m.r ?? hypot(m.hx, m.hz)) + r + AIR + m.v * ahead + 2; return abs(a.x - m.x) < R && abs(a.z - m.z) < R; };
  /** Is this spot clear of every box? */
  const clear = (list, x, z, r) => { for (const m of list) if (gapOf(m, x, z).gap < r + KEEP) return false; return true; };
  function one(dt, movers, b) {
    const a = b.at, r = b.r, M = b.mem, x0 = a.x, z0 = a.z, ahead = b.ahead || LOOK, looks = b.ahead ? Math.ceil(ahead * STEPS / LOOK) : STEPS, list = movers.filter((m) => (m.v > 0.4 || !m.car) && near(m, a, r, ahead)); if (M.cool > 0) M.cool -= dt; if (!list.length) { M.from = null; M.shoved = false; return false; }
    let hit = null, tt = 9; if (b.look !== false) for (const m of list) if (m.v > 0.4) for (let k = 0; k <= looks; k++) { const t = k / looks * ahead; if (t >= tt) break; if (gapOf(m, a.x, a.z, m.x + m.vx * t, m.z + m.vz * t, (m.h || 0) + m.w * t).gap < r + AIR) { hit = m; tt = t; break; } }
    if (hit && dt > 0) {
      const m = hit, rx = a.x - m.x, rz = a.z - m.z; let ux = m.vx + rz * m.w, uz = m.vz - rx * m.w, l = hypot(ux, uz); if (l < 0.5) { ux = m.vx; uz = m.vz; l = hypot(ux, uz) || 1; } ux /= l; uz /= l;   // the way this end of it is going
      const nx = -uz, nz = ux, lat = rx * nx + rz * nz, c = cos(m.h || 0), s = sin(m.h || 0), wide = m.r ?? m.hx * abs(nx * c - nz * s) + m.hz * abs(nx * s + nz * c), needs = (k) => wide + r + AIR + 0.4 - lat * k, can = (k) => { const d = needs(k); for (const q of [0.5, 1]) if (!open(a.x + nx * k * d * q, a.z + nz * k * d * q)) return false; return true; };
      if (M.from !== m.id || !(M.cool > 0)) { const k = lat < 0 ? -1 : 1; M.side = can(k) || !can(-k) ? k : -k; M.from = m.id; } M.cool = 0.35; const k = M.side, need = max(0, needs(k)), go = clamp(need / max(0.1, tt * 0.8), 8, b.top || 30);
      let ok = false; for (const f of [0, 0.6, 1.4, 4]) { const q = hypot(1, f), dx = (nx * k + ux * f) / q, dz = (nz * k + uz * f) / q, x = a.x + dx * go * dt, z = a.z + dz * go * dt; if (!open(x, z) && open(a.x, a.z)) continue; a.x = x; a.z = z; const d = wrap(atan2(-dx, -dz) - (a.h || 0)); a.h = wrap((a.h || 0) + clamp(d, -14 * dt, 14 * dt)); a.v = max(a.v || 0, min(go, 20)); ok = true; break; } void ok; M.scare = 0.6; stat.saves++;      // sideways, or running ahead of it when there's a wall
    }
    // whatever happened: never inside, not even by an inch
    if (!clear(list, a.x, a.z, r)) {
      for (let i = 0; i < 4; i++) { let done = true; for (const m of list) { const g = gapOf(m, a.x, a.z); if (g.gap < r + KEEP) { const d = r + KEEP - g.gap + 0.01; if (d > 0.5) hard.add(m); a.x += g.nx * d; a.z += g.nz * d; done = false; } } if (done) break; }
      if (!clear(list, a.x, a.z, r)) { let best = null, any = null; for (let d = 0.5; d < 30 && !best; d += 0.5) for (let i = 0; i < RING; i++) { const q = i / RING * PI * 2, x = x0 + cos(q) * d, z = z0 + sin(q) * d; if (!clear(movers, x, z, r)) continue; any ||= [x, z]; if (open(x, z)) { best = [x, z]; break; } } const p = best || any; if (p) { a.x = p[0]; a.z = p[1]; } }
      // shoved over the edge of a wall or a fence: clear of everything, so it stays this step and runs out below. One that was already there went of its own accord
      else if (b.look !== false && !open(a.x, a.z) && open(x0, z0)) M.shoved = true;
      M.scare = 0.6; stat.last++;
    }
    if (M.shoved && dt > 0) {
      if (open(a.x, a.z)) M.shoved = false;
      else { let found = false; for (let d = 0.5; d < 20 && !found; d += 0.5) for (let i = 0; i < RING && !found; i++) { const q = i / RING * PI * 2, x = a.x + cos(q) * d, z = a.z + sin(q) * d; if (!open(x, z) || !clear(movers, x, z, r)) continue; const k = min(1, OUT * dt / d), nx = a.x + (x - a.x) * k, nz = a.z + (z - a.z) * k; if (clear(list, nx, nz, r)) { a.x = nx; a.z = nz; } found = true; } }
    }
    stat.jump = max(stat.jump, hypot(a.x - x0, a.z - z0)); return a.x !== x0 || a.z !== z0;
  }
  return { stat, hard, step(dt, movers, beings) { let n = 0; hard.clear(); for (const b of beings) if (one(dt, movers, b)) n++; return n; } };
}
/** A flying thing goes round them instead: p { x, z, vx, vz } of half width r. True when it had to. */
export function turnAway(p, r, beings) {
  let hit = false; for (const b of beings) { const a = b.at, dx = p.x - a.x, dz = p.z - a.z, R = r + b.r + 0.5, d = hypot(dx, dz); if (d >= R) continue; const nx = d > 1e-4 ? dx / d : 1, nz = d > 1e-4 ? dz / d : 0; p.x = a.x + nx * (R + 0.02); p.z = a.z + nz * (R + 0.02); const into = p.vx * nx + p.vz * nz; if (into < 0) { p.vx -= nx * into * 1.35; p.vz -= nz * into * 1.35; } hit = true; } return hit;
}
/** The most a machine may do with somebody lying gap feet ahead: it stops, always. */
export const mostFor = (gap) => sqrt(max(0, 2 * 55 * (gap - 2.4)));

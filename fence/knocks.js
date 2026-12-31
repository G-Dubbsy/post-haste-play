// fence/knocks.js — what the machine runs into in the yard that belongs to the fence: standing posts, the string, open
// holes, dirt piles. The post pounder leaves the string alone, and a machine that stands still for a post (still) knocks nothing. The house, the trees and the gnomes are the world's. Runs where the machine is driven. No three.js.
import { fwd, headingOf } from './model.js';
import { sideClear } from './old.js';

const { hypot, abs, min, max, sin, cos, sign } = Math;
/** With the post pounder on: seconds clear of a post before touching it counts as another knock. */ const AGAIN = 2.5;

/** free(x, z, r): does the machine fit there. */
export function makeKnocks(f, { emit, free = null, hx: HX = 1.75, hz: HZ = 2.6 }) {
  const hot = new Map(); let t = 0, stuck = 0, px = 0, pz = 0; const fresh = (k, s = 0.8) => { const w = hot.get(k) ?? -9; hot.set(k, t); return t - w > s; };
  /** Push a post over some more, away from what hit it. */
  function shove(p, dx, dz, deg) {
    const [lx, lz] = fwd(p.leanDir), a = p.lean; let x = lx * a + dx * deg, z = lz * a + dz * deg; const l = hypot(x, z) || 1, m = min(14, l); p.lean = m; p.leanDir = headingOf(x / l, z / l); p.knocked = (p.knocked || 0) + 1;
    if (p.state === 'set') { p.setQ = (p.setQ ?? 1) * 0.82; p.q = 0.3 * (p.digQ ?? p.setQ) + 0.7 * p.setQ; }
  }
  /** With the post pounder on he works right at his own posts: he is never shut in between two of them. over: the ones he may go over, crooked as they are then: one that came up under him, and with no way out ahead or back the one he pushes on. */
  const over = new Set(); let held = 0, hx1 = 0, hz1 = 0, hh1 = 0;
  /** Is there less than three feet to go, ahead and back together? */
  const shutIn = (s) => { const c = cos(s.heading), n = sin(s.heading), no = (d) => { const x = s.x - n * d, z = s.z - c * d; return f.posts.some((p) => { if ((p.state !== 'post' && p.state !== 'set') || over.has(p)) return false; const dx = p.x - x, dz = p.z - z; return abs(dx * c - dz * n) < HX + 0.1 && abs(dx * n + dz * c) < HZ + 0.1; }) || (!!f.rigFits && !f.rigFits(x, z, s.heading)); }; for (let a = 0.25; a < 3; a += 0.25) if (no(a) && no(a - 3)) return true; return false; };
  function step(dt, auger, on, input = null) {
    t += dt; const s = auger.state, b = auger.bit, c = cos(s.heading), n = sin(s.heading), [fx, fz] = fwd(s.heading), loc = (x, z) => { const dx = x - s.x, dz = z - s.z; return [dx * c - dz * n, dx * n + dz * c]; };
    const across = (sd) => { const d = (s.x - sd.ax) * sd.nx + (s.z - sd.az) * sd.nz + 0.22, k = (s.x - sd.ax) * sd.ux + (s.z - sd.az) * sd.uz, w = abs(sd.nx * c - sd.nz * n) * HX + abs(sd.nx * fx + sd.nz * fz) * HZ; return abs(d) < w - 0.1 && k > -2 && k < sd.len + 2; };
    for (const sd of f.sides) if (sd.down > 0 && !(on && across(sd))) sd.down = max(0, sd.down - dt);        // somebody ties it back up
    if (!on || b.depth > 0.05 || auger.still) { stuck = 0; px = s.x; pz = s.z; return; }
    if (auger.pounds) { if (hypot(s.x - hx1, s.z - hz1) + abs(s.heading - hh1) > 0.25 || !(abs(input?.my || 0) > 0.4)) { held = 0; hx1 = s.x; hz1 = s.z; hh1 = s.heading; } else held += dt; }
    for (const p of f.old ? [...f.posts, ...f.old.posts] : f.posts) {      // the old fence's posts too: you dig between them
      if (p.state === 'post' || p.state === 'set') {
        const [x, z] = loc(p.x, p.z), gx = HX + 0.14 - abs(x), gz = HZ + 0.14 - abs(z); if (gx <= 0 || gz <= 0) { over.delete(p); continue; }
        if (auger.pounds && (over.has(p) || min(gx, gz) > 0.4 || (held > 0.25 && z * (input?.my || 0) < 0 && shutIn(s)))) { if (!over.has(p) && min(gx, gz) <= 0.4 && p.state === 'set') shove(p, fx * sign(input.my), fz * sign(input.my), 6); over.add(p); continue; }
        const side = gx < gz, lx = side ? sign(x) || 1 : 0, lz = side ? 0 : sign(z) || 1, wx = lx * c + lz * n, wz = -lx * n + lz * c, into = max(0, (fx * wx + fz * wz) * s.speed + (side ? abs(s.turn || 0) * 2 : 0)), g = min(gx, gz); s.x -= wx * g; s.z -= wz * g; s.speed *= 0.5;
        const key = `${f.posts[p.id] === p ? 'p' : 'o'}${p.id}`, again = auger.pounds && t - (hot.get(key) ?? -9) < AGAIN; if (again) hot.set(key, t);      // working along his own posts it is pushed aside and leans on the same one again: that is still the one knock
        if (!again && into > 0.8 && fresh(key)) { shove(p, wx, wz, min(8, 1.5 + into * 1.1) * (f.hard <= 0 ? 0.4 : 1)); p.jolt = f.t; emit('postHit', { x: p.x, y: 2, z: p.z, q: min(1, into / 7), who: 'auger' }); emit('clang', { x: p.x, y: 2, z: p.z, q: min(1, 0.3 + into / 8) }); }
      } else if (f.posts[p.id] !== p) continue; else if (p.hole && p.state === 'hole') { const [x, z] = loc(p.hole.x, p.hole.z); if (abs(x) < HX && abs(z) < HZ && fresh(`h${p.id}`, 1.5)) { p.hole.wide = min(1, p.hole.wide + 0.3); p.hole.pile *= 0.7; auger.jolt?.(0.6); emit('dirt', { x: p.hole.x, y: 0.2, z: p.hole.z, q: 1, soil: 'loam', color: p.ground.dirt }); } }        // the edge caves in
      if (f.posts[p.id] === p && p.hole?.pile > 0.5 && p.state !== 'set') { const sd = f.sides[p.sd ?? 0], [x, z] = loc(p.hole.x - sd.nx * 1.6, p.hole.z - sd.nz * 1.6); if (abs(x) < HX && abs(z) < HZ && fresh(`d${p.id}`, 1.5)) { p.hole.pile *= 0.45; auger.jolt?.(1); emit('dirt', { x: s.x, y: 0.3, z: s.z, q: 1, soil: 'dust', color: p.ground.dirt }); } }
    }
    if (!auger.pounds) for (const sd of f.sides) if (!(sd.down > 0) && (!f.old || sideClear(f.old, sd.i)) && sd.posts.some((i) => f.posts[i].state === 'mark' || f.posts[i].state === 'hole' || f.posts[i].state === 'stake') && across(sd)) { sd.down = 9; sd.snap = f.t || 0; emit('twang', { x: s.x, y: 1, z: s.z, q: 1, side: sd.i }); emit('digNote', { text: 'You snapped the string. Somebody will tie it back up' }); }
    // wedged for good: can't happen
    if (hypot(s.x - px, s.z - pz) > 1.6) { stuck = 0; px = s.x; pz = s.z; } else if (input && abs(input.my) > 0.4 && !input.act?.down) stuck += dt;        // turning on the spot is not stuck, pushing and going nowhere is
    if (stuck > 6 && free) { stuck = 0; for (let r = 8; r < 40; r += 2) for (let a = 0; a < 6.28; a += 0.5) { const x = s.x + cos(a) * r, z = s.z + sin(a) * r; if (free(x, z, 3.4) && !f.posts.some((p) => p.state !== 'mark' && p.state !== 'stake' && hypot(p.x - x, p.z - z) < 4)) { auger.place(x, z, s.heading); emit('digNote', { text: 'The crew walked it out of there for you' }); px = x; pz = z; return; } } }
  }
  return { step, shove };
}

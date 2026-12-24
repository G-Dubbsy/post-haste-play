// life/herd.js: the cows of the farm fence Project. Plain numbers, no three.js, so node can check it (dev/herd-check.mjs).
//
//   const herd = makeHerd(S, { rng, blockers, emit, count });     null when S.field is missing: then there are no cows
//   herd.update(dt, { people: [{ x, z, busy, who }], movers: [boxes], pulling, hold })      the host, once a step
//   herd.shield(dt, boxes, beings)      never hit: the last word, after everything has moved (mayhem/street.js calls it). Hands back the machines that must stop
//   herd.cows: [{ x, z, h, v, state, walk, head, look, flick, out }]      h like everybody in life/: it faces (-sin h, -cos h). heading is the same number
//   herd.pack(cow) / herd.unpack(cow, list, dt)      for the friend's computer
//
// S.field, in world feet: { work: [[x, z]..], paddock: [[x, z]..], gap: { x, z, w, nx, nz }, home: [x, z], trough: [x, z] }, the normal pointing from the
// paddock into the work field. people busy: working at the fence. movers: { x, z, h, hx, hz } or { x, z, r }, with vx, vz and who (driving it).
// blockers(): what is a wall right now, [ax, az, bx, bz, soon]. soon: true for wire that is on its way up. cowWalls(fence) makes that list.
//
// She thinks on a grid (where there is room to stand, and how far it is to the gap from there), so she can always find the way home and never walks through wire.
// Shouts: cowOut { x, z }, cowHome { x, z, who } when somebody walked her home, cowBack when she went by herself, cowStuck when the wire shut her in, moo.
import { makeGuard, gapOf } from '../mayhem/knock.js';
import { walls } from '../fence/route.js';

const { sin, cos, abs, min, max, hypot, atan2, floor, ceil, sqrt, exp, PI } = Math, clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v), wrap = (a) => atan2(sin(a), cos(a)), headTo = (dx, dz) => atan2(-dx, -dz);
/** Feet, feet a second and seconds. Numbers to tune after playing are all here. */
export const COW = {
  r: 3.9, first: 90, every: [180, 240], stay: 180,                              // how much room she takes, when the first one gets out, how long until the next, how long before she goes home by herself
  walk: 2.4, herded: 4.6, hurry: 8.5, turn: 1.7,                                // how fast
  shy: 12, step: 5, patience: 3, near: 22, bonus: 1, line: [45, 80], sent: 10,                      // herded from this close, makes room from this close after this long, the last feet by herself, seconds of herding that count as help
  edge: 2, wire: 1.6, room: 5.5, ahead: 2.4, runs: 22,                          // kept from the old fence, from new wire, from both when she picks a spot, and how early and how fast she clears off for a machine
};
export const COWSTATES = ['graze', 'look', 'stroll', 'gap', 'wait', 'home', 'away', 'aside'];

const inside = (P, x, z) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [ax, az] = P[i], [bx, bz] = P[j]; if (az > z !== bz > z && x < (bx - ax) * (z - az) / (bz - az) + ax) c = !c; } return c; };
const toSeg = (x, z, ax, az, bx, bz) => { const ux = bx - ax, uz = bz - az, l = ux * ux + uz * uz, k = l > 1e-9 ? clamp(((x - ax) * ux + (z - az) * uz) / l) : 0; return hypot(ax + ux * k - x, az + uz * k - z); };
const edgeOf = (P, x, z) => { let d = 1e9; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; d = min(d, toSeg(x, z, a[0], a[1], b[0], b[1])); } return d; };
const side = (px, pz, qx, qz, rx, rz) => (qx - px) * (rz - pz) - (qz - pz) * (rx - px);
const crosses = (ax, az, bx, bz, w) => side(ax, az, bx, bz, w[0], w[1]) * side(ax, az, bx, bz, w[2], w[3]) < 0 && side(w[0], w[1], w[2], w[3], ax, az) * side(w[0], w[1], w[2], w[3], bx, bz) < 0;

/** The fence as a cow sees it: what fence/route.js calls a wall, a gate that is shut, and the runs where the wire has been started (soon). */
export function cowWalls(f) {
  if (!f?.runs || !f.sides) return []; const out = walls(f);
  for (const r of f.runs) { const sd = f.sides[r.side]; if (!sd) continue; const L = r.leaf, shut = r.gate && L?.state === 'shut' && (L.want ?? L.swing ?? 0) < 0.5 && (L.swing ?? 0) < 0.5, soon = !r.gate && r.mesh && r.mesh.state !== 'none'; if (shut || soon) out.push([sd.ax + sd.ux * r.s0, sd.az + sd.uz * r.s0, sd.ax + sd.ux * (r.s0 + r.len), sd.az + sd.uz * (r.s0 + r.len), shut ? 0 : 1]); }
  return out;
}

export function makeHerd(S, { rng, blockers = () => [], fence = () => null, emit = () => {}, count = 4 } = {}) {
  const F = S?.field; if (!F?.paddock?.length || !F.work?.length || !F.gap) return null;
  const R = { next: () => rng.next(), range: (a, b) => a + (b - a) * rng.next(), chance: (p) => rng.next() < p }, G = F.gap, P = F.paddock, K = F.work, nl = hypot(G.nx, G.nz) || 1, nx = G.nx / nl, nz = G.nz / nl, wide = max(1.6, G.w / 2 - 1.6);

  // ── The ground she may stand on ──
  const all = [...P, ...K], x0 = min(...all.map((p) => p[0])), z0 = min(...all.map((p) => p[1])), W = max(...all.map((p) => p[0])) - x0, H = max(...all.map((p) => p[1])) - z0, C = max(2, sqrt(W * H / 24000)), nc = ceil(W / C) + 1, nr = ceil(H / C) + 1, N = nc * nr;
  const at = (x, z) => { const i = floor((x - x0) / C), j = floor((z - z0) / C); return i < 0 || j < 0 || i >= nc || j >= nr ? -1 : j * nc + i; }, cx = (i) => x0 + (i % nc + 0.5) * C, cz = (i) => z0 + (floor(i / nc) + 0.5) * C;
  const gapS = (x, z) => (x - G.x) * nx + (z - G.z) * nz, gapT = (x, z) => (x - G.x) * -nz + (z - G.z) * nx;
  const paddocky = (x, z) => inside(P, x, z) && edgeOf(P, x, z) > COW.edge, fieldy = (x, z) => inside(K, x, z) && edgeOf(K, x, z) > COW.edge && !inside(P, x, z) && edgeOf(P, x, z) > COW.edge;
  let sIn = -3, sOut = 3; while (sIn > -14 && !paddocky(G.x + nx * sIn, G.z + nz * sIn)) sIn -= 0.5; while (sOut < 14 && !fieldy(G.x + nx * sOut, G.z + nz * sOut)) sOut += 0.5; sIn -= C; sOut += C;      // how deep the way through is
  const lane = (x, z) => abs(gapT(x, z)) < wide && gapS(x, z) > sIn && gapS(x, z) < sOut;
  // land: 1 paddock, 2 work field, 3 the gap. wall: 1 wire is up there, 2 it soon will be. far: feet to walk to the gap, from both sides
  const land = new Uint8Array(N), wall = new Uint8Array(N), far = new Float32Array(N), soon = new Float32Array(N); for (let i = 0; i < N; i++) { const x = cx(i), z = cz(i); land[i] = lane(x, z) ? 3 : paddocky(x, z) ? 1 : fieldy(x, z) ? 2 : 0; }
  const pIn = [G.x + nx * (sIn - 1), G.z + nz * (sIn - 1)], pOut = [G.x + nx * (sOut + 1), G.z + nz * (sOut + 1)];
  // the paddock's own old fence, with the hole in it
  const old = []; P.forEach((a, i) => { const b = P[(i + 1) % P.length], l = hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l, k = (G.x - a[0]) * ux + (G.z - a[1]) * uz; if (toSeg(G.x, G.z, ...a, ...b) > 4) { old.push([...a, ...b]); return; } const k0 = clamp(k - G.w / 2, 0, l), k1 = clamp(k + G.w / 2, 0, l); if (k0 > 0.1) old.push([a[0], a[1], a[0] + ux * k0, a[1] + uz * k0]); if (k1 < l - 0.1) old.push([a[0] + ux * k1, a[1] + uz * k1, b[0], b[1]]); });

  const stat = { put: 0, far: 0, looks: 0 }; let list = [], key = null, tw = 0; const qu = new Int32Array(N * 2), inQ = new Uint8Array(N), D8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  /** How far every spot is from the gap, on foot. most: walls up to this kind count. */
  function flood(out, most) {
    let h = 0, n = 0; out.fill(Infinity); const D = C * 1.4142, L = qu.length; for (let i = 0; i < N; i++) if (land[i] === 3 && !(wall[i] & most)) { const s = abs(gapS(cx(i), cz(i))); if (s < C) { out[i] = s; inQ[i] = 1; qu[n++] = i; } }
    const no = (i) => land[i] === 0 || (wall[i] & most) !== 0, put = (j, e) => { if (e < out[j] - 1e-3) { out[j] = e; if (!inQ[j]) { inQ[j] = 1; let q = h + n++; if (q >= L) q -= L; qu[q] = j; } } };
    while (n) { const i = qu[h]; if (++h === L) h = 0; n--; inQ[i] = 0; const a = i % nc, d = out[i] + C, e = out[i] + D, l = a > 0 && !no(i - 1), r = a < nc - 1 && !no(i + 1), u = i >= nc && !no(i - nc), w = i < N - nc && !no(i + nc); if (l) put(i - 1, d); if (r) put(i + 1, d); if (u) put(i - nc, d); if (w) put(i + nc, d); if (l && u && !no(i - nc - 1)) put(i - nc - 1, e); if (r && u && !no(i - nc + 1)) put(i - nc + 1, e); if (l && w && !no(i + nc - 1)) put(i + nc - 1, e); if (r && w && !no(i + nc + 1)) put(i + nc + 1, e); }
  }
  let late = false;      // the second flood waits for the next look, so no one step carries both
  function look() {
    if (late) { late = false; flood(soon, 3); return; }
    const L = blockers() || [], k = L.map((w) => `${w[0].toFixed(1)},${w[1].toFixed(1)},${w[2].toFixed(1)},${w[3].toFixed(1)},${w[4] ? 1 : 0}`).join('|'); if (k === key) return; key = k; list = L.filter((w) => !w[4]); wall.fill(0);
    for (const w of L) { const o = COW.wire + 0.1, a = max(0, floor((min(w[0], w[2]) - o - x0) / C)), b = min(nc - 1, floor((max(w[0], w[2]) + o - x0) / C)), c = max(0, floor((min(w[1], w[3]) - o - z0) / C)), d = min(nr - 1, floor((max(w[1], w[3]) + o - z0) / C)); for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) { const n = j * nc + i; if (toSeg(cx(n), cz(n), w[0], w[1], w[2], w[3]) < o) wall[n] |= w[4] ? 2 : 1; } }
    flood(far, 1); late = true; tw = min(tw, 0.05); stat.looks++;
  }
  const ok = (x, z) => { const i = at(x, z); return i >= 0 && land[i] > 0 && !(wall[i] & 1); }, cut = (ax, az, bx, bz) => { for (const w of old) if (crosses(ax, az, bx, bz, w)) return true; for (const w of list) if (crosses(ax, az, bx, bz, w)) return true; return false; };
  const can = (c, x, z) => { const i = at(x, z); return i >= 0 && !(wall[i] & 1) && (land[i] === 1 || (land[i] > 1 && c.out)); };
  const clear = (c, ax, az, bx, bz) => { const l = hypot(bx - ax, bz - az), n = ceil(l / 1.4); for (let i = 1; i <= n; i++) if (!can(c, ax + (bx - ax) * i / n, az + (bz - az) * i / n)) return false; return !cut(ax, az, bx, bz); };
  const gapFar = (x, z, M = far) => { const i = at(x, z); return i < 0 ? Infinity : M[i]; };

  // ── The cows ──
  const cows = []; let t = 0, next = COW.first, told = false; const homeAt = F.home || pIn, trough = F.trough || null;
  function spotIn() { for (let k = 0; k < 90; k++) { const s = 8 + k * 0.7, x = homeAt[0] + R.range(-s, s), z = homeAt[1] + R.range(-s, s), i = at(x, z); if (i >= 0 && land[i] === 1 && edgeOf(P, x, z) > 5 && !cows.some((o) => hypot(o.x - x, o.z - z) < 10)) return [x, z]; } for (let i = 0; i < N; i++) if (land[i] === 1 && !cows.some((o) => hypot(o.x - cx(i), o.z - cz(i)) < 9)) return [cx(i), cz(i)]; return pIn; }
  for (let i = 0; i < count; i++) { const [x, z] = spotIn(); cows.push({ id: i, x, z, h: R.range(-PI, PI), get heading() { return this.h; }, v: 0, state: 'graze', until: R.range(3, 14), goal: null, walk: 0, head: 0, look: 0, eye: null, flick: 0, swish: R.range(1, 6), moo: R.range(20, 80), out: false, went: false, outFor: 0, helped: 0, by: '', push: 0, crowd: 0, stuck: 0, px: x, pz: z, scare: 0, home: false }); }
  look(); look();

  const set = (c, s, until = 1e9, goal = null) => { c.state = s; c.until = until; c.goal = goal; c.stuck = 0; c.px = c.x; c.pz = c.z; };
  /** Somewhere to stroll to in a straight line. from: get away from there. */
  function pick(c, lo, hi, from = null) {
    let best = null, top = -1e9; for (let k = 0; k < 16; k++) {
      const a = R.range(-PI, PI), d = R.range(lo, hi), x = c.x + cos(a) * d, z = c.z + sin(a) * d; if (!can(c, x, z) || (c.out && land[at(x, z)] !== 2) || !clear(c, c.x, c.z, x, z) || cows.some((o) => o !== c && hypot(o.x - x, o.z - z) < 9)) continue;
      const e = min(c.out ? edgeOf(K, x, z) : edgeOf(P, x, z), 12); let w = 14; if (c.out) for (const q of list) w = min(w, toSeg(x, z, q[0], q[1], q[2], q[3]));
      let s = R.range(0, 5) + (e < COW.room ? -12 : 0) + (w < COW.room ? -14 : 0) - abs(w - 8) * 0.5; if (from) s += hypot(from.x - x, from.z - z) * 1.2; else if (!c.out) s -= hypot(homeAt[0] - x, homeAt[1] - z) * 0.05; if (abs(gapS(x, z)) < 9 && abs(gapT(x, z)) < 9) s -= 15; if (s > top) { top = s; best = [x, z]; }
    } return best;
  }
  /** A spot on the line of the new fence where no wire is up yet, that she can see from here. */
  function onLine(c) {
    const f = fence(), L = []; for (const r of f?.runs || []) { const s = f.sides[r.side]; if (!s || r.gate || (r.mesh && r.mesh.state !== 'none')) continue; for (let k = r.s0 + 6; k < r.s0 + r.len - 5; k += 7) for (const o of [0, 4, -4]) { const x = s.ax + s.ux * k + s.nx * o, z = s.az + s.uz * k + s.nz * o, d = hypot(x - c.x, z - c.z); if (d > 6 && d < 170 && land[at(x, z)] === 2 && gapFar(x, z) < Infinity && clear(c, c.x, c.z, x, z)) { L.push([x, z]); break; } } }
    return L.length ? L[floor(R.next() * L.length)] : null;
  }
  /** The next bit of the way to the gap: as far along it as she can see. */
  function towardGap(c) { let i = at(c.x, c.z), g = null; if (i < 0 || !(far[i] < Infinity)) return null; for (let k = 0; k < 14 && far[i] > C; k++) { const a = i % nc, b = (i - a) / nc; let n = i; for (const [u, v] of D8) { const p = a + u, q = b + v; if (p < 0 || q < 0 || p >= nc || q >= nr) continue; const j = q * nc + p; if (far[j] < far[n] && !(u && v && (far[b * nc + p] === Infinity || far[q * nc + a] === Infinity))) n = j; } if (n === i) break; i = n; if (g && !clear(c, c.x, c.z, cx(i), cz(i))) break; g = [cx(i), cz(i)]; } return g; }
  /** One step towards (dx, dz). boxes: parked machines are in the way too. */
  function go(c, dt, dx, dz, speed, boxes) {
    const l = hypot(dx, dz); if (l < 0.01) speed = 0; else { const w = wrap(headTo(dx, dz) - c.h), q = COW.turn * (speed > COW.herded ? 1.8 : 1) * dt; c.h = wrap(c.h + clamp(w, -q, q)); speed *= clamp(1.2 - abs(w) * 0.75, 0.1, 1); }
    c.v += clamp(speed - c.v, -9 * dt, (speed > COW.herded ? 9 : 3.5) * dt); if (c.v < 0.02) { c.v = 0; return; }
    const sx = -sin(c.h) * c.v * dt, sz = -cos(c.h) * c.v * dt, free = (x, z) => { if (ok(c.x, c.z) ? !can(c, x, z) : cut(c.x, c.z, x, z)) return false; for (const m of boxes) if (gapOf(m, x, z).gap < COW.r + 0.4 && gapOf(m, x, z).gap < gapOf(m, c.x, c.z).gap - 1e-5) return false; for (const o of cows) if (o !== c && hypot(o.x - x, o.z - z) < 6 && hypot(o.x - x, o.z - z) < hypot(o.x - c.x, o.z - c.z)) return false; return true; };
    if (free(c.x + sx, c.z + sz)) { c.x += sx; c.z += sz; } else if (abs(sx) > abs(sz) ? free(c.x + sx, c.z) : false) c.x += sx; else if (free(c.x, c.z + sz)) c.z += sz; else if (free(c.x + sx, c.z)) c.x += sx; else c.v *= 1 - min(1, dt * 6);
  }

  function update(dt, { people = [], movers = [], pulling = false, hold = false } = {}) {
    t += dt; if ((tw -= dt) <= 0) { tw = 0.4; look(); } const crew = people.filter((p) => p.x !== undefined), someone = crew.some((p) => hypot(p.x - G.x, p.z - G.z) < 260);
    // ── Now and then one gets out ──
    const loose = cows.find((c) => c.out || c.state === 'gap' || c.state === 'wait'), wayOut = gapFar(...pIn, soon) < Infinity && gapFar(...pOut, soon) < Infinity;
    if (!loose && !hold && someone) { next -= dt; if (next <= 0 && !pulling && wayOut && !movers.some((m) => (m.v || hypot(m.vx || 0, m.vz || 0)) > 1 && hypot(m.x - G.x, m.z - G.z) < 40)) { const c = cows.filter((q) => gapFar(q.x, q.z) < Infinity && q.state !== 'away').sort((a, b) => gapFar(a.x, a.z) - gapFar(b.x, b.z))[0]; if (c) { set(c, 'gap', 90); told = false; } else next = 5; } }
    for (const c of cows) one(c, dt, crew, movers, pulling, wayOut);
  }
  /** Sent off by hand (play/folks.js): she walks toward the gap for a while, also when nobody follows. */
  function shoo(c, who) { if (!c?.out) return false; c.push = COW.sent; c.by = who; c.line = c.first = c.home = false; if (c.state !== 'away') set(c, 'away', 1); return true; }
  function leave(c, who) { c.out = false; c.home = false; c.first = false; told = false; next = R.range(...COW.every); const helped = c.helped > COW.bonus; emit('moo', { x: c.x, z: c.z }); if (helped) emit('cowHome', { x: c.x, y: 4, z: c.z, who: who || 'you' }); else emit('cowBack', { x: c.x, z: c.z }); c.helped = 0; c.push = 0; const g = pick(c, 14, 40); set(c, g ? 'stroll' : 'graze', 25, g); }

  function one(c, dt, people, movers, pulling, wayOut) {
    const here = land[at(c.x, c.z)] || 0, lost = c.out && gapFar(c.x, c.z) === Infinity; c.until -= dt; c.scare = max(0, c.scare - dt);
    if (!c.out && here > 1) { c.out = true; c.outFor = 0; c.helped = 0; c.home = true; }      // shoved through by a machine: she goes straight back
    if (c.out) { c.outFor += dt; if (here === 2 || gapS(c.x, c.z) > 2) c.went = true; }
    // who is close
    let man = null, md = 1e9, crowd = null; for (const p of people) { const d = hypot(p.x - c.x, p.z - c.z); if (!p.busy && d < md) { md = d; man = p; } if (p.busy && d < COW.step + COW.r * 0.5) crowd = p; } c.crowd = crowd ? c.crowd + dt : max(0, c.crowd - dt * 2);
    // a machine that is coming, or has somebody in it and is right beside her
    let rig = null, rd = 1e9; for (const m of movers) { const mv = hypot(m.vx || 0, m.vz || 0); if (mv < 0.5 && !m.who) continue; if (abs(m.x - c.x) > 90 || abs(m.z - c.z) > 90) continue; const g = gapOf(m, c.x, c.z).gap - COW.r, k = mv > 0.5 ? ((c.x - m.x) * m.vx + (c.z - m.z) * m.vz) / mv : 0, off = mv > 0.5 ? abs((c.x - m.x) * m.vz - (c.z - m.z) * m.vx) / mv : 0; if (g < 7 || (k > 0 && g < 8 + mv * 2.2 && off < (m.r ?? max(m.hx, 3)) + COW.r + 4)) if (g < rd) { rd = g; rig = m; } }
    const boxes = movers.filter((m) => !m.car && abs(m.x - c.x) < 40 && abs(m.z - c.z) < 40); let dx = 0, dz = 0, v = 0;
    if (rig) {
      const mv = hypot(rig.vx || 0, rig.vz || 0), g = gapOf(rig, c.x, c.z); let ax = g.nx, az = g.nz; if (mv > 1.5) { const sx = -rig.vz / mv, sz = rig.vx / mv, k = (c.x - rig.x) * sx + (c.z - rig.z) * sz < 0 ? -1 : 1; ax = ax * 0.4 + sx * k; az = az * 0.4 + sz * k; }
      if (c.state !== 'away' && c.state !== 'home' && c.state !== 'gap' && c.state !== 'wait') set(c, 'away', 2); const w = turn(c, ax, az, boxes); [dx, dz] = w; v = rd < 6 || mv > 12 ? COW.hurry : COW.herded; c.push = 0; c.head = min(1, c.head + dt * 2);
    } else if (man && md < COW.shy + (c.push > 0 ? 3 : 0) && c.state !== 'wait' && !(c.out && c.home && gapFar(c.x, c.z) < COW.near)) {
      let ax = (c.x - man.x) / (md || 1), az = (c.z - man.z) / (md || 1); if (c.out) { const g = towardGap(c); c.push = max(c.push, 2.5); if (g) { const l = hypot(g[0] - c.x, g[1] - c.z) || 1, gx = (g[0] - c.x) / l, gz = (g[1] - c.z) / l, k = ax * gx + az * gz; if (k > -0.35) { ax = ax * 0.45 + gx; az = az * 0.45 + gz; c.helped += dt; c.by = man.who || c.by; if (gapFar(c.x, c.z) < COW.near) c.home = true; } } }
      if (c.state !== 'away') set(c, 'away', 2); c.until = 1.2; [dx, dz] = turn(c, ax, az, boxes); v = md < COW.shy ? COW.herded * (md < 7 ? 1.15 : 1) : COW.herded * 0.7;
    } else if (c.push > 0 && c.out && !c.home) { c.push -= dt; const g = towardGap(c); if (g) { dx = g[0] - c.x; dz = g[1] - c.z; v = COW.walk; c.helped += dt; } }
    else {
      // somebody is coming home and she stands in the way through
      if (!c.home && c.state !== 'aside' && abs(gapS(c.x, c.z)) < 15 && abs(gapT(c.x, c.z)) < 13 && cows.some((o) => o !== c && o.out && (o.home || o.push > 0) && gapFar(o.x, o.z) < 40)) { const g = pick(c, 12, 30, G) || pick(c, 5, 14, G); if (g) set(c, 'aside', 12, g); }
      if (c.crowd > COW.patience && c.state !== 'aside') { const g = pick(c, 11, 24, crowd || people[0]); if (g) set(c, 'aside', 9, g); c.crowd = 0; }
      const cutOff = !wayOut || gapFar(c.x, c.z, soon) === Infinity; if (c.out && !c.home && !lost && (c.outFor > COW.stay || cutOff)) c.home = true; if (c.home && c.state !== 'home' && c.state !== 'aside') set(c, 'home');
      if (lost && !told && c.outFor > 3) { told = true; emit('cowStuck', { x: c.x, z: c.z }); }
      if (c.state === 'home') { const g = towardGap(c); if (!c.out) set(c, 'graze', 4); else if (g || here === 3) { [dx, dz] = through(c, g, -1); v = cutOff && !lost ? COW.herded : COW.walk * 1.25; } else { c.home = false; set(c, 'graze', R.range(5, 12)); } }
      else if (c.state === 'gap') { const g = towardGap(c), d = gapFar(c.x, c.z); if (d < -sIn + 5 || c.until < 0) { if (c.until < 0) { next = 20; set(c, 'graze', 5); } else set(c, 'wait', R.range(2.5, 4.5)); } else if (g) { dx = g[0] - c.x; dz = g[1] - c.z; v = COW.walk; } else { next = 20; set(c, 'graze', 5); } }
      else if (c.state === 'wait') { const w = wrap(headTo(nx, nz) - c.h); c.h = wrap(c.h + clamp(w, -dt, dt)); if (!wayOut) { next = 20; set(c, 'graze', 6); } else if (c.until < 0 && !pulling && !people.some((p) => hypot(p.x - G.x, p.z - G.z) < 14)) { c.out = true; c.went = false; c.outFor = 0; c.helped = 0; c.home = false; emit('cowOut', { x: G.x, y: 4, z: G.z }); set(c, 'stroll', 30, [pOut[0], pOut[1]]); c.first = true; } else if (c.until < -40) { next = 30; set(c, 'graze', 6); } }
      else if (c.state === 'stroll' || c.state === 'aside') {
        const g = c.goal, d = g ? hypot(g[0] - c.x, g[1] - c.z) : 0; if (!g || d < 2 || c.until < 0) { if (c.first && c.out && d < 3) { c.first = false; const l = onLine(c), q = l || pick(c, 18, 60) || pick(c, 6, 20); c.line = !!l; if (q) set(c, 'stroll', l ? 90 : 40, q); else set(c, 'graze', 8); } else if (c.line) { c.line = c.first = false; set(c, 'graze', R.range(...COW.line)); } else { c.first = false; set(c, 'graze', R.range(8, 22)); } } else { if (c.first) [dx, dz] = through(c, g, 1); else { dx = g[0] - c.x; dz = g[1] - c.z; } v = COW.walk * (c.state === 'aside' ? 1.5 : clamp(d / 5, 0.5, 1)); }
      } else if (c.state === 'away') { if (c.until < 0) set(c, 'look', R.range(1.5, 3)); }
      else if (c.state === 'look') { if (c.until < 0) set(c, 'graze', R.range(7, 18)); }
      else if (c.until < 0) { const r = R.next(); if (r < 0.3) set(c, 'look', R.range(2.5, 6)); else { const g = !c.out && trough && r > 0.88 && !cows.some((o) => o !== c && hypot(o.x - trough[0], o.z - trough[1]) < 11) && hypot(trough[0] - c.x, trough[1] - c.z) > 8 ? (() => { const l = hypot(trough[0] - c.x, trough[1] - c.z), g2 = [trough[0] - (trough[0] - c.x) / l * 5.5, trough[1] - (trough[1] - c.z) / l * 5.5]; return can(c, ...g2) && clear(c, c.x, c.z, ...g2) ? g2 : null; })() : pick(c, 5, c.out ? 26 : 34); if (g) set(c, 'stroll', 30, g); else set(c, 'graze', 6); } }
    }
    go(c, dt, dx, dz, v, boxes);
    // going nowhere: another way round, or stay put for a bit
    if (v > 0) { c.stuck += dt; if (hypot(c.x - c.px, c.z - c.pz) > 1.2) { c.stuck = 0; c.px = c.x; c.pz = c.z; } else if (c.stuck > 4) { c.stuck = 0; if (c.state === 'home' || c.state === 'gap' || c.state === 'stroll' || c.state === 'aside') { const g = pick(c, 5, 16); if (g) set(c, 'aside', 6, g); else if (c.state !== 'home') set(c, 'graze', 6); } } } else c.stuck = 0;
    if (c.out && land[at(c.x, c.z)] === 1 && gapS(c.x, c.z) < 0 && (c.went || c.home || c.outFor > 40)) leave(c, c.by);
    // ── What her head and tail do ──
    const seen = man && md < 34 ? man : null, up = c.v > 0.4 || c.state === 'look' || c.state === 'wait' || c.state === 'away' || (seen && md < 20) ? 1 : 0; c.head += clamp(up - c.head, -dt * 0.9, dt * 1.6); const want = seen && c.head > 0.5 && c.state !== 'home' ? clamp(wrap(headTo(seen.x - c.x, seen.z - c.z) - c.h), -1, 1) : 0; c.look += clamp(want - c.look, -dt * 1.6, dt * 1.6);
    c.walk += c.v * dt; if ((c.swish -= dt) < 0) { c.swish = R.range(2.5, 8); c.flick = 1.6; } c.flick = max(0, c.flick - dt); if ((c.moo -= dt) < 0) { c.moo = R.range(45, 120); if (people.some((p) => hypot(p.x - c.x, p.z - c.z) < 170)) emit('moo', { x: c.x, z: c.z }); }
  }
  /** Straight through the middle of the gap: dir 1 out, -1 home. */
  function through(c, g, dir) { const s = gapS(c.x, c.z), q = gapT(c.x, c.z); if (s < sOut + 3 && s > sIn - 3 && abs(q) < wide + 1.5) { const k = clamp(-q * 0.5, -1, 1), a = dir * (abs(q) > wide * 0.7 && (dir > 0 ? s < sIn + 1 : s > sOut - 1) ? 0.25 : 1); return [nx * a - nz * k, nz * a + nx * k]; } return g ? [g[0] - c.x, g[1] - c.z] : [nx * dir, nz * dir]; }
  /** That way, or as near to it as there is room for. */
  function turn(c, ax, az, boxes) {
    const l = hypot(ax, az) || 1; ax /= l; az /= l; if (!ok(c.x, c.z)) { const s = inward(c); if (s) return s; } let best = [0, 0], top = -9; for (let k = 0; k < 13; k++) { const a = (k % 2 ? -1 : 1) * ceil(k / 2) * 0.45, x = ax * cos(a) - az * sin(a), z = ax * sin(a) + az * cos(a); let d = 0; for (; d < 7; d += 1.4) if (!can(c, c.x + x * (d + 1.4), c.z + z * (d + 1.4)) || boxes.some((m) => gapOf(m, c.x + x * (d + 1.4), c.z + z * (d + 1.4)).gap < COW.r)) break; const s = cos(a) + d / 7 * 1.1 + (-sin(c.h) * x - cos(c.h) * z) * 0.12; if (d > 1 && s > top) { top = s; best = [x, z]; } } return best;
  }
  /** Too close to wire that just went up: the nearest way off it. */
  function inward(c) { for (let d = 1; d < 8; d += 1) for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2, x = c.x + cos(a) * d, z = c.z + sin(a) * d; if (can(c, x, z) && !cut(c.x, c.z, x, z)) return [x - c.x, z - c.z]; } return null; }

  // ── Never hit ── mayhem/knock.js, the rule the dog and the kids have, with her own idea of where there is room to stand
  let gx = 0, gz = 0; const guard = makeGuard({ open: (x, z) => ok(x, z) && !cut(gx, gz, x, z) }), stop = new Set(), own = new Map();
  const being = (c) => { let b = own.get(c); if (!b) own.set(c, b = { ref: c, at: c, r: COW.r, top: COW.runs, ahead: COW.ahead, mem: {}, cow: 1 }); return b; };
  function shield(dt, boxes, beings = cows.map(being)) {
    stop.clear(); for (const b of beings) {
      const c = b.at; gx = c.x; gz = c.z; const was = ok(gx, gz); let near = false; for (const m of boxes) if (abs(m.x - gx) < 130 && abs(m.z - gz) < 130) near = true; if (!near) continue; guard.step(dt, boxes, [b]); for (const m of guard.hard) stop.add(m); if (c.x === gx && c.z === gz) continue;
      c.scare = 1; if (!was || (ok(c.x, c.z) && !cut(gx, gz, c.x, c.z))) continue;
      // over the old fence, or through the wire: the nearest spot with room instead
      const free = (x, z) => { for (const m of boxes) if (gapOf(m, x, z).gap < COW.r + 0.35) return false; return true; }; let done = false; for (const strict of [true, false]) { for (let d = 0; d < 60 && !done; d += 0.4) for (let i = 0; i < 24 && !done; i++) { const a = i / 24 * PI * 2, x = gx + cos(a) * d, z = gz + sin(a) * d; if (ok(x, z) && free(x, z) && (!strict || !cut(gx, gz, x, z))) { stat.put++; stat.far = max(stat.far, d); c.x = x; c.z = z; done = true; } } if (done) break; }
    } return stop;
  }

  const r2 = (v) => Math.round(v * 100) / 100;
  return { cows, update, shoo, shield, being, stat, guard: guard.stat, field: F, land: (x, z) => land[at(x, z)] || 0, ok, cut, gapFar, get next() { return next; }, set next(v) { next = v; },
    /** Eight numbers a cow. */
    pack: (c) => [r2(c.x), r2(c.z), r2(c.h), r2(c.v), r2(c.head), r2(c.look), c.flick > 0 ? 1 : 0, COWSTATES.indexOf(c.state) + (c.out ? 10 : 0)],
    unpack(c, a, dt = 0) { [c.x, c.z, c.h, c.v, c.head, c.look] = a; if (a[6] > 0.5) { if (c.flick <= 0) c.flick = 1.6; } c.flick = max(0, c.flick - dt); const s = Math.round(a[7]); c.out = s >= 10; c.state = COWSTATES[s % 10] || 'graze'; c.walk += c.v * dt; },
    /** The friend's computer: only the ground and the wire, for keeping her clear of what is on his screen. */
    listen(dt) { if ((tw -= dt) <= 0) { tw = 0.4; look(); } } };
}

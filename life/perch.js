// life/perch.js: where a bird can be. What it can sit on and how high that really is, where on the grass it can stand, and a way through the air that goes over every fence. Plain data, no three.js.
//
//   const P = makePerches(T, { fences: () => [...], world: () => null, low: () => [...] })      fences: his own, the old one he tears out, and the ones that stand finished in town
//   low: piles too low to bump into, which the world does not have (play/loosebox.js low): nobody stands in those either
//   P.lines()                 what of his fences can be sat on now: [{ f, len, gap, at(k) }], k 0..1 along it. at(k) gives { x, y, z, perch, h }, or null where there is nothing (yet, or any more)
//   P.next()                  the same for the neighbours' fences
//   P.ground(x, z, slack)     may a bird stand there?      P.yard(R)   a spot on the grass near one of his fences, or null
//   P.inWay(route, d, t)      did a machine or a pile come in the way of it?
//   P.route(a, b, bow, rise)  a line through the air from a to b: { x, y, z, d } lists, d feet flown, and len
//
// A seat is worked out from the fence's own data each time it is asked for, the way the picture is (fence/view.js, woodview.js, panelview.js, tempview.js, farmview.js): so a bird on a rail asks at(k)
// again, and when the answer is null or somewhere else, what it sat on has changed and it goes up. The LINE of a fence counts as a fence of its full height from the paint on, for whoever flies or stands:
// so nothing that is built while a bird is under way can end up round it.
import { gapTo, headTo, lotToWorld } from './town.js';
import { railAt, postPoint, sideOf } from '../fence/shape.js';
import { topH, odOf } from '../fence/model.js';
import { boardsIn, cutAt, rawTop, rowsAt, IN, POST, STRINGER, BOARD_T, FOOT } from '../fence/wood.js';
import { FARM, HOT, wireSag } from '../fence/farm.js';
import { TEMP } from '../fence/temp.js';
import { hasRise, riseAt } from '../shared/rise.js';
const { max, min, abs, hypot, sin, cos, floor, ceil, round, PI } = Math, D2R = PI / 180, mix = (a, b, k) => a + (b - a) * k, unit = (v) => max(0, min(1, v));

/** Feet, all guesses. over: how far a bird goes over the top of a fence. side: how far from it beside it that counts. steep: how steep it goes up and comes down there. next, busy, farm, done: how far a bird
 *  on the grass keeps from a neighbour's fence, from a line he is still working on (posts, dirt and tools lie there), from one with wire rolled out beside it, and from a finished one. room: from anything else.
 *  moved: a seat that moved this much is not the one it sat on. settle: seconds a rail he has just knocked in still shakes. tilt: degrees, a post that leans more is nothing to sit on.
 *  A saved fence comes back without its clock, or with one that starts again (play/town.js pack): what was hit later than it is now was hit long ago. */
export const PERCH = { over: 0.75, side: 1, steep: 3.4, next: 1.3, busy: 6, farm: 6.5, done: 1.7, room: 0.9, moved: 0.045, settle: 0.75, apart: 0.9, tilt: 9 };
const FLAT = STRINGER.h / 2 + 0.04, ST = POST / 2 + STRINGER.t / 2, BD = POST / 2 + STRINGER.t + BOARD_T / 2, inch = (p) => (p.high || 0) / 12, low = (p) => max(0, min(2.5, -inch(p)));
const rests = (f, at, secs) => { const d = (f.t || 0) - (at ?? -99); return d < 0 || d >= secs; };
const seat = (x, y, z, h) => ({ x, y, z, perch: 'fence', h }), layout = new WeakMap(), boards = (f, b) => { let L = layout.get(b); if (!L) layout.set(b, L = boardsIn(f.spec, b.len)); return L; };
/** Which bay is s feet along this stretch in, and how far along it (0..1). */
const bayOf = (r, s) => { let j = 0; while (j < r.bays.length - 1 && s > r.at[j + 1]) j++; return [j, unit((s - r.at[j]) / (r.at[j + 1] - r.at[j] || 1))]; };

// ── What there is to sit on, kind by kind ──
/** The top of a post that stands by itself. null: it does not stand yet, or something else is on top of it. */
export function postSeat(f, p, h = 0) {
  const S = f.spec; if (S.temp || p.drop > 0 || p.pull || !(p.state === 'set' || (p.plate && p.pl >= 4)) || p.tip > 0 || p.lean > PERCH.tilt) return null; let y, off = 0;
  if (S.barb && f.runs.some((r) => (r.gate ? r.leaf && !r.leaf.slide && r.leaf.state !== 'none' : r.barb?.q.length) && r.posts.includes(p.id))) return null;      // the strands go past close over it, and beside a gate its frame goes on up for them
  if (S.wood) y = (p.wcut ? cutAt(S) + (p.wch || 0) * IN + 0.17 : p.wsaw != null ? NaN : rawTop(S)) + inch(p) + step(f, p);
  else if (S.panel) y = S.height + 0.16 + (p.driven ? inch(p) : -low(p));
  else if (S.farm) y = (FARM.top[p.ft] || FARM.top.tee) + inch(p);
  else { const dome = p.cap && !((!p.terminal || p.slight) && !(p.tall > 1)); if (p.cap && !dome) return null; y = topH(f, p) + (dome ? 0.78 * odOf(f, p) / 2 : 0); if (under(f, p, y)) return null; }
  if (!(y > 0.5)) return null; const q = postPoint(f, p, y - off); return seat(q[0], y, q[2], h);
}
/** A rail that lies over that post: then the bird sits on the rail. */
function under(f, p, y) { for (const r of f.runs) { const i = r.gate || !r.rail ? -1 : r.posts.indexOf(p.id); if (i < 0) continue; const s = r.at[i], k = r.rail.rev ? r.len - s : s; if ((r.rail.sticks || []).some((o) => o.home && k > o.s0 - 0.1 && k < o.s1 + 0.1) && railAt(f, r, s)[1] + f.spec.od.rail / 2 > y + 0.02) return true; } return false; }
/** Wood on a hill: the boards go level from post to post, so a post is as much longer as its neighbours stand higher (fence/woodview.js). */
function step(f, p) { if (!hasRise()) return 0; let up = 0; for (const b of f.bays) if (b.a === p.id || b.b === p.id) { const o = f.posts[b.a === p.id ? b.b : b.a]; up = max(up, riseAt(o.x, o.z) - riseAt(p.x, p.z)); } return up; }
/** Barbed wire: over the rail there is no room for a bird once the first strand hangs there. On the top one there is, when it is clipped at both ends. */
function strand(f, r, sd, h, s) {
  const n = r.posts.length, [j, k] = bayOf(r, s), at = (i, w) => r.barb.q[(r.barb.rev ? n - 1 - i : i) * 3 + w]; if ([0, 1, 2].every((w) => at(j, w) === undefined || at(j + 1, w) === undefined)) { const q = railAt(f, r, s), i = r.barb.rev ? n - 1 - j : j; return r.barb.q.length > (i - 1) * 3 ? null : seat(q[0], q[1] + f.spec.od.rail / 2, q[2], h); }
  const a = at(j, 2), b = at(j + 1, 2); if (!(a > 0 && b > 0)) return null; const arm = (p) => { const q = postPoint(f, p, f.spec.height + inch(p) - 0.1), w = f.sides[sideOf(f, p)]; return [q[0] - w.nx * 0.84, q[1] + 0.84, q[2] - w.nz * 0.84]; }, A = arm(f.posts[r.posts[j]]), B = arm(f.posts[r.posts[j + 1]]), sag = 0.05 + 0.5 * (1 - min(a, b)), dip = (t) => sag * 4 * t * (1 - t), i = min(3, floor(k * 4)); return seat(mix(A[0], B[0], k), mix(A[1], B[1], k) - mix(dip(i / 4), dip((i + 1) / 4), k * 4 - i) + 0.014, mix(A[2], B[2], k), h);
}
const chain = (f, r, sd, h) => (s) => {
  const [j] = bayOf(r, s), b = f.bays[r.bays[j]]; if (b.out > 0 || s - r.at[j] < 0.45 || r.at[j + 1] - s < 0.45) return null; const k = r.rail.rev ? r.len - s : s;
  if (!(r.rail.sticks || []).some((o) => o.home && k > o.s0 + 0.3 && k < o.s1 - (o.over > 0 ? 1.4 : 0.3) && rests(f, o.hit, PERCH.settle))) return null;
  if (r.tiers > 1 && f.runs.some((o) => o.side === r.side && o.s0 === r.s0 && (o.up || 0) > (r.up || 0) && (o.rail?.sticks?.length || o.mesh.state !== 'none'))) return null;      // higher up there is more of it
  if (r.barb?.q.length) return strand(f, r, sd, h, s); const q = railAt(f, r, s); return seat(q[0], q[1] + f.spec.od.rail / 2, q[2], h);
};
const wood = (f, r, sd, h) => (s) => {
  const S = f.spec, [j, k0] = bayOf(r, s), b = f.bays[r.bays[j]], A = f.posts[r.posts[j]], B = f.posts[r.posts[j + 1]]; if (A.state !== 'set' || B.state !== 'set') return null;
  const dx = B.x - A.x, dz = B.z - A.z, d = hypot(dx, dz) || 1, ux = dx / d, uz = dz / d, la = low(A), lb = low(B), at = k0 * d, T = hasRise() ? max(riseAt(A.x, A.z), riseAt(B.x, B.z)) : 0, up = (x, z) => (T ? T - riseAt(x, z) : 0), wb = b.wb || [];
  if (wb.some((v, i) => i % 3 === 0 && v !== 99)) {      // boards: the middle of the nearest one, once it and the ones beside it are nailed
    const L = boards(f, b), top = S.style === 'boardonboard' ? 1 : 0; let q = -1; L.forEach((o, i) => { if (o.layer === top && (q < 0 || abs(o.s * d / b.len - at) < abs(L[q].s * d / b.len - at))) q = i; }); const on = (i) => i < 0 || i >= L.length || (wb[i * 3] !== undefined && wb[i * 3] !== 99); if (q < 0 || !on(q) || !on(q - 1) || !on(q + 1)) return null;
    const o = L[q], lean = (wb[q * 3 + 1] || 0) * D2R, BH = S.height - FOOT, m = o.s * d / b.len + wb[q * 3] * IN * 0.5, off = BD + o.layer * BOARD_T, dn = mix(la, lb, unit(m / d)), x = A.x + ux * m, z = A.z + uz * m, t = m + sin(lean) * BH;
    if (t < 0.4 || t > d - 0.4) return null; const foot = FOOT + (wb[q * 3 + 2] || 0) * IN + up(x, z), y0 = dn ? max(min(foot, 0.03), foot - dn) : foot; return seat(A.x + ux * t - sd.nx * off, y0 + (dn ? foot + BH - dn - y0 : BH) * cos(lean), A.z + uz * t - sd.nz * off, h);
  }
  const W = b.ws || [], n = rowsAt(S).length; if (W.length < n || at < 0.5 || at > d - 0.5) return null; const y = rowsAt(S)[n - 1], fall = sin(W[n - 1] * D2R) * d, end = (v, dn) => (dn ? max(min(v, FLAT), v - dn) : v), ya = end((b.wf ? y - fall : y) + up(A.x, A.z), la), yb = end((b.wf ? y : y - fall) + up(B.x, B.z), lb);
  return seat(A.x + dx * k0 - sd.nx * ST, mix(ya, yb, k0) + STRINGER.h / 2, A.z + dz * k0 - sd.nz * ST, h);
};
const PICK = 0.396, panel = (f, r, sd, h) => (s) => {
  const [j, k] = bayOf(r, s), b = f.bays[r.bays[j]], A = f.posts[r.posts[j]], B = f.posts[r.posts[j + 1]]; if (!(b.pan >= 3)) return null; const H = f.spec.height - 0.25, d = hypot(B.x - A.x, B.z - A.z) || 1, ux = (B.x - A.x) / d, uz = (B.z - A.z) / d, len = d - 0.2267, la = low(A), lb = low(B), tilt = (b.droop || 0) * D2R - (la || lb ? Math.atan2(lb - la, d) : 0);
  const n = floor((len - 0.001) / PICK + 0.5), i = max(1, min(n - 2, round((k * d - 0.1133 - PICK / 2) / PICK))), x = -len / 2 + PICK / 2 + i * PICK, m = d / 2 + x * cos(tilt) - H / 2 * sin(tilt); return seat(A.x + ux * m, (A.plate && B.plate ? 0.29 : 0.2) + H / 2 - (la + lb) / 2 + x * sin(tilt) + H / 2 * cos(tilt), A.z + uz * m, h);
};
const temp = (f, r, sd, h) => (s) => {
  const [j, k] = bayOf(r, s), b = f.bays[r.bays[j]], A = f.posts[b.a], B = f.posts[b.b]; if (b.pan !== 1 || b.fell > 0 || s - r.at[j] < 0.5 || r.at[j + 1] - s < 0.5) return null; const y = f.spec.height + 0.1, a = (b.wob || 0) * 0.07 * (sd.uz * sd.nx - sd.ux * sd.nz > 0 ? -1 : 1), flip = (sd.uz * sd.nx - sd.ux * sd.nz > 0 ? -1 : 1);
  return seat(mix(A.x, B.x, k) + sd.nx * flip * sin(a) * y, y * cos(a) + TEMP.tube / 2, mix(A.z, B.z, k) + sd.nz * flip * sin(a) * y, h);
};
const farm = (f, r, sd, h) => (s) => {
  const M = r.mesh, [j, k] = bayOf(r, s), A = f.posts[r.posts[j]], B = f.posts[r.posts[j + 1]]; if (M.state !== 'tight' || s - r.at[j] < 0.7 || r.at[j + 1] - s < 0.7 || !rests(f, M.snapT, 3)) return null; if (max(low(A), low(B)) > 0.3 && [A.ft, B.ft].sort().join() === 'big,brace') return null;      // one of them went in too low: the wood rail of the brace stands up over the wire there
  const wire = (p, y) => { const d = low(p); return d ? y - d * unit((y - FARM.wireLow) / (FARM.high - FARM.wireLow)) : y; }, od = (p) => (FARM.od[p.ft] || FARM.od.tee) / 2;
  if (r.posts.some((i) => f.posts[i].ins)) { if (r.hot !== 2) return null; const sp = (p) => { const y = wire(p, HOT.y), q = postPoint(f, p, y), o = od(p) + 0.06 + HOT.off / 2; return [q[0] + sd.nx * o, y, q[2] + sd.nz * o]; }, a = sp(A), b = sp(B); return seat(mix(a[0], b[0], k), mix(a[1], b[1], k) + 0.02, mix(a[2], b[2], k), h); }      // the hot wire is over the page wire: that one, once it is wound tight
  const T = unit(M.T || 0); if (T < 0.55) return null; const y = FARM.high - mix(low(A), low(B), k) - wireSag(M, r.at[j + 1] - r.at[j], 1) * sin(PI * k), a = postPoint(f, A, y), b = postPoint(f, B, y), o = mix(od(A), od(B), k) + 0.035 + 0.02 * (1 - T) * sin(PI * k); return seat(mix(a[0], b[0], k) + sd.nx * o, y + 0.02, mix(a[2], b[2], k) + sd.nz * o, h);
};
/** Everything of one fence a bird could sit on. */
export function seatLines(f) {
  const L = [], S = f.spec; for (const r of f.runs) {
    if (r.gate) continue; const sd = f.sides[r.side], h = headTo(sd.nx, sd.nz), kind = S.wood ? wood : S.temp ? temp : S.panel ? panel : S.farm ? farm : r.rail ? chain : null; if (!kind) continue;
    const some = S.wood ? r.bays.some((i) => f.bays[i].ws?.length) : S.temp || S.panel ? r.bays.some((i) => f.bays[i].pan) : S.farm ? r.mesh.state === 'tight' : r.rail.sticks?.some((o) => o.home); if (some) { const at = kind(f, r, sd, h); L.push({ f, len: r.len, gap: PERCH.apart, at: (k) => at(k * r.len) }); }
  }
  if (!S.temp) for (const sd of f.sides) { const P = sd.posts.map((i) => f.posts[i]), h = headTo(sd.nx, sd.nz); if (P.some((p) => postSeat(f, p))) L.push({ f, posts: true, len: sd.len, gap: sd.len / max(1, P.length - 1) * 1.01, at: (k) => postSeat(f, P[min(P.length - 1, max(0, round(k * (P.length - 1))))], h) }); }
  return L;
}

/** A neighbour's fence, as view/fences.js, works.js and country.js draw it: a rail, or only the posts (n of them, s feet apart). */
function nextLine(ax, az, bx, bz, f) {
  const len = hypot(bx - ax, bz - az), ux = (bx - ax) / len, uz = (bz - az) / len, h = headTo(uz, -ux), every = f.kind === 'barbed' ? 10 : f.kind === 'wire' ? 14 : 8, n = max(1, round(len / every)), s = len / n, at = (m, y) => seat(ax + ux * m, y, az + uz * m, h);
  const Y = { picket: 3.8, iron: 4.9, rail: 4, wire: 4.4 }[f.kind]; if (Y) return { len, gap: s * 1.01, at: (k) => at(min(n, max(0, round(k * n))) * s, Y) };      // on the posts
  const y = f.kind === 'wood' ? 6.14 : f.kind === 'chain' ? (f.rear ? 5.075 : 4.075) : f.kind === 'barbed' ? 7.02 : 0; if (!y) return null; return { len, gap: PERCH.apart, at: (k) => { const m = k * len, d = abs(m - round(m / s) * s); return d < 0.4 ? null : at(m, y); } };
}
/** How high a bird has to be to be over one of the neighbours' fences. */
const HIGH = { wood: 6.35, picket: 3.8, iron: 4.9, rail: 4, wire: 4.4, barbed: 7.9, hedge: 5.6 }, highOf = (f) => (f.kind === 'chain' ? (f.rear ? 5.2 : 4.2) : f.kind === 'hedge' && f.rear ? 7.1 : HIGH[f.kind] || 6);

export function makePerches(T, { fences = () => [], world = () => null, low: flat = () => null } = {}) {
  const S = T.street, CELL = 16, key = (i, j) => i * 73856093 ^ j * 19349663; let grid = null, was = -1, tops = [], known = new Set(), moving = [], movedAt = -1, step = 0, townAt = -99, L0 = [], L0At = -99, sits = null, sitsAt = -99;
  const count = () => { let n = (S.solids ||= []).length; for (const l of S.lots) n += (l.fences?.length || 0) * 7; return n; };
  /** The neighbours' fences and everything else that always stands there, by where it is. Once, and again when a Project brings more of it. */
  function town() {
    if (grid && step - townAt < 30) return; townAt = step; const n = count(); if (grid && n === was) return; was = n; grid = new Map(); tops = []; known = new Set(S.solids); const homes = new Set(T.homes.map((q) => q.lot));
    const put = (o) => { const e = (o.r ?? hypot(o.hx, o.hz)) + 2; for (let i = floor((o.x - e) / CELL); i <= floor((o.x + e) / CELL); i++) for (let j = floor((o.z - e) / CELL); j <= floor((o.z + e) / CELL); j++) { const k = key(i, j); (grid.get(k) || grid.set(k, []).get(k)).push(o); } };
    for (const o of S.solids) if (!o.cam && (o.top ?? 9) >= 0.6 && o.tag !== 'fence') put({ x: o.x, z: o.z, r: o.r, hx: o.hx, hz: o.hz, rot: o.rot, top: /^(tree|pole|sign|hydrant)$/.test(o.tag || '') ? 0 : o.top ?? 9, room: PERCH.room });
    for (const o of S.solids) if (o.tag === 'fence') put({ x: o.x, z: o.z, hx: o.hx, hz: 0.1, rot: o.rot, top: o.tall || o.top, room: PERCH.next });
    const old = (lot, f, home) => {
      const [ax, az] = lotToWorld(lot, ...f.a), [bx, bz] = lotToWorld(lot, ...f.b), len = hypot(bx - ax, bz - az); if (len < 1) return; put({ x: (ax + bx) / 2, z: (az + bz) / 2, hx: len / 2 + 0.2, hz: f.kind === 'hedge' ? 1.5 : 0.2, rot: -Math.atan2(bz - az, bx - ax), top: highOf(f), room: PERCH.next, of: f }); if (home) { const L = nextLine(ax, az, bx, bz, f); if (L) { L.of = f; tops.push(L); } }
      if (f.gate) { const [gx, gz, d] = f.gate, a = 1.9 * d, x = gx + d * 0.4 + cos(a) * 1.9, z = gz - sin(a) * 1.9, [wx, wz] = lotToWorld(lot, x, z); put({ x: wx, z: wz, hx: 2, hz: 0.15, rot: lot.rot + a, top: 5.9, room: PERCH.next }); }      // their gate stands open
    };
    for (const l of S.lots) for (const f of l.fences || []) old(l, f, homes.has(l)); for (const p of S.plots || []) for (const f of p.fences || []) old({ x: p.x, z: p.z, rot: p.rot || 0 }, f, false);
  }
  /** The walls of his own fences, as the players bump into them: a bird goes by lines(), which knows how high they really are. */
  const ours = (o) => /^(yard(fence|gate|post|old)|oldpost)$/.test(o.tag || '') || (o.tag === 'fence' && lines().some((l) => gapTo(l, o.x, o.z) < 1));
  /** What stands there only now: machines, the truck, the trailer, piles. Looked up at most four times a second. */
  function loose(t) { const w = world(); if (!w) return moving = []; if (abs(t - movedAt) < 0.25) return moving; movedAt = t; moving = []; town(); for (const o of w.all()) if (!known.has(o) && !o.off && !o.cam && (o.top ?? 9) >= 0.6 && !ours(o)) moving.push(o); return moving; }
  /** The lines of his fences, as high as they will ever be. */
  function lines() {
    if (step - L0At < 6) return L0; L0At = step; const L = L0 = []; for (const f of fences()) {
      if (!f?.sides) continue; const H = f.spec.height || 5; let hi = 0; for (const p of f.posts) hi = max(hi, inch(p)); hi += f.spec.barb ? H + 1 : f.spec.wood ? H + 1.2 : f.spec.farm ? 5 : H + 0.35;
      for (const sd of f.sides) { let tall = 1; for (const i of sd.runs) tall = max(tall, f.runs[i].tiers || 1); L.push({ x: (sd.ax + sd.bx) / 2, z: (sd.az + sd.bz) / 2, hx: sd.len / 2 + (f.spec.barb ? 1.1 : 0.3), hz: f.spec.barb ? 1.1 : 0.25, rot: -Math.atan2(sd.uz, sd.ux), top: hi + H * (tall - 1), room: f.done ? PERCH.done : f.spec.farm ? PERCH.farm : PERCH.busy, f }); }
      for (const r of f.runs) if (r.gate) { const sd = f.sides[r.side], m = r.s0 + r.len / 2, slide = !!r.leaf?.slide; L.push({ x: sd.ax + sd.ux * m, z: sd.az + sd.uz * m, hx: r.len / 2 + (slide ? r.len : 0), hz: 0.25, rot: -Math.atan2(sd.uz, sd.ux), top: 0, room: slide ? 2.4 : (r.leaf?.double ? r.len / 2 : r.len) + 1, f }); }      // its gate swings there
    } return L;
  }
  const clear = (list, x, z, less) => { for (const o of list) if (gapTo(o, x, z) < (o.room ?? PERCH.room) - less) return false; return true; };
  /** slack: it stands there already, so it may be a little nearer before it has to go. */
  const ground = (x, z, slack = 0) => { town(); if (!slack && !T.nav.open(x, z)) return false; const w = world(); return clear(grid.get(key(floor(x / CELL), floor(z / CELL))) || [], x, z, slack) && clear(lines(), x, z, slack) && clear(flat() || [], x, z, slack) && (!w || w.free(x, z, PERCH.room - slack, null, true)); };
  /** Does nothing higher stand right beside this seat: another neighbour's fence that starts there, or one of his? */
  const alone = (p, L) => {
    town(); const over = (o) => (o.top ?? 9) > p.y + 0.1 && gapTo(o, p.x, p.z) < 0.55; for (const o of grid.get(key(floor(p.x / CELL), floor(p.z / CELL))) || []) if (o.of && o.of !== L.of && over(o)) return false;
    for (const o of lines()) if (o.f !== L.f && o.f.old !== L.f && L.f?.old !== o.f && over(o)) return false; return true;
  };
  const yard = (R) => { const F = fences().filter((f) => f?.sides?.length); if (!F.length) return null; const f = F[0]; for (let i = 0; i < 6; i++) { const sd = R.pick(f.sides), s = R.range(0, sd.len), o = R.range(PERCH.busy + 1, 34) * (R.chance(0.75) ? 1 : -1), x = sd.ax + sd.ux * s + sd.nx * o, z = sd.az + sd.uz * s + sd.nz * o; if (T.onRoad(x, z) > 20 && ground(x, z)) return { x, z }; } return null; };

  /** Over everything between a and b, straight up and straight down where that is what it takes. s: how big the bird is. */
  function route(a, b, bow, rise, t = 0) {
    town(); const dx = b.x - a.x, dz = b.z - a.z, L = hypot(dx, dz), n = max(3, min(800, ceil(L / 1.1))), X = [], Y = [], Z = [], own = [...lines().filter((o) => o.top), ...loose(t).filter((o) => o.tag !== 'fence' || o.top > 0)], ux = dx / (L || 1), uz = dz / (L || 1);
    const near = own.filter((o) => { const e = (o.r ?? hypot(o.hx, o.hz)) + abs(bow) + 3, k = unit(((o.x - a.x) * dx + (o.z - a.z) * dz) / (L * L || 1)); return hypot(a.x + dx * k - o.x, a.z + dz * k - o.z) < e; });
    for (let i = 0; i <= n; i++) {
      const k = i / n, w = sin(PI * k), x = a.x + dx * k - uz * bow * w, z = a.z + dz * k + ux * bow * w; let y = mix(a.y, b.y, k) + rise * w ** 0.8;
      for (const list of [grid.get(key(floor(x / CELL), floor(z / CELL))) || [], near]) for (const o of list) { const top = o.top ?? 9; if (top && y < top + PERCH.over && gapTo(o, x, z) < PERCH.side) y = top + PERCH.over; }
      X.push(x); Y.push(y); Z.push(z);
    }
    for (const way of [1, -1]) for (let i = way > 0 ? 1 : n - 1; i >= 0 && i <= n; i += way) Y[i] = max(Y[i], Y[i - way] - PERCH.steep * hypot(X[i] - X[i - way], Z[i] - Z[i - way]));
    let P = [[a.x, a.y, a.z]]; for (let i = 0; i <= n; i++) if (i || Y[0] - a.y > 0.01) P.push([X[i], Y[i], Z[i]]); if (Y[n] - b.y > 0.01) P.push([b.x, b.y, b.z]);
    // no sharp corners: each one is cut twice, a little
    for (const c of [0.4, 0.18]) { const Q = [P[0]]; for (let i = 1; i + 1 < P.length; i++) { const p = P[i]; for (const q of [P[i - 1], P[i + 1]]) { const l = hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) || 1, k = min(c / l, 0.4); Q.push([mix(p[0], q[0], k), mix(p[1], q[1], k), mix(p[2], q[2], k)]); } } Q.push(P[P.length - 1]); P = Q; }
    const o = { x: P.map((p) => p[0]), y: P.map((p) => p[1]), z: P.map((p) => p[2]), d: [0], len: 0, i: 0 }; for (let i = 1; i < P.length; i++) o.d.push(o.len += hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1], P[i][2] - P[i - 1][2])); return o;
  }
  /** A machine, a truck or a pile that came in the way since it took off: within the next few feet of this route? */
  const inWay = (o, d, t) => { const L = loose(t); if (!L.length) return false; const q = { x: 0, y: 0, z: 0 }, i = o.i; let hit = false; for (let k = 0; k < 4 && !hit; k++) { along(o, min(o.len, d + k * 3), q); hit = L.some((m) => q.y < (m.top ?? 9) + 0.2 && gapTo(m, q.x, q.z) < 0.2); } o.i = i; return hit; };
  /** Once a step of the game: what is looked up is looked up again only every few of them. */
  const tick = () => { step++; };
  /** A seat on a fence that is not in town any more: his yard was put away. */
  const gone = (L) => !!L.f && !fences().includes(L.f);
  return { tick, gone, ground, yard, alone, route, inWay, lines: () => { if (!sits || step - sitsAt > 10) { sitsAt = step; sits = fences().flatMap((f) => (f?.runs ? seatLines(f) : [])); } return sits; }, next: () => { town(); return tops; } };
}
/** Where on a route after d feet. Only ever forward. */
export function along(o, d, out) { const n = o.d.length - 1; while (o.i < n - 1 && o.d[o.i + 1] < d) o.i++; const i = o.i, k = unit((d - o.d[i]) / (o.d[i + 1] - o.d[i] || 1)); out.x = mix(o.x[i], o.x[i + 1], k); out.y = mix(o.y[i], o.y[i + 1], k); out.z = mix(o.z[i], o.z[i + 1], k); return out; }

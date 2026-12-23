// view/fences.js — the neighbours' old fences, decks, and street furniture.
import { into } from '../shared/kit.js';
import { C, SKIN } from './builder.js';
import { rail } from './house.js';
import { growHedge } from './leaves.js';
import { drawBarbed } from './works.js';
import { drawWire } from './country.js';

const WHITE = '#f3f0e8', GALV = '#aab0b3', WOOD = ['#a98257', '#8d7a66', '#9b6c45', '#86786a'];
const netUV = (w, h) => ({ uv: [[0, 0], [w, 0], [w, h], [0, h]] });

/** A run of fence between two lot points. ctx: { b, net, L } = solids, see-through mesh, leaves. */
export function drawFence(ctx, f, lod, R) {
  const { b, net, L } = ctx, [ax, az] = f.a, [bx, bz] = f.b, len = Math.hypot(bx - ax, bz - az);
  if (len < 1) return; if (f.kind === 'barbed') return drawBarbed(ctx, f, lod); if (f.kind === 'wire') return drawWire(ctx, f, lod);
  b.push(ax, 0, az, -Math.atan2(bz - az, bx - ax));   // now x runs along the fence
  const k = f.kind, n = Math.max(1, Math.round(len / 8)), s = len / n, age = f.age ?? 0.3;
  if (lod === 0) {                                    // far off: one thin board the right colour
    const c = k === 'wood' ? C(WOOD[Math.floor(age * 3.99)]) : k === 'hedge' ? C('#3f6430') : C(k === 'picket' ? WHITE : '#8f9391');
    if (k !== 'chain' && k !== 'iron') { const w = k === 'hedge' ? 1.2 : 0.06; b.box(0, -2, -w, len, k === 'picket' ? 3.4 : 6, w, c, k === 'hedge' ? SKIN.leafy : SKIN.boards, { skip: 'dlr', ao: 0.7 }); }
    b.pop(); return;
  }
  if (k === 'wood') {
    const col = C(WOOD[Math.floor(age * 3.99)]), h = 6;
    b.box(0, 0.12, -0.05, len, h, 0.05, col, SKIN.boards, { skip: 'd', ao: 0.72 });
    if (lod > 0) {
      b.box(0, h, -0.2, len, h + 0.14, 0.2, col, 0, { skip: '' });
      for (const y of [0.9, 3, 5.1]) b.box(0, y, -0.2, len, y + 0.28, -0.05, col, 0, { skip: 'f' });
      for (let i = 0; i <= n; i++) b.box(i * s - 0.16, 0, -0.36, i * s + 0.16, h + 0.35, -0.04, col);
    }
  } else if (k === 'chain') {
    const black = age > 0.6, col = C(black ? '#22262a' : GALV), h = f.rear ? 5 : 4;
    for (let i = 0; i <= n; i++) { const r = i === 0 || i === n ? 0.13 : 0.09; b.cyl(i * s, 0, 0, r, r, h + (r > 0.1 ? 0.2 : 0), lod > 1 ? 6 : 3, col); }
    b.bar([0, h, 0], [len, h, 0], 0.075, col, 0, lod > 1 ? 5 : 3);
    net.f = b.f; net.poly([[0, 0.1, 0], [len, 0.1, 0], [len, h, 0], [0, h, 0]], C(black ? '#2b3034' : '#c3c9cc'), 0, netUV(len, h));
  } else if (k === 'picket' || k === 'iron') {
    const iron = k === 'iron', col = C(iron ? '#1f2326' : WHITE), h = iron ? 4.6 : 3.5, gap = lod > 1 ? (iron ? 0.46 : 0.52) : 1.1;
    const c = Math.round(len / gap), hw = iron ? 0.045 : lod > 1 ? 0.15 : 0.27;
    for (let i = 0; i < c; i++) {
      const x = (i + 0.5) * len / c, t = iron ? h : h - 0.25 + 0.22 * Math.cos(((x % s) / s - 0.5) * 3.1);
      b.box(x - hw, 0.25, 0, x + hw, t, iron ? 0.09 : 0.07, col, 0, { skip: lod > 1 ? 'd' : 'dlr' });
    }
    for (const y of iron ? [0.7, h - 0.6] : [0.9, 2.5]) b.box(0, y, -0.12, len, y + (iron ? 0.12 : 0.28), 0, col, 0, { skip: '' });
    for (let i = 0; i <= n; i++) b.box(i * s - 0.16, 0, -0.2, i * s + 0.16, h + 0.3, 0.12, col);
  } else if (k === 'rail') {
    const col = C('#8b7a66');
    for (let i = 0; i <= n; i++) b.box(i * s - 0.22, 0, -0.22, i * s + 0.22, 4, 0.22, col, SKIN.boards);
    for (let i = 0; i < n; i++) for (const y of [0.9, 2.1, 3.3]) b.bar([i * s - 0.3, y + R.range(-0.12, 0.12), 0.05], [(i + 1) * s + 0.3, y + R.range(-0.12, 0.12), -0.05], 0.17, col);
  } else if (k === 'hedge') {
    const h = f.rear ? 6.5 : 5;
    b.box(0.3, 0, -1.0, len - 0.3, h - 0.5, 1.0, C('#38592b', 0.75), SKIN.leafy, { ao: 0.6 });
    if (lod > 0) {
      const p = (x, z) => { const F = b.f; return [F.x + x * F.c + z * F.s, F.z - x * F.s + z * F.c]; };
      L.at(0, 0, 0, 1, 0, C(age > 0.5 ? '#4f7a35' : '#5d7f3a')); growHedge(L, p(0, 0), p(len, 0), h, 3, R, 0, lod > 1 ? 1 : 0.6);
    }
  }
  b.pop();
  if (f.gate) {                                       // the gate, standing open
    const sd = f.gate[2]; b.push(f.gate[0] + sd * 0.4, 0, f.gate[1], 1.9 * sd);
    if (k === 'wood') b.box(0, 0.3, -0.1, 3.8, 5.8, 0.05, C(WOOD[1]), SKIN.boards); else {
      const c = C(GALV); for (const [p, q] of [[[0, 0.3, 0], [3.8, 0.3, 0]], [[0, 4, 0], [3.8, 4, 0]], [[0, 0.3, 0], [0, 4, 0]], [[3.8, 0.3, 0], [3.8, 4, 0]]]) b.bar(p, q, 0.07, c);
      net.f = b.f; net.poly([[0, 0.3, 0], [3.8, 0.3, 0], [3.8, 4, 0], [0, 4, 0]], C('#c3c9cc'), 0, netUV(3.8, 3.7));
    }
    b.pop();
  }
}

export function drawDeck(b, D, lod) {
  const c = C(D.col);
  if (D.kind === 'patio') { b.box(D.x0, -0.2, D.z0, D.x1, 0.22, D.z1, C('#b5aa97'), SKIN.paver); return; }
  b.box(D.x0, D.y - 0.6, D.z0, D.x1, D.y, D.z1, c, 0, { top: c, topSkin: SKIN.planks, ao: 0.8, skip: '' });
  if (lod < 1) return;
  b.box(D.x0 + 0.3, 0, D.z0 + 0.3, D.x1 - 0.3, D.y - 0.6, D.z1, C('#4b3f33'), SKIN.boards, { skip: 'td', ao: 0.5 });
  if (D.y > 0.7) { const n = Math.max(1, Math.round(D.y / 0.65)); for (let i = 1; i <= n; i++) b.box(D.stair - 2, 0, D.z0 - i * 0.95, D.stair + 2, D.y * (1 - i / (n + 1)), D.z0, c, SKIN.planks); }
  if (!D.rail) return;
  const y = D.y, ps = [D.x0 + 0.15, D.stair - 2.2, D.stair + 2.2, D.x1 - 0.15];
  for (const x of ps) b.box(x - 0.17, y, D.z0, x + 0.17, y + 3.4, D.z0 + 0.34, c);
  if (ps[1] - ps[0] > 1) rail(b, ps[0], ps[1], D.z0 + 0.17, y, c, lod);
  if (ps[3] - ps[2] > 1) rail(b, ps[2], ps[3], D.z0 + 0.17, y, c, lod);
  for (const x of [D.x0 + 0.17, D.x1 - 0.17]) { b.push(x, 0, D.z1, Math.PI / 2); rail(b, 0, D.z1 - D.z0, 0, y, c, lod); b.pop(); }
}

export function drawPole(b, p, rot, lod = 0) {
  if (p.hydrant && lod) { b.push(p.hydrant[0], p.y, p.hydrant[1], p.v > 0 ? 0 : Math.PI); if (!into(b, 'fire-hydrant')) { const r = C('#c8321f'); b.cyl(0, 0, 0, 0.42, 0.38, 2, 8, r); b.cyl(0, 2, 0, 0.45, 0.1, 0.55, 8, r); b.box(-0.7, 1.35, -0.18, 0.7, 1.7, 0.18, r); } b.pop(); }
  const w = C('#6b5a48'), g = C('#8f979b'); b.push(p.x, p.y, p.z, rot);
  b.cyl(0, -0.5, 0, 0.55, 0.36, 36.5, 8, w, SKIN.boards);
  b.box(-4.2, 33.2, -0.2, 4.2, 33.7, 0.2, w, 0, { skip: '' });
  for (const x of [-3.8, -1.6, 1.6, 3.8]) b.cyl(x, 33.7, 0, 0.14, 0.2, 0.7, 6, C('#7a4f3a'));
  for (const s of [-2.5, 2.5]) b.bar([s, 33.2, 0], [0, 31, 0], 0.08, g, 0, 3);
  if (p.can) { b.cyl(0, 25.6, -1.4, 0.95, 0.95, 3.4, 10, C('#9aa3a6')); b.cyl(0.3, 29, -1.4, 0.13, 0.13, 0.8, 5, C('#7a4f3a')); }
  if (p.lamp) {
    b.bar([0, 25, 0], [5.4, 27, 0], 0.14, g, 0, 5); b.box(5, 26.7, -0.5, 7.4, 27.2, 0.5, g, 0, { skip: '' });
    b.out([[5.2, 26.66, -0.4], [7.2, 26.66, -0.4], [7.2, 26.66, 0.4], [5.2, 26.66, 0.4]], [0, -1, 0], [0.99, 1, 0], SKIN.glass, { uv: [[0, 0.6], [1, 0.6], [1, 0.6], [0, 0.6]] });
  }
  b.pop();
}

export function drawSign(b, s, x, y, z) {
  b.push(x, y, z, s.rot); const g = C('#8f979b'), wh = C(WHITE);
  if (s.kind === 'name') {
    b.cyl(0, 0, 0, 0.1, 0.1, 8.38, 6, g); b.cyl(0, 9.2, 0, 0.06, 0.06, 0.14, 6, g);
  } else {
    b.cyl(0, 0, 0, 0.1, 0.1, 9, 6, g); const stop = s.kind === 'stop', n = stop ? 8 : 4, r = 1.35;
    const face = (rr, zz, dir, c) => { const p = []; for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * 6.2832; p.push([Math.cos(a) * rr, 8 + Math.sin(a) * rr, zz]); } b.fan(p, [0, 0, dir], c); };
    face(r, 0.12, 1, wh); face(r * 0.88, 0.15, 1, stop ? C('#b3201c') : wh); face(r, 0.1, -1, C('#8f9396'));
    if (!stop) for (const a of [-0.45, 0.1]) b.box(a, 7.5, 0.15, a + 0.35, 8.1, 0.18, C('#222222'));
  }
  b.pop();
}

function barricade(b, h, i) {
  const o = C('#e8641c'), wh = C(WHITE); if (into(b, 'barricade', { s: h / 3 })) return;
  for (const y of [1.3, 3.2]) b.box(-h, y, -0.08, h, y + 0.85, 0.08, o, SKIN.stripes, { skip: '', ao: 1 });
  for (const x of [-h + 0.5, h - 0.5]) for (const z of [-1.1, 1.1]) b.bar([x, 4.2, 0], [x, 0, z], 0.1, wh);
  if (i % 2 === 0) b.cyl(h - 0.5, 4.1, 0, 0.3, 0.3, 0.6, 7, C('#f2a51c'));
}
function cone(b) { const o = C('#e8641c'), wh = C(WHITE); if (into(b, 'traffic-cone')) return; b.box(-0.6, 0, -0.6, 0.6, 0.14, 0.6, o); b.cyl(0, 0.14, 0, 0.42, 0.28, 1.0, 8, o); b.cyl(0, 1.14, 0, 0.28, 0.2, 0.5, 8, wh); b.cyl(0, 1.64, 0, 0.2, 0.07, 0.6, 8, o); }
/** What drawClosure put aside in b.later: the barricades and the cones, on their own so the kit's can take over when they come in. */
export function drawLater(b, list) { for (const q of list) { b.f = q.f; if (q.k === 'cone') cone(b); else barricade(b, q.h, q.i); } }
/** Barricades across the way, cones in front; some with the road dug up behind. */
export function drawClosure(b, c, R) {
  b.push(c.u, -0.45, c.v, c.rot);
  const n = Math.max(1, Math.round(c.half * 2 / 6.5)), w = c.half * 2 / n, front = c.across ? -1 : 1;
  for (let i = 0; i < n; i++) {
    b.push(R.range(-0.4, 0.4), 0.1, -c.half + (i + 0.5) * w, Math.PI / 2 + R.range(-0.1, 0.1)); const h = w / 2 - 0.35;
    if (b.later) b.later.push({ f: b.f, k: 'barricade', h, i }); else barricade(b, h, i);
    b.pop();
    b.push((c.across ? c.dir * (c.rot > 0 ? 1 : -1) * 5 : c.dir * 5) * (c.cones ? 0.3 : 1) + R.range(-1, 1), 0.02, -c.half + (i + 0.5) * w + R.range(-1, 1));
    if (b.later) b.later.push({ f: b.f, k: 'cone' }); else cone(b); b.pop();
  }
  if (c.dig) {
    b.push(-c.dir * 11, 0, 0);
    for (let k = 0; k < 4; k++) { const r = R.range(4, 6.5); b.cyl(R.range(-2, 2), 0, -8 + k * 4.5, r, r * 0.25, R.range(2.6, 4.6), 9, C('#7b6149'), SKIN.dirt, { ao: 0.7 }); }
    for (let k = 0; k < 4; k++) b.bar([-c.dir * (10 + k * 1.5), 0.8, -9], [-c.dir * (10 + k * 1.5), 0.8, 9], 0.7, C('#2d6f8c'), 0, 9);
    b.pop();
  }
  void front; b.pop();
}

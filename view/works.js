// view/works.js — the industrial area: plain big buildings with loading doors, what stands in their yards, the high fence with wire on top.
// Shapes only, off the plain lists gen/areas.js makes. Nothing here moves.
import { C, SKIN } from './builder.js';

const { sin, cos, PI, floor, round, max, min, abs, hypot, atan2 } = Math, GALV = '#a9b0b3', BLACK = '#1f2124', UV = { uv: [[0, 0], [1, 0], [1, 1], [0, 1]] };
const ring = (n, r) => Array.from({ length: n }, (_, i) => [cos(i / n * 2 * PI) * r, sin(i / n * 2 * PI) * r]);
/** A pair of wheels (or duals) on one axle, z along the truck. */
function axle(b, z, half, r, lod, wide = 0.9) { if (!lod) return; for (const s of [-1, 1]) { b.push(s * half, r, z); b.extrude(ring(lod > 1 ? 12 : 7, r), s > 0 ? -wide : -0.05, s > 0 ? 0.05 : wide, C('#232427')); if (lod > 1) b.extrude(ring(8, r * 0.52), s > 0 ? 0.03 : -0.09, s > 0 ? 0.09 : -0.03, C('#c3c7c9')); b.pop(); } }

/** The tractor of a truck, nose at z0, 18 ft long. */
function cab(b, z0, col, lod) {
  const c = C(col), w = 4; b.box(-w, 1.6, z0 + 0.4, w, 6.2, z0 + 4.6, c, SKIN.car, { ao: 0.7 }); b.box(-w, 1.6, z0 + 4.6, w, 11.4, z0 + 11, c, SKIN.car, { ao: 0.7 }); if (!lod) return;
  b.box(-1.5, 1.4, z0 + 10, 1.5, 3, z0 + 18, C(BLACK)); b.box(-w, 1, z0, w, 2.3, z0 + 0.5, C('#c9cdcf')); b.box(-2, 2.6, z0 + 0.25, 2, 5.6, z0 + 0.42, C('#8d9396'), SKIN.batten, { skip: '' });
  b.out([[-w + 0.4, 6.6, z0 + 4.55], [w - 0.4, 6.6, z0 + 4.55], [w - 0.4, 9.7, z0 + 4.55], [-w + 0.4, 9.7, z0 + 4.55]], [0, 0, -1], [0, 0.1, 0], SKIN.glass, UV); for (const s of [-1, 1]) { b.out([[s * (w + 0.03), 6.6, z0 + 5.2], [s * (w + 0.03), 6.6, z0 + 8.2], [s * (w + 0.03), 9.5, z0 + 8.2], [s * (w + 0.03), 9.5, z0 + 5.2]], [s, 0, 0], [0, 0.1, 0], SKIN.glass, UV); b.cyl(s * 3.4, 3, z0 + 11.6, 0.28, 0.28, 10, 6, C('#c3c7c9')); b.box(s * 4.5 - 0.35, 7, z0 + 4.4, s * 4.5 + 0.35, 8.6, z0 + 4.7, C(BLACK)); }
  axle(b, z0 + 3.2, 3.9, 1.7, lod); for (const q of [12.8, 16.6]) axle(b, z0 + q, 3.9, 1.7, lod, 1.7);
}
/** A van body from z0 (front) to z1 (doors). */
function vanBox(b, z0, z1, y, h, col, lod) { const w = 4.2; b.box(-w, y, z0, w, h, z1, C(col), lod ? SKIN.batten : 0, { skip: lod ? '' : 'd', ao: 0.85 }); if (!lod) return; b.box(-w - 0.05, y - 0.25, z0, w + 0.05, y + 0.2, z1, C('#7d8386'), 0, { skip: 'd' }); b.box(-0.08, y + 0.2, z1, 0.08, h - 0.3, z1 + 0.12, C('#6c7174')); for (const s of [-1, 1]) for (const q of [1.2, 3]) b.box(s * q - 0.06, y + 0.3, z1, s * q + 0.06, h - 0.4, z1 + 0.2, C('#8d9396')); for (const s of [-1, 1]) b.box(s * 3.4 - 0.5, y - 0.1, z1, s * 3.4 + 0.5, y + 0.2, z1 + 0.08, C('#b3201c')); }
function trailer(b, z0, z1, col, lod, legs) { vanBox(b, z0, z1, 4, 13.4, col, lod); if (!lod) return; under(b, z0 + 2, z1 - 1, z1 - 12, z1 - 5, 3.8); for (const q of [10.5, 6.4]) axle(b, z1 - q, 4, 1.65, lod, 1.7); b.box(-3.4, 2, z1 - 0.5, 3.4, 2.3, z1 - 0.2, C('#d9d9d2'), SKIN.stripes, { skip: '' }); if (legs) for (const s of [-1, 1]) b.box(s * 2.7 - 0.25, 0, z0 + 9, s * 2.7 + 0.25, 4, z0 + 9.5, C('#5c6265')); }

/** What carries a trailer: two long beams under it and the frame its wheels hang on. */
function under(b, z0, z1, a0, a1, top) { const c = C('#33363a'); for (const s of [-1, 1]) b.box(s * 1.7 - 0.25, top - 0.8, z0, s * 1.7 + 0.25, top, z1, c, 0, { skip: 't' }); b.box(-2.4, 1.5, a0, 2.4, top - 0.7, a1, c, 0, { skip: '' }); }

export const WORKS = {
  trailer(b, it, { lod }) { trailer(b, -24, 24, it.col, lod, true); },
  rig(b, it, { lod }) { cab(b, -33.5, it.cab, lod); trailer(b, -14.5, 33.5, it.col, lod, false); },
  boxtruck(b, it, { lod }) { cab(b, -13, it.cab, lod); vanBox(b, -1.6, 13, 3.4, 12.4, it.col, lod); if (lod) axle(b, 8, 3.9, 1.6, lod, 1.7); },
  tanker(b, it, { lod }) { cab(b, -22, it.cab, lod); b.push(0, 7.2, 0); b.push(0, 0, 0, PI / 2); b.pop(); b.bar([0, 0, -3], [0, 0, 22], 3.7, C('#c9ced1'), 0, lod > 1 ? 16 : 8); for (const z of [-3, 22]) b.fan(ring(12, 3.7).map(([x, y]) => [x, y, z]), [0, 0, z > 0 ? 1 : -1], C('#aeb4b7')); b.pop(); if (lod) { b.box(-3.8, 3, -2, 3.8, 3.5, 21, C('#5c6265'), 0, { skip: '' }); for (const q of [14, 18]) axle(b, q, 3.9, 1.65, lod, 1.7); } },
  /** A flat trailer waiting in a yard, with or without something on it. */
  flat(b, it, { lod }) {
    b.box(-4.2, 4, -22, 4.2, 4.7, 22, C('#4d4a44'), 0, { skip: '', top: C('#8a6f4f'), topSkin: SKIN.planks }); if (lod) { under(b, -20, 21, 10.6, 17.4, 4); for (const q of [12, 16]) axle(b, q, 4, 1.65, lod, 1.7); for (const s of [-1, 1]) b.box(s * 2.7 - 0.25, 0, -13, s * 2.7 + 0.25, 4, -12.5, C('#5c6265')); }
    if (it.load < 0.45) for (let r = 0; r < 2; r++) for (let k = 0; k < 4 - r; k++) b.bar([(k - (3 - r) / 2) * 1.9, 5.7 + r * 1.7, -19], [(k - (3 - r) / 2) * 1.9, 5.7 + r * 1.7, 19], 0.92, C(r ? '#b9bec0' : '#a5abae'), 0, lod > 1 ? 8 : 5); else if (it.load < 0.8) for (const z of [-15, -4, 7]) b.box(-3.6, 4.7, z, 3.6, 8.4, z + 10, C('#c9a673'), SKIN.boards, {});
  },
  heap(b, it, { lod }) { const c = C(it.mat), k = it.s; b.cyl(0, -0.2, 0, 11 * k, 6 * k, 3.6 * k, lod > 1 ? 13 : 8, c, SKIN.dirt, { cap: false, ao: 0.75 }); b.cyl(0.6, 3.4 * k, 0.3, 6.1 * k, 0.6, 4.2 * k, lod > 1 ? 11 : 7, c, SKIN.dirt); },
  tank(b, it, { lod }) {
    const r = it.solid[0], c = C(it.col), n = lod > 1 ? 24 : lod ? 14 : 9; b.cyl(0, 0, 0, r, r, it.h, n, c, 0, { cap: false }); b.cyl(0, it.h, 0, r, 0.5, r * 0.22, n, c); if (!lod) return; b.cyl(0, 0, 0, r + 0.6, r + 0.6, 0.6, n, C('#aaa598'), SKIN.concrete); for (const y of [it.h * 0.34, it.h * 0.67, it.h - 0.3]) b.cyl(0, y, 0, r + 0.08, r + 0.08, 0.22, n, C(it.col, 0.82), 0, { cap: false });
    if (lod > 1) { for (const s of [-0.7, 0.7]) b.bar([s, 0, r + 0.5], [s, it.h + 1, r + 0.5], 0.08, C('#d8a83a')); for (let y = 1; y < it.h; y += 1.3) b.bar([-0.7, y, r + 0.5], [0.7, y, r + 0.5], 0.05, C('#d8a83a'), 0, 3); } b.bar([r, 1.6, 0], [r + 7, 1.6, 0], 0.4, C(GALV), 0, 6);
  },
  loaderbig(b, it, { lod }) {                              // a wheel loader, bucket down
    const y = C('#d9a21c'), d = C(BLACK); for (const z of [-4.2, 5]) axle(b, z, 4.1, 2.6, max(1, lod), 2); b.box(-3, 3, 2, 3, 7.4, 10.6, y, 0, {}); b.box(-2.2, 2.6, -6, 2.2, 5.6, 2, y, 0, {}); b.box(-2.5, 7, -1.4, 2.5, 11.4, 3.6, d, SKIN.glass, { skip: 'd' }); b.box(-2.8, 11.4, -1.7, 2.8, 11.8, 3.9, y); for (const s of [-1.6, 1.6]) b.bar([s, 5.4, -4], [s, 1.6, -11], 0.45, y); b.extrude([[-10.6, 4], [-10.6, 0.3], [-14.6, 0.1], [-11.6, 1.2]], -4.6, 4.6, C('#8d8f90'));
  },
  slidegate(b, it, { lod, net }) {                         // pushed open along the fence
    const g = C(GALV), w = it.w, o = it.dir * (w - 2), x0 = o - w / 2, x1 = o + w / 2; b.bar([x0, 0.6, 0], [x1, 0.6, 0], 0.13, g, 0, 4); b.bar([x0, 7, 0], [x1, 7, 0], 0.13, g, 0, 4); const n = round(w / 8); for (let i = 0; i <= n; i++) b.bar([x0 + w * i / n, 0.6, 0], [x0 + w * i / n, 7, 0], 0.1, g, 0, lod > 1 ? 4 : 3); if (net) { net.f = b.f; net.poly([[x0, 0.6, 0], [x1, 0.6, 0], [x1, 7, 0], [x0, 7, 0]], C('#c3c9cc'), 0, { uv: [[0, 0], [w, 0], [w, 6.4], [0, 6.4]] }); }
    for (const s of [-1, 1]) for (const q of [0, 0.9]) b.cyl(s * w / 2, 0, 0.8 - q, 0.18, 0.18, 8, 6, g);
  },
};

/** Chain link 7 ft high with three strands of barbed wire on arms leaning out. */
export function drawBarbed(ctx, f, lod) {
  const { b, net } = ctx, [ax, az] = f.a, [bx, bz] = f.b, len = hypot(bx - ax, bz - az); if (len < 1) return; b.push(ax, 0, az, -atan2(bz - az, bx - ax)); const n = max(1, round(len / 10)), s = len / n, g = C(GALV), h = 7;
  if (!lod) { b.pop(); return; } for (let i = 0; i <= n; i++) { const end = i === 0 || i === n; b.cyl(i * s, 0, 0, end ? 0.13 : 0.1, end ? 0.13 : 0.1, h, lod > 1 ? 6 : 3, g); b.bar([i * s, h, 0], [i * s, h + 0.9, 0.7], 0.06, g, 0, 3); }
  b.bar([0, h - 0.05, 0], [len, h - 0.05, 0], 0.07, g, 0, lod > 1 ? 5 : 3); for (let k = 1; k < 4; k++) b.bar([0, h + 0.3 * k, 0.7 * k / 3], [len, h + 0.3 * k, 0.7 * k / 3], lod > 1 ? 0.025 : 0.035, C('#8d9396'), 0, 3);
  net.f = b.f; net.poly([[0, 0.1, 0], [len, 0.1, 0], [len, h, 0], [0, h, 0]], C('#c3c9cc'), 0, { uv: [[0, 0], [len, 0], [len, h], [0, h]] }); b.pop();
}

/** One building (gen/areas.js plant): walls, a flat roof behind a low edge, doors, docks, the office. */
export function drawPlant(b, H, lod) {
  const col = C(H.sid[1]), sk = SKIN[H.sid[0]] ?? 0, band = C(H.band), roof = C(H.roofCol);
  for (const v of H.vols) {
    const top = v.h, off = v === H.office; b.box(v.x0, -0.5, v.z0, v.x1, top, v.z1, col, sk, { top: roof, topSkin: 0, ao: 0.8 }); if (!lod) continue;
    for (const [x0, z0, x1, z1] of [[v.x0 - 0.2, v.z1 - 0.8, v.x1 + 0.2, v.z1 + 0.2], [v.x0 - 0.2, v.z0 - 0.2, v.x1 + 0.2, v.z0 + 0.8], [v.x0 - 0.2, v.z0 + 0.8, v.x0 + 0.8, v.z1 - 0.8], [v.x1 - 0.8, v.z0 + 0.8, v.x1 + 0.2, v.z1 - 0.8]]) b.box(x0, top - (off ? 1.2 : 1.8), z0, x1, top + 1, z1, band, 0, { skip: 'd', ao: 1 });
    b.box(v.x0 - 0.1, -0.5, v.z0 - 0.1, v.x1 + 0.1, H.kind === 'dock' && !off ? 3.8 : 2, v.z1 + 0.1, C('#aaa598'), SKIN.concrete, { skip: 'td', ao: 0.7 });
  }
  const m = H.main, w = m.x1 - m.x0, d = m.z1 - m.z0, fr = C('#e4e1d8'); if (!lod) { for (const k of H.docks) b.out([[k.x - 4.5, 4, k.z + 0.15], [k.x + 4.5, 4, k.z + 0.15], [k.x + 4.5, 14, k.z + 0.15], [k.x - 4.5, 14, k.z + 0.15]], [0, 0, 1], C('#e8e6df')); for (const g of H.gdoors) b.out([[g.x - g.w / 2, 0, g.z + 0.15], [g.x + g.w / 2, 0, g.z + 0.15], [g.x + g.w / 2, g.h, g.z + 0.15], [g.x - g.w / 2, g.h, g.z + 0.15]], [0, 0, 1], C('#e8e6df')); return; }
  for (let i = 0, n = max(1, round(w * d / 3600)); i < n; i++) { const x = m.x0 + w * ((i * 0.37 + 0.22) % 1) * 0.8 + w * 0.08, z = m.z0 + d * ((i * 0.61 + 0.3) % 1) * 0.7 + d * 0.12; b.box(x - 3.4, m.h, z - 2.4, x + 3.4, m.h + 4, z + 2.4, C('#c4c8c9'), 0, {}); if (lod > 1) b.cyl(x + 1.5, m.h + 4, z, 1.2, 1.2, 0.5, 10, C('#6c7174')); }      // the units on the roof
  for (const k of H.docks) {                               // a dock: door 4 ft up, black cushion round it, bumpers, a light
    b.box(k.x - 4.5, 4, k.z, k.x + 4.5, 14, k.z + 0.14, C('#e8e6df'), SKIN.gdoor, { skip: 'bd' }); const p = C('#2b2d2f'); b.box(k.x - 5.7, 3.8, k.z, k.x - 4.4, 15.4, k.z + 0.9, p, 0, { skip: 'b' }); b.box(k.x + 4.4, 3.8, k.z, k.x + 5.7, 15.4, k.z + 0.9, p, 0, { skip: 'b' }); b.box(k.x - 4.4, 14, k.z, k.x + 4.4, 15.4, k.z + 0.9, p, 0, { skip: 'b' }); if (lod > 1) for (const s of [-1, 1]) { b.box(k.x + s * 3.4 - 0.6, 2.6, k.z, k.x + s * 3.4 + 0.6, 3.7, k.z + 0.7, C('#17181a')); b.box(k.x + s * 5.9 - 0.12, 0, k.z + 1.6, k.x + s * 5.9 + 0.12, 3.4, k.z + 1.84, C('#d8b02a')); }
  }
  for (const g of H.gdoors) { b.box(g.x - g.w / 2 - 0.4, 0, g.z, g.x + g.w / 2 + 0.4, g.h + 0.4, g.z + 0.1, fr, 0, { skip: 'bd' }); b.box(g.x - g.w / 2, 0, g.z, g.x + g.w / 2, g.h, g.z + 0.2, C('#e8e6df'), SKIN.gdoor, { skip: 'bd' }); if (lod > 1) for (const s of [-1, 1]) b.cyl(g.x + s * (g.w / 2 + 1), 0, g.z + 1.6, 0.3, 0.3, 3.4, 8, C('#d8b02a')); }
  { const D = H.door, z = D.z; b.box(D.x - 1.9, 0, z, D.x + 1.9, 7.4, z + 0.12, fr, 0, { skip: 'bd' }); b.box(D.x - 1.55, 0, z, D.x + 1.55, 7, z + 0.2, band, 0, { skip: 'bd' }); b.box(D.x - 2.6, 7.7, z, D.x + 2.6, 8, z + 2.6, C('#8d9396'), 0, { skip: '' }); }
  const glass = (x, y, z, ww, h) => { b.box(x - ww / 2 - 0.3, y - 0.3, z, x + ww / 2 + 0.3, y + h + 0.3, z + 0.12, fr, 0, { skip: 'bd' }); b.out([[x - ww / 2, y, z + 0.16], [x + ww / 2, y, z + 0.16], [x + ww / 2, y + h, z + 0.16], [x - ww / 2, y + h, z + 0.16]], [0, 0, 1], [0.1, 0.15, 0], SKIN.glass, UV); };
  if (H.office) { const o = H.office; for (let x = o.x0 + 5; x < o.x1 - 3; x += 7.4) if (abs(x - H.door.x) > 5) glass(x, 3, o.z1, 5.4, 4.4); } else if (H.kind === 'unit') { const n = max(2, round(w / 34)); for (let i = 0; i < n; i++) { const c = m.x0 + (i + 0.5) * w / n - H.flip * 9; if (abs(c - H.door.x) > 6 && c > m.x0 + 4 && c < m.x1 - 4) glass(c, 2.8, m.z1, 5, 4); } } else glass(H.door.x + H.flip * 7, 3, m.z1, 5, 4);
}

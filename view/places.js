// view/places.js: the park, the school and the ball diamond (gen/places.js): their plain flat-roofed buildings and what stands about there. Shapes only, nothing moves.
import { C, SKIN } from './builder.js';

const { PI, max, round } = Math, GALV = '#a9b0b3', WOOD = '#8f6a45', UV = { uv: [[0, 0], [1, 0], [1, 1], [0, 1]] };

/** One building: walls, a light band under the roof edge, windows in rows, a glass door under a flat canopy. */
export function drawPublic(b, H, lod) {
  const col = C(H.sid[1]), sk = SKIN[H.sid[0]] ?? 0, band = C(H.band), roof = C(H.roofCol), fr = C('#e4e1d8');
  for (const v of H.vols) {
    if (v.open) { bench(b, v, col, sk, roof, band, lod); continue; }
    b.box(v.x0, -0.5, v.z0, v.x1, v.h, v.z1, col, sk, { top: roof, topSkin: 0, ao: 0.82 }); if (!lod) continue;
    for (const [x0, z0, x1, z1] of [[v.x0 - 0.3, v.z1 - 0.6, v.x1 + 0.3, v.z1 + 0.3], [v.x0 - 0.3, v.z0 - 0.3, v.x1 + 0.3, v.z0 + 0.6], [v.x0 - 0.3, v.z0 + 0.6, v.x0 + 0.6, v.z1 - 0.6], [v.x1 - 0.6, v.z0 + 0.6, v.x1 + 0.3, v.z1 - 0.6]]) b.box(x0, v.h - 0.9, z0, x1, v.h + 0.7, z1, band, 0, { skip: '' });
    b.box(v.x0 - 0.1, -0.5, v.z0 - 0.1, v.x1 + 0.1, 1.2, v.z1 + 0.1, C('#a39d92'), SKIN.concrete, { skip: 'td', ao: 0.7 });
    if (lod > 1 && v.x1 - v.x0 > 50) for (let x = v.x0 + 18; x < v.x1 - 12; x += 46) { const z = (v.z0 + v.z1) / 2; b.box(x - 3, v.h, z - 2.2, x + 3, v.h + 3.4, z + 2.2, C('#c4c8c9'), 0, {}); }
  }
  for (const w of H.windows) { b.push(w.x, 0, w.z, { f: 0, b: PI, l: -PI / 2, r: PI / 2 }[w.face]); const a = w.w / 2, y0 = w.y, y1 = w.y + w.h; if (lod) b.box(-a - 0.25, y0 - 0.25, 0, a + 0.25, y1 + 0.25, 0.14, fr, 0, { skip: 'b' }); b.poly([[-a, y0, 0.17], [a, y0, 0.17], [a, y1, 0.17], [-a, y1, 0.17]], lod ? [w.lit ?? 0.3, 0, 0] : C('#34424c'), lod ? SKIN.glass : 0, UV); if (lod > 1) for (let i = 1, n = max(1, round(w.w / 3)); i < n; i++) b.box(-a + w.w * i / n - 0.07, y0, 0.15, -a + w.w * i / n + 0.07, y1, 0.24, fr, 0, { skip: 'b' }); b.pop(); }
  const D = H.door, wide = H.wide || 1.6; if (!lod) return; b.box(D.x - wide - 0.35, 0, D.z, D.x + wide + 0.35, 7.5, D.z + 0.12, fr, 0, { skip: 'bd' }); b.box(D.x - wide, 0, D.z, D.x + wide, 7.1, D.z + 0.2, C(H.doorCol || '#2f5f78'), 0, { skip: 'bd' });
  if (lod > 1) { b.poly([[D.x - wide + 0.35, 3.4, D.z + 0.22], [D.x + wide - 0.35, 3.4, D.z + 0.22], [D.x + wide - 0.35, 6.6, D.z + 0.22], [D.x - wide + 0.35, 6.6, D.z + 0.22]], [0.4, 0, 0], SKIN.glass, UV); if (wide > 2) b.box(D.x - 0.1, 0, D.z + 0.2, D.x + 0.1, 7.1, D.z + 0.28, fr); }
  b.box(D.x - wide - 1.2, 7.8, D.z, D.x + wide + 1.2, 8.15, D.z + (H.wide ? 7 : 3), band, 0, { skip: '' }); if (H.wide) for (const s of [-1, 1]) b.cyl(D.x + s * (wide + 0.8), 0, D.z + 6.4, 0.2, 0.2, 7.8, 6, fr);
}

/** The players' bench at a ball diamond: three walls and a roof, open towards the field (v.open: 'b', 'l' or 'r'). */
function bench(b, v, col, sk, roof, band, lod) {
  const cx = (v.x0 + v.x1) / 2, cz = (v.z0 + v.z1) / 2, side = v.open !== 'b', w = (side ? v.z1 - v.z0 : v.x1 - v.x0) / 2, d = (side ? v.x1 - v.x0 : v.z1 - v.z0) / 2; b.push(cx, 0, cz, { b: PI, r: PI / 2, l: -PI / 2 }[v.open]);      // from here on it opens towards +z
  b.box(-w, -0.3, -d, w, 7.4, -d + 0.6, col, sk, { ao: 0.8, skip: '' }); for (const s of [-1, 1]) b.box(s > 0 ? w - 0.6 : -w, -0.3, -d + 0.6, s > 0 ? w : -w + 0.6, 7.4, d, col, sk, { ao: 0.8, skip: '' }); b.box(-w - 0.3, 7.4, -d - 0.3, w + 0.3, 8, d + 0.6, band, 0, { top: roof, topSkin: 0, skip: '' }); b.flat(-w + 0.6, -d + 0.6, w - 0.6, d, 0.06, C('#a8a39a'), SKIN.concrete);
  if (lod) { const k = C('#26282a'); slab(b, -w + 1.4, 1.6, -d + 1.6, w - 1.4, -d + 3.2, C(WOOD)); for (const x of [-w + 2, 0, w - 2]) b.box(x - 0.15, 0, -d + 1.8, x + 0.15, 1.45, -d + 3, k); b.box(-w + 0.6, 3.1, d - 0.35, w - 4, 3.3, d - 0.2, C(GALV), 0, { skip: '' }); for (let x = -w + 0.8; x < w - 3.6; x += 2.4) b.cyl(x, 0, d - 0.28, 0.07, 0.07, 3.2, 5, C(GALV)); }
  b.pop();
}
const slab = (b, x0, y, z0, x1, z1, col, t = 0.18) => b.box(x0, y - t, z0, x1, y, z1, col, SKIN.planks, { skip: '' });
export const PLACES = {
  /** A park bench, its back towards -z. */
  bench(b) { const w = C(WOOD), k = C('#26282a'); slab(b, -2.8, 1.55, -0.7, 2.8, 0.8, w); b.out([[-2.8, 1.9, -0.75], [2.8, 1.9, -0.75], [2.8, 3.1, -1], [-2.8, 3.1, -1]], [0, 0, 1], w, SKIN.planks); b.out([[-2.8, 1.9, -0.8], [2.8, 1.9, -0.8], [2.8, 3.1, -1.05], [-2.8, 3.1, -1.05]], [0, 0, -1], w, SKIN.planks); for (const x of [-2.3, 2.3]) { b.box(x - 0.12, 0, -0.75, x + 0.12, 1.4, -0.5, k); b.box(x - 0.12, 0, 0.45, x + 0.12, 1.4, 0.7, k); b.bar([x, 1.4, -0.7], [x, 3.1, -1.1], 0.1, k); } },
  picnic(b) { const w = C(WOOD), k = C('#6f5236'); slab(b, -3, 2.5, -1.2, 3, 1.2, w); for (const s of [-1, 1]) { slab(b, -3, 1.5, s * 2.3 - 0.42, 3, s * 2.3 + 0.42, w); for (const x of [-2.2, 2.2]) b.bar([x, 0, s * 2.2], [x, 2.35, s * 0.6], 0.14, k); } for (const x of [-2.2, 2.2]) b.box(x - 0.12, 1.15, -2.5, x + 0.12, 1.35, 2.5, k, 0, { skip: '' }); },
  trashcan(b) { b.cyl(0, 0, 0, 0.85, 0.95, 2.9, 10, C('#2f5a3c'), SKIN.batten, { top: C('#1b1d1c'), topSkin: 0 }); b.cyl(0, 2.9, 0, 1.02, 1.02, 0.18, 10, C('#3a3e42')); },
  bikerack(b) { const g = C(GALV); for (let x = -2.6; x < 2.8; x += 1.3) { b.bar([x, 0, -0.8], [x, 2.6, -0.5], 0.08, g, 0, 5); b.bar([x, 2.6, -0.5], [x, 2.6, 0.5], 0.08, g, 0, 5); b.bar([x, 2.6, 0.5], [x, 0, 0.8], 0.08, g, 0, 5); } },
  /** Posts, two decks with a roof on one, a slide, a ladder and a bridge. */
  playset(b, it, { lod }) {
    const c = C(it.col), y = C('#e0b02c'), p = C('#3d6a8a'), d = C('#7d8386'); for (const [x0, x1, h, top] of [[-4.6, -1.2, 4.6, 11], [1.6, 4.6, 3.4, 7.2]]) { for (const x of [x0, x1]) for (const z of [-1.7, 1.7]) b.cyl(x, 0, z, 0.17, 0.17, top, lod > 1 ? 8 : 4, p); b.box(x0, h - 0.25, -1.7, x1, h, 1.7, d, 0, { skip: '' }); if (lod) for (const z of [-1.7, 1.7]) { if (z > 0 && x0 < 0) continue; b.box(x0, h + 0.3, z - 0.08, x1, h + 2.4, z + 0.08, c, 0, { skip: '' }); } }
    for (const s of [-1, 1]) b.out([[-5, 11, s * 2.2], [-0.8, 11, s * 2.2], [-0.8, 13, 0], [-5, 13, 0]], [0, 1, s], y); for (const x of [-5, -0.8]) b.out([[x, 11, 2.2], [x, 11, -2.2], [x, 13, 0]], [x + 2.9, 0, 0], y); b.out([[-5, 10.95, 2.2], [-0.8, 10.95, 2.2], [-0.8, 10.95, -2.2], [-5, 10.95, -2.2]], [0, -1, 0], C('#a98420'));
    for (const n of [1, -1]) b.out([[-3.8, 4.6, 1.7], [-2, 4.6, 1.7], [-2, 0.5, 4.2 + 0.2], [-3.8, 0.5, 4.4]], [0, n, n * 0.5], y); for (const x of [-3.85, -1.95]) b.bar([x, 5, 1.7], [x, 0.9, 4.4], 0.14, y);      // the slide, out the front
    b.box(-1.2, 3.75, -1.1, 1.6, 4, 1.1, C(WOOD), SKIN.planks, { skip: '' }); if (lod) for (const z of [-1.1, 1.1]) b.bar([-1.2, 6.4, z], [1.6, 5.9, z], 0.08, d); if (lod > 1) { for (const z of [-0.8, 0.8]) b.bar([5.3, 0, z], [4.6, 5, z], 0.09, d); for (let k = 0; k < 4; k++) b.bar([5.2 - k * 0.14, 0.7 + k * 0.85, -0.8], [5.2 - k * 0.14, 0.7 + k * 0.85, 0.8], 0.07, d); }
  },
  swingset(b, it, { lod }) { const p = C('#3d6a8a'), k = C('#5b5e63'); for (const x of [-6.6, 6.6]) for (const z of [-3, 3]) b.bar([x, 0, z], [x * 0.98, 8.6, 0], 0.17, p, 0, 6); b.bar([-6.6, 8.6, 0], [6.6, 8.6, 0], 0.19, p, 0, 6); if (!lod) return; for (const [x, sw] of [[-4.6, 0.4], [-1.6, -0.2], [1.6, 0.1], [4.6, -0.3]]) { for (const s of [-0.75, 0.75]) b.bar([x + s, 8.5, 0], [x + s, 1.9, sw], 0.035, k, 0, 3); b.box(x - 0.85, 1.78, sw - 0.38, x + 0.85, 1.92, sw + 0.38, C('#1f2124'), 0, { skip: '' }); } },
  /** A horse on a spring. */
  bouncer(b, it) { const c = C(it.col), k = C('#8d9396'); for (let i = 0; i < 4; i++) b.cyl(0, i * 0.32, 0, 0.34, 0.34, 0.16, 8, k); b.box(-0.32, 1.3, -1.1, 0.32, 2.2, 1, c, 0, { skip: '' }); b.box(-0.22, 2, 0.7, 0.22, 3.4, 1.3, c, 0, { skip: '' }); b.box(-0.2, 2.8, 1.2, 0.2, 3.4, 1.9, c, 0, { skip: '' }); b.bar([-0.8, 2.7, 0.75], [0.8, 2.7, 0.75], 0.07, k); },
  /** Parking lines: n places 9 ft wide, 17 ft long, on the asphalt. */
  stalls(b, it) { const w = C('#e4e2da'); for (let i = 0; i <= it.n; i++) { const x = (i - it.n / 2) * 9; b.flat(x - 0.17, -8.5, x + 0.17, 8.5, 0.075, w); } },
  /** Half a ball court's lines, the hoop end at -z. */
  court(b) { const w = C('#e4e2da'), l = (x0, z0, x1, z1) => b.flat(x0, z0, x1, z1, 0.075, w); l(-14, -18, 14, -17.7); l(-14, 14, 14, 14.3); for (const x of [-14, 13.7]) l(x, -18, x + 0.3, 14.3); l(-5, -4, 5, -3.7); for (const x of [-5, 4.7]) l(x, -18, x + 0.3, -3.7); },
  /** A school bus, its nose towards -z like every other car. */
  schoolbus(b, it, { lod }) {
    const y = C('#e8a81c'), k = C('#1d1f22'), g = [0, 0.1, 0]; b.box(-4, 1.5, -11.5, 4, 9.6, 17, y, 0, { ao: 0.75 }); b.box(-3.5, 1.5, -17, 3.5, 5, -11.5, y, 0, { ao: 0.7 }); b.box(-4.05, 9.6, -11, 4.05, 9.9, 16.6, C('#f2efe4'));
    for (const s of [-1, 1]) for (const [z, r] of [[-13.6, 1.6], [10, 1.6]]) { b.push(s * 3.5, 1.6, z, 0); const n = lod ? 12 : 6; for (let i = 0; i < n; i++) { const a = i / n * 2 * PI, c = (i + 1) / n * 2 * PI, p = [s * 0.35, Math.sin(a) * r, Math.cos(a) * r], q = [s * 0.35, Math.sin(c) * r, Math.cos(c) * r]; b.out([[s * 0.35, 0, 0], p, q], [s, 0, 0], k); b.out([p, q, [-s * 0.5, q[1], q[2]], [-s * 0.5, p[1], p[2]]], [0, p[1], p[2]], k); } b.pop(); }
    for (const s of [-1, 1]) { for (let i = 0; i < 9; i++) { const z = -10.6 + i * 3; b.out([[s * 4.03, 6.1, z], [s * 4.03, 6.1, z + 2.5], [s * 4.03, 8.6, z + 2.5], [s * 4.03, 8.6, z]], [s, 0, 0], g, SKIN.glass, UV); } if (lod) for (const h of [3.2, 5.4]) b.box(s > 0 ? 4 : -4.06, h, -11.5, s > 0 ? 4.06 : -4, h + 0.3, 17, k, 0, { skip: '' }); }
    b.out([[-3.7, 5.4, -11.55], [3.7, 5.4, -11.55], [3.7, 8.8, -11.55], [-3.7, 8.8, -11.55]], [0, 0, -1], g, SKIN.glass, UV); b.out([[-2.6, 5.6, 17.05], [2.6, 5.6, 17.05], [2.6, 8.4, 17.05], [-2.6, 8.4, 17.05]], [0, 0, 1], g, SKIN.glass, UV); if (!lod) return;
    b.box(-3.9, 1.3, -17.5, 3.9, 2.3, -17, k, 0, { skip: '' }); b.box(-3.9, 1.3, 17, 3.9, 2.3, 17.4, k, 0, { skip: '' }); b.box(-2, 2.7, -17.1, 2, 4.4, -17, k, 0, { skip: '' }); for (const s of [-1, 1]) { b.box(s * 2.9 - 0.5, 3, -17.12, s * 2.9 + 0.5, 4, -17, C('#f4f2e6'), 0, { skip: '' }); b.box(s * 3.2 - 0.4, 3, 17, s * 3.2 + 0.4, 3.8, 17.1, C('#b3261e'), 0, { skip: '' }); }
  },
  /** Two lifts of scaffold 20 ft long against a wall, a blue sheet over the upper one. */
  scaffold(b, it, { lod }) {
    const g = C(GALV), n = lod > 1 ? 6 : 4; for (const x of [-9.6, -3.2, 3.2, 9.6]) { for (const z of [-2, 2]) b.cyl(x, 0, z, 0.1, 0.1, 17, n, g); if (lod) for (const y of [2.2, 4.4, 9, 11, 16.6]) b.bar([x, y, -2], [x, y, 2], 0.07, g, 0, 4); } if (lod) for (const y of [6.9, 10, 13.6, 16.8]) for (const z of [-2, 2]) b.bar([-9.6, y, z], [9.6, y, z], 0.08, g, 0, 4); if (lod > 1) for (let i = 0; i < 3; i++) { const x = -9.6 + i * 6.4; b.bar([x, 0.4, 2], [x + 6.4, 6.6, 2], 0.06, g, 0, 4); b.bar([x + 6.4, 0.4, 2], [x, 6.6, 2], 0.06, g, 0, 4); }
    for (const y of [6.7, 13.4]) slab(b, -9.8, y, -1.9, 9.8, 1.9, C(WOOD)); const t = C('#3d78a8'); for (let i = 0; i < 6; i++) { const x = -9.6 + i * 3.2, d = i % 2 ? 0.25 : 0; for (const s of [1, -1]) b.out([[x, 13.6, 2.2 + d], [x + 3.2, 13.6, 2.45 - d], [x + 3.2, 16.9, 2.15], [x, 16.9, 2.15]], [0, 0, s], t); }
  },
  bricks(b, it) { b.box(-1.9, 0, -1.9, 1.9, 0.4, 1.9, C(WOOD), SKIN.planks); b.box(-1.7, 0.4, -1.7, 1.7, it.r > 0.5 ? 3.2 : 2.2, 1.7, C('#a4553c'), SKIN.brick); },
  /** A ball net 16 ft wide, open towards the middle of the field. */
  goal(b, it) { const w = C('#eceae4'), n = C('#cfd2d2'), s = -it.s, d = -s * 2.8; for (const z of [-8, 8]) { b.bar([0, 0, z], [0, 7, z], 0.13, w, 0, 6); b.bar([0, 7, z], [d, 0.1, z], 0.06, n, 0, 4); } b.bar([0, 7, -8], [0, 7, 8], 0.13, w, 0, 6); b.bar([d, 0.1, -8], [d, 0.1, 8], 0.06, n, 0, 4); for (let i = 1; i < 12; i++) b.bar([0, 7, -8 + i * 16 / 12], [d, 0.1, -8 + i * 16 / 12], 0.025, n, 0, 3); for (let i = 1; i < 6; i++) b.bar([d * i / 6, 7 - 6.9 * i / 6, -8], [d * i / 6, 7 - 6.9 * i / 6, 8], 0.025, n, 0, 3); },
  /** Four rows of plank seats on a frame, facing +z. */
  bleachers(b, it, { lod }) { const w = C('#b9bfc2'), g = C(GALV); for (let i = 0; i < 4; i++) { const y = 1.4 + i * 1.3, z = 3.2 - i * 2; slab(b, -8.8, y, z - 0.9, 8.8, z, w); if (lod && i) slab(b, -8.8, y - 0.95, z, 8.8, z + 1, w); } for (const x of [-8.4, -2.8, 2.8, 8.4]) { b.bar([x, 0.1, 3], [x, 5.2, -3.4], 0.09, g, 0, 4); b.bar([x, 0, -3.4], [x, 8, -3.6], 0.09, g, 0, 4); b.bar([x, 0.1, 3], [x, 0.1, -3.4], 0.08, g, 0, 4); } if (lod) for (const y of [6.7, 8]) b.bar([-8.4, y, -3.6], [8.4, y, -3.6], 0.07, g, 0, 4); },
  base(b, it) { const w = C('#f4f2ec'); if (!it.home) { b.box(-0.62, 0.03, -0.62, 0.62, 0.22, 0.62, w); return; } b.flat(-0.75, -0.75, 0.75, 0.75, 0.085, w); },
  /** The pitcher's mound, low enough to walk over. */
  rubber(b, it, { lod }) { b.cyl(0, 0.03, 0, 5.6, 1.7, 0.3, lod > 1 ? 18 : 9, C('#a8683f'), SKIN.dirt, { ao: 0.93 }); b.box(-1, 0.3, -0.25, 1, 0.39, 0.25, C('#f4f2ec')); },
  /** The two boxes a batter stands in, either side of the plate, and the catcher's behind it (+z). */
  batter(b, it, { lod }) { if (lod < 2) return; const w = C('#efece2'), ring = (x0, z0, x1, z1) => { for (const [a, c, d, e] of [[x0, z0, x1, z0 + 0.25], [x0, z1 - 0.25, x1, z1], [x0, z0, x0 + 0.25, z1], [x1 - 0.25, z0, x1, z1]]) b.flat(a, c, d, e, 0.082, w); }; ring(-4.6, -3, -1.3, 3); ring(1.3, -3, 4.6, 3); for (const x of [-1.9, 1.65]) b.flat(x, 3, x + 0.25, 7, 0.082, w); },
  foulpole(b, it, { lod }) { b.cyl(0, 0, 0, 0.17, 0.17, 18, lod > 1 ? 8 : 4, C('#f0c419')); },
  /** Bats in a rack, a cooler and a row of helmets against the back wall of the players' bench. */
  batrack(b, it, { lod }) { if (lod < 2) return; const k = C('#26282a'), H = ['#1d3f6e', '#1d3f6e', '#8c1f1f', '#1d3f6e']; b.box(-7.6, 0, -0.5, -5.8, 2, 0.5, C('#d8762b')); b.box(-7.7, 2, -0.6, -5.7, 2.3, 0.6, C('#f1eee6')); b.box(3.6, 2.2, -0.35, 7.4, 2.4, 0.1, k, 0, { skip: '' }); for (let i = 0; i < 6; i++) b.cyl(4 + i * 0.6, 0.1, 0, 0.06, 0.12, 2.9, 5, C(i % 3 ? '#c9a36a' : '#2a2c30')); H.forEach((h, i) => b.cyl(-3.6 + i * 1.1, 3.9, -0.3, 0.42, 0.26, 0.55, 8, C(h))); b.box(-4.4, 3.7, -0.75, 0.4, 3.9, 0.15, C(WOOD), SKIN.planks, { skip: '' }); },
  /** The two foul lines from the plate, n feet long: one towards x * s, one towards the back. */
  chalk(b, it) { const w = C('#efece2'), x = (a, c) => [Math.min(a * it.s, c * it.s), Math.max(a * it.s, c * it.s)]; for (let k = 1.5; k < it.n; k += 20) { const e = Math.min(it.n, k + 20), [p, q] = x(k, e); b.flat(p, -0.16, q, 0.16, 0.08, w); b.flat(-0.16, -e, 0.16, -k, 0.08, w); } },
  scoreboard(b, it, { lod }) { const g = C(GALV), n = C('#1f4a35'), w = C('#f2efe4'); for (const x of [-6, 6]) b.box(x - 0.3, 0, -0.3, x + 0.3, 15, 0.3, g); b.box(-8.5, 6, -0.45, 8.5, 15.4, 0.45, n, 0, { skip: '' }); if (!lod) return; b.box(-8.7, 15.2, -0.55, 8.7, 15.7, 0.55, w, 0, { skip: '' }); for (const y of [12.2, 9.2]) { b.box(-7.9, y - 0.05, 0.45, 7.9, y + 0.05, 0.5, w, 0, { skip: '' }); } if (lod > 1) for (const y of [10, 7]) for (let i = 0; i < 7; i++) b.box(-3 + i * 1.6, y, 0.45, -3 + i * 1.6 + 1.1, y + 1.6, 0.5, C('#12291f'), 0, { skip: '' }); for (const [y, l] of [[10.6, 3.4], [7.6, 2.6], [13, 5]]) b.box(-7.4, y, 0.45, -7.4 + l, y + 0.5, 0.5, w, 0, { skip: '' }); },
};

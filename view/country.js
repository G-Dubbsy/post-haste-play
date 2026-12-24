// view/country.js — the farms: country roads with gravel shoulders, fields with their crops, silos, the machine shed, a tractor.
import { C, SKIN } from './builder.js';
import { TILES } from './leaves.js';
import { stream } from '../gen/rand.js';
import { SHOULDER, BANK } from '../gen/ways.js';

const { sin, cos, PI, min, max, round, floor, ceil, abs, hypot, atan2 } = Math, RD = -0.45, GRAVEL = '#9d968a', G0 = [[-100, 0], [-100, 0], [-100, 0], [-100, 0]];
/** What a crop looks like from above, how high it stands, how wide a row is and how far to the next. */
export const CROP = {
  corn: { ground: '#4f6d2c', col: '#557d2f', top: '#8c9a4a', h: 6.6, w: 2.1, gap: 5, leaf: true }, beans: { ground: '#6f8a3e', col: '#5f8a36', h: 2.1, w: 2.5, gap: 4.4 }, wheat: { ground: '#b79a4e', col: '#cfae5a', h: 2.9, w: 3.8, gap: 4.6 },
  hay: { ground: '#a3a957', h: 0 }, stubble: { ground: '#b2945a', col: '#c4a869', h: 0.55, w: 0.8, gap: 3.4 }, plowed: { ground: '#75583d', col: '#7f6145', h: 0.6, w: 2, gap: 3.6, dirt: true },
};
const FALL = { corn: { ground: '#9a8248', col: '#b39a55', top: '#c9b06c' }, beans: { ground: '#a3823f', col: '#ad8a45' } };
export const cropOf = (S, kind) => ({ ...CROP[kind], ...(S.seasonName === 'fall' ? FALL[kind] : 0) });

/** Shoulder and bank along one side of a country road: from a to c along it, `mid` its middle, going out towards s. x: the road runs along x. */
export function shoulder(b, x, a, c, mid, s, lawn) {
  if (c - a < 0.5) return; const P = (l, d, y) => (x ? [l, y, mid + s * d] : [mid + s * d, y, l]), g = C(GRAVEL);
  b.out([P(a, SHOULDER, RD + 0.03), P(c, SHOULDER, RD + 0.03), P(c, BANK, RD + 0.03), P(a, BANK, RD + 0.03)], [0, 1, 0], g, SKIN.dirt); b.out([P(a, BANK, RD + 0.03), P(c, BANK, RD + 0.03), P(c, 15.7, 0), P(a, 15.7, 0)], [0, 1, 0], lawn, SKIN.lawn, { uv: G0 });
}

/** The ground of one block of country. rects: what lies where, [{ x0, x1, z0, z1, col, skin }], never over each other. */
export function drawCountry(b, S, B, lawn, rects, conc) {
  const x0 = B.u0 + 0.7, x1 = B.last ? B.u1 : B.u1 - 0.7, z0 = B.v0 + 0.7, z1 = B.v1 - 0.7, clip = (v, a, c) => max(a, min(c, v));
  const xe = B.last ? x1 - 6 : x1, R = rects.map((r) => ({ ...r, x0: clip(r.x0, x0, xe), x1: clip(r.x1, x0, xe), z0: clip(r.z0, z0, z1), z1: clip(r.z1, z0, z1) })), zs = [...new Set([z0, z1, ...R.flatMap((r) => [r.z0, r.z1])])].sort((p, q) => p - q);
  for (let j = 0; j < zs.length - 1; j++) { const a = zs[j], c = zs[j + 1], m = (a + c) / 2, row = R.filter((r) => r.z0 < m && r.z1 > m).sort((p, q) => p.x0 - q.x0); if (c - a < 0.01) continue; let x = x0; const put = (p, q, col, skin) => { if (q - p > 0.01) b.flat(p, a, q, c, 0, col, skin, skin === SKIN.lawn ? { uv: G0 } : undefined); }; for (const r of row) { put(x, r.x0, lawn, SKIN.lawn); put(r.x0, r.x1, r.col, r.skin); x = r.x1; } put(x, xe, lawn, SKIN.lawn); }
  // the lanes in from the road
  for (const [edge, dir, spans] of [[B.v0, 1, B.spans.a], [B.v1, -1, B.spans.b]]) for (const [a, c] of spans) { const g = C('#a09a8e'), z = (d) => edge + dir * d; b.out([[a - 1.5, RD + 0.05, z(-4)], [c + 1.5, RD + 0.05, z(-4)], [c, 0.04, z(0.8)], [a, 0.04, z(0.8)]], [0, 1, 0], g, SKIN.dirt); b.out([[a, 0.04, z(0.8)], [c, 0.04, z(0.8)], [c, 0.04, z(11)], [a, 0.04, z(11)]], [0, 1, 0], g, SKIN.dirt); }
  for (const [mid, s] of [[B.v0 - 15, 1], [B.v1 + 15, -1]]) shoulder(b, true, B.u0, B.last ? B.u1 - 6 : B.u1, mid, s, lawn); shoulder(b, false, B.v0, B.v1, B.u0 - 15, 1, lawn); if (!B.last) shoulder(b, false, B.v0, B.v1, B.u1 + 15, -1, lawn); else conc();
}

/** The middle line, dashed yellow. */
export function drawLines(b, S) { const A = S.areas, y = C('#d9a92e'), dash = (x, a, c, m) => { for (let s = a + 40; s < c - 50; s += 40) x ? b.flat(s, m - 0.25, s + 11, m + 0.25, RD + 0.03, y) : b.flat(m - 0.25, s, m + 0.25, s + 11, RD + 0.03, y); }; for (const z of [S.town.v0, 0, S.town.v1]) { dash(true, A.u0, A.mid, z); dash(true, A.mid, A.u1, z); } for (const x of [A.u0, A.mid]) { dash(false, S.town.v0, 0, x); dash(false, 0, S.town.v1, x); } for (const q of S.wide) if (q.side > 0) dash(true, q.x0 - 20, q.x1 + 20, q.v - 15); }

/** What grows on a piece of field: { x0, x1, z0, z1, kind, edge: [w, n, e, s] } in ground feet. Rows run away from the main road. */
export function drawCrop({ b, L, lod }, S, q) {
  const high = S.land.hills?.y || (() => 0);      // the boxes are laid over the hills after (Builder.settle), the leaves here
  const K = cropOf(S, q.kind); if (!K.h) return; const c = C(K.col), sk = K.dirt ? SKIN.dirt : SKIN.leafy, { x0, x1, z0, z1 } = q, W = x1 - x0;
  if (!lod) { if (K.h > 1.5) b.box(x0, 0, z0, x1, K.h * 0.94, z1, c, sk, { top: C(K.top || K.col, 0.92), topSkin: SKIN.field, ao: 0.6, skip: 'd' }); return; }
  const n = max(1, round(W / K.gap)), g = W / n; for (let i = 0; i < n; i++) { const m = x0 + (i + 0.5) * g, h = K.h * (0.94 + 0.09 * sin(i * 2.7 + x0)); b.box(m - K.w / 2, 0, z0, m + K.w / 2, h * (K.leaf ? 0.86 : 1), z1, c, sk, { ao: 0.45, skip: K.leaf && i > 3 && i < n - 4 && lod < 2 ? 'dlr' : 'd', top: K.leaf ? C(K.col, 1.15) : undefined }); }
  if (!K.leaf || lod < 2) return;                          // long leaves and tassels on the corn, thickest where you see it: the first rows and the ends
  const R = stream(3, `corn/${round(x0)}/${round(z0)}`), put = (x, y, z, s, col) => { L.at(0, 0, 0, 1, 0, C(col)); const a = R.range(0, PI); L.card([x, y + high(x, z), z], s, s, [cos(a), R.range(-0.2, 0.3), sin(a)], [cos(a) * 0.4, 1, sin(a) * 0.4], TILES.grass, 0.6 + 0.4 * y / K.h, 0.5, 1, R.range(-0.4, 0.4)); };
  for (let i = 0; i < n; i++) { const m = x0 + (i + 0.5) * g, out = (q.edge[0] && i < 3) || (q.edge[2] && i > n - 4); for (let z = z0 + 0.8; z < z1; z += out ? 1.9 : 5.2) { const tip = (q.edge[1] && z < z0 + 7) || (q.edge[3] && z > z1 - 7); if (out || tip) { put(m + R.range(-0.7, 0.7), R.range(1.4, 2.6), z, 3, K.col); put(m + R.range(-0.7, 0.7), R.range(3.4, 4.8), z + 0.6, 3, K.col); } put(m + R.range(-0.4, 0.4), K.h * 0.9, z, 2.7, K.top); } }
}

const spokes = (n, r) => Array.from({ length: n }, (_, i) => [cos(i / n * 2 * PI) * r, sin(i / n * 2 * PI) * r]);
export const FARM = {
  silo(b, it, { lod }) { const r = 7.4, c = C(it.col), n = lod > 1 ? 20 : lod ? 12 : 8; b.cyl(0, 0, 0, r, r, it.h, n, c, SKIN.concrete, { cap: false, ao: 0.8 }); for (let k = 0; k < 3; k++) { const a = k / 3 * PI / 2, d = (k + 1) / 3 * PI / 2; b.cyl(0, it.h + sin(a) * r * 0.62, 0, r * cos(a) + 0.02, r * cos(d) + 0.02, (sin(d) - sin(a)) * r * 0.62, n, C('#c3c8ca'), 0, { cap: false }); } if (!lod) return; for (let y = 3; y < it.h; y += lod > 1 ? 3.4 : 7) b.cyl(0, y, 0, r + 0.07, r + 0.07, 0.16, n, C('#7f8386'), 0, { cap: false }); b.box(-1.3, 0, r - 0.4, 1.3, it.h + 1, r + 1.6, C('#a7acae'), SKIN.batten, { skip: 'd' }); },
  driveshed(b, it, { lod }) {                              // steel, open doors to the front
    const w = 19, d = 27, h = 15, c = C(it.col); b.box(-w, 0, -d, w, h, d, c, SKIN.batten, { skip: 'td', ao: 0.75 }); for (const s of [-1, 1]) b.out([[s * (w + 1), h - 0.4, -d - 1], [s * (w + 1), h - 0.4, d + 1], [0, h + 6, d + 1], [0, h + 6, -d - 1]], [s * 0.4, 1, 0], C('#b9bdbf'), SKIN.batten); for (const s of [-1, 1]) b.out([[-w, h, s * d], [w, h, s * d], [0, h + 5.7, s * d]], [0, 0, s], c, SKIN.batten);
    b.box(-13, 0, d, 5, 12.4, d + 0.14, C('#2a2724'), 0, { skip: 'bd' }); if (lod) { b.box(5, 0, d + 0.2, 15, 12.6, d + 0.5, C('#e4e1d8'), SKIN.batten, { skip: 'bd' }); b.box(-14, 12.5, d, 16, 13, d + 0.6, C('#8d9396')); }
  },
  tractor(b, it, { lod }) {
    const c = C(it.col), k = C('#26272a'), rim = C('#d9b23a'), wheel = (x, z, r, w) => { b.push(x, r, z); b.extrude(spokes(lod > 1 ? 14 : 8, r), -w, w, k); b.extrude(spokes(9, r * 0.5), -w - 0.05, w + 0.05, rim); b.pop(); };
    b.box(-1.35, 2.8, -7, 1.35, 5.6, -0.6, c, 0, { ao: 0.8 }); b.box(-1.36, 2.9, -7.1, 1.36, 5.2, -6.9, k); b.box(-1.8, 2, -0.6, 1.8, 4.6, 4.6, c, 0, {}); b.box(-2, 4.6, -0.4, 2, 8.8, 4.2, [0, 0.1, 0], SKIN.glass, { skip: 'td' }); for (const x of [-2, 2]) for (const z of [-0.4, 4.2]) b.box(x - 0.14, 4.6, z - 0.14, x + 0.14, 8.8, z + 0.14, k); b.box(-2.3, 8.8, -0.8, 2.3, 9.3, 4.6, c, 0, { skip: '' }); b.cyl(0.9, 5.6, -4, 0.16, 0.16, 3, 6, k);
    for (const s of [-1, 1]) { wheel(s * 3, 3, 2.9, 0.8); wheel(s * 2.6, -5, 1.7, 0.5); b.box(s * 3 - 0.9, 5.5, 0.4, s * 3 + 0.9, 5.8, 5.2, c); }
  },
};
void floor; void ceil; void abs; void hypot; void atan2;

/** Posts and four wires: the fence along a field where nobody put rails. */
export function drawWire(ctx, f, lod) { const { b } = ctx, [ax, az] = f.a, [bx, bz] = f.b, len = hypot(bx - ax, bz - az); if (len < 1 || !lod) return; b.push(ax, 0, az, -atan2(bz - az, bx - ax)); const n = max(1, round(len / 14)); for (let i = 0; i <= n; i++) b.cyl(i * len / n, 0, 0, 0.24, 0.2, 4.4, lod > 1 ? 6 : 3, C('#7d6f5c')); for (const y of [1, 2, 3, 4]) b.bar([0, y, 0.2], [len, y, 0.2], lod > 1 ? 0.025 : 0.04, C('#85898b'), 0, 3); b.pop(); }

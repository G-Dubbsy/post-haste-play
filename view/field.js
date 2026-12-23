// view/field.js: draws the farmer's field (gen/field.js): the old rail fence, round bales, the trough and the barn. All shapes in code.
//   drawField(ctx, part, lod, contact, to)    one piece of it, from fieldParts(). The builder already stands on the lot
//   FIELD_WORK, FIELD_PEN                      how the grass is tinted: the field itself, and the cows' end, eaten down and drier
import { C, SKIN } from './builder.js';
import { drawFence } from './fences.js';
import { stream } from '../gen/rand.js';

const { cos, sin, PI, hypot, atan2 } = Math, STRAW = ['#c9a85a', '#bd9a4d', '#d0b46c'];
/** Hue, how strong and how light the pasture is, on top of the season's grass. */
export const FIELD_WORK = { to: 0.165, hue: 0.42, sat: 0.92, light: 1.12 }, FIELD_PEN = { to: 0.125, hue: 0.55, sat: 0.78, light: 1.04 };

/** The same two things standing in anybody's field: drawItem has already gone to the spot. */
export const FIELD = { bale: (b, it, { lod }) => bale(b, { ...it, x: 0, z: 0, rot: 0 }, lod), trough: (b, it, { lod }) => trough(b, { ...it, x: 0, z: 0, rot: 0 }, lod) };
function bale(b, it, lod) {
  const seg = lod > 1 ? 14 : lod ? 9 : 6, r = 2.4, w = 2.3, col = C(STRAW[Math.floor(it.r * 2.99)]), end = C('#a98a48'), dark = C('#8d7038');
  b.push(it.x, 0, it.z, it.rot); const P = (x, a, k = 1) => [x, r * 0.97 + cos(a) * r * k, sin(a) * r * k];
  for (let i = 0; i < seg; i++) { const a = i / seg * 2 * PI, c = (i + 1) / seg * 2 * PI, m = (a + c) / 2, n = [0, cos(m), sin(m)], sh = 0.72 + 0.28 * (0.5 + 0.5 * cos(m)), q = [col[0] * sh, col[1] * sh, col[2] * sh]; b.out([P(-w, a), P(w, a), P(w, c), P(-w, c)], n, q, 0);
    for (const s of [-1, 1]) { b.out([[s * w, r * 0.97, 0], P(s * w, a), P(s * w, c)], [s, 0, 0], end, 0); if (lod > 1) for (const [k0, k1] of [[0.86, 0.8], [0.6, 0.54], [0.34, 0.28]]) b.out([P(s * (w + 0.02), a, k0), P(s * (w + 0.02), c, k0), P(s * (w + 0.02), c, k1), P(s * (w + 0.02), a, k1)], [s, 0, 0], dark, 0); }
    if (lod > 1) for (const x of [-1.5, -0.5, 0.5, 1.5]) b.out([[x - 0.04, ...P(0, a, 1.008).slice(1)], [x + 0.04, ...P(0, a, 1.008).slice(1)], [x + 0.04, ...P(0, c, 1.008).slice(1)], [x - 0.04, ...P(0, c, 1.008).slice(1)]], n, C('#e4d6a6'), 0); }
  b.pop();
}
function trough(b, it, lod) {
  const g = C('#a3aaad'), d = C('#7d8588'); b.push(it.x, 0, it.z, it.rot);
  b.box(-3.4, 0.15, -1.2, 3.4, 2, -1.05, g); b.box(-3.4, 0.15, 1.05, 3.4, 2, 1.2, g); for (const x of [-3.4, 3.25]) b.box(x, 0.15, -1.2, x + 0.15, 2, 1.2, g); b.box(-3.25, 0.1, -1.05, 3.25, 1.62, 1.05, C('#4d6a70'), lod > 1 ? SKIN.water : 0, {});
  if (lod > 1) { for (const z of [-1.24, 1.12]) { b.box(-3.5, 1.9, z, 3.5, 2.06, z + 0.12, d); b.box(-3.4, 1, z + 0.01, 3.4, 1.08, z + 0.11, d); } for (const x of [-2.6, 2.3]) b.box(x, 0, -1.1, x + 0.3, 0.2, 1.1, C('#6b5a45')); b.cyl(3.9, 0, 0.8, 0.09, 0.09, 3, 6, d); b.bar([3.9, 2.9, 0.8], [3, 2.6, 0.6], 0.08, d); }
  b.pop();
}
/** A gambrel barn: two slopes a side, a big double door with crosses on it, a hay door under the peak. */
export function barn(b, H, lod) {
  const m = H.main, w = m.x1 - m.x0, d = m.z1 - m.z0, sk = [C(H.sid[1]), SKIN[H.sid[0]] ?? 0], trim = C(H.trim), roof = C(H.roofCol), h = m.h, k1 = w * 0.31, y1 = h + 6.4, y2 = h + 10; b.push((m.x0 + m.x1) / 2, 0, (m.z0 + m.z1) / 2);
  if (lod) b.box(-w / 2 + 0.1, -0.5, -d / 2 + 0.1, w / 2 - 0.1, 0.8, d / 2 - 0.1, C('#96918a'), SKIN.stone, { skip: 'td', ao: 0.7 });
  b.box(-w / 2, lod ? 0.7 : 0, -d / 2, w / 2, h, d / 2, ...sk, { skip: 'td', ao: 0.8 });
  for (const s of [1, -1]) {
    b.fan([[-w / 2, h, s * d / 2], [w / 2, h, s * d / 2], [k1, y1, s * d / 2], [0, y2, s * d / 2], [-k1, y1, s * d / 2]], [0, 0, s], ...sk);
    const e = d / 2 + 1.1, xo = w / 2 + 0.9, yo = h - 1;                    // the roof on this side: the steep part, then the flatter one
    b.out([[s * xo, yo, -e], [s * xo, yo, e], [s * k1, y1 + 0.1, e], [s * k1, y1 + 0.1, -e]], [s, 0.6, 0], roof, SKIN.shingle); b.out([[s * k1, y1 + 0.1, -e], [s * k1, y1 + 0.1, e], [0, y2 + 0.1, e], [0, y2 + 0.1, -e]], [s * 0.4, 1, 0], roof, SKIN.shingle);
    if (lod) { const dk = C('#4a4038'); b.out([[s * xo, yo - 0.05, -e], [s * xo, yo - 0.05, e], [s * k1, y1, e], [s * k1, y1, -e]], [-s, -0.6, 0], dk, 0); b.out([[s * k1, y1, -e], [s * k1, y1, e], [0, y2, e], [0, y2, -e]], [-s * 0.4, -1, 0], dk, 0);
      for (const f of [1, -1]) { b.bar([s * xo, yo, f * e], [s * k1, y1, f * e], 0.28, trim); b.bar([s * k1, y1, f * e], [0, y2, f * e], 0.28, trim); } b.box(s * (w / 2) - 0.25, 0.7, d / 2 - 0.25, s * (w / 2) + 0.25, h, d / 2 + 0.22, trim, 0, { skip: 'td' }); }
  }
  const z = d / 2, D = 6, dh = 11.4, cross = (x0, x1, y0, yt, q) => { for (const [a, c] of [[y0, yt], [yt, y0]]) b.bar([x0, a, q], [x1, c, q], 0.16, trim); for (const y of [y0, yt]) b.box(x0, y - 0.22, q - 0.1, x1, y + 0.22, q + 0.12, trim); for (const x of [x0, x1]) b.box(x - 0.22, y0, q - 0.1, x + 0.22, yt, q + 0.12, trim); };
  b.box(-D, 0.1, z, D, dh, z + 0.2, C(H.sid[1], 0.82), sk[1], { skip: 'bd' }); if (lod) { cross(-D + 0.2, -0.25, 0.4, dh - 0.2, z + 0.3); cross(0.25, D - 0.2, 0.4, dh - 0.2, z + 0.3); }
  b.box(-2.2, h + 0.9, z, 2.2, h + 5.3, z + 0.18, C('#3c3029'), 0, { skip: 'bd' }); if (lod) { cross(-2.2, 2.2, h + 0.9, h + 5.3, z + 0.24); b.box(-0.2, y2 - 1.3, z, 0.2, y2 - 0.9, z + 4, C('#5c4a3a')); }
  if (lod > 1) for (const s of [-1, 1]) for (const q of [-0.3, 0, 0.3]) { b.push(s * w / 2, 0, q * d, s * PI / 2); b.box(-1.3, 5, 0, 1.3, 7.8, 0.14, trim, 0, { skip: 'bd' }); b.box(-1, 5.3, 0.14, 1, 7.5, 0.2, C('#28323a'), 0, { skip: 'bd' }); b.box(-0.08, 5.3, 0.2, 0.08, 7.5, 0.26, trim, 0, { skip: 'bd' }); b.box(-1, 6.3, 0.2, 1, 6.46, 0.26, trim, 0, { skip: 'bd' }); b.pop(); }
  b.pop();
}

export function drawField(ctx, part, lod, contact, to) {
  const { b } = ctx, R = stream(7, `rail/${part.fieldPart}`);
  if (part.barn) barn(b, part.barn, lod);
  for (const it of part.bits) { (it.t === 'bale' ? bale : trough)(b, it, lod); if (lod) { const [x, z] = to(it.x, it.z), n = it.t === 'bale' ? 2.2 : 2; contact.disc(x, z, n, n + 2.2, 0.42); } }
  for (const f of part.rails) {
    if (lod > 1) { drawFence(ctx, f, lod, R); continue; }
    // further off: every second post left out, the rails three plain strips
    const L = hypot(f.b[0] - f.a[0], f.b[1] - f.a[1]), n = Math.max(1, Math.round(L / 16)), col = C('#8b7a66'); b.push(f.a[0], 0, f.a[1], -atan2(f.b[1] - f.a[1], f.b[0] - f.a[0]));
    if (lod) for (let i = 0; i <= n; i++) b.box(i * L / n - 0.22, 0, -0.22, i * L / n + 0.22, 4, 0.22, col, 0, { skip: 'd' }); for (const y of [0.9, 2.1, 3.3]) b.box(0, y - 0.15, -0.08, L, y + 0.15, 0.08, col, 0, { skip: lod ? 'dlr' : 'dlrt' }); b.pop();
  }
}

// view/hills.js: what the hills (gen/hills.js) need drawn: the lookout at the top, a sheet of grass under the ground so no crack shows sky, and the grass tufts' own idea of the slope they stand on.
import { C, SKIN } from './builder.js';

/** For the tufts' shader: how high the ground is d feet from the eye. Good to an inch or two as far as tufts are drawn. */
export const HILL_FN = 'uniform vec3 uHillA, uHillB; float hillAt(vec2 d){ return uHillA.x + dot(uHillA.yz, d) + uHillB.x*d.x*d.x + uHillB.y*d.x*d.y + uHillB.z*d.y*d.y; }';
export function hillAt(H, x, z, out) {
  const a = out.a.value, b = out.b.value; if (!H || x < H.x0 - 60 || x > H.x1 + 60) { a.set(0, 0, 0); b.set(0, 0, 0); return; } const e = 22, h = H.y(x, z), E = H.y(x + e, z), W = H.y(x - e, z), S = H.y(x, z + e), N = H.y(x, z - e);
  a.set(h, (E - W) / (2 * e), (S - N) / (2 * e)); b.set((E + W - 2 * h) / (2 * e * e), (H.y(x + e, z + e) - H.y(x + e, z - e) - H.y(x - e, z + e) + H.y(x - e, z - e)) / (4 * e * e), (S + N - 2 * h) / (2 * e * e));
}

export function underlay(b, S, tint) {
  const H = S.land.hills, st = 30, nx = Math.ceil((H.x1 - H.x0) / st), nz = Math.ceil(2 * H.v / st), g = [], col = [tint.r * 0.8, tint.g * 0.8, tint.b * 0.8];
  for (let i = 0; i <= nx; i++) { g.push([]); for (let k = 0; k <= nz; k++) { const x = H.x0 + (H.x1 - H.x0) * i / nx, z = -H.v + 2 * H.v * k / nz; g[i].push(b.vert([x, H.y(x, z) - 1.1, z], [0, 1, 0], col, -100, 0, SKIN.lawn)); } }
  for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) b.i.push(g[i][k], g[i][k + 1], g[i + 1][k + 1], g[i][k], g[i + 1][k + 1], g[i + 1][k]);
}

/** A gravel pull-off with a rail fence, two benches, a viewer on a post and a sign. Drawn level; the ground lifts it after. */
export function drawLookout(b, S) {
  const K = S.lookout; if (!K) return; const s = K.side, G = C('#a59d90'), wood = C('#8b7a66'), steel = C('#8f979b'), Z = (d) => s * d;
  b.out([[K.x0 + 4, -0.4, Z(13.8)], [K.x1 - 4, -0.4, Z(13.8)], [K.x1 - 4, 0.05, Z(17)], [K.x0 + 4, 0.05, Z(17)]], [0, 1, 0], G, SKIN.dirt); b.out([[K.x0 + 2, 0.05, Z(17)], [K.x1 - 2, 0.05, Z(17)], [K.x1 - 2, 0.05, Z(35)], [K.x0 + 2, 0.05, Z(35)]], [0, 1, 0], G, SKIN.dirt);
  const f = 34.2, n = 9; for (let i = 0; i <= n; i++) { const x = K.x0 + (K.x1 - K.x0) * i / n; b.box(x - 0.25, 0, Z(f) - 0.25, x + 0.25, 3.5, Z(f) + 0.25, wood, SKIN.boards); if (i < n) for (const y of [1.2, 2.7]) b.bar([x, y, Z(f)], [x + (K.x1 - K.x0) / n, y, Z(f)], 0.17, wood, SKIN.boards); }
  for (const dx of [-9, 9]) { const x = K.x + dx, z = Z(28.2); for (const o of [-2.4, 2.4]) b.box(x + o - 0.2, 0, z - 0.7, x + o + 0.2, 1.4, z + 0.7, C('#4c4f50')); b.box(x - 3, 1.4, z - 0.8, x + 3, 1.6, z + 0.8, wood, SKIN.boards, { skip: '' }); b.box(x - 3, 1.9, z - s * 0.8 - 0.1, x + 3, 3, z - s * 0.8 + 0.1, wood, SKIN.boards, { skip: '' }); }
  b.cyl(K.x, 0, Z(31.6), 0.22, 0.16, 4, 8, steel); b.box(K.x - 0.55, 4, Z(31.6) - 0.75, K.x + 0.55, 5, Z(31.6) + 0.75, steel, 0, { skip: '' }); for (const o of [-0.28, 0.28]) b.cyl(K.x + o, 4.5, Z(32.4), 0.2, 0.2, 0.3, 8, C('#22262a'));
  for (const o of [-2.6, 2.6]) b.box(K.x1 - 9 + o - 0.2, 0, Z(19) - 0.2, K.x1 - 9 + o + 0.2, 6.6, Z(19) + 0.2, wood, SKIN.boards); b.box(K.x1 - 12.2, 4.4, Z(19) - 0.16, K.x1 - 5.8, 6.4, Z(19) + 0.16, C('#5b3f28'), SKIN.boards, { skip: '' });
}
/** Its name, both ways. */
export function lookoutWords(words, S) { const K = S.lookout; if (K) for (const o of [0, 1]) words.plate(K.x1 - 9, 5.4 + K.y, K.side * 19 + (o ? -0.2 : 0.2), 6, 1.5, o ? Math.PI : 0, 'LOOKOUT', 'shop', false); }

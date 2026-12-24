// view/yard.js — draws the things people keep in their yards. One small function per kind.
import { C, SKIN } from './builder.js';
import { drawCar } from './cars.js';
import { into } from '../shared/kit.js';
import { WORKS } from './works.js';
import { FARM } from './country.js';
import { FIELD } from './field.js';
import { PLACES } from './places.js';

const WHITE = '#f3f0e8', TAU = Math.PI * 2;
const GUV = { uv: [[0, 0], [1, 0], [1, 1], [0, 1]] };
const P = (a, r, y) => [Math.cos(a) * r, y, Math.sin(a) * r];
const spin = (n, fn) => { for (let i = 0; i < n; i++) fn(i / n * TAU, (i + 1) / n * TAU, i); };

function chair(b, x, z, rot, col) {
  b.push(x, 0, z, rot); b.box(-0.8, 1.0, -0.8, 0.8, 1.2, 0.8, col, 0, { skip: '' });
  b.out([[-0.8, 1.2, -0.7], [0.8, 1.2, -0.7], [0.75, 3.2, -1.2], [-0.75, 3.2, -1.2]], [0, 0.3, 1], col, SKIN.planks);
  b.out([[-0.8, 1.2, -0.8], [0.8, 1.2, -0.8], [0.75, 3.2, -1.3], [-0.75, 3.2, -1.3]], [0, 0, -1], col);
  for (const sx of [-0.7, 0.7]) { for (const sz of [-0.7, 0.7]) b.box(sx - 0.08, 0, sz - 0.08, sx + 0.08, 1, sz + 0.08, col); b.box(sx - 0.15, 1.9, -0.8, sx + 0.15, 2.02, 0.9, col, 0, { skip: '' }); }
  b.pop();
}
/** Gable roof on a small building: half length, half depth, eave height, rise. */
function cap(b, hx, hz, y, rise, roof, skin, wall, wallSkin, over = 0.7) {
  const w = C(WHITE), X = hx + over, Z = hz + over, e = y - rise * over / hz;
  for (const s of [1, -1]) {
    b.out([[-X, e, s * Z], [X, e, s * Z], [X, y + rise, 0], [-X, y + rise, 0]], [0, 1, s * 0.6], roof, skin);
    b.out([[-X, e - 0.28, s * Z], [X, e - 0.28, s * Z], [X, e, s * Z], [-X, e, s * Z]], [0, 0, s], w);
    b.out([[-X, e - 0.2, s * Z], [X, e - 0.2, s * Z], [X, y + rise - 0.25, 0], [-X, y + rise - 0.25, 0]], [0, -1, 0], C('#8d8578'));
    b.out([[s * hx, y, hz], [s * hx, y, -hz], [s * hx, y + rise - 0.1, 0]], [s, 0, 0], wall, wallSkin);
  }
}
function bed(b, x, z, w, d) {
  const c = C('#93734f'), K = SKIN.planks;
  b.box(x - w, 0, z - d, x + w, 1, z - d + 0.2, c, K); b.box(x - w, 0, z + d - 0.2, x + w, 1, z + d, c, K);
  b.box(x - w, 0, z - d, x - w + 0.2, 1, z + d, c, K); b.box(x + w - 0.2, 0, z - d, x + w, 1, z + d, c, K);
  b.flat(x - w + 0.2, z - d + 0.2, x + w - 0.2, z + d - 0.2, 0.8, C('#4c3826'), SKIN.dirt);
}
function plants(ctx, b, x, z, w, d, r) {
  const k = Math.floor(Math.abs(r * 97) % 3);
  for (let i = -w + 0.9; i < w - 0.4; i += 1.25) for (let j = -d + 0.8; j < d; j += 1.3) ctx.bush(b, x + i, 0.5, z + j, k === 1 ? 0.75 : 0.55, k === 2 ? 'flower' : 'loose', k === 2 ? '#e8506a' : ['#6f9a3f', '#4f7f35'][k % 2]);
}

const DRAW = {
  bbq(b) {
    b.box(-1.4, 0.2, -0.7, 1.4, 2.3, 0.7, C('#3a3e42')); b.extrude([[-0.75, 2.3], [-0.7, 3.2], [0, 3.6], [0.7, 3.1], [0.8, 2.3]], -1.4, 1.4, C('#222528'), SKIN.car);
    b.box(1.4, 2.2, -0.6, 2.3, 2.35, 0.6, C('#9aa0a3')); b.box(-1.1, 2.9, 0.78, 1.1, 3.0, 0.95, C('#c8ccce'));
  },
  table(b, it) {
    const t = C(it.top); b.cyl(0, 2.35, 0, 2.1, 2.1, 0.16, 12, t); b.cyl(0, 0, 0, 0.5, 0.12, 2.4, 6, t);
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.6; chair(b, Math.sin(a) * 3.3, Math.cos(a) * 3.3, a + Math.PI, t); }
    if (!it.umb) return;
    b.cyl(0, 0, 0, 0.08, 0.08, 7.6, 5, C('#d8d4c8')); const c = C(it.umb), d = C(it.umb, 0.82);
    spin(8, (a, e, i) => { b.out([P(a, 4.2, 6.3), P(e, 4.2, 6.3), [0, 7.9, 0]], [0, 1, 0], i % 2 ? c : d); b.out([P(a, 4.2, 6.3), P(e, 4.2, 6.3), [0, 7.7, 0]], [0, -1, 0], d); });
  },
  shed(b, it) {
    const c = C(it.col), w = C(WHITE); b.box(-5, 0, -4, 5, 6.4, 4, c, SKIN.batten, { skip: 'td' }); cap(b, 5, 4, 6.4, 2.5, C(it.roof), SKIN.shingle, c, SKIN.batten, 0.6);
    b.box(-2.6, 0, 4, 2.6, 6, 4.12, w, 0, { skip: 'bd' }); for (const s of [-1, 1]) b.box(s * 1.2 - 1.1, 0.2, 4.12, s * 1.2 + 1.1, 5.7, 4.2, C(it.col, 1.15), SKIN.batten, { skip: 'bd' });
    b.poly([[3.1, 3, 4.1], [4.5, 3, 4.1], [4.5, 4.8, 4.1], [3.1, 4.8, 4.1]], [0.2, 0, 1], SKIN.glass, GUV);
  },
  workshop(b, it) {
    const c = C(it.col), w = C(WHITE); b.box(-8, 0, -6, 8, 9, 6, c, SKIN.batten, { skip: 'td' }); cap(b, 8, 6, 9, 3.4, C('#4d5256'), SKIN.batten, c, SKIN.batten, 0.8);
    b.box(-6.5, 0, 6, 0.5, 7.6, 6.15, w, 0, { skip: 'bd' }); b.poly([[-6, 0, 6.2], [0, 0, 6.2], [0, 7.2, 6.2], [-6, 7.2, 6.2]], C('#dfdccf'), SKIN.gdoor, { uv: [[0, 0], [6, 0], [6, 7.2], [0, 7.2]] });
    b.box(2, 0, 6, 5, 7, 6.14, C('#5a3c28'), 0, { skip: 'bd' });
  },
  apron(b, it) { b.box(-it.hw, -0.3, -it.hd, it.hw, 0.08, it.hd, C('#d6d0c4'), SKIN.concrete); },      // V5: the pool deck the fence posts bolt to
  pool(b, it) {
    const a = it.wx || 14, c = it.wz || 8, e = C('#e9e4d8'), K = SKIN.concrete;
    b.box(-a - 2.6, -0.3, -c - 2.6, a + 2.6, 0.1, c + 2.6, C('#cfc8ba'), SKIN.paver);
    b.box(-a - 0.6, 0.1, -c - 0.6, a + 0.6, 0.24, -c, e, K); b.box(-a - 0.6, 0.1, c, a + 0.6, 0.24, c + 0.6, e, K); b.box(-a - 0.6, 0.1, -c, -a, 0.24, c, e, K); b.box(a, 0.1, -c, a + 0.6, 0.24, c, e, K);
    b.flat(-a, -c, a, c, 0.14, C('#2f9fb4'), SKIN.water); if (it.lite) return;
    if (it.wx) { const m = C('#d7dbdd'); for (const z of [-1.2, 1.2]) { b.bar([a + 0.9, 0.1, z], [a + 0.6, 3.2, z], 0.09, m); b.bar([a + 0.6, 3.2, z], [a - 0.9, 2.8, z], 0.09, m); b.bar([a - 0.9, 2.8, z], [a - 1, 0.1, z], 0.09, m); } return; }      // V5 pool: ladder only, the deck is its own apron
    const m = C('#d7dbdd'); for (const z of [-1.2, 1.2]) { b.bar([a + 1, 0.1, z], [a + 0.6, 3.2, z], 0.09, m); b.bar([a + 0.6, 3.2, z], [a - 0.9, 2.8, z], 0.09, m); b.bar([a - 0.9, 2.8, z], [a - 1, 0.1, z], 0.09, m); }
    b.box(-a - 2.4, 1.0, -1, -a + 3.4, 1.2, 1, C('#f5f3ec'), 0, { skip: '' }); b.box(-a - 2.2, 0.1, -0.8, -a - 1.2, 1, 0.8, C('#b9bfc2'));
    spin(12, (q, r, i) => b.bar([-5 + Math.cos(q) * 1.5, 0.35, 3 + Math.sin(q) * 1.5], [-5 + Math.cos(r) * 1.5, 0.35, 3 + Math.sin(r) * 1.5], 0.45, C(i % 3 ? '#e8506a' : WHITE), 0, 6));
  },
  roundPool(b) {
    const w = C(WHITE); b.cyl(0, 0, 0, 9, 9, 4, 24, C('#7fa9bd'), SKIN.batten, { cap: false });
    spin(12, (a) => b.box(Math.cos(a) * 9.1 - 0.25, 0, Math.sin(a) * 9.1 - 0.25, Math.cos(a) * 9.1 + 0.25, 4.1, Math.sin(a) * 9.1 + 0.25, w));
    spin(24, (a, c) => { b.out([[0, 3.5, 0], P(a, 9, 3.5), P(c, 9, 3.5)], [0, 1, 0], C('#2f9fb4'), SKIN.water); b.out([P(a, 8.8, 4.05), P(c, 8.8, 4.05), P(c, 9.5, 4.05), P(a, 9.5, 4.05)], [0, 1, 0], w); b.out([P(a, 9, 3.4), P(c, 9, 3.4), P(c, 9, 4.05), P(a, 9, 4.05)], [-Math.cos(a), 0, -Math.sin(a)], C('#9cc2d2')); });
    for (const x of [-0.8, 0.8]) b.bar([x, 0, 11.2], [x, 5.6, 9.3], 0.1, w); for (let i = 1; i < 5; i++) b.bar([-0.8, i, 11.2 - i * 0.34], [0.8, i, 11.2 - i * 0.34], 0.1, w);
  },
  trampoline(b, it, ctx) {
    const g = C('#8f979b'), n = it.lite ? 10 : 16, pad = C(it.r > 0.5 ? '#2f7d4f' : '#2a5fa8');
    spin(n, (a, c, i) => {
      b.out([[0, 2.9, 0], P(a, 5.7, 2.9), P(c, 5.7, 2.9)], [0, 1, 0], C('#17191c')); b.out([P(a, 5.6, 2.98), P(c, 5.6, 2.98), P(c, 6.6, 2.95), P(a, 6.6, 2.95)], [0, 1, 0], pad); b.out([P(a, 6.6, 2.6), P(c, 6.6, 2.6), P(c, 6.6, 2.95), P(a, 6.6, 2.95)], [Math.cos(a), 0, Math.sin(a)], C('#1f2a44'));
      return;      // no net round it since he can bounce on it and off it (actors/leap.js)
      ctx.net.f = b.f; ctx.net.poly([P(a, 6.5, 3), P(c, 6.5, 3), P(c, 6.5, 8.8), P(a, 6.5, 8.8)], C('#30363b'), 0, { uv: [[i * 2.5, 0], [i * 2.5 + 2.5, 0], [i * 2.5 + 2.5, 5.8], [i * 2.5, 5.8]] }); b.bar(P(a, 6.6, 8.9), P(c, 6.6, 8.9), 0.09, g);
    });
    spin(6, (a) => b.cyl(Math.cos(a) * 6.7, 0, Math.sin(a) * 6.7, 0.12, 0.12, 2.8, 5, g));
  },
  garden(b, it, ctx) { b.flat(-10, -7, 10, 7, 0.06, C('#7a6248'), SKIN.dirt); for (const x of [-6, 0.6, 7]) for (const z of [-3.4, 3]) { bed(b, x, z, 2.6, 2.1); plants(ctx, b, x, z, 2.6, 2.1, it.r + x); } },
  beds(b, it, ctx) { bed(b, 0, 0, 4.6, 2); plants(ctx, b, 0, 0, 4.6, 2, it.r); },
  swings(b) {
    const c = C('#9b6c45'), k = C('#5b5e63');
    for (const x of [-7, 7]) { b.bar([x, 0, -4], [x, 8.4, 0], 0.25, c); b.bar([x, 0, 4], [x, 8.4, 0], 0.25, c); b.bar([x, 3, -2.6], [x, 3, 2.6], 0.16, c); } b.bar([-7.8, 8.5, 0], [7.8, 8.5, 0], 0.3, c);
    for (const [x, sw, col] of [[-4, 0.6, '#2f6d8c'], [0, -0.3, '#c2442f']]) { for (const s of [-0.75, 0.75]) b.bar([x + s, 8.4, 0], [x + s, 1.8, sw], 0.035, k, 0, 3); b.box(x - 0.9, 1.7, sw - 0.4, x + 0.9, 1.82, sw + 0.4, C(col), 0, { skip: '' }); }
    b.box(2.4, 4.4, -1.6, 6.4, 4.6, 1.6, c, SKIN.planks, { skip: '' });
    b.out([[3.6, 4.6, 1.6], [5.4, 4.6, 1.6], [5.4, 0.5, 8], [3.6, 0.5, 8]], [0, 1, 0.4], C('#d39a2b'), SKIN.car); b.out([[3.6, 4.5, 1.6], [5.4, 4.5, 1.6], [5.4, 0.4, 8], [3.6, 0.4, 8]], [0, -1, 0], C('#a87a20'));
  },
  clothesline(b, it) {
    const g = C('#b9bfc2'), cols = [WHITE, '#c2442f', '#2f6d8c', '#e9e0c6', '#7fa9bd', '#d39a2b', WHITE, '#5d6f52'];
    for (const x of [-9, 9]) { b.cyl(x, 0, 0, 0.16, 0.16, 6.8, 6, g); b.bar([x, 6.6, -2.4], [x, 6.6, 2.4], 0.1, g); } for (const z of [-2.2, -0.7, 0.7, 2.2]) b.bar([-9, 6.65, z], [9, 6.65, z], 0.025, C('#e8e8e4'), 0, 3);
    let x = -7.8, i = Math.floor(it.r * 8);
    while (x < 6) {
      const w = 1.4 + ((i * 37) % 10) * 0.28, h = 2 + ((i * 53) % 10) * 0.24, z = i % 3 ? -2.2 : 2.2, c = C(cols[i % 8]);
      for (const s of [1, -1]) { const o = s * 0.015; b.out([[x, 6.6, z + o], [x + w, 6.6, z + o], [x + w, 6.6 - h, z + 0.25 + o], [x, 6.6 - h, z + 0.25 + o]], [0, 0, s], c); }
      x += w + 0.3; i++;
    }
  },
  firepit(b, it) {
    b.cyl(0, 0.02, 0, 6.6, 6.6, 0.08, 18, C('#b7ab98'), SKIN.flag); b.cyl(0, 0.1, 0, 2, 1.9, 1.3, 12, C('#8f8a82'), SKIN.stone, { top: C('#151515'), topSkin: 0 });
    spin(5, (a, _, i) => chair(b, Math.sin(a + it.r) * 5, Math.cos(a + it.r) * 5, a + it.r + Math.PI, C(i % 2 ? '#a5482f' : '#3f6f7a')));
  },
  soccer(b, it, ctx) {
    const w = C('#f2f2ee'); for (const x of [-7, 7]) { b.bar([x, 0, 0], [x, 6, 0], 0.14, w); b.bar([x, 6, 0], [x, 0, -3], 0.09, w); } b.bar([-7, 6, 0], [7, 6, 0], 0.14, w);
    ctx.net.f = b.f; ctx.net.poly([[-7, 0, -3], [7, 0, -3], [7, 6, 0], [-7, 6, 0]], C('#e6e8e8'), 0, { uv: [[0, 0], [14, 0], [14, 6.7], [0, 6.7]] }); b.push(2, 0, 5); DRAW.ball(b); b.pop();
  },
  gazebo(b, it) {
    const c = C(WHITE), roof = C(it.r > 0.5 ? '#5d4a3e' : '#58606a'); b.cyl(0, 0, 0, 6.8, 6.8, 0.8, 8, C('#8d877c'), SKIN.boards, { top: C('#9a7350'), topSkin: SKIN.planks });
    spin(8, (a, d, i) => {
      b.cyl(Math.cos(a) * 6.3, 0.8, Math.sin(a) * 6.3, 0.24, 0.24, 7.4, 4, c); b.bar(P(a, 6.3, 7.9), P(d, 6.3, 7.9), 0.3, c);
      if (i !== 1) { b.bar(P(a, 6.3, 3.7), P(d, 6.3, 3.7), 0.14, c); for (let j = 1; j < 6; j++) { const q = a + (d - a) * j / 6, r = 6.3 * Math.cos(Math.PI / 8) / Math.cos(q - (a + d) / 2); b.bar(P(q, r, 0.9), P(q, r, 3.7), 0.06, c, 0, 3); } }
      b.out([P(a, 7.6, 7.9), P(d, 7.6, 7.9), [0, 12.6, 0]], [Math.cos((a + d) / 2), 1, Math.sin((a + d) / 2)], roof, SKIN.shingle); b.out([P(a, 7.6, 7.8), P(d, 7.6, 7.8), [0, 12.2, 0]], [0, -1, 0], C('#b9ab92'));
    });
  },
  boat(b, it) {
    const c = C(it.col), t = C('#3c5a78'); b.extrude([[-9.5, 3.9], [-8.5, 2.2], [-3, 1.5], [8, 1.5], [8, 4]], -2.2, 2.2, C('#efece2'), SKIN.car);
    for (const s of [-1, 1]) {
      b.out([[s * 2.6, 4, 8], [s * 2.6, 4, -3], [0, 5.5, -3], [0, 5, 8]], [s, 1, 0], t); b.out([[s * 2.6, 4, -3], [0, 4.1, -9.8], [0, 5.5, -3]], [s, 1, 0], t); b.out([[s * 2.6, 4, 8], [0, 4, 8], [0, 5, 8]], [0, 0, 1], t);
      b.out([[s * 2.6, 4.05, 8], [s * 2.6, 4.05, -3], [s * 2.2, 3, -3], [s * 2.2, 3, 8]], [s, 0, 0], c); b.out([[s * 2.6, 4.05, -3], [0, 4.1, -9.8], [0, 3, -8.8], [s * 2.2, 3, -3]], [s, 0, -0.5], c);
      b.box(s * 2.7 - 0.35, 0, 1.2, s * 2.7 + 0.35, 2, 3.2, C('#232427')); b.bar([s * 2, 1.3, 7], [0, 1.2, -11.5], 0.15, C('#8f979b'));
    }
    b.box(-0.5, 1.8, 8, 0.5, 4.8, 9.2, C('#26282a'));
  },
  lounger(b) {
    const c = C('#f0ece2'), k = C('#2f6d8c'); b.box(-1, 0.9, -1, 1, 1.1, 3.2, k, 0, { skip: '' }); b.out([[-1, 1.1, -1], [1, 1.1, -1], [1, 2.8, -2.6], [-1, 2.8, -2.6]], [0, 1, 1], k); b.out([[-1, 1, -1], [1, 1, -1], [1, 2.7, -2.6], [-1, 2.7, -2.6]], [0, -1, -1], c);
    for (const x of [-0.9, 0.9]) for (const z of [-0.9, 3]) b.box(x - 0.08, 0, z - 0.08, x + 0.08, 0.9, z + 0.08, c);
  },
  woodpile(b) {
    for (let r = 0; r < 4; r++) for (let i = 0; i < 9 - (r % 2); i++) {
      const x = -3.4 + i * 0.85 + (r % 2) * 0.42, y = 0.42 + r * 0.72, col = C(['#b08a60', '#9a7450', '#bf9a6c'][(i + r) % 3]), ends = [];
      spin(6, (a, d) => { const A = [Math.cos(a) * 0.42, Math.sin(a) * 0.42], D = [Math.cos(d) * 0.42, Math.sin(d) * 0.42]; ends.push(A); b.out([[x + A[0], y + A[1], -0.8], [x + D[0], y + D[1], -0.8], [x + D[0], y + D[1], 0.8], [x + A[0], y + A[1], 0.8]], [A[0] + D[0], A[1] + D[1], 0], C('#54432f')); });
      for (const s of [1, -1]) b.fan(ends.map(([p, q]) => [x + p, y + q, s * 0.8]), [0, 0, s], col);
    }
    for (const x of [-4, 4]) b.box(x - 0.12, 0, -0.15, x + 0.12, 3.8, 0.15, C('#6b5b49'));
  },
  chairs(b, it) { chair(b, -2, 0, 0.3, C(it.col)); chair(b, 2, 0, -0.3, C(it.col)); b.cyl(0, 0, 0.4, 0.7, 0.7, 1.4, 8, C('#d8d2c2')); },
  doghouse(b, it) { const c = C(it.col); b.box(-1.5, 0, -1.9, 1.5, 2.3, 1.9, c, SKIN.siding, { skip: 'td' }); b.push(0, 0, 0, Math.PI / 2); cap(b, 1.9, 1.5, 2.3, 1.4, C('#4b4a4d'), SKIN.shingle, c, SKIN.siding, 0.3); b.pop(); b.box(-0.7, 0, 1.9, 0.7, 1.8, 1.94, C('#141210'), 0, { skip: 'bd' }); },
  planter(b, it, ctx) { b.cyl(0, 0, 0, 1.0, 1.4, 1.7, 10, C('#b5633f'), 0, { top: C('#4a3a2a') }); ctx.bush(b, 0, 1.2, 0, 0.9, 'flower', it.col); },
  ball(b) { for (const [y, r, h, c] of [[0.02, 0.24, 0.16, '#f2f2ee'], [0.18, 0.38, 0.3, '#33363a'], [0.48, 0.36, 0.22, '#f2f2ee']]) b.cyl(0, y, 0, r, y > 0.4 ? r * 0.5 : r * 1.05, h, 8, C(c)); },
  wheelbarrow(b) {
    const k = C('#232427'); b.extrude([[-1.6, 2.2], [-1.0, 1.0], [0.8, 1.0], [1.6, 2.1]], -1.1, 1.1, C('#2f6b3f'), SKIN.car);
    for (const s of [-1, 1]) { b.bar([s * 0.5, 0.6, -2], [s, 2.1, 3], 0.08, C('#a98257')); b.bar([s * 0.8, 1.2, 1], [s * 0.8, 0, 1.2], 0.07, C('#5b5e63')); const p = []; spin(9, (a) => p.push([s * 0.15, 0.6 + Math.cos(a) * 0.6, -2 + Math.sin(a) * 0.6])); b.fan(p, [s, 0, 0], k); }
  },
  rainbarrel(b) { b.cyl(0, 0, 0, 0.95, 0.95, 3.2, 10, C('#4a5d45'), SKIN.batten, { topSkin: 0 }); },
  kidpool(b, it) { b.cyl(0, 0, 0, 2.9, 3, 0.9, 16, C(it.col), 0, { top: C('#4fb4c8'), topSkin: SKIN.water }); },
  composter(b) { b.cyl(0, 0, 0, 1.5, 1.1, 3, 8, C('#1f2a22')); },
  bike(b, it) {
    const c = C(it.col), k = C('#26282a'); for (const x of [-1.7, 1.7]) spin(10, (a, d) => b.bar([x + Math.cos(a) * 1.08, 1.1 + Math.sin(a) * 1.08, 0], [x + Math.cos(d) * 1.08, 1.1 + Math.sin(d) * 1.08, 0], 0.07, k, 0, 3));
    for (const [p, q] of [[[-1.7, 1.1], [-0.4, 1.1]], [[-0.4, 1.1], [-0.8, 2.6]], [[-0.8, 2.6], [1.2, 2.7]], [[-0.4, 1.1], [1.2, 2.5]], [[1.2, 3.1], [1.7, 1.1]], [[-1.7, 1.1], [-0.8, 2.6]]]) b.bar([...p, 0], [...q, 0], 0.07, c);
    b.bar([1.2, 3.2, -0.8], [1.2, 3.2, 0.8], 0.05, k); b.box(-1.3, 2.75, -0.2, -0.5, 2.9, 0.2, k);
  },
  mailbox(b, it) { const c = C(it.col); b.box(-0.17, 0, -0.17, 0.17, 3.5, 0.17, C('#7a6248')); b.extrude([[-0.85, 3.5], [0.85, 3.5], [0.85, 4.15], [-0.85, 4.15]], -0.4, 0.4, c); b.extrude([[-0.85, 4.15], [0.85, 4.15], [0.85, 4.38], [-0.85, 4.38]], -0.26, 0.26, c); b.box(0.4, 3.85, -0.4, 0.46, 4.7, -0.2, C('#c2271f')); },
  bins(b, it) { for (const [x, c] of [[-1.2, it.col], [1.2, '#26415c']]) { b.extrude([[-1, 0.2], [1, 0.2], [1.15, 3.4], [-1.15, 3.4]], x - 0.95, x + 0.95, C(c)); b.box(x - 1.05, 3.4, -1.25, x + 1.05, 3.6, 1.3, C(c, 0.8)); } },
  hoop(b) {
    const k = C('#26282a'), r = C('#c2442f'); b.box(-0.22, 0, -0.22, 0.22, 9.4, 0.22, k); b.bar([0, 9.2, 0], [0, 10.6, 1.8], 0.15, k); b.box(-2.8, 9.4, 1.8, 2.8, 12.8, 1.95, C('#f2f2ee'), 0, { skip: '' });
    for (const [a, c, d, e] of [[-1, 10.1, 1, 10.2], [-1, 11.4, 1, 11.5], [-1, 10.1, -0.9, 11.5], [0.9, 10.1, 1, 11.5]]) b.box(a, c, 1.95, d, e, 2.0, r);
    spin(10, (a, d) => b.bar([Math.cos(a) * 0.78, 10, 2.8 + Math.sin(a) * 0.78], [Math.cos(d) * 0.78, 10, 2.8 + Math.sin(d) * 0.78], 0.05, C('#d8531f')));
  },
  flag(b) {
    b.cyl(0, 0, 0, 0.12, 0.08, 20, 6, C('#e6e6e2')); const r = C('#c8201c'), w = C('#f4f2ec');
    for (const s of [1, -1]) { for (const [a, c, k] of [[0.1, 1.5, r], [1.5, 4.5, w], [4.5, 5.9, r]]) b.out([[a, 16.8, 0.02 * s], [c, 16.7, 0.02 * s], [c, 19.7, 0.02 * s], [a, 19.8, 0.02 * s]], [0, 0, s], k); b.out([[3, 19.3, 0.05 * s], [2.2, 18.2, 0.05 * s], [3, 17.4, 0.05 * s], [3.8, 18.2, 0.05 * s]], [0, 0, s], r); }
  },
  ac(b) { b.box(-1.5, 0, -1.5, 1.5, 0.25, 1.5, C('#a8a39a'), SKIN.concrete); b.box(-1.25, 0.25, -1.25, 1.25, 2.9, 1.25, C('#c9c6bb'), SKIN.siding); b.cyl(0, 2.9, 0, 1, 1, 0.08, 10, C('#3a3e42')); },
  birdbath(b) { const s = C('#b5b0a6'); b.cyl(0, 0, 0, 0.7, 0.3, 2.2, 8, s); b.cyl(0, 2.2, 0, 0.5, 1.3, 0.4, 12, s, 0, { top: C('#5fa5b5'), topSkin: SKIN.water }); },
  car(b, it, ctx) { drawCar(b, it.kind, it.col, ctx.lod); },
  // ── the shop ──
  pallets(b, it) {
    const wood = C('#b99a6b'), wrap = ['#d8d4c8', '#3f6f7a', '#a5482f', '#c9a23a', '#8f979b'], two = it.r > 0.45; let y = 0;
    for (let k = 0; k < (two ? 2 : 1); k++) {
      for (const z of [-1.8, 0, 1.8]) b.box(-2, y, z - 0.18, 2, y + 0.3, z + 0.18, wood); b.box(-2, y + 0.3, -2, 2, y + 0.42, 2, wood, SKIN.planks);
      const h = 2.4 + ((it.r * 7 + k * 3) % 1) * 1.2, c = C(wrap[Math.floor(it.r * 5 + k * 2) % 5]); b.box(-1.8, y + 0.42, -1.8, 1.8, y + 0.42 + h, 1.8, c, 0, { ao: 0.8 }); b.box(-1.84, y + 0.42 + h * 0.45, -1.84, 1.84, y + 0.42 + h * 0.55, 1.84, C('#26282a')); y += 0.42 + h;
    }
  },
  drums(b, it) { const cols = ['#24508a', '#24508a', '#a5482f', '#26282a']; [[-1, -1], [1, -0.9], [-0.9, 1.1], [1.1, 1]].forEach(([x, z], i) => { b.cyl(x, 0, z, 0.95, 0.95, 2.9, 10, C(cols[(i + Math.floor(it.r * 4)) % 4]), 0, { top: C('#3a3e42') }); b.cyl(x, 0.9, z, 0.99, 0.99, 0.08, 10, C('#1b1c1e')); b.cyl(x, 1.9, z, 0.99, 0.99, 0.08, 10, C('#1b1c1e')); }); },
  piperack(b) {
    const k = C('#d9641e'), zinc = C('#b9bfc2');
    for (const z of [-3.4, 3.4]) { b.box(-0.16, 0, z - 0.16, 0.16, 6.6, z + 0.16, k); b.box(-1.9, 0, z - 0.14, 1.9, 0.22, z + 0.14, k); for (const y of [1.4, 3.1, 4.8]) b.box(-1.7, y, z - 0.1, 1.7, y + 0.16, z + 0.1, k); }
    for (const [y, n] of [[1.56, 6], [3.26, 5], [4.96, 4]]) for (let i = 0; i < n; i++) for (const s of [-1, 1]) { const x = s * (0.42 + (i >> 1) * 0.36); if (i % 2 === (s > 0 ? 0 : 1)) b.bar([x, y + 0.16, -5.2], [x, y + 0.16, 5.2], 0.15, zinc, 0, 6); }
  },
  container(b, it) {
    const c = C(it.col), d = C(it.col, 0.72), e = C('#2b2d30'); b.box(-10, 0.35, -4, 10, 8.9, 4, c, SKIN.batten, { ao: 0.7 });
    for (const x of [-10, 10]) for (const z of [-4, 4]) b.box(x - 0.22, 0, z - 0.22, x + 0.22, 9.05, z + 0.22, d); for (const z of [-4, 4]) { b.box(-10, 8.8, z - 0.15, 10, 9.05, z + 0.15, d); b.box(-10, 0.2, z - 0.15, 10, 0.5, z + 0.15, d); }
    for (const z of [-1.95, 1.95]) { b.box(10, 0.6, z - 1.85, 10.1, 8.7, z + 1.85, d); for (const o of [-0.9, 0.9]) b.bar([10.16, 0.7, z + o], [10.16, 8.6, z + o], 0.07, e, 0, 4); }
    for (const x of [-9.4, 9.4]) for (const z of [-3.4, 3.4]) b.box(x - 0.5, 0, z - 0.5, x + 0.5, 0.35, z + 0.5, C('#8a8780'), SKIN.concrete);
  },
  dumpster(b) {
    const g = C('#2d5a3c'), k = C('#1f2326'); b.extrude([[-3.5, 0.5], [3.5, 0.5], [3.9, 4.3], [-3.9, 4.3]], -2.1, 2.1, g, SKIN.car); b.box(-2.25, 4.3, -3.95, 2.25, 4.5, 3.95, k);
    for (const z of [-2.6, 2.6]) for (const x of [-1.7, 1.7]) b.cyl(x, 0, z, 0.28, 0.28, 0.5, 6, k); for (const s of [-1, 1]) b.box(s * 2.1, 2.6, -2.9, s * 2.32, 3.0, 2.9, k);
  },
  /** The power company's green box (fence/bend.js): a steel cabinet on a concrete pad, two doors away from the house, a warning label with no words on it. */
  powerbox(b) {
    const g = C('#3f6b4a'), d = C('#33593d'), k = C('#1f2a22'); b.box(-2.3, 0, -2, 2.3, 0.32, 2, C('#b3ada2'), SKIN.concrete); b.box(-1.7, 0.32, -1.35, 1.7, 3.1, 1.35, g, SKIN.car, { skip: 'b' });
    b.extrude([[-1.5, 3.1], [1.5, 3.1], [1.5, 3.22], [-1.5, 3.42]], -1.85, 1.85, d, SKIN.car);
    for (const s of [-1, 1]) { b.box(s * 0.84 - 0.78, 0.5, -1.42, s * 0.84 + 0.78, 2.95, -1.35, d, SKIN.car); b.box(s * 0.84 - 0.5, 2.2, -1.45, s * 0.84 + 0.5, 2.6, -1.42, k); for (const y of [0.8, 2.6]) b.box(s * 1.7 - 0.05, y, -1.4, s * 1.7 + 0.05, y + 0.2, -1.2, k); }
    b.box(-0.09, 1.4, -1.5, 0.09, 1.75, -1.42, C('#c9c2a8')); b.box(-0.45, 1.2, 1.35, 0.45, 2.1, 1.38, C('#e6b52a')); b.box(-0.09, 1.5, 1.38, 0.09, 1.95, 1.4, k); b.box(-0.09, 1.3, 1.38, 0.09, 1.42, 1.4, k);
  },
  ring(b, it) { b.cyl(0, 0, 0, it.r, it.r * 0.9, 0.16, 12, C('#5a4130'), SKIN.dirt); },
};

/** The same things as the Blender kit has them (shared/kit.js), up close only. Each answers false when its model is not in, and the one above is drawn.
 *  Same place, same way round, about the same size: what is solid (mayhem/small.js, gen/yard.js) stays as it was. */
const PI = Math.PI, odd = (it) => Math.abs(Math.floor(it.x * 13 + it.z * 7)) % 2 === 1, sit = (b, x, z, turn, col) => into(b, 'lawn-chair', { x, z, turn, tint: col });
const KIT = {
  bbq: (b) => into(b, 'bbq', { x: 0.25, turn: PI, s: 0.92 }),
  chairs: (b, it) => sit(b, -2, 0, 0.3 + PI, it.col) && sit(b, 2, 0, PI - 0.3, it.col) && (b.cyl(0, 0, 0.4, 0.7, 0.7, 1.4, 8, C('#d8d2c2')), true),
  firepit(b, it) { for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + it.r; if (!sit(b, Math.sin(a) * 5, Math.cos(a) * 5, a, i % 2 ? '#a5482f' : '#3f6f7a')) return false; } b.cyl(0, 0.02, 0, 6.6, 6.6, 0.08, 18, C('#b7ab98'), SKIN.flag); b.cyl(0, 0.1, 0, 2, 1.9, 1.3, 12, C('#8f8a82'), SKIN.stone, { top: C('#151515'), topSkin: 0 }); return true; },
  doghouse: (b) => into(b, 'doghouse', { turn: PI }),
  birdbath: (b) => into(b, 'birdbath', { s: 1.05 }),
  mailbox: (b) => into(b, 'mailbox', { turn: PI }),
  bins: (b, it) => into(b, 'garbage-bin', { x: -1.25, turn: PI, tint: it.col }) && (odd(it) ? into(b, 'garbage-bin', { x: 1.25, turn: PI, tint: '#26415c' }) : into(b, 'recycling-box', { x: 1.2, turn: PI })),
  bike: (b, it) => into(b, 'kids-bike', { turn: -PI / 2, s: 1.2, tint: it.col }),
  wheelbarrow: (b, it) => (odd(it) ? into(b, 'wagon', { s: 1.1 }) : into(b, 'wheelbarrow', {})),      // half of them are a kid's wagon
  rainbarrel: (b, it) => odd(it) && into(b, 'hose-reel', { turn: PI }),                                // and half the rain barrels a hose reel
  pallets: (b, it) => into(b, ['concrete-pallet', 'fence-boards', 'temp-panels', 'concrete-pallet'][Math.floor(it.r * 4) % 4], { s: it.r > 0.5 && it.r < 0.75 ? 0.6 : 1 }),
};
export function drawItem(ctx, it) {
  const f = DRAW[it.t] || WORKS[it.t] || FARM[it.t] || FIELD[it.t] || PLACES[it.t]; if (!f) return;
  if (ctx.lod === 2 && !it.lite && KIT[it.t]) { ctx.b.push(it.x, it.y || 0, it.z, it.rot || 0); const ok = KIT[it.t](ctx.b, it); ctx.b.pop(); if (ok) return; }
  ctx.b.push(it.x, it.y || 0, it.z, it.rot || 0); f(ctx.b, it, ctx); ctx.b.pop();
}

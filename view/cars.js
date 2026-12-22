// view/cars.js — parked cars from a side outline, narrowed at the glass. Nose toward -z.
import { C, SKIN } from './builder.js';

const K = {                                           // length, width, body: lower outline; cabin: outline on top
  sedan: { L: 15.6, W: 6.1, hood: 2.95, deck: 3.1, roof: 4.75, cab: [-2.6, -0.4, 3.0, 5.4] },
  hatch: { L: 13.6, W: 5.9, hood: 3.0, deck: 3.3, roof: 4.95, cab: [-2.9, -0.9, 4.6, 6.2] },
  suv: { L: 15.6, W: 6.5, hood: 3.6, deck: 3.75, roof: 5.9, cab: [-3.0, -1.0, 6.0, 7.2] },
  van: { L: 16.8, W: 6.6, hood: 3.5, deck: 3.6, roof: 6.1, cab: [-5.0, -2.0, 7.2, 8.0] },
  pickup: { L: 19, W: 6.7, hood: 3.95, deck: 3.9, roof: 6.2, cab: [-3.4, -1.6, 2.8, 3.4] },
};
const UV = { uv: [[0, 0], [1, 0], [1, 1], [0, 1]] };

export function drawCar(b, kind, hex, lod = 2) {
  if (lod === 0) {
    const k = K[kind], w = k.W / 2, y = k.hood; b.box(-w, 0.7, -k.L / 2, w, y, k.L / 2, C(hex), SKIN.car, { ao: 0.5 });
    const [a0, a1, a2, a3] = k.cab, g = [0, 0.1, 0]; for (const s of [-1, 1]) b.out([[s * w, y, a0], [s * w, y, a3], [s * (w - 0.6), k.roof, a2], [s * (w - 0.6), k.roof, a1]], [s, 0.2, 0], g, SKIN.glass, UV);
    b.out([[-w, y, a0], [w, y, a0], [w - 0.6, k.roof, a1], [-w + 0.6, k.roof, a1]], [0, 1, -1], g, SKIN.glass, UV); b.out([[-w, y, a3], [w, y, a3], [w - 0.6, k.roof, a2], [-w + 0.6, k.roof, a2]], [0, 1, 1], g, SKIN.glass, UV); b.flat(-w + 0.6, a1, w - 0.6, a2, k.roof, C(hex), SKIN.car); return;
  }
  const k = K[kind], h = k.L / 2, w = k.W / 2, col = C(hex), dark = C('#1b1c1e'), g = 0.85;
  const nose = k.hood - 0.55, tail = k.deck - 0.25;
  b.extrude([[-h + 0.15, g], [-h, g + 0.9], [-h + 0.25, nose], [-h + 1.2, k.hood - 0.15], [k.cab[0], k.hood], [k.cab[3], k.deck], [h - 0.5, k.deck - 0.05], [h, tail - 0.5], [h - 0.1, g + 0.2], [h - 0.4, g]], -w, w, col, SKIN.car);
  if (kind === 'pickup') {
    b.box(-w + 0.35, k.deck - 0.02, k.cab[3] + 0.5, w - 0.35, k.deck + 0.02, h - 0.5, C('#26282a'));
    for (const s of [-1, 1]) b.box(s * w - (s > 0 ? 0.35 : 0), k.deck - 0.1, k.cab[3], s * w + (s < 0 ? 0.35 : 0), k.deck + 0.35, h - 0.1, col, SKIN.car);
    b.box(-w, k.deck - 0.1, h - 0.4, w, k.deck + 0.35, h - 0.05, col, SKIN.car);
  }
  // Cabin: glass all round, painted roof, narrower at the top.
  const [a0, a1, a2, a3] = k.cab, y0 = k.hood - 0.05, y1 = k.roof, wi = w - 0.18, wt = w - 0.75, gl = [0, 0.1, 0];
  b.out([[-wi, y0, a0], [wi, y0, a0], [wt, y1, a1], [-wt, y1, a1]], [0, 1, -1], gl, SKIN.glass, UV);
  b.out([[-wi, k.deck, a3], [wi, k.deck, a3], [wt, y1, a2], [-wt, y1, a2]], [0, 1, 1], gl, SKIN.glass, UV);
  for (const s of [-1, 1]) {
    b.out([[s * wi, y0, a0], [s * wi, k.deck, a3], [s * wt, y1, a2], [s * wt, y1, a1]], [s, 0.2, 0], gl, SKIN.glass, UV);
    if (lod > 0) for (const t of kind === 'pickup' ? [0.45] : [0.36, 0.72]) {
      const z = a0 + (a3 - a0) * t, zt = a1 + (a2 - a1) * t, e = 0.03;
      b.out([[s * (wi + e), y0, z - 0.14], [s * (wi + e), y0, z + 0.14], [s * (wt + e), y1, zt + 0.12], [s * (wt + e), y1, zt - 0.12]], [s, 0.2, 0], col, SKIN.car);
    }
  }
  b.box(-wt - 0.04, y1 - 0.04, a1 - 0.1, wt + 0.04, y1 + 0.16, a2 + 0.1, col, SKIN.car, { ao: 1 });
  // Wheels, with dark arches behind them.
  const R = kind === 'sedan' || kind === 'hatch' ? 1.08 : 1.3, n = lod > 1 ? 12 : 7;
  for (const z of [-h + k.L * 0.19, h - k.L * 0.2]) for (const s of [-1, 1]) {
    const disc = (r, x, c0) => { const p = []; for (let i = 0; i < n; i++) { const a = i / n * 6.2832; p.push([x, R + Math.cos(a) * r, z + Math.sin(a) * r]); } b.fan(p, [s, 0, 0], c0); };
    disc(R + 0.22, s * (w + 0.01), dark); disc(R, s * (w + 0.05), C('#232427'));
    if (lod > 1) { disc(R * 0.66, s * (w + 0.07), C('#b9bcc0')); disc(R * 0.2, s * (w + 0.09), C('#5b5e63')); }
    b.box(s > 0 ? w - 0.8 : -w, 0.02, z - R * 0.6, s > 0 ? w : -w + 0.8, 1.1, z + R * 0.6, dark);
  }
  if (lod > 0) {
    for (const s of [-1, 1]) {
      const x = s * (w - 1.0), t = s * (w - 0.8);
      b.box(x - 0.55, nose - 0.75, -h + 0.02, x + 0.55, nose - 0.2, -h + 0.5, C('#f4f2e6'));
      b.box(t - 0.4, tail - 0.9, h - 0.4, t + 0.4, tail - 0.25, h + 0.04, C('#a01818'));
      b.box(s * w - (s < 0 ? 0.55 : 0), k.hood + 0.1, a0 + 0.9, s * w + (s > 0 ? 0.55 : 0), k.hood + 0.6, a0 + 1.4, col, SKIN.car);
    }
    b.box(-w + 1.8, g + 0.6, -h - 0.03, w - 1.8, nose - 0.25, -h + 0.3, C('#2b2d30'));
    b.box(-w + 0.3, g - 0.05, -h - 0.12, w - 0.3, g + 0.45, -h + 0.3, C('#3a3c40'));
    b.box(-w + 0.3, g - 0.05, h - 0.3, w - 0.3, g + 0.45, h + 0.12, C('#3a3c40'));
    b.box(-0.55, g + 0.75, h - 0.1, 0.55, g + 1.35, h + 0.08, C('#e8ecee'));
  }
}

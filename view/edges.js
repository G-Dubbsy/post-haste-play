// view/edges.js — what closes each side of town: a river with its bridge out, a canal with
// the lift bridge up for a ship, a parked freight train, or a big dig. Drawn in the edge's
// own feet: x along the last street, z outward from its middle. Ground is y = 0.
import { C, SKIN } from './builder.js';
import { drawClosure } from './fences.js';
import { stream } from '../gen/rand.js';
import { DIM } from '../gen/street.js';
import { shoulder } from './country.js';

const RD = -0.45, CONC = '#b9b4aa', GALV = '#a3abae', STEEL = '#5d6a66', FAR = DIM.gap - 15, HW = 20;

export function drawEdge(ctx, e, lawn) {
  const { b, net } = ctx, R = stream(e.seed, e.kind); b.push(e.x, 0, e.z, e.rot); net.f = b.f;
  ground(b, e, lawn); ({ river, canal, rail, works })[e.kind]({ ...ctx, R, lawn, e });
  net.f = { x: 0, y: 0, z: 0, c: 1, s: 0 }; b.pop();
}

const grass = (b, x0, z0, x1, z1, lawn, y = 0) => { if (x1 > x0 && z1 > z0) b.flat(x0, z0, x1, z1, y, lawn, SKIN.lawn, { uv: [[-100, 0], [-100, 0], [-100, 0], [-100, 0]] }); };
const across = (b, x0, x1, pts, col, skin) => { for (let i = 0; i < pts.length - 1; i++) { const [z0, y0] = pts[i], [z1, y1] = pts[i + 1]; b.out([[x0, y0, z0], [x1, y0, z0], [x1, y1, z1], [x0, y1, z1]], Math.abs(y1 - y0) > Math.abs(z1 - z0) * 3 ? [0, 0.2, y1 < y0 ? 1 : -1] : [0, 1, 0], col, skin); } };   // a cross section pulled along x

function ground(b, e, lawn) {
  const c = C(CONC), K = SKIN.concrete, r = DIM.road, [v0, v1] = e.verge, [c0, c1] = e.curb, we = e.side === 'W' || e.side === 'E';
  for (const [a, d] of [[v0, -r], [r, v1]]) grass(b, a, r + 0.6, d, DIM.bar, lawn);
  // along the country there is no curb and no walk, only the shoulder and the bank: all of the west side, and as far as the others run on past the town
  for (const [a, d] of e.country ? [[v0, -r], [r, v1]] : we ? [] : [[v0, c0], [c1, v1]]) if (d - a > 1) shoulder(b, true, a, d, 0, 1, lawn);
  if (!e.country) for (const [a, d] of [[c0, -r], [r, c1]]) {
    b.flat(a, r, d, r + 0.6, 0.02, c, K); b.flat(a, r - 1.3, d, r, RD + 0.03, c, K); b.out([[a, RD, r], [d, RD, r], [d, 0.02, r], [a, 0.02, r]], [0, 0, -1], c, K); const w = we ? 11 : 6; b.flat(a < -r ? a - w : a, DIM.walk0, d > r ? d + w : d, DIM.walk1, 0.05, c, K);   // round the corner, to the other street's walk
  }
  b.flat(-r - 0.2, r, r + 0.2, 60, RD, C('#706f70'), SKIN.asphalt);
  for (const s of [-1, 1]) { b.out([[s * r, RD, r], [s * r, RD, 60], [s * r, 0.02, 60], [s * r, 0.02, r]], [-s, 0, 0], c, K); b.flat(Math.min(s * r, s * (r + 0.6)), r, Math.max(s * r, s * (r + 0.6)), 60, 0.03, c, K); grass(b, Math.min(s * r, s * HW), 42, Math.max(s * r, s * HW), 60, lawn, 0.01); }
  if (we) { for (const s of [-1, 1]) { const p = (a, d, z0, z1) => grass(b, Math.min(s * a, s * d), z0, Math.max(s * a, s * d), z1, lawn); p(c1, e.run[1], r, r + 0.6); p(v1, e.run[1], r, DIM.bar); if (!e.country) p(559, e.run[1], FAR, 390); } }
}

// ── Small parts ──
function guard(b, x0, x1, z) {                              // steel beam guardrail
  const n = Math.max(1, Math.round((x1 - x0) / 12.5)), s = (x1 - x0) / n, g = C(GALV), w = C('#6f5a45');
  for (let i = 0; i <= n; i++) b.box(x0 + i * s - 0.25, 0, z + 0.1, x0 + i * s + 0.25, 2.5, z + 0.6, w, SKIN.boards, { skip: 'd' });
  across(b, x0, x1, [[z + 0.05, 1.35], [z - 0.15, 1.6], [z + 0.02, 1.85], [z - 0.15, 2.15], [z + 0.05, 2.4]], g); b.out([[x0, 1.35, z - 0.05], [x1, 1.35, z - 0.05], [x1, 2.4, z - 0.05], [x0, 2.4, z - 0.05]], [0, 0, -1], g); b.out([[x0, 1.35, z + 0.08], [x1, 1.35, z + 0.08], [x1, 2.4, z + 0.08], [x0, 2.4, z + 0.08]], [0, 0, 1], C(GALV, 0.8));
}
function link(b, net, x0, x1, z, h, col = GALV, veil = '#c3c9cc') {   // chain link, top rail and posts
  const n = Math.max(1, Math.round((x1 - x0) / 10)), s = (x1 - x0) / n, g = C(col);
  for (let i = 0; i <= n; i++) b.cyl(x0 + i * s, 0, z, 0.1, 0.1, h, i % n ? 4 : 6, g);
  b.bar([x0, h, z], [x1, h, z], 0.07, g); net.poly([[x0, 0.1, z], [x1, 0.1, z], [x1, h, z], [x0, h, z]], C(veil), 0, { uv: [[x0, 0], [x1, 0], [x1, h], [x0, h]] });
}
function shut(b, R, z, half = 17) { drawClosure(b, { u: 0, v: z, rot: Math.PI / 2, dir: 1, half, across: true }, R); }
function arm(b, z, lit) {                                   // road gate, one each side, down across both lanes
  for (const s of [-1, 1]) {
    b.push(s * 17.2, 0, z); b.box(-0.8, 0, -0.8, 0.8, 4.4, 0.8, C('#e9e7e0')); b.cyl(0, 4.4, 0, 0.14, 0.14, 5.6, 6, C(GALV)); for (const x of [-1, 1]) b.cyl(x * 0.75, 8.2, -0.25, 0.45, 0.45, 0.9, 8, C(lit ? '#d3201a' : '#3a1512'));
    b.box(s > 0 ? -16.8 : 0.5, 3.1, -0.12, s > 0 ? -0.5 : 16.8, 3.55, 0.12, C('#f3f0e8'), SKIN.stripes, { skip: '' }); b.pop();
  }
}
function truss(b, x, z0, z1, h, col, n) {
  const c = C(col), s = (z1 - z0) / n; b.bar([x, 0.4, z0], [x, 0.4, z1], 0.55, c); b.bar([x, h, z0 + s], [x, h, z1 - s], 0.5, c); b.bar([x, 0.4, z0], [x, h, z0 + s], 0.5, c); b.bar([x, 0.4, z1], [x, h, z1 - s], 0.5, c);
  for (let i = 1; i < n; i++) { b.bar([x, 0.4, z0 + i * s], [x, h, z0 + i * s], 0.3, c); if (i < n - 1) b.bar(i < n / 2 ? [x, h, z0 + i * s] : [x, 0.4, z0 + i * s], i < n / 2 ? [x, 0.4, z0 + (i + 1) * s] : [x, h, z0 + (i + 1) * s], 0.26, c); }
}
const ends = (b, x0, x1, z0, z1, y, col, skin) => { for (const [x, d] of [[x0, 1], [x1, -1]]) b.out([[x, y, z0], [x, y, z1], [x, 0, z1], [x, 0, z0]], [d, 0, 0], col, skin); };
function mouth(b, x0, x1, fn) { fn(x0, -HW); fn(HW, x1); }   // everything that has to leave room for the road

// ── A river. The bridge deck is half gone. ──
function river({ b, words, R, e, lawn }) {
  const [x0, x1] = e.run, [f0, f1] = e.bar, earth = C('#6f6a5c'), deck = C('#8f8b84');
  mouth(b, x0, x1, (a, c) => { grass(b, a, 42, c, 48, lawn); across(b, a, c, [[48, 0], [57, -5], [68, -13]], earth, SKIN.stone); });
  b.flat(-HW, 42, HW, 60, -0.02, C('#8d8a80'), SKIN.concrete); b.out([[-HW, -13, 60], [HW, -13, 60], [HW, 0, 60], [-HW, 0, 60]], [0, 0, 1], C(CONC, 0.8), SKIN.concrete); for (const s of [-1, 1]) b.out([[s * HW, -13, 48], [s * HW, -13, 68], [s * HW, 0, 60], [s * HW, 0, 48]], [s, 0, 0], C(CONC, 0.8), SKIN.concrete);
  b.flat(x0, 60, x1, 206, -10.5, C('#3a5a50'), SKIN.river);
  across(b, x0, x1, [[196, -13], [206, -5], [215, 0]], earth, SKIN.stone); mouth(b, x0, x1, (a, c) => grass(b, a, 215, c, FAR, lawn)); b.flat(-HW, 215, HW, FAR, RD, C('#706f70'), SKIN.asphalt); ends(b, x0, x1, 48, 215, -13, C('#7b6149'), SKIN.dirt);
  mouth(b, f0, f1, (a, c) => guard(b, a, c, DIM.bar)); for (const s of [-1, 1]) { b.push(s * HW, 0, 42, -Math.PI / 2); guard(b, 0, 18, 0); b.pop(); }
  // Truss spans, with the floor out of the middle one.
  const g = ['#5f7a6c', '#6b6f74', '#7a4a3c'][R.int(0, 2)]; for (const x of [-18, 18]) truss(b, x, 60, 206, 22, g, 9);
  for (let z = 76; z < 200; z += 16.2) { b.bar([-18, 22, z], [18, 22, z], 0.28, C(g)); b.bar([-18, -0.6, z], [18, -0.6, z], 0.45, C(g, 0.8)); }
  for (const x of [-9, 0, 9]) b.bar([x, -0.5, 60], [x, -0.5, 206], 0.35, C(g, 0.8));
  for (const [z0, z1, k] of [[60, 96, 1], [168, 215, -1]]) { b.box(-17, -1.6, z0, 17, RD, z1, deck, SKIN.concrete, { skip: '', top: C('#706f70'), topSkin: SKIN.asphalt }); for (let x = -15; x < 16; x += 5) b.box(x, -1.5, k > 0 ? z1 : z0 - R.range(1, 5), x + 4.4, RD - 0.1, k > 0 ? z1 + R.range(1, 5) : z0, C('#837f78'), SKIN.concrete, { skip: '' }); }
  for (const z of [108, 157]) b.box(-19, -14, z - 2, 19, -1.6, z + 2, C(CONC, 0.9), SKIN.concrete, { skip: 'd' });
  shut(b, R, DIM.shut); words(0, 8.2, 59.4, 13, 3.2, 'BRIDGE CLOSED', 'orange'); for (const x of [-5.5, 5.5]) b.cyl(x, RD, 59.7, 0.16, 0.16, 10, 5, C(GALV));
}

// ── A ship canal. The lift bridge is up. ──
function canal({ b, net, words, R, e, lawn }) {
  const [x0, x1] = e.run, [f0, f1] = e.bar, cc = C(CONC), K = SKIN.concrete, g = ['#3f6b58', '#58707c', '#6a7a3f'][R.int(0, 2)], col = C(g);
  mouth(b, x0, x1, (a, c) => { grass(b, a, 42, c, 52, lawn); b.flat(a, 52, c, 62, 0.02, cc, K); }); b.flat(-HW, 54, HW, 62, -0.2, cc, K);
  b.out([[x0, -12, 62], [x1, -12, 62], [x1, 0.02, 62], [x0, 0.02, 62]], [0, 0, 1], C(CONC, 0.75), K); b.out([[x0, -12, 178], [x1, -12, 178], [x1, 0.02, 178], [x0, 0.02, 178]], [0, 0, -1], C(CONC, 0.85), K);
  b.flat(x0, 62, x1, 178, -6, C('#35604f'), SKIN.river); b.flat(x0, 178, x1, 190, 0.02, cc, K); mouth(b, x0, x1, (a, c) => grass(b, a, 190, c, FAR, lawn)); b.flat(-HW, 190, HW, FAR, RD + 0.2, C('#706f70'), SKIN.asphalt); ends(b, x0, x1, 62, 178, -12, cc, K);
  for (let x = Math.ceil(x0 / 60) * 60; x < x1; x += 60) if (Math.abs(x) > 40) b.cyl(x, 0, 60, 0.7, 0.5, 1.6, 8, C('#2f3133'));
  mouth(b, f0, f1, (a, c) => link(b, net, a, c, DIM.bar, 8)); for (const s of [-1, 1]) { b.push(s * HW, 0, 42, -Math.PI / 2); net.f = b.f; link(b, net, 0, 18, 0, 6); b.pop(); net.f = b.f; }
  // Two towers, the span between them at the top, its weights down at the bottom.
  const H = 128, up = 92;
  for (const [z0, z1, d] of [[61, 75, 1], [165, 179, -1]]) {
    for (const x of [-19, 19]) for (const z of [z0, z1]) b.box(x - 1.1, -12, z - 1.1, x + 1.1, H, z + 1.1, col, 0, { ao: 1 });
    for (let y = 22; y < H; y += 21) { for (const z of [z0, z1]) { b.bar([-19, y, z], [19, y, z], 0.55, col); if (y > 40) { b.bar([-19, y - 21, z], [19, y, z], 0.32, col); b.bar([19, y - 21, z], [-19, y, z], 0.32, col); } } for (const x of [-19, 19]) { b.bar([x, y, z0], [x, y, z1], 0.45, col); b.bar([x, y - 21, z0], [x, y, z1], 0.3, col); } }
    b.box(-20.5, H, z0 - 1.5, 20.5, H + 2, z1 + 1.5, col, 0, { skip: '' }); const zi = d > 0 ? z1 : z0, zo = d > 0 ? z0 : z1;
    for (const x of [-16, 16]) { b.push(x, H + 6, (z0 + z1) / 2, 0); b.extrude(Array.from({ length: 14 }, (_, i) => [Math.cos(i / 14 * 6.2832) * 6.4, Math.sin(i / 14 * 6.2832) * 6.4]), -0.7, 0.7, C(g, 0.8)); b.pop(); for (const q of [-0.5, 0.5]) { b.bar([x + q, up + 15, zi + d * 1.6], [x + q, H + 6, zi], 0.12, C('#2b2d2e'), 0, 3); b.bar([x + q, 40, zo], [x + q, H + 6, zo], 0.12, C('#2b2d2e'), 0, 3); } }
    b.box(-17, 20, z0 + 2, 17, 40, z1 - 2, C('#8b8880'), K, { skip: '' });
  }
  b.push(0, up, 0); b.box(-17.5, -2.4, 77, 17.5, 0, 163, C(g, 0.75), 0, { skip: '', top: C('#6d6c6b') }); for (const x of [-17, 17]) truss(b, x, 77, 163, 19, g, 7); for (let z = 90; z < 160; z += 12.3) b.bar([-17, 19, z], [17, 19, z], 0.3, col); b.box(-6, 19, 112, 6, 29, 128, C('#d9d5c6'), SKIN.siding, { skip: '' }); b.box(-7, 29, 111, 7, 30, 129, C('#5b4a41')); b.pop();
  arm(b, DIM.shut - 1.5, true); words(0, 9, 60.6, 13, 3.2, 'BRIDGE UP', 'orange'); for (const x of [-5.5, 5.5]) b.cyl(x, RD, 60.9, 0.16, 0.16, 11, 5, C(GALV));
  ship(b, R, e); words(84 * e.flip + 22 * e.flip, 9, 96.8, 46, 5.4, R.pick(['ERIE PIONEER', 'WELLAND STAR', 'LAKE GUARDIAN', 'PORT COLBORNE']), 'hull');
}
function ship(b, R, e) {                                    // a lake freighter, tied up past the bridge
  const L = 430, hull = C(['#7a2f28', '#2f4a63', '#3a3d40'][R.int(0, 2)]), wh = C('#ebe8df'), f = e.flip, at = f > 0 ? 70 : -70; b.push(at, -6, 124, f > 0 ? 0 : Math.PI);
  const ring = [[0, 0], [10, 17], [34, 27], [L - 18, 27], [L, 18]], top = (x) => (x < 34 ? 27 : 22);
  for (const s of [-1, 1]) for (let i = 0; i < ring.length - 1; i++) { const [a, w] = ring[i], [c, v] = ring[i + 1]; b.out([[a, 0, s * w], [c, 0, s * v], [c, top(c), s * v], [a, top(a), s * w]], [a < 30 ? -0.4 : 0, 0, s], hull); b.out([[a, 0, s * (w + 0.1)], [c, 0, s * (v + 0.1)], [c, 3, s * (v + 0.1)], [a, 3, s * (w + 0.1)]], [a < 30 ? -0.4 : 0, 0, s], C('#8a3a2c')); }
  b.out([[L, 0, -18], [L, 0, 18], [L, 22, 18], [L, 22, -18]], [1, 0, 0], hull); b.flat(30, -27, L, 27, 21, C('#7d5a4a')); b.flat(0, -27, 34, 27, 26, C('#7d5a4a'));
  for (let x = 92; x < L - 96; x += 24) b.box(x, 21, -18, x + 18, 23.4, 18, C('#8c8f8c'));
  b.box(36, 21, -20, 66, 38, 20, wh, 0, {}); b.box(38, 37.9, -24, 58, 47, 24, wh, 0, { skip: '' }); b.poly([[37.9, 41, -23], [37.9, 41, 23], [37.9, 45, 23], [37.9, 45, -23]], [0.1, 0, 0.4], SKIN.glass, { uv: [[0, 0], [9, 0], [9, 1], [0, 1]] });
  b.box(L - 84, 21, -24, L - 14, 34, 24, wh, 0, {}); b.box(L - 74, 34, -20, L - 24, 44, 20, wh, 0, {}); for (const s of [-1, 1]) for (let x = L - 80; x < L - 16; x += 5) b.out([[x, 28, s * 24.05], [x + 2, 28, s * 24.05], [x + 2, 30, s * 24.05], [x, 30, s * 24.05]], [0, 0, s], [0.5, 0, 0.1], SKIN.glass, { uv: [[0, 0], [1, 0], [1, 1], [0, 1]] });
  for (const s of [-1, 1]) { b.bar([34, 24.6, s * 26.6], [L - 18, 24.6, s * 26.6], 0.12, wh, 0, 3); for (let x = 34; x < L - 18; x += 12) b.bar([x, 21.5, s * 26.6], [x, 24.6, s * 26.6], 0.1, wh, 0, 3); }
  b.cyl(L - 46, 44, 0, 6, 5, 18, 12, hull); b.cyl(L - 46, 55, 0, 5.6, 5.4, 4, 12, wh); for (const x of [48, L - 64]) b.cyl(x, 40, 0, 0.4, 0.2, 34, 5, C('#d8c15a')); b.pop();
}

// ── A railway. A long freight has stopped across the road. ──
function rail({ b, net, words, R, e, lawn }) {
  const [x0, x1] = e.run, [f0, f1] = e.bar, st = C('#8b857b'), T = [70, 86];
  mouth(b, x0, x1, (a, c) => grass(b, a, 42, c, 58, lawn, -0.02)); grass(b, x0, 98, x1, FAR, lawn); across(b, x0, x1, [[58, 0], [62, 1.2], [94, 1.2], [98, 0]], st, SKIN.dirt);
  for (const z of T) { b.poly([[x0, 1.34, z + 4.2], [x1, 1.34, z + 4.2], [x1, 1.34, z - 4.2], [x0, 1.34, z - 4.2]], C('#5d4b3d'), SKIN.planks, { uv: [[0, x0 / 4], [0, x1 / 4], [8, x1 / 4], [8, x0 / 4]] }); for (const d of [-2.36, 2.36]) b.box(x0, 1.3, z + d - 0.12, x1, 1.95, z + d + 0.12, C('#7c7672'), 0, { skip: 'lrd', top: C('#b9b6b0') }); }
  b.out([[-15, RD, 58], [15, RD, 58], [15, 1.55, 64], [-15, 1.55, 64]], [0, 1, 0], C('#706f70'), SKIN.asphalt); b.flat(-15, 64, 15, 92, 1.55, C('#66645f'), SKIN.planks); b.out([[-15, 1.55, 92], [15, 1.55, 92], [15, 0, 104], [-15, 0, 104]], [0, 1, 0], C('#706f70'), SKIN.asphalt); b.flat(-15, 104, 15, FAR, 0.04, C('#706f70'), SKIN.asphalt);
  mouth(b, f0, f1, (a, c) => link(b, net, a, c, DIM.bar, 6)); for (const s of [-1, 1]) { b.push(s * HW, 0, 42, -Math.PI / 2); net.f = b.f; link(b, net, 0, 13, 0, 6); b.pop(); net.f = b.f; }
  arm(b, DIM.shut - 1, true); for (const s of [-1, 1]) { b.push(s * 17.2, 10, DIM.shut - 1.4); for (const a of [-0.75, 0.75]) { const c = Math.cos(a) * 2.2, q = Math.sin(a) * 2.2; b.bar([-c, -q, 0], [c, q, 0], 0.3, C('#f3f0e8')); } b.pop(); }
  words(-HW - 4, 4.6, DIM.bar - 0.2, 5, 2.4, 'NO TRESPASSING', 'white');
  // The train: engines just past the road, cars back the other way as far as the line goes.
  const f = e.flip, lim = f > 0 ? -x0 : x1; let x = 96; b.push(0, 1.95, T[0], f > 0 ? 0 : Math.PI);
  for (let k = 0; x > -lim + 70; k++) { const near = Math.abs(x) < 420, w = k < 2 ? 66 : 54; (k < 2 ? engine : car)(b, R, x - w / 2, w, near); x -= w + 3.5; } b.pop();
}
function bogies(b, x, w, near) {
  const d = C('#26272a'); for (const s of [-1, 1]) { const c = x + s * (w / 2 - 7); b.box(c - 4.6, 0.7, -3.9, c + 4.6, 2.7, 3.9, d, 0, { skip: 't' }); if (near) for (const q of [-2.9, 2.9]) for (const z of [-4, 4]) { b.push(c + q, 1.4, z, Math.PI / 2); b.extrude(Array.from({ length: 10 }, (_, i) => [Math.cos(i / 10 * 6.2832) * 1.4, Math.sin(i / 10 * 6.2832) * 1.4]), -0.25, 0.25, C('#4b4a49')); b.pop(); } }
  b.box(x - w / 2 - 1.7, 2.5, -0.5, x + w / 2 + 1.7, 3.3, 0.5, d, 0, { skip: '' });
}
function engine(b, R, x, w, near) {
  const c = C('#2d4a3a'), y = C('#d8a83a'), h = w / 2; bogies(b, x, w, near); b.box(x - h, 3.2, -5, x + h, 4.6, 5, C('#2a2c2e'), 0, { skip: '' }); b.box(x - h + 3, 4.6, -3.4, x + h - 19, 13.6, 3.4, c, 0, {}); b.box(x + h - 19, 4.6, -4.9, x + h - 9, 15.4, 4.9, c, 0, {}); b.box(x + h - 9, 4.6, -3.2, x + h - 1.5, 10.6, 3.2, c, 0, {});
  for (const s of [-1, 1]) { b.out([[x - h + 3, 7.4, s * 3.44], [x + h - 19, 7.4, s * 3.44], [x + h - 19, 8.8, s * 3.44], [x - h + 3, 8.8, s * 3.44]], [0, 0, s], y); b.out([[x + h - 17, 11, s * 4.95], [x + h - 11, 11, s * 4.95], [x + h - 11, 13.8, s * 4.95], [x + h - 17, 13.8, s * 4.95]], [0, 0, s], [0.2, 0, 0.4], SKIN.glass, { uv: [[0, 0], [2, 0], [2, 1], [0, 1]] }); b.bar([x - h + 1, 8, s * 4.8], [x + h - 19, 8, s * 4.8], 0.08, y, 0, 3); }
  b.out([[x + h - 8.95, 11, -4], [x + h - 8.95, 11, 4], [x + h - 8.95, 14.2, 4], [x + h - 8.95, 14.2, -4]], [1, 0, 0], [0.2, 0, 0.4], SKIN.glass, { uv: [[0, 0], [2, 0], [2, 1], [0, 1]] }); b.box(x + h - 1.5, 4.6, -3.2, x + h - 1.4, 7, 3.2, y); for (const q of [-18, -8]) b.cyl(x + q, 13.6, 0, 2.2, 2.2, 0.8, 10, C('#3a3c3d'));
}
function car(b, R, x, w, near) {
  const t = R.pick(['box', 'box', 'box', 'tank', 'tank', 'hopper', 'hopper', 'stack', 'gondola']), h = w / 2 - 1, col = C(R.pick(['#7d3a2b', '#8a5a34', '#4f5a3c', '#33506b', '#6d6f70', '#a2702c', '#6b2f2c', '#8f9390'])); bogies(b, x, w, near);
  if (t === 'box') { b.box(x - h, 3.2, -5, x + h, 14.6, 5, col, SKIN.batten, { skip: '' }); if (near) for (const s of [-1, 1]) { b.box(x - 5, 3.4, s > 0 ? 5 : -5.25, x + 5, 14, s > 0 ? 5.25 : -5, C('#5b4036'), SKIN.batten, { skip: '' }); } } else if (t === 'tank') { b.bar([x - h, 8.6, 0], [x + h, 8.6, 0], 4.9, C(R.pick(['#22252a', '#e2dfd5', '#22252a'])), 0, near ? 14 : 8); const q = C('#3a3c3d'); b.cyl(x, 13.2, 0, 1.8, 1.8, 1.4, 8, q); b.box(x - h, 3.2, -4, x + h, 3.9, 4, q, 0, { skip: '' }); for (const s of [-1, 1]) b.push(x + s * h, 8.6, 0).fan(Array.from({ length: near ? 14 : 8 }, (_, i) => { const g = (i + 0.5) / (near ? 14 : 8) * 6.2832; return [0, Math.sin(g) * 4.9, Math.cos(g) * 4.9]; }), [s, 0, 0], q), b.pop(); } else if (t === 'hopper') { b.extrude([[-5, 6.5], [-5, 14], [-2, 15.4], [2, 15.4], [5, 14], [5, 6.5], [2, 3], [-2, 3]], x - h, x + h, col, SKIN.batten); } else if (t === 'stack') { b.box(x - h, 2.2, -4.6, x + h, 3.2, 4.6, C('#8a6a2c'), 0, { skip: '' }); for (const y of [3.2, 11.8]) b.box(x - h + 3, y, -4, x + h - 3, y + 8.5, 4, C(R.pick(['#b0562c', '#2d5b8a', '#8c2c2c', '#3f7a5f', '#b9b6ad'])), SKIN.batten, { skip: '' }); } else { b.box(x - h, 3.2, -5, x + h, 9.5, 5, col, SKIN.batten, { skip: '' }); b.flat(x - h + 0.4, -4.6, x + h - 0.4, 4.6, 9.55, C('#4a4038'), SKIN.dirt); for (let k = 0; k < 3; k++) b.cyl(x - 14 + k * 14, 9.4, 0, 4.4, 0.6, 2.4, 8, C('#4a4038'), SKIN.dirt); }
}

// ── The big dig: a new underpass going in. ──
function works({ b, net, words, R, e, lawn }) {
  const [x0, x1] = e.run, [f0, f1] = e.bar, mud = C('#8a6d50'), D = SKIN.dirt, o = C('#d98a1c'), cc = C(CONC), K = SKIN.concrete, P = 250, dp = -13;
  for (const [a, c] of [[x0, -P], [P, x1]]) b.flat(a, 42, c, 214, -0.01, mud, D); b.flat(-P, 42, P, 84, -0.01, mud, D); b.flat(-P, 190, P, 214, -0.01, mud, D); grass(b, x0, 214, x1, FAR, lawn);
  across(b, -P + 30, P - 30, [[84, 0], [104, dp], [170, dp], [190, 0]], C('#7b5f45'), D); for (const s of [-1, 1]) { const q = s * P, i = s * (P - 30); b.out([[q, 0, 84], [q, 0, 190], [i, dp, 170], [i, dp, 104]], [-s, 1, 0], C('#7b5f45'), D); b.out([[q, 0, 84], [i, 0, 84], [i, dp, 104]], [0, 1, 1], C('#7b5f45'), D); b.out([[q, 0, 190], [i, 0, 190], [i, dp, 170]], [0, 1, -1], C('#7b5f45'), D); }
  // Temporary fence all along, with the company's panels and feet.
  const run = (a, c, z) => { link(b, net, a, c, z, 6, '#c9ced0'); const n = Math.round((c - a) / 10), s = (c - a) / n; for (let i = 0; i <= n; i++) if (a + i * s > -420 && a + i * s < 420) b.box(a + i * s - 0.5, 0, z - 1.3, a + i * s + 0.5, 0.35, z + 1.3, C('#d4661f')); };
  mouth(b, f0, f1, (a, c) => run(a, c, DIM.bar)); for (const s of [-1, 1]) { b.push(s * HW, 0, 42, -Math.PI / 2); net.f = b.f; link(b, net, 0, 13, 0, 6, '#c9ced0'); b.pop(); net.f = b.f; }
  shut(b, R, DIM.shut); words(0, 7.6, 57.4, 12, 3.2, 'ROAD CLOSED', 'orange'); for (const x of [-5, 5]) b.cyl(x, RD, 57.7, 0.16, 0.16, 10, 5, C(GALV));
  for (let x = -13; x < 14; x += 4.6) b.box(x, RD - 0.6, 58, x + 4, RD + 0.02, 60 + R.range(2, 7), C('#66656a'), SKIN.asphalt, { skip: '' });
  // New bridge piers with the bars still standing out of them, and one wall formed.
  for (const x of [-62, 0, 62]) for (const z of [122, 152]) { const h = x === 62 ? 8 : 22; b.cyl(x, dp, z, 2.6, 2.6, h, 12, cc, K); for (let k = 0; k < 7; k++) { const a = k / 7 * 6.28; b.bar([x + Math.cos(a) * 2, dp + h, z + Math.sin(a) * 2], [x + Math.cos(a) * 2, dp + h + 5, z + Math.sin(a) * 2], 0.09, C('#7a4a30'), 0, 3); } }
  b.box(-70, dp + 22, 119, 4, dp + 26, 125, cc, K, { skip: '' }); b.box(-140, dp, 168, 120, 2, 171, cc, K, {});
  // Pipe, dirt, machines, the site trailer.
  for (const [x, z, n] of [[-96, 62, 4], [150, 66, 5]]) for (let r = 0; r < 3; r++) for (let k = 0; k < n - r; k++) b.bar([x - 10, 2.1 + r * 3.6, z + (k - (n - r) / 2) * 4.2], [x + 10, 2.1 + r * 3.6, z + (k - (n - r) / 2) * 4.2], 2, C(r % 2 ? '#a9a59b' : '#b7b2a6'), K, 10);
  for (let k = 0; k < 16; k++) { const x = R.range(x0 + 40, x1 - 40), r = R.range(9, 20); if (Math.abs(x) < 60 || Math.abs(x + 96) < 30 || Math.abs(x - 150) < 30) continue; b.cyl(x, -0.2, R.range(60, 72), r, r * 0.12, r * 0.55, 10, C(R.pick(['#7b6149', '#8a6d50', '#6c5642'])), D, { ao: 0.75 }); }
  digger(b, 46 * e.flip, 74, 2.5, o); digger(b, -150 * e.flip, 200, 0.4, o); dump(b, 100 * e.flip, 72, 0.3, o); dump(b, -40 * e.flip, 136, 1.9, C('#c9682a'), dp);
  b.push(-210 * e.flip, 0, 62); b.box(-20, 1.6, -5, 20, 11, 5, C('#dcd9d0'), SKIN.batten, { skip: '' }); b.box(-21, 11, -6, 21, 11.5, 6, C('#8f8f8c')); for (const x of [-12, 0, 12]) b.poly([[x + 2.5, 5, -5.05], [x - 2.5, 5, -5.05], [x - 2.5, 8.6, -5.05], [x + 2.5, 8.6, -5.05]], [0.8, 0.3, 1], SKIN.glass, { uv: [[0, 0], [1, 0], [1, 1], [0, 1]] }); for (const x of [-17, 17]) b.box(x - 1, 0, -4, x + 1, 1.6, 4, C('#6d6c69'), K); b.pop();
}
function tracks(b, w, l, c) { for (const s of [-1, 1]) b.extrude([[-l, 1], [-l + 1, 0], [l - 1, 0], [l, 1], [l, 2.4], [l - 1, 3.4], [-l + 1, 3.4], [-l, 2.4]], s * w - 1.1, s * w + 1.1, c); }
function digger(b, x, z, rot, o) {
  const d = C('#2b2c2e'); b.push(x, 0, z, rot); tracks(b, 4.4, 8, d); b.cyl(0, 3.2, 0, 3, 3, 1, 10, d); b.box(-5, 4.2, -5, 5, 8.6, 9, o, 0, { skip: '' }); b.box(-5, 8.6, -5.5, -0.6, 13, 0.6, o, 0, {}); b.poly([[-0.9, 8.8, -5.55], [-4.7, 8.8, -5.55], [-4.7, 12.6, -5.55], [-0.9, 12.6, -5.55]], [0.1, 0, 0.3], SKIN.glass, { uv: [[0, 0], [1, 0], [1, 1], [0, 1]] });
  const st = C('#c8ccce'); b.extrude([[-3.4, 6.6], [-3.4, 9], [-10, 17.6], [-17, 18.2], [-17, 16.4], [-11, 15]], 1.1, 2.9, o); b.extrude([[-15.4, 19.6], [-17.6, 19.2], [-25.4, 6.2], [-23.8, 5.4], [-16, 15.6]], 1.3, 2.7, o);
  for (const q of [0.7, 3.3]) b.bar([q, 5.6, -5.6], [q, 13.4, -10.4], 0.26, st, 0, 6); b.bar([2, 18.6, -8.6], [2, 19.6, -15.6], 0.28, st, 0, 6); b.bar([2, 17, -19.4], [2, 8.2, -25.2], 0.24, st, 0, 6);
  b.extrude([[-23.4, 6.2], [-26.4, 6], [-28.2, 3.4], [-26.8, 0.6], [-23.2, 0.2], [-24.6, 3.4]], 0.1, 3.9, d); b.pop();
}
function dump(b, x, z, rot, o, y = 0) {
  const d = C('#26272a'); b.push(x, y, z, rot); b.box(-3.6, 3, -12, 3.6, 4.4, 14, d, 0, { skip: '' }); b.box(-4, 3.4, -13, 4, 8, -8, o, 0, {}); b.box(-4, 4.4, -8, 4, 11.4, -2.4, o, 0, {}); b.out([[-3.6, 8.2, -8.05], [3.6, 8.2, -8.05], [3.6, 11, -8.05], [-3.6, 11, -8.05]], [0, 0, -1], [0.1, 0, 0.2], SKIN.glass, { uv: [[0, 0], [2, 0], [2, 1], [0, 1]] });
  b.extrude([[-1.6, 5], [-1.6, 11], [14, 11], [16, 7.5], [14, 5]], -4.4, 4.4, o); b.cyl(0, 10.8, 6, 4.2, 1, 2.6, 8, C('#7b6149'), SKIN.dirt);
  for (const q of [-9.5, 5.5, 10.5]) for (const s of [-1, 1]) { b.push(s * 3.8, 1.9, q); b.extrude(Array.from({ length: 10 }, (_, i) => [Math.cos(i / 10 * 6.2832) * 1.9, Math.sin(i / 10 * 6.2832) * 1.9]), -0.6, 0.6, d); b.pop(); } b.pop();
}

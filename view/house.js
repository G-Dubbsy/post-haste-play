// view/house.js — draws one house record. lod 2 = up close, 1 = next street, 0 = far.
import { C, SKIN } from './builder.js';
import { drawPlant } from './works.js';
import { barn } from './field.js';
import { drawPublic } from './places.js';

const skinOf = (s) => [C(s[1]), SKIN[s[0]] ?? 0];

/** Roof over a box, ridge along local x. L along the ridge, D across. */
function gable(b, L, D, pitch, roof, trim, wall, gw, lod, back = 0) {
  const e = 1.25, r = 0.9, t = 0.42, R = pitch * D / 2, x0 = -L / 2 - (back < 0 ? 0 : r), x1 = L / 2 + r, hz = D / 2 + e, ye = -pitch * e;
  for (const s of [1, -1]) {
    b.out([[x0, ye, s * hz], [x1, ye, s * hz], [x1, R, 0], [x0, R, 0]], [0, 1, s * pitch], roof, SKIN.shingle);
    b.out([[x0, ye - t, s * hz], [x1, ye - t, s * hz], [x1, ye, s * hz], [x0, ye, s * hz]], [0, 0, s], trim, 0);
    if (lod > 0) {
      b.out([[x0, ye - t, s * hz], [x1, ye - t, s * hz], [x1, R - t, 0], [x0, R - t, 0]], [0, -1, 0], C(trim.hex || '#b9b4a8', 0.8), 0);
      for (const x of [x0, x1]) b.out([[x, ye - t, s * hz], [x, ye, s * hz], [x, R, 0], [x, R - t - 0.2, 0]], [x, 0, 0], trim, 0);
    }
  }
  for (const s of back < 0 ? [1] : [1, -1]) b.out([[s * L / 2, 0, D / 2], [s * L / 2, 0, -D / 2], [s * L / 2, R - 0.05, 0]], [s, 0, 0], ...gw);
}
function hip(b, W, D, pitch, roof, trim, lod) {
  const e = 1.25, t = 0.42, hx = W / 2 + e, hz = D / 2 + e, ye = -pitch * e, half = Math.min(W, D) / 2, R = pitch * half, rx = Math.max(0, W / 2 - half), rz = Math.max(0, D / 2 - half);
  b.out([[-hx, ye, hz], [hx, ye, hz], [rx, R, rz], [-rx, R, rz]], [0, 1, 1], roof, SKIN.shingle);
  b.out([[-hx, ye, -hz], [hx, ye, -hz], [rx, R, -rz], [-rx, R, -rz]], [0, 1, -1], roof, SKIN.shingle);
  b.out([[hx, ye, hz], [hx, ye, -hz], [rx, R, -rz], [rx, R, rz]], [1, 1, 0], roof, SKIN.shingle);
  b.out([[-hx, ye, hz], [-hx, ye, -hz], [-rx, R, -rz], [-rx, R, rz]], [-1, 1, 0], roof, SKIN.shingle);
  b.box(-hx, ye - t, -hz, hx, ye, hz, trim, 0, { skip: 't', ao: 1 });
}

export function drawHouse(b, H, lod) {
  if (H.layout === 'unit') return drawPlant(b, H, lod); if (H.layout === 'barn') return barn(b, H, lod); if (H.layout === 'place') return drawPublic(b, H, lod);
  const trim = C(H.trim), roof = C(H.roofCol), wall = skinOf(H.sid);
  for (const v of H.vols) {
    const w = v.x1 - v.x0, d = v.z1 - v.z0, cx = (v.x0 + v.x1) / 2, cz = (v.z0 + v.z1) / 2, sk = skinOf(v.skin), top = v.y + v.h;
    if (lod > 0) b.box(v.x0 + 0.12, -0.6, v.z0 + 0.12, v.x1 - 0.12, v.y, v.z1 - 0.12, C('#9a958c'), SKIN.concrete, { skip: 'td', ao: 0.7 });
    const y0 = lod > 0 ? v.y : 0;
    if (v.lower && lod > 0) {
      const lo = skinOf(v.lower), m = v.y + 8.9;
      b.box(v.x0 - 0.08, y0, v.z0 - 0.08, v.x1 + 0.08, m, v.z1 + 0.08, ...lo, { skip: 'd' });
      b.box(v.x0 - 0.2, m, v.z0 - 0.2, v.x1 + 0.2, m + 0.5, v.z1 + 0.2, trim, 0, { ao: 1 });
      b.box(v.x0, m + 0.5, v.z0, v.x1, top, v.z1, ...sk, { skip: 'td', ao: 0.95 });
    } else b.box(v.x0, y0, v.z0, v.x1, top, v.z1, ...sk, { skip: 'td' });
    if (lod > 1) {                                    // corner boards and a shadow line under the eave
      if (sk[1] === SKIN.siding || sk[1] === SKIN.batten) for (const [x, z] of [[v.x0, v.z1], [v.x1, v.z1], [v.x0, v.z0], [v.x1, v.z0]]) b.box(x - 0.2, v.lower ? v.y + 9.4 : v.y, z - 0.2, x + 0.2, top, z + 0.2, trim, 0, { skip: 'td', ao: 0.95 });
      const s = v.x0 === H.x0 ? v.x0 : v.x1; b.box(s - 0.28, 0.3, v.z1 - 0.9, s + 0.28, top - 0.4, v.z1 - 0.55, trim, 0, { skip: 'td' });
    }
    const gw = H.gableSkin ? skinOf(H.gableSkin) : sk, r = v.roof;
    if (r.type === 'hip') { b.push(cx, top, cz); hip(b, w, d, r.pitch, roof, trim, lod); b.pop(); } else if (r.type === 'gableX') { b.push(cx, top, cz); gable(b, w, d, r.pitch, roof, trim, sk, gw, lod); b.pop(); } else {
      // Ridge front to back. A front piece runs its ridge back into the main roof.
      let z0 = v.z0, back = 0;
      if (v.bump && H.main.roof.type !== 'gableZ') { z0 = H.main.z1 - (r.pitch * w / 2) / H.main.roof.pitch - 0.5; z0 = Math.max(z0, (H.main.z0 + H.main.z1) / 2); back = -1; }
      const L = v.z1 - z0;
      b.push(cx, top, (v.z1 + z0) / 2, -Math.PI / 2); gable(b, L, w, r.pitch, roof, trim, sk, gw, lod, back); b.pop();
      if (lod > 1 && v !== H.main && r.pitch * w / 2 > 3.4) { const gy = top + r.pitch * w / 2 * 0.42; b.box(cx - 0.9, gy - 0.9, v.z1, cx + 0.9, gy + 0.9, v.z1 + 0.16, trim, 0, { skip: 'b', ao: 1 }); for (let k = 0; k < 4; k++) b.box(cx - 0.65, gy - 0.65 + k * 0.35, v.z1 + 0.1, cx + 0.65, gy - 0.5 + k * 0.35, v.z1 + 0.2, C('#8f8a80'), 0, { skip: 'b', ao: 1 }); }
    }
  }
  // Dormers.
  for (const d of H.dormers) {
    b.push(d.x, d.y, d.z);
    const back = 9; b.box(-d.w / 2, -2, -back, d.w / 2, d.h - 1.6, 0, ...wall, { skip: 'bd', ao: 1 });
    window_(b, { x: 0, y: d.h / 2 - 1, w: 2.8, h: 2.9, lit: 0.6, grid: true }, 0, trim, null, lod);
    b.push(0, d.h - 1.6, -back / 2, -Math.PI / 2); gable(b, back, d.w, 0.75, roof, trim, wall, wall, lod, -1); b.pop(); b.pop();
  }
  for (const w of H.windows) {
    if (lod === 0 && w.face !== 'f' && w.face !== 'b') continue;
    const rot = w.face === 'f' ? 0 : w.face === 'b' ? Math.PI : w.face === 'l' ? -Math.PI / 2 : Math.PI / 2;
    b.push(w.x, 0, w.z, rot);
    const off = H.main.lower && w.y < H.main.y + 8.9 ? 0.08 : 0;
    window_(b, { ...w, x: 0 }, off, trim, w.shut ? C(H.shutter) : null, lod); b.pop();
  }
  // Garage doors.
  const gc = C(H.garageCol);
  for (const g of H.gdoors) {
    b.push(g.x, 0, g.z); const gh = g.h || 7.6;
    if (lod > 0) b.box(-g.w / 2 - 0.45, 0, 0, g.w / 2 + 0.45, gh + 0.5, 0.22, trim, 0, { skip: 'bd' });
    const z = lod > 0 ? 0.25 : 0.06; b.poly([[-g.w / 2, 0, z], [g.w / 2, 0, z], [g.w / 2, gh, z], [-g.w / 2, gh, z]], gc, SKIN.gdoor, { uv: [[0, 0], [g.w, 0], [g.w, gh], [0, gh]], shade: [0.85, 0.85, 1, 1] });
    if (lod > 1) { const n = Math.round(g.w / 2.1); for (let i = 0; i < n; i++) { const a = -g.w / 2 + (i + 0.16) * g.w / n, c = a + g.w / n * 0.68; b.poly([[a, gh - 1.6, z + 0.03], [c, gh - 1.6, z + 0.03], [c, gh - 0.4, z + 0.03], [a, gh - 0.4, z + 0.03]], [0.5, 0, 0], SKIN.glass, { uv: [[0, 0], [1, 0], [1, 1], [0, 1]] }); } }
    b.pop();
  }
  if (H.detGarage) {
    const g = H.detGarage, sk = skinOf(g.skin); b.push(g.x, 0, g.z1 - g.d / 2);
    b.box(-g.w / 2, 0, -g.d / 2, g.w / 2, 9, g.d / 2, ...sk, { skip: 'td' });
    b.push(0, 9, 0, -Math.PI / 2); gable(b, g.d, g.w, 0.5, roof, trim, sk, sk, lod); b.pop();
    b.box(-5, 0, g.d / 2, 5, 8, g.d / 2 + 0.15, trim, 0, { skip: 'bd' });
    b.poly([[-4.5, 0, g.d / 2 + 0.2], [4.5, 0, g.d / 2 + 0.2], [4.5, 7.4, g.d / 2 + 0.2], [-4.5, 7.4, g.d / 2 + 0.2]], gc, SKIN.gdoor, { uv: [[0, 0], [9, 0], [9, 7.4], [0, 7.4]] }); b.pop();
  }
  // Front door.
  { const d = H.door; b.push(d.x, d.y, d.z);
    b.box(-2.3, 0, 0, 2.3, 7.7, 0.3, trim, 0, { skip: 'bd' });
    b.box(-1.6, 0, 0.3, 1.6, 6.9, 0.38, C(H.doorCol), 0, { skip: 'bd' });
    if (lod > 1) { b.poly([[-0.9, 4, 0.42], [0.9, 4, 0.42], [0.9, 6.3, 0.42], [-0.9, 6.3, 0.42]], [0.9, 0, 1], SKIN.glass, { uv: [[0, 0], [1, 0], [1, 1], [0, 1]] }); b.box(1.1, 2.9, 0.38, 1.3, 3.4, 0.56, C('#c9a24a'), 0, {}); b.box(-1, 1, 0.38, 1, 2.6, 0.44, C(H.doorCol, 0.8), 0, { skip: 'b', ao: 1 }); }
    b.pop(); }
  porch(b, H, trim, roof, lod);
  if (H.chimney) {
    const c = H.chimney, sk = skinOf(c.skin);
    b.box(c.x - c.w / 2, c.y0 - (c.y0 ? 3 : 0), c.z - c.d / 2, c.x + c.w / 2, c.top, c.z + c.d / 2, ...sk, { skip: 'd' });
    b.box(c.x - c.w / 2 - 0.25, c.top, c.z - c.d / 2 - 0.25, c.x + c.w / 2 + 0.25, c.top + 0.4, c.z + c.d / 2 + 0.25, C('#b5b0a6'), SKIN.concrete, {});
    if (lod > 0) b.cyl(c.x, c.top + 0.4, c.z, 0.45, 0.4, 1.1, 6, C('#8a4a35'));
  }
  if (lod > 1) {
    for (const l of H.lamps) { b.box(l.x - 0.25, l.y, l.z, l.x + 0.25, l.y + 0.9, l.z + 0.6, C('#23262a'), 0, {}); b.box(l.x - 0.17, l.y + 0.1, l.z + 0.1, l.x + 0.17, l.y + 0.7, l.z + 0.66, [0.97, 1, 0], SKIN.glass, { ao: 1 }); }
    const m = H.main; b.cyl(m.x0 + 5, m.y + m.h + 1, m.z0 + 5, 0.25, 0.25, 4, 6, C('#8f9396'));
    b.box(m.x1 - 0.1, 3.2, m.z0 + 4, m.x1 + 0.5, 5.2, m.z0 + 5.2, C('#9aa0a3'), 0, { ao: 1 });  // hydro meter
  }
}

function window_(b, w, off, trim, shutter, lod) {
  const x0 = w.x - w.w / 2, x1 = w.x + w.w / 2, y0 = w.y - w.h / 2, y1 = w.y + w.h / 2, curt = w.patio ? 0.15 : (w.lit * 7) % 1;
  if (lod > 0) { const f = 0.34; b.box(x0 - f, y0 - f, off, x1 + f, y1 + f, off + 0.2, trim, 0, { skip: lod > 1 ? 'b' : 'bd', ao: 0.95 }); if (lod > 1) b.box(x0 - 0.55, y0 - 0.55, off, x1 + 0.55, y0 - 0.3, off + 0.42, trim, 0, { skip: 'b', ao: 1 }); }
  const z = off + (lod > 0 ? 0.23 : 0.07), n = w.triple ? 3 : w.patio ? 2 : w.w > 4.6 ? 2 : 1;
  for (let i = 0; i < (lod > 0 ? n : 1); i++) {
    const k = lod > 0 ? n : 1, g = k > 1 ? 0.12 : 0, a = x0 + (x1 - x0) * i / k + g, c = x0 + (x1 - x0) * (i + 1) / k - g;
    b.poly([[a, y0, z], [c, y0, z], [c, y1, z], [a, y1, z]], [w.lit, curt, lod > 0 ? (w.grid ? 1 : 0.4) : 0], SKIN.glass, { uv: [[0, 0], [1, 0], [1, 1], [0, 1]] });
  }
  if (shutter && lod > 0) for (const s of [-1, 1]) { const c = s > 0 ? x1 + 0.4 : x0 - 0.4 - w.w * 0.42; b.box(c, y0 - 0.1, off, c + w.w * 0.42, y1 + 0.1, off + 0.16, shutter, SKIN.siding, { skip: 'bd', ao: 0.95 }); }
}

function porch(b, H, trim, roof, lod) {
  const P = H.porch, fl = C(P.floor), conc = P.kind === 'stoop' || P.kind === 'hood', y = P.y;
  if (lod === 0) { if (!conc) { b.box(P.x0, y + P.roofH - 1, P.z0, P.x1, y + P.roofH, P.z1, trim, 0, {}); b.out([[P.x0 - 0.6, y + P.roofH, P.z1 + 0.6], [P.x1 + 0.6, y + P.roofH, P.z1 + 0.6], [P.x1 + 0.6, y + P.roofH + 2, P.z0], [P.x0 - 0.6, y + P.roofH + 2, P.z0]], [0, 1, 1], roof, SKIN.shingle); } return; }
  b.box(P.x0, 0, P.z0, P.x1, y, P.z1, conc ? C('#a8a39a') : C('#8d877c'), conc ? SKIN.concrete : SKIN.boards, { skip: 'bd', top: conc ? C('#a8a39a') : fl, topSkin: conc ? SKIN.concrete : SKIN.planks, ao: 0.6 });
  const n = Math.max(1, Math.round(y / 0.62)); for (let i = 1; i <= n; i++) b.box(P.stair - 2.2, 0, P.z1, P.stair + 2.2, y * (1 - i / (n + 1)), P.z1 + i * 1.0, C('#b3aea4'), SKIN.concrete, { skip: 'bd' });
  if (P.kind === 'stoop') { return; }
  const top = y + P.roofH, pr = 0.32, xs = [];
  if (P.kind === 'hood') {
    for (const x of [P.x0 + 0.6, P.x1 - 0.6]) { b.box(x - 0.15, top - 2, P.z0, x + 0.15, top - 0.6, P.z0 + 2.8, trim, 0, {}); }
  } else {
    const k = Math.max(2, Math.round((P.x1 - P.x0) / 8.5) + 1); for (let i = 0; i < k; i++) xs.push(P.x0 + 0.5 + (P.x1 - P.x0 - 1) * i / (k - 1));
    for (const x of xs) { const z = P.z1 - 0.5; if (P.posts === 'round') b.cyl(x, y, z, 0.36, 0.28, P.roofH - 0.9, 8, trim); else if (P.posts === 'tapered') { b.box(x - 0.75, 0, z - 0.75, x + 0.75, y + 3.2, z + 0.75, ...(H.accent ? skinOf(H.accent) : [C('#8f8a82'), SKIN.stone]), {}); b.cyl(x, y + 3.2, z, 0.62, 0.42, P.roofH - 4.1, 4, trim); } else b.box(x - pr, y, z - pr, x + pr, top - 0.9, z + pr, trim, 0, { skip: 'td' }); }
    if (P.rail) for (let i = 0; i < xs.length - 1; i++) { const a = xs[i], c = xs[i + 1]; if (P.stair > a && P.stair < c) continue; rail(b, a, c, P.z1 - 0.5, y, trim, lod); }
  }
  const d = P.kind === 'hood' ? 3.4 : P.z1 - P.z0, z1 = P.z0 + d;
  b.box(P.x0, top - 0.9, P.z0, P.x1, top, z1, trim, 0, { ao: 1, skip: '' });
  if (P.gable) { b.push((P.x0 + P.x1) / 2, top, (P.z0 + z1) / 2 - 1.5, -Math.PI / 2); gable(b, d + 3, P.x1 - P.x0, 0.5, roof, trim, null, H.gableSkin ? skinOf(H.gableSkin) : skinOf(H.sid), lod, -1); b.pop(); } else {
    const e = 0.7, R = Math.min(2.2, d * 0.36);
    b.out([[P.x0 - e, top - 0.1, z1 + e], [P.x1 + e, top - 0.1, z1 + e], [P.x1 + e - 0.6, top + R, P.z0 - 0.02], [P.x0 - e + 0.6, top + R, P.z0 - 0.02]], [0, 1, 1], roof, SKIN.shingle);
    for (const s of [-1, 1]) { const x = s < 0 ? P.x0 - e : P.x1 + e; b.out([[x, top - 0.1, z1 + e], [x, top - 0.1, P.z0], [x - s * 0.6, top + R, P.z0]], [s, 0.4, 0], roof, SKIN.shingle); }
    b.box(P.x0 - e, top - 0.45, P.z0, P.x1 + e, top - 0.1, z1 + e, trim, 0, { skip: 't', ao: 1 });
  }
}
export function rail(b, a, c, z, y, col, lod) {
  b.box(a, y + 2.9, z - 0.14, c, y + 3.12, z + 0.14, col, 0, { ao: 1, skip: '' }); b.box(a, y + 0.3, z - 0.08, c, y + 0.48, z + 0.08, col, 0, { ao: 1 });
  const n = Math.round((c - a) / (lod > 1 ? 0.62 : 1.4)); for (let i = 1; i < n; i++) { const x = a + (c - a) * i / n; b.box(x - 0.07, y + 0.4, z - 0.07, x + 0.07, y + 2.95, z + 0.07, col, 0, { skip: 'td', ao: 0.95 }); }
}

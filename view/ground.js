// view/ground.js — roads, curbs, sidewalks, driveways, lawns, and the soft dark edge
// where things meet the ground. All drawn on straight paper; the builder's warp lays it
// over the land.
import * as THREE from 'three';
import { C, SKIN } from './builder.js';
import { DIM } from '../gen/street.js';
import { lotToWorld } from '../gen/lot.js';
import { stream } from '../gen/rand.js';
import { pathRect } from '../gen/paved.js';
import { FIELD_WORK, FIELD_PEN } from './field.js';
import { drawCountry, drawLines, cropOf } from './country.js';

const CONC = '#b9b4aa', ROADC = '#706f70', DRIVE = { gravel: ['#a09a8e', SKIN.dirt], asphalt: ['#5f5e61', SKIN.asphalt], concrete: ['#b3ada2', SKIN.concrete], paver: ['#a28c78', SKIN.paver], sand: ['#d8c596', SKIN.dirt], clay: ['#b0714a', SKIN.dirt] };
const RD = -0.45;

export function lawnTint(S, lot) {
  const c = new THREE.Color(S.season.grass), h = {}; c.getHSL(h); const d = lot ? lot.lawn : { tint: 0, dry: 0.4 };
  c.setHSL(h.h + d.tint * 0.22 - d.dry * 0.012, Math.min(1, h.s * (1.16 - d.dry * 0.25)), h.l * (0.86 + d.tint * 1.5 + d.dry * 0.08)); return c;
}
/** Pasture: longer and yellower than a lawn. K: FIELD_WORK or FIELD_PEN (view/field.js). */
export function pasture(S, lot, K) { const c = lawnTint(S, lot), h = {}; c.getHSL(h); return c.setHSL(h.h + (K.to - h.h) * K.hue, h.s * K.sat, h.l * K.light); }
/** The two ends of the field as rectangles on the ground, [x0, z0, x1, z1, which grass]. */
function fieldRects(l) { const P = l.plan, m = lotToWorld(l, P.X(P.wide), 0)[0], a = l.u - l.w / 2, c = l.u + l.w / 2, z0 = Math.min(l.v, l.v + l.side * l.depth), z1 = Math.max(l.v, l.v + l.side * l.depth), work = lotToWorld(l, P.X(0), 0)[0] < m; return [[a, z0, m, z1, work ? FIELD_WORK : FIELD_PEN], [m, z0, c, z1, work ? FIELD_PEN : FIELD_WORK]]; }
/** Rectangle in (u, v), cut up where the land bends or climbs. */
function strip(b, u0, u1, v0, v1, y, col, skin, uv, lift = 0.0) {
  const F = b.lie, flat = u0 >= F.x0 && u1 <= F.x1 && v0 >= F.z0 && v1 <= F.z1;
  const nu = flat ? 1 : Math.max(1, Math.ceil((u1 - u0) / 45)), nv = flat ? 1 : Math.max(1, Math.ceil((v1 - v0) / 60)); y += flat ? 0 : lift;
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const a = u0 + (u1 - u0) * i / nu, c = u0 + (u1 - u0) * (i + 1) / nu, d = v0 + (v1 - v0) * j / nv, e = v0 + (v1 - v0) * (j + 1) / nv;
    b.poly([[a, y, e], [c, y, e], [c, y, d], [a, y, d]], col, skin, uv ? { uv: [uv(a, e), uv(c, e), uv(c, d), uv(a, d)] } : undefined);
  }
}
const flatUV = () => [-100, 0];

/** town = the streets the player can drive; otherwise the far ones past the closed sides. */
export function drawRoads(b, S, town) {
  const { xs, zs, u0, u1, v0, v1 } = S.town, A = S.areas, us = S.crosses, vs = S.streets, col = C(ROADC), K = SKIN.asphalt, w = 15.2;
  const along = (v, a, c) => strip(b, a, c, v - w, v + w, RD, col, K), over = (u, a, c) => strip(b, u - w, u + w, a, c, RD, col, K);
  if (!town) {
    for (const [near, far, sg] of [[us[8], us[9], 1]]) { over(near, v0 - w, v1 + w); over(far, v0 - w, v1 + w); for (const v of zs) along(v, Math.min(near + sg * w, far - sg * w), Math.max(near + sg * w, far - sg * w)); }
    for (const [near, far, sg] of [[vs[1], vs[0], -1], [vs[7], vs[8], 1]]) { along(near, u0 - w, u1 + w); along(far, u0 - w, u1 + w); for (const u of xs) over(u, Math.min(near + sg * w, far - sg * w), Math.max(near + sg * w, far - sg * w)); }
    return;
  }
  for (const v of zs) along(v, (v === 0 || v === v0 || v === v1 ? A.u0 : u0) - w, u1 + w);
  for (const u of [A.u0, A.mid]) { over(u, v0 + w, -w); over(u, w, v1 - w); } drawLines(b, S);
  for (const u of xs) for (let i = 0; i < zs.length - 1; i++) over(u, zs[i] + w, zs[i + 1] - w);
  // Stop bars, manholes, a patch or two where the road has been opened before.
  const wh = C('#d9d6cc');
  for (const l of S.roads.lanes) if (l.stop) { const n = S.roads.nodes[l.to], fx = -Math.sin(l.heading), fz = -Math.cos(l.heading), at = (f, r) => [n.x - fx * f - fz * r, n.z - fz * f + fx * r], [a, c] = [at(18.4, 1), at(19.8, 14)]; b.flat(Math.min(a[0], c[0]), Math.min(a[1], c[1]), Math.max(a[0], c[0]), Math.max(a[1], c[1]), RD + 0.03, wh, 0); }
  const R = stream(S.seed, 'road'), lid = C('#3d3b3a');
  for (const v of zs) for (let u = u0 + R.range(20, 90); u < u1 - 20; u += R.range(90, 260)) { if (R.chance(0.6)) b.cyl(u, RD - 0.05, v + R.range(-6, 6), 1.15, 1.15, 0.08, 12, lid, SKIN.concrete); else { const a = R.range(4, 14), d = R.range(2.5, 5), z = v + R.range(-7, 7); b.flat(u - a, z - d, u + a, z + d, RD + 0.02, C('#5e5d60'), K); } }
  for (const u of xs) for (let v = v0 + R.range(30, 120); v < v1 - 20; v += R.range(110, 300)) if (zs.every((z) => Math.abs(z - v) > 24)) b.cyl(u + R.range(-6, 6), RD - 0.05, v, 1.15, 1.15, 0.08, 12, lid, SKIN.concrete);
}

export function drawBlock(b, S, B, inCell) {
  if (B.country) { const c = lawnTint(S, null), v = [c.r, c.g, c.b], rects = [], cc = C(CONC), K = SKIN.concrete, u = B.u1, past = (l) => { const q = pasture(S, l || { lawn: { tint: 0, dry: 0.6 } }, FIELD_WORK); return [q.r, q.g, q.b]; };
    for (const l of B.lots) { if (l.field) for (const [x0, z0, x1, z1, F] of fieldRects(l)) { const q = pasture(S, l, F); rects.push({ x0, z0, x1, z1, col: [q.r, q.g, q.b], skin: SKIN.lawn }); } else { const q = lawnTint(S, l); rects.push({ x0: l.u - l.w / 2, x1: l.u + l.w / 2, z0: Math.min(l.v, l.v + l.side * l.depth), z1: Math.max(l.v, l.v + l.side * l.depth), col: [q.r, q.g, q.b], skin: SKIN.lawn }); } }
    const here = (q) => q.x0 >= B.u0 && q.x1 <= B.u1 && q.z0 >= B.v0 && q.z1 <= B.v1; for (const q of S.crops) if (here(q)) rects.push({ ...q, col: C(cropOf(S, q.kind).ground), skin: SKIN.field }); for (const q of S.pastures) if (here(q)) rects.push({ ...q, col: past(), skin: SKIN.lawn });
    drawCountry(b, S, B, v, rects, () => {                    // the far side of the town's last street still has its curb and its walk
      const R = (d0, d1, y, col, skin, uv) => strip(b, u - d1, u - d0, B.v0 + 6, B.v1 - 6, y, col, skin, uv); R(0.6, 6, 0, v, SKIN.lawn, flatUV); R(0, 0.6, 0.02, cc, K); R(-1.3, 0, RD + 0.03, cc, K); R(6, 11, 0.05, cc, K); b.out([[u, RD, B.v0 + 6], [u, RD, B.v1 - 6], [u, 0.02, B.v1 - 6], [u, 0.02, B.v0 + 6]], [1, 0, 0], cc, K); for (const [e, dir] of [[B.v0, 1], [B.v1, -1]]) corner(b, u, -1, e, dir, cc, K); });
    for (const l of B.lots) lotGround(b, S, l); return; }
  const conc = C(CONC), K = SKIN.concrete, G = SKIN.lawn;
  const blvd = (() => { const c = lawnTint(S, null); return [c.r, c.g, c.b]; })();
  const { u0, u1, v0, v1 } = B, bays = B.wide || {}, cutU = (a, c, fn) => { for (let x = a; x < c; x += 150) { const e = Math.min(c, x + 150); if (inCell((x + e) / 2)) fn(x, e); } };
  for (const [vEdge, dir, spans, bay] of [[v0, 1, B.spans.a, bays.a], [v1, -1, B.spans.b, bays.b]]) {   // along the two streets
    const at = (d) => vEdge + dir * d, R = (a, c, d0, d1, y, col, skin, uv, lift) => strip(b, a, c, Math.min(at(d0), at(d1)), Math.max(at(d0), at(d1)), y, col, skin, uv, lift);
    const s = [...spans].sort((p, q) => p[0] - q[0]); let x = u0 + 6;
    const run = (a, c) => { if (c - a < 0.2) return; if (bay && c > bay.x0 && a < bay.x1) {      // a wider road: asphalt where the grass would be
      const p = Math.max(a, bay.x0), q = Math.min(c, bay.x1), k = Math.abs(bay.z1 - bay.z0); if (p - a > 0.2) kerb(a, p); if (c - q > 0.2) kerb(q, c);
      R(p, q, -0.3, k, RD, C(ROADC), SKIN.asphalt); R(p, q, k - 1.3, k, RD + 0.03, conc, K); R(p, q, k, 6.2, 0.02, conc, K); b.out([[p, RD, at(k)], [q, RD, at(k)], [q, 0.02, at(k)], [p, 0.02, at(k)]], [0, 0, -dir], conc, K); for (const [e, on, s] of [[bay.x0, p === bay.x0, 1], [bay.x1, q === bay.x1, -1]]) if (on) b.out([[e, RD, at(0)], [e, RD, at(k)], [e, 0.02, at(k)], [e, 0.02, at(0)]], [s, 0, 0], conc, K); return; } kerb(a, c); };
    const kerb = (a, c) => { cutU(a, c, (p, q) => {
      R(p, q, 0.6, 6.4, 0, blvd, G, flatUV); R(p, q, 0, 0.6, 0.02, conc, K); R(p, q, -1.3, 0, RD + 0.03, conc, K, undefined, 0.05);
      const n = Math.max(1, Math.ceil((q - p) / 45)); for (let i = 0; i < n; i++) { const l = p + (q - p) * i / n, r = p + (q - p) * (i + 1) / n, z = at(0); b.out([[l, RD, z], [r, RD, z], [r, 0.02, z], [l, 0.02, z]], [0, 0, -dir], conc, K); } }); };
    for (const [a, c, mat] of s) { const p = a - 0.5, q = c + 0.5; run(x, p); x = q; if (!inCell((a + c) / 2)) continue; void mat;
      if (bay && a > bay.x0 && c < bay.x1) { const k = Math.abs(bay.z1 - bay.z0), g = C('#8f8c88'); R(p, q, -0.3, k, RD, C(ROADC), SKIN.asphalt); b.out([[p, RD + 0.04, at(k - 0.4)], [q, RD + 0.04, at(k - 0.4)], [q, 0.07, at(8)], [p, 0.07, at(8)]], [0, 1, 0], g, SKIN.asphalt); R(p, q, 8, 11, 0.07, g, SKIN.asphalt); for (const e of [p, q]) b.out([[e, RD, at(k)], [e, 0.01, at(k)], [e, 0.01, at(8)]], [e === p ? 1 : -1, 0, 0], C(CONC, 0.6), K); continue; }
      b.out([[p, RD + 0.04, at(-0.4)], [q, RD + 0.04, at(-0.4)], [q, 0.05, at(6.05)], [p, 0.05, at(6.05)]], [0, 1, 0], C('#b0aa9f'), K);
      for (const e of [p, q]) b.out([[e, RD, at(0)], [e, 0.01, at(0)], [e, 0.01, at(6)]], [e === p ? 1 : -1, 0, 0], C(CONC, 0.6), K); }
    run(x, u1 - 6);
    if (bay) { let w = u0 + 6; for (const [a, c] of [...s.filter(([a, c]) => a > bay.x0 && c < bay.x1), [u1 - 5.5, 0]]) { R(w, a - 0.5, 6, 11, 0.05, conc, K); w = c + 0.5; } } else cutU(u0 + 6, u1 - 6, (p, q) => R(p, q, 6, 11, 0.05, conc, K, undefined, 0.06));
    for (const [ue, du] of [[u0, 1], [u1, -1]]) { if (!inCell(ue + du * 3)) continue;   // rounded corners
      corner(b, ue, du, vEdge, dir, conc, K); }
  }
  for (const [ue, du] of [[u0, 1], [u1, -1]]) {        // along the cross streets
    if (!inCell(ue + du * 3)) continue; const R = (d0, d1, y, col, skin, uv, lift) => strip(b, Math.min(ue + du * d0, ue + du * d1), Math.max(ue + du * d0, ue + du * d1), v0 + 6, v1 - 6, y, col, skin, uv, lift);
    R(0.6, 6.4, 0, blvd, G, flatUV); R(0, 0.6, 0.02, conc, K); R(-1.3, 0, RD + 0.03, conc, K, undefined, 0.05); R(6, 11, 0.05, conc, K, undefined, 0.06);
    b.out([[ue, RD, v0 + 6], [ue, RD, v1 - 6], [ue, 0.02, v1 - 6], [ue, 0.02, v0 + 6]], [-du, 0, 0], conc, K);
  }
  for (const l of B.lots) {
    if (!inCell(l.u)) continue;
    const c = lawnTint(S, l), col = [c.r, c.g, c.b], a = l.lawn.stripes, uv = a >= 0 && l.detail ? (u, v) => [((u - l.u) * Math.cos(a) + (v - l.v) * Math.sin(a)) * 0.95, 0] : flatUV;
    strip(b, l.u - l.w / 2, l.u + l.w / 2, Math.min(l.v - l.side * 0.4, l.v + l.side * l.depth), Math.max(l.v - l.side * 0.4, l.v + l.side * l.depth), 0, col, G, uv);
    lotGround(b, S, l);
  }
}
/** One rounded corner of a block, at (ue, ve), the block lying towards du and dv. */
function corner(b, ue, du, ve, dir, conc, K) {
  const at = (d) => ve + dir * d; b.flat(Math.min(ue, ue + du * 7), Math.min(at(0), at(7)), Math.max(ue, ue + du * 7), Math.max(at(0), at(7)), RD - 0.01, C(ROADC), SKIN.asphalt);
  const cu = ue + du * 6, cv = at(6); for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI / 2, c = (i + 1) / 6 * Math.PI / 2, P = (t, r, y) => [cu - du * Math.cos(t) * r, y, cv - dir * Math.sin(t) * r];
    b.out([[cu, 0, cv], P(a, 5.4, 0), P(c, 5.4, 0)], [0, 1, 0], conc, K); b.out([P(a, 5.4, 0.02), P(c, 5.4, 0.02), P(c, 6, 0.02), P(a, 6, 0.02)], [0, 1, 0], conc, K); b.out([P(a, 6, RD), P(c, 6, RD), P(c, 6, 0.02), P(a, 6, 0.02)], [-du, 0, -dir], conc, K); }
}
/** Driveway, lane and yard of one lot, and the bare spots of the farmer's field. */
function lotGround(b, S, l) {
    if (l.field) { const g = S.field.gap, dirt = C('#8a7452'); for (const [x, z, rx, rz, t] of [[g.x, g.z, 9, 4.4, 0], [g.x, g.z, 5.5, 5.4, 0.006], [...S.field.trough, 6, 4.2, 0]]) b.poly(Array.from({ length: 14 }, (_, i) => { const a = -i / 14 * 6.2832, k = 0.86 + 0.14 * Math.sin(i * 2.4 + x); return [x + Math.cos(a) * rx * k, 0.022 + t, z + Math.sin(a) * rz * k]; }), dirt, SKIN.dirt); }
    const s = l.side > 0 ? -1 : 1, d = l.house.drive, [dc, dk] = DRIVE[d.mat], ua = l.u + s * d.x0, ub = l.u + s * d.x1, vz = (z) => l.v - l.side * z;
    strip(b, Math.min(ua, ub), Math.max(ua, ub), Math.min(vz(0), vz(d.z0)), Math.max(vz(0), vz(d.z0)), 0.06, C(dc), dk, undefined, 0.08);
    const piece = (p, y, col, skin, o) => b.out(p.pts.map(([x, z]) => [l.u + s * x, y, vz(z)]), [0, 1, 0], col, skin, o); if (l.mow) { const c = lawnTint(S, l); for (const p of l.mow) piece(p, 0.02, [c.r * p.k, c.g * p.k, c.b * p.k], SKIN.lawn, { uv: p.pts.map(() => [0, 0]) }); }
    for (const p of l.house.pads || []) { const [pc, pk] = DRIVE[p.mat]; if (p.pts) { piece(p, 0.035, C(pc), pk); continue; } const a = l.u + s * p.x0, e = l.u + s * p.x1; strip(b, Math.min(a, e), Math.max(a, e), Math.min(vz(p.z0), vz(p.z1)), Math.max(vz(p.z0), vz(p.z1)), /gravel|sand|clay/.test(p.mat) ? 0.035 : 0.055, C(pc), pk, undefined, 0.08); }
}

/** Front path from the porch steps to the sidewalk or the driveway. In lot feet. */
export function drawPath(b, p) {
  const [c, k] = p.mat === 'flag' ? [C('#a39a8b'), SKIN.flag] : p.mat === 'paver' ? [C('#a28c78'), SKIN.paver] : [C('#b3ada2'), SKIN.concrete];
  const r = pathRect(p); if (r) b.flat(r.x0, r.z0, r.x1, r.z1, 0.07, c, k);
}

/** Top-down picture of where grass grows round the player, so tufts stay off the concrete. Redrawn as he moves. */
const SPAN = 256, PX = 2;
export class GrassMap {
  constructor(S) {
    this.S = S; const cv = this.cv = document.createElement('canvas'); cv.width = cv.height = SPAN * PX; this.g = cv.getContext('2d'); this.at = { value: new THREE.Vector3(1e6, 1e6, SPAN) };
    const t = new THREE.CanvasTexture(cv); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.NearestFilter; this.tex = { value: t };
  }
  follow(x, z) {
    const A = this.at.value; if (Math.abs(x - A.x - SPAN / 2) < 70 && Math.abs(z - A.y - SPAN / 2) < 70) return;
    A.set(Math.round(x - SPAN / 2), Math.round(z - SPAN / 2), SPAN); const { g, S, cv } = this, X = A.x, Z = A.y; g.fillStyle = '#000'; g.fillRect(0, 0, cv.width, cv.height);
    const rect = (x0, z0, x1, z1) => g.fillRect((Math.min(x0, x1) - X) * PX, (Math.min(z0, z1) - Z) * PX, Math.abs(x1 - x0) * PX, Math.abs(z1 - z0) * PX), style = (c) => `#${c.getHexString()}`, seen = (x0, z0, x1, z1) => x1 > X && x0 < X + SPAN && z1 > Z && z0 < Z + SPAN;
    const verge = style(lawnTint(S, null));
    for (const e of S.edges) { g.fillStyle = verge; const R = (a, d, z0, z1) => { const p = lotToWorld(e, a, z0), q = lotToWorld(e, d, z1); rect(p[0], p[1], q[0], q[1]); }; R(e.verge[0], -16.5, 16.5, DIM.bar - 1); R(16.5, e.verge[1], 16.5, DIM.bar - 1); g.fillStyle = '#000'; if (!e.country) R(e.curb[0] - 11, e.curb[1] + 11, DIM.walk0 - 0.6, DIM.walk1 + 0.6); }
    for (const B of S.blocks) if (B.country && seen(B.u0, B.v0, B.u1, B.v1)) { g.fillStyle = verge; rect(B.u0 + 1, B.v0 + 1, B.u1 - 1, B.v1 - 1); g.fillStyle = '#000'; if (B.last) rect(B.u1 - 11.4, B.v0, B.u1 - 5.6, B.v1); for (const [z, sp] of [[B.v0, B.spans.a], [B.v1 - 12, B.spans.b]]) for (const [a, c] of sp) rect(a - 1, z, c + 1, z + 12); for (const q of S.crops) if (seen(q.x0, q.z0, q.x1, q.z1)) rect(q.x0, q.z0, q.x1, q.z1); g.fillStyle = style(pasture(S, { lawn: { tint: 0, dry: 0.6 } }, FIELD_WORK)); for (const q of S.pastures) if (seen(q.x0, q.z0, q.x1, q.z1)) rect(q.x0, q.z0, q.x1, q.z1); }
    for (const B of S.blocks) if (B.inner && !B.country && seen(B.u0, B.v0, B.u1, B.v1)) { g.fillStyle = verge; rect(B.u0 + 1, B.v0 + 1, B.u1 - 1, B.v1 - 1); g.fillStyle = '#000'; for (const [a, c] of [[B.v0 + 5.6, B.v0 + 11.4], [B.v1 - 11.4, B.v1 - 5.6]]) rect(B.u0 + 6, a, B.u1 - 6, c); rect(B.u0 + 5.6, B.v0 + 6, B.u0 + 11.4, B.v1 - 6); rect(B.u1 - 11.4, B.v0 + 6, B.u1 - 5.6, B.v1 - 6); for (const x of [B.u0, B.u1 - 7]) for (const z of [B.v0, B.v1 - 7]) rect(x, z, x + 7, z + 7); for (const q of Object.values(B.wide || {})) rect(q.x0, q.z0 - 1, q.x1, q.z1 + 1.4); }
    if (S.lookout) { const K = S.lookout; g.fillStyle = '#000'; rect(K.x0, K.z0, K.x1, K.z1); }
    for (const l of S.lots) {
      if (!l.inner || !seen(l.u - l.w, l.v - l.depth - 20, l.u + l.w, l.v + l.depth + 20)) continue;
      g.fillStyle = style(lawnTint(S, l)); rect(l.u - l.w / 2, l.v, l.u + l.w / 2, l.v + l.side * l.depth); if (l.field) for (const [x0, z0, x1, z1, K] of fieldRects(l)) { g.fillStyle = style(pasture(S, l, K)); rect(x0, z0, x1, z1); } g.fillStyle = '#000'; if (l.field) for (const [x, z] of [[S.field.gap.x, S.field.gap.z], S.field.trough]) rect(x - 5, z - 3.6, x + 5, z + 3.6);
      const R = (x0, x1, z0, z1, m = 0.4) => { const a = lotToWorld(l, x0 - m, z0 - m), c = lotToWorld(l, x1 + m, z1 + m); rect(a[0], a[1], c[0], c[1]); };
      const H = l.house; for (const v of H.vols) R(v.x0, v.x1, v.z0, v.z1); R(H.drive.x0, H.drive.x1, H.drive.z0, 12); for (const p of H.pads || []) if (!p.pts) R(p.x0, p.x1, p.z0, p.z1); for (const p of H.aprons || []) R(p.x0, p.x1, 0, 12); R(H.porch.x0, H.porch.x1, H.porch.z0, H.porch.z1); R(H.porch.stair - 2.4, H.porch.stair + 2.4, H.porch.z1, H.porch.z1 + 2.4);
      if (H.detGarage) R(H.detGarage.x - 7, H.detGarage.x + 7, H.detGarage.z1 - H.detGarage.d, H.detGarage.z1);
      if (H.deck) R(H.deck.x0, H.deck.x1, H.deck.z0, H.deck.z1); for (const q of l.beds || []) R(q.x0, q.x1, q.z0, q.z1);
      for (const it of l.items) { const r = { apron: [it.hw, it.hd], pool: [(it.wx || 14) + 3, (it.wz || 8) + 3], roundPool: [9.5, 9.5], shed: [5, 5], workshop: [8, 7], garden: [10.5, 7.5], beds: [5, 2.4], firepit: [6.8, 6.8], gazebo: [6.8, 6.8], kidpool: [3, 3], ring: [it.r, it.r], ac: [1.5, 1.5], doghouse: [2, 2] }[it.t]; if (r) R(it.x - r[0], it.x + r[0], it.z - r[1], it.z + r[1]); if (it.t === 'path') R(it.x0, it.x1, it.z0, 0); }
    }
    // ground with an outline of its own, over every lot it reaches (gen/places.js)
    for (const l of S.lots) if ((l.mow || l.house.pads?.some((p) => p.pts)) && seen(l.u - 300, l.v - 300, l.u + 300, l.v + 300)) { const c = lawnTint(S, l), fill = (p, w) => { g.beginPath(); p.pts.forEach(([x, z], i) => { const q = lotToWorld(l, x, z); g[i ? 'lineTo' : 'moveTo']((q[0] - X) * PX, (q[1] - Z) * PX); }); g.closePath(); g.fill(); if (w) { g.lineWidth = w; g.stroke(); } }; for (const p of l.mow || []) { g.fillStyle = style(c.clone().multiplyScalar(p.k)); fill(p); } g.fillStyle = g.strokeStyle = '#000'; for (const p of l.house.pads) if (p.pts) fill(p, 0.8 * PX); }
    this.tex.value.needsUpdate = true;
  }
}

/** Soft dark skirts where walls, cars and trees meet the ground. */
export class Contact {
  constructor() { this.p = []; this.c = []; this.i = []; }
  ring(inner, outer, a) { const n = inner.length, s = this.p.length / 3; for (let k = 0; k < n; k++) { this.p.push(...inner[k], ...outer[k]); this.c.push(0.02, 0.03, 0.02, a, 0.02, 0.03, 0.02, 0); } for (let k = 0; k < n; k++) { const q = (k + 1) % n; this.i.push(s + k * 2, s + q * 2, s + k * 2 + 1, s + q * 2, s + q * 2 + 1, s + k * 2 + 1); } }
  box(to, x0, x1, z0, z1, r = 3.4, a = 0.46, y = 0.1) { const f = ([x, z]) => { const q = to(x, z); return [q[0], (q[2] || 0) + y, q[1]]; }, d = r * 0.7; this.ring([[x0, z0], [x1, z0], [x1, z0], [x1, z1], [x1, z1], [x0, z1], [x0, z1], [x0, z0]].map(f), [[x0, z0 - r], [x1, z0 - r], [x1 + r, z0], [x1 + r, z1], [x1, z1 + r], [x0, z1 + r], [x0 - r, z1], [x0 - r, z0]].map(f), a); void d; }
  /** Solid shade, for under a car. */
  fill(to, x0, x1, z0, z1, a = 0.6, y = 0.1) { const s = this.p.length / 3; for (const [x, z] of [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]) { const q = to(x, z); this.p.push(q[0], (q[2] || 0) + y, q[1]); this.c.push(0.02, 0.03, 0.02, a); } this.i.push(s, s + 2, s + 1, s, s + 3, s + 2); }
  disc(x, z, r0, r1, a, y = 0.1) { const A = [], B = []; for (let i = 0; i < 10; i++) { const t = i / 10 * 6.2832; A.push([x + Math.cos(t) * r0, y, z + Math.sin(t) * r0]); B.push([x + Math.cos(t) * r1, y, z + Math.sin(t) * r1]); } this.ring(A, B, a); }
  /** hills: the ground it lies on (gen/hills.js). */
  mesh(mat, hills = null) { if (hills) for (let i = 0; i < this.p.length; i += 3) this.p[i + 1] += hills.y(this.p[i], this.p[i + 2]); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.p), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(this.c), 4)); g.setIndex(this.i); const m = new THREE.Mesh(g, mat); m.renderOrder = 1; m.matrixAutoUpdate = false; return m; }
}

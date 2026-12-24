// view/world.js — turns one generated neighbourhood into meshes. Reads the data, never changes it.
// Ground, the closed sides of town and the far scenery are built once. Houses and yards are cut
// into cells of about four lots, each kept at one of three levels of detail by how far it is
// from the player: 2 close up, 1 down the street, 0 far off. Levels 1 and 2 are built as he nears.
import * as THREE from 'three';
import { Builder, C, SKIN } from './builder.js';
import { makePaint, makeMesh, makeNoiseTexture, dress, U, LAWN_FN } from './paint.js';
import { drawHouse } from './house.js';
import { drawField } from './field.js';
import { fieldParts } from '../gen/field.js';
import { drawItem } from './yard.js';
import { drawFence, drawDeck, drawPole, drawSign, drawLater } from './fences.js';
import { whenKit } from '../shared/kit.js';
import { drawCar } from './cars.js';
import { drawEdge } from './edges.js';
import { drawCrop } from './country.js';
import { drawMountain } from './mountain.js';
import { drawLookout, lookoutWords, underlay, HILL_FN, hillAt } from './hills.js';
import { Words } from './words.js';
import { drawRoads, drawBlock, drawPath, lawnTint, GrassMap, Contact } from './ground.js';
import { Leaves, makeLeafMats, growTree, growBush, growForestCard, growTuft } from './leaves.js';
import { stream } from '../gen/rand.js';
import { smooth } from '../gen/land.js';
import { lotToWorld } from '../gen/lot.js';

let mats = null;                                      // materials and pictures are the same for every street
function materials() {
  if (mats) return mats;
  const R = stream(7, 'pictures'); U.uNoise.value = makeNoiseTexture(R);
  mats = { paint: makePaint(), net: makeMesh(), ...makeLeafMats(R) };
  mats.contact = dress(new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  mats.wire = dress(new THREE.LineBasicMaterial({ color: '#15171a', transparent: true, opacity: 0.8 }));
  return mats;
}

const CELL = 230;                                     // feet of street per cell, about
const REACH = { high: [165, 480, 340], low: [80, 260, 190] };   // up close within, down the street within, shadows within
const KEEP = 34;                                      // built cells held on to after he has moved away
const PARTS = ['paint', 'leaves', 'net', 'contact'];
const FAR_ITEMS = new Set(['shed', 'workshop', 'pool', 'car', 'boat', 'gazebo', 'container', 'trailer', 'rig', 'boxtruck', 'tanker', 'tank', 'silo', 'driveshed', 'heap', 'playset', 'schoolbus', 'scaffold', 'bleachers', 'scoreboard']), MID_SKIP = new Set(['table', 'ball', 'planter', 'birdbath', 'wheelbarrow', 'bike', 'lounger', 'bbq', 'chairs', 'ring', 'path', 'rainbarrel', 'woodpile', 'trashcan', 'bouncer', 'bikerack', 'batter', 'batrack']);
const DARK = { trailer: [4.2, 24], rig: [4.2, 33.5], boxtruck: [4.2, 13], tanker: [4.2, 22], flat: [4.2, 22], driveshed: [19, 27], tractor: [3.6, 7.4], loaderbig: [4.6, 10], bale: [2.2, 2.2], trough: [3.4, 1.2], container: [10, 4], dumpster: [2.2, 3.9], pallets: [2.1, 2.1], piperack: [1.9, 5.2], drums: [2, 2], shed: [5, 4], workshop: [8, 6], car: [3, 7.6], bins: [2, 1.2], boat: [2.5, 8], roundPool: [8, 8], doghouse: [1.5, 2], powerbox: [2.3, 2], bench: [2.7, 0.9], picnic: [3, 2.6], trashcan: [0.8, 0.8], playset: [4.8, 1.8], schoolbus: [4, 17.2], scaffold: [9.8, 2.2], bricks: [1.9, 1.9], bleachers: [8.8, 3.6], scoreboard: [8.5, 0.5] };

/** Many copies of one plant in one draw. Refilled when the cells up close change. */
class Plants {
  constructor(geo, M, root) { this.geo = geo; this.M = M; this.root = root; this.mesh = null; }
  fill(list) {
    const n = list.length;
    if (!this.mesh || n > this.size) {
      this.drop(); this.size = Math.max(40, Math.ceil(n * 1.4)); const m = this.mesh = new THREE.InstancedMesh(this.geo, this.M.leaf, this.size); m.customDepthMaterial = this.M.leafDepth; m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.tint = new THREE.InstancedBufferAttribute(new Float32Array(this.size * 3), 3); this.geo.setAttribute('iTint', this.tint); this.root.add(m);
    }
    const a = this.mesh.instanceMatrix.array, t = this.tint.array; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    list.forEach((o, i) => { const c = Math.cos(o.rot) * o.s, s = Math.sin(o.rot) * o.s; a.set([c, 0, -s, 0, 0, o.s * (o.sy || 1), 0, 0, s, 0, c, 0, o.x, o.y || 0, o.z, 1], i * 16); t.set(C(o.tint), i * 3); x0 = Math.min(x0, o.x); x1 = Math.max(x1, o.x); z0 = Math.min(z0, o.z); z1 = Math.max(z1, o.z); });
    this.mesh.count = n; this.mesh.visible = n > 0; this.mesh.instanceMatrix.needsUpdate = this.tint.needsUpdate = true;
    if (n) this.mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3((x0 + x1) / 2, 15, (z0 + z1) / 2), Math.hypot(x1 - x0, z1 - z0) / 2 + 100);
  }
  drop() { if (this.mesh) { this.mesh.removeFromParent(); this.mesh.dispose(); this.mesh = null; } }
}

/** The far look of one column of blocks in two draws. Cells that are shown closer up are left out of the index. */
class FarColumn {
  constructor(world, cells, add) {
    this.cells = cells; const b = new Builder(), L = new Leaves();
    for (const c of cells) { const p = b.i.length, l = L.i.length; for (const _ of world.steps(c, 0, b, L)); c.cut = [[p, b.i.length], [l, L.i.length]]; c.column = this; }
    const leaves = new THREE.Mesh(L.geometry(true), world.M.leaf); leaves.matrixAutoUpdate = false;
    this.meshes = [add(b.mesh(world.M.paint), false), add(leaves, false)]; this.all = this.meshes.map((m) => { m.geometry.index.setUsage(THREE.DynamicDrawUsage); return m.geometry.index.array.slice(); });
  }
  refill() {
    this.meshes.forEach((m, k) => { const ix = m.geometry.index; let n = 0; for (const c of this.cells) if (c.shown === 0) { const [a, e] = c.cut[k]; ix.array.set(this.all[k].subarray(a, e), n); n += e - a; } m.geometry.setDrawRange(0, n); m.visible = n > 0; ix.clearUpdateRanges(); if (n) { ix.addUpdateRange(0, n); ix.needsUpdate = true; } });
  }
}

export class World {
  constructor(scene, S, { birds = true } = {}) {
    this.S = S; this.root = new THREE.Group(); this.root.matrixAutoUpdate = false; scene.add(this.root); this.disposables = []; this.own = [];
    const M = this.M = materials(), { land } = S, I = S.inner;
    const add = (m, cast, recv = true) => { m.castShadow = !!cast; m.receiveShadow = recv; this.root.add(m); this.disposables.push(m.geometry); return m; };
    const drape = (x, y, z) => [x, y + land.height(x, z), z];
    const paper = (u, y, v) => { const z = v + land.bend(u); return [u, y + land.height(u, z), z]; };
    const onto = (b, lot) => b.push(lot.x, 0, lot.z, lot.rot), words = new Words(), high = land.hills?.y || (() => 0);

    // ── Ground: all of town the player can reach in one piece, the far blocks in another ──
    { const b = new Builder(); b.lie = land.flat; drawRoads(b, S, true); for (const B of S.blocks) if (B.inner) drawBlock(b, S, B, () => true);
      for (const l of S.lots) if (l.inner) for (const it of l.items) if (it.t === 'path') { drawPath(onto(b, l), it); b.pop(); }
      if (land.hills) { drawLookout(b, S); b.settle(land.hills); underlay(b, S, lawnTint(S, null)); }
      add(b.mesh(M.paint)); }
    { const b = new Builder(); b.lie = land.flat; b.warp = paper; drawRoads(b, S, false); for (const B of S.blocks) if (!B.inner) drawBlock(b, S, B, () => true); add(b.mesh(M.paint), false, false); }

    // ── Cells ──
    this.cells = []; const grid = [];
    I.zs.slice(0, -1).forEach((z0, r) => I.xs.slice(0, -1).forEach((x0, c) => {
      const x1 = I.xs[c + 1], z1 = I.zs[r + 1], n = Math.max(2, Math.round((x1 - x0) / CELL)), g = (grid[r] ||= [])[c] = { n, at: [] };
      for (let k = 0; k < n; k++) for (const h of [0, 1]) { const q = { x0: x0 + (x1 - x0) * k / n, x1: x0 + (x1 - x0) * (k + 1) / n, z0: h ? (z0 + z1) / 2 : z0, z1: h ? z1 : (z0 + z1) / 2, lots: [], cars: [], poles: [], trees: [], bushes: [], signs: [], plots: [], crops: [], made: [null, null, null], shown: -1 }; this.cells.push(q); g.at.push(q); }
    }));
    const find = (a, v) => { let i = 0; while (i < a.length - 2 && v >= a[i + 1]) i++; return i; };
    const cellAt = (x, z) => { const r = find(I.zs, z), c = find(I.xs, x), g = grid[r][c], k = Math.max(0, Math.min(g.n - 1, Math.floor((x - I.xs[c]) / (I.xs[c + 1] - I.xs[c]) * g.n))); return g.at[k * 2 + (z > (I.zs[r] + I.zs[r + 1]) / 2 ? 1 : 0)]; };
    const reach = (x, z) => x > I.u0 - 30 && x < I.u1 + 30 && z > I.v0 - 30 && z < I.v1 + 30;
    for (const l of S.lots) if (l.field) for (const q of fieldParts(l)) cellAt(q.x, q.z).lots.push(q.part); else if (l.inner) cellAt(l.x, l.v + l.side * 40).lots.push(l);      // the field is as long as the block: each piece of it goes with the part of the street it is in
    for (const c of S.cars) cellAt(c.u, c.v).cars.push(c);
    for (const p of S.poles) { p.x = p.u; p.z = p.v; p.y = high(p.u, p.v); cellAt(p.u, p.v).poles.push(p); }
    for (const s of S.signs) cellAt(s.u, s.v).signs.push(s);
    for (const q of S.plots) cellAt(q.x, q.z).plots.push(q);
    for (const q of S.crops) { const nx = Math.max(1, Math.round((q.x1 - q.x0) / 110)), nz = Math.max(1, Math.round((q.z1 - q.z0) / 110)); for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const p = { kind: q.kind, x0: q.x0 + (q.x1 - q.x0) * i / nx, x1: q.x0 + (q.x1 - q.x0) * (i + 1) / nx, z0: q.z0 + (q.z1 - q.z0) * j / nz, z1: q.z0 + (q.z1 - q.z0) * (j + 1) / nz, edge: [!i, !j, i === nx - 1, j === nz - 1] }; cellAt((p.x0 + p.x1) / 2, (p.z0 + p.z1) / 2).crops.push(p); } }      // a field in pieces, each with the cell it stands in
    for (const t of S.bushes) if (S.seasonName === 'winter' && t.kind === 'flower') continue; else if (reach(t.x, t.z)) cellAt(t.x, t.z).bushes.push(t);
    const out = [0, 1, 2, 3].map(() => ({ b: new Builder(), L: new Leaves() })); for (const o of out) o.b.warp = drape;
    const side = (x, z) => out[x < I.u0 - 30 ? 0 : x > I.u1 + 30 ? 1 : z < 0 ? 2 : 3], FR = stream(S.seed, 'far trees'), bare = S.seasonName === 'winter';
    for (const t of S.trees) { t.sy = 0.92 + ((t.rot * 10) % 1) * 0.16; if (reach(t.x, t.z)) { t.y = high(t.x, t.z); cellAt(t.x, t.z).trees.push(t); } else { const { L } = side(t.x, t.z); L.at(t.x, land.height(t.x, t.z), t.z, t.s, t.rot, C(t.tint), t.sy); growTree(L, t.kind, FR, 0, bare); } }

    // ── Far blocks, and what closes each side of town ──
    for (const l of S.lots) if (!l.inner) { const o = side(l.x, l.z), ctx = { b: o.b, net: null, L: o.L, lod: 0, bush() {} }; onto(o.b, l); drawHouse(o.b, l.house, 0); for (const it of l.items) if (FAR_ITEMS.has(it.t)) drawItem(ctx, { ...it, lite: true }); if (l.side > 0) for (const f of l.fences || []) drawFence(ctx, f, 0, FR); o.b.pop(); }
    const grass = lawnTint(S, null), lawn = [grass.r, grass.g, grass.b], later = []; this.sides = [];
    for (const e of S.edges) {
      const b = new Builder(), net = new Builder(); b.later = later;
      drawEdge({ b, net, words: (x, y, z, w, h, text, style) => { const f = b.f; words.plate(f.x + x * f.c + z * f.s, f.y + y, f.z - x * f.s + z * f.c, w, h, e.rot + Math.PI, text, style); } }, e, lawn);
      const m = add(b.mesh(M.paint), true), o = out['WENS'.indexOf(e.side)]; m.userData.edge = e; this.sides.push(m); if (net.tris) { const q = net.mesh(M.net); q.renderOrder = 2; add(q, false); }
      for (let x = e.run[0] + 30; x < e.run[1] - 30; x += FR.range(26, 60)) { if (Math.abs(x) < 46) continue; const [tx, tz] = lotToWorld(e, x, FR.range(222, 240)), k = FR.pick(['maple', 'oak', 'birch', 'spruce', 'spruce']); o.L.at(tx, land.height(tx, tz), tz, FR.range(0.8, 1.15), FR.range(0, 6), C(FR.pick(k === 'spruce' ? S.season.conifer : S.season.leaf))); growTree(o.L, k, FR, 0, bare); }
    }
    if (later.length) { const shut = () => { const b = new Builder(); drawLater(b, later); return add(b.mesh(M.paint), true); }; let m = shut(); whenKit(() => { if (this.over) return; const n = shut(); m.removeFromParent(); m.geometry.dispose(); m = n; }); }      // the barricades and cones, by themselves
    whenKit(() => { if (this.over) return; if (this.work) { while (!this.work.next().done); this.work = null; } for (const c of this.cells) if (c.made[2]) { if (c.shown === 2) c.stale = true; else this.unmake(c, 2); } });      // the kit is in: what stands in the yards is drawn again, a bit a frame, the old one staying up until then
    landmarks(S, out);
    for (const o of out) { if (o.b.tris) add(o.b.mesh(M.paint), false, false); if (o.L.tris) { const m = new THREE.Mesh(o.L.geometry(true), M.leaf); m.matrixAutoUpdate = false; add(m, false, false); } }

    // ── Signs with writing, wires between the poles and down to each house ──
    for (const l of S.lots) if (l.inner && l.house.sign) { const g = l.house.sign, [wx, wz] = lotToWorld(l, g.x, g.z); words.plate(wx, g.y, wz, g.w, g.h, l.rot, g.text, 'shop', false); }      // the name over the shop's doors, and over everybody else's in the industrial area
    for (const s of S.signs) { s.words = words.q.length; if (s.kind === 'name') { words.plate(s.u, 9.75 + (s.y = high(s.u, s.v)), s.v, 6, 0.85, 0, s.names[0], 'green'); words.plate(s.u, 8.8 + s.y, s.v, 6, 0.85, Math.PI / 2, s.names[1], 'green'); } else if (s.kind === 'stop') words.plate(s.u + Math.sin(s.rot) * 0.11, 8 + (s.y = high(s.u, s.v)), s.v + Math.cos(s.rot) * 0.11, 2.0, 0.95, s.rot, 'STOP', 'red', false); s.words = [s.words, words.q.length]; }
    lookoutWords(words, S); this.words = add(words.mesh(), false); this.own.push(words.mat, words.tex);
    { const p = [], sag = (a, b, s) => { const n = 9; for (let i = 0; i < n; i++) for (const t of [i / n, (i + 1) / n]) p.push(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - 4 * s * t * (1 - t), a[2] + (b[2] - a[2]) * t); };
      const top = (q, off, y) => [q.x, y + q.y, q.z + off];
      for (let i = 0; i < S.poles.length - 1; i++) { const a = S.poles[i], b = S.poles[i + 1]; for (const o of [-3.8, 1.6, 3.8]) sag(top(a, o, 34.4), top(b, o, 34.4), 2.4); sag(top(a, 0, 30.2), top(b, 0, 30.2), 2.9); sag(top(a, 0.4, 24.4), top(b, 0.4, 24.4), 2.2); sag(top(a, -0.4, 22.8), top(b, -0.4, 22.8), 2.6); }
      for (const l of S.lots) if (l.onMain && l.inner && !l.field) { const q = S.poles.reduce((m, o) => (Math.abs(o.u - l.u) < Math.abs(m.u - l.u) ? o : m)), H = l.house, [x, z] = lotToWorld(l, l.side > 0 === (q.u > l.u) ? H.main.x0 + 1.5 : H.main.x1 - 1.5, H.main.z1); sag(top(q, 0, 29.8), [x, H.main.y + H.main.h - 0.4, z], 2.2); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); const m = new THREE.LineSegments(g, M.wire); m.matrixAutoUpdate = false; this.root.add(m); this.disposables.push(g); }

    // ── Plants up close, drawn many at once ──
    this.plants = {};
    for (const k of ['maple', 'oak', 'birch', 'small', 'spruce', 'cedar']) { const L = new Leaves(); growTree(L, k, stream(S.seed, `shape/${k}`), 2, bare); this.plants[k] = new Plants(L.geometry(), M, this.root); }
    for (const k of ['round', 'loose', 'flower']) { const L = new Leaves(); growBush(L, k, stream(3, `bush/${k}`)); this.plants[k] = new Plants(L.geometry(), M, this.root); }

    this.country(S, M, add); this.grass(S, M, add); if (birds) this.birds(S, M, add);
    this.reach = REACH.high; for (let i = 0; i < I.xs.length - 1; i++) new FarColumn(this, this.cells.filter((c) => c.x0 >= I.xs[i] - 1 && c.x1 <= I.xs[i + 1] + 1), add);
    this.look(S.spawn.x, S.spawn.z, Infinity);
  }

  /** Build one cell at one level of detail, all at once. */
  make(c, lod) { for (const _ of this.steps(c, lod)); }
  /** The same in small steps, so a cell can be spread over several frames while he is moving. */
  *steps(c, lod, b = new Builder(), L = new Leaves()) {
    const { S, M } = this, H0 = S.land.hills, high = H0?.y || (() => 0), net = new Builder(), contact = new Contact(), g = { bushes: [], used: 0 };
    const bush = (bb, x, y, z, s, kind, tint) => { const f = bb.f; g.bushes.push({ x: f.x + x * f.c + z * f.s, y: f.y + y, z: f.z - x * f.s + z * f.c, s, tint, kind, rot: x * 3 + z }); };
    const ctx = { b, net, L, lod, bush };
    // where each thing sits in the cell's meshes, in the order of PARTS, so pluck() can take it out without building the cell again
    const cut = new Map(), mark = () => [b.i.length, L.i.length, net.i.length, contact.i.length, g.bushes.length], part = (it, at) => { if (!lod) return; const now = mark(), q = cut.get(it) || []; cut.set(it, q); PARTS.forEach((k, i) => { if (now[i] > at[i]) q.push([k, at[i], now[i]]); }); for (let i = at[4]; i < now[4]; i++) g.bushes[i].of = it; };
    for (const lot of c.lots) {
      const R = stream(S.seed, `draw/${lot.row}/${lot.col}/${lot.side}/${lot.i}`), H = lot.house, to = (x, z) => lotToWorld(lot, x, z);
      b.push(lot.x, lot.farmed ? high(lot.x, lot.z) : 0, lot.z, lot.rot);
      if (lot.field) drawField(ctx, lot, lod, contact, to); else drawHouse(b, H, lod); if (lod) yield;
      if (H.deck) drawDeck(b, H.deck, lod);
      if (lod) for (const q of lot.beds || []) { b.box(q.x0, 0, q.z0, q.x1, 0.22, q.z1, C('#4d3626'), SKIN.dirt); if (q.edge && lod > 1) b.box(q.x0 - 0.2, 0, q.z1, q.x1 + 0.2, 0.36, q.z1 + 0.35, C('#8f8a82'), SKIN.stone); }
      for (const it of lot.items) if (lod === 2 ? it.t !== 'path' : lod ? !MID_SKIP.has(it.t) : FAR_ITEMS.has(it.t)) { const at = mark(); drawItem(ctx, lod === 2 ? it : { ...it, lite: true }); part(it, at); }
      if (lod) yield;
      for (const f of lot.fences || []) drawFence(ctx, f, lod, R);
      b.pop(); if (!lod) continue; yield;
      for (const v of H.vols) contact.box(to, v.x0, v.x1, v.z0, v.z1); if (H.detGarage) contact.box(to, H.detGarage.x - 7, H.detGarage.x + 7, H.detGarage.z1 - H.detGarage.d, H.detGarage.z1);
      for (const it of lot.items) { const r = DARK[it.t]; if (!r) continue; const was = mark(), q = it.rot && Math.abs(Math.sin(it.rot)) > 0.7, hx = r[q ? 1 : 0], hz = r[q ? 0 : 1], car = it.t === 'car'; contact.box(to, it.x - hx, it.x + hx, it.z - hz, it.z + hz, car ? 1.6 : 2.4, car ? 0.62 : 0.42); if (car) contact.fill(to, it.x - hx, it.x + hx, it.z - hz, it.z + hz, 0.62); part(it, was); }
      if (H.porch.kind === 'full' || H.porch.kind === 'half') contact.box(to, H.porch.x0, H.porch.x1, H.porch.z0, H.porch.z1, 2, 0.35);
      if (lod > 1) for (const f of lot.fences || []) if (f.kind === 'wood' || f.kind === 'hedge') { const w = f.kind === 'hedge' ? 1.3 : 0.2; contact.box(to, Math.min(f.a[0], f.b[0]) - w, Math.max(f.a[0], f.b[0]) + w, Math.min(f.a[1], f.b[1]) - w, Math.max(f.a[1], f.b[1]) + w, 1.6, 0.4); }
      if (lot === S.customer) for (const s of S.stakes) { const [x, z] = to(s.x, s.z); b.box(x - 0.09, 0, z - 0.09, x + 0.09, 2.6, z + 0.09, C('#c9a673')); for (const d of [1, -1]) b.out([[x + 0.09, 2.5, z + d * 0.01], [x + 1.1, 2.2, z + d * 0.01], [x + 0.09, 1.9, z + d * 0.01]], [0, 0, d], C('#ff5a1f')); }
    }
    const v0 = b.m.length, i0 = b.i.length;
    for (const q of c.plots) { b.push(q.x, 0, q.z, 0); if (lod) for (const it of q.items) { drawItem(ctx, it); const r = DARK[it.t]; if (r) contact.disc(q.x + it.x, q.z + it.z, 2, 4.2, 0.42); } for (const f of q.fences) drawFence(ctx, f, lod, stream(7, `plot/${q.x}`)); b.pop(); } if (lod && c.plots.length) yield;
    for (const q of c.crops) { drawCrop(ctx, S, q); if (lod) yield; } if (c.plots.length || c.crops.length) b.settle(H0, v0, i0);
    for (const k of c.cars) { const at = mark(); b.push(k.u, -0.45, k.v, k.rot); drawCar(b, k.kind, k.col, lod); b.pop(); if (lod) { yield; const to = (x, z) => [k.u + z, k.v + x]; contact.box(to, -2.9, 2.9, -7.4, 7.4, 1.6, 0.62, -0.36); contact.fill(to, -2.9, 2.9, -7.4, 7.4, 0.62, -0.36); part(k, at); } }
    for (const p of c.poles) drawPole(b, p, p.v > 0 ? Math.PI / 2 : -Math.PI / 2, lod);
    if (lod) for (const s of c.signs) { const at = mark(); drawSign(b, s, s.u, high(s.u, s.v), s.v); part(s, at); }
    for (const t of c.trees) {
      if (lod) contact.disc(t.x, t.z, 0.6, 5.5 * t.s, 0.4); if (lod === 2) continue;
      L.at(t.x, t.y || 0, t.z, t.s, t.rot, C(t.tint), t.sy); growTree(L, t.kind, stream(S.seed, `shape/${t.kind}`), lod, S.seasonName === 'winter'); if (lod) yield;
    }
    if (!lod) { c.made[0] = g; return; }
    if (lod === 1) for (const t of c.bushes) if (t.kind !== 'flower') { L.at(t.x, t.y || 0, t.z, t.s, t.rot, C(t.tint)); growBush(L, t.kind, stream(3, `bush/${t.kind}`), 1); }
    const put = (m, order = 0) => { m.matrixAutoUpdate = false; m.visible = false; m.receiveShadow = true; m.renderOrder = order; this.root.add(m); return m; };
    if (lod) yield; if (b.tris) g.paint = put(b.mesh(M.paint)); if (lod) yield;
    if (L.tris) { g.leaves = put(new THREE.Mesh(L.geometry(true), M.leaf)); g.leaves.customDepthMaterial = M.leafDepth; if (lod) yield; }
    if (net.tris) g.net = put(net.mesh(M.net), 2);
    if (contact.p.length) { g.contact = put(contact.mesh(M.contact, H0), 1); g.contact.receiveShadow = false; }
    g.cut = cut; { const here = new Set([...c.lots.flatMap((l) => l.items), ...c.cars, ...c.signs]); for (const it of [...cut.keys()]) if (!here.has(it)) this.cut(g, it); }      // knocked loose while this was still being built
    const old = c.made[lod]; if (old && c.stale) { c.stale = false; for (const k of PARTS) { if (g[k]) { g[k].visible = c.shown === lod; if (old[k]) g[k].castShadow = old[k].castShadow; } if (old[k]) { old[k].removeFromParent(); old[k].geometry.dispose(); } } g.used = old.used; this.again = true; }
    c.made[lod] = g;
  }
  /** Take one thing (a parked car, a sign, something standing in a yard) out of the street and hand it back on its own,
   *  turned as it stood, so it can be knocked about. o is its solid: { of, lot } from gen/street.js. */
  pluck(o) {
    const it = o.of, b = new Builder(), out = new THREE.Group(), c = this.cells.find((q) => (o.lot ? q.lots.includes(o.lot) : q.cars.includes(it) || q.signs.includes(it)));
    if (o.lot) { b.push(0, 0, 0, o.lot.rot); drawItem({ b, net: new Builder(), L: new Leaves(), lod: 2, bush() {} }, { ...it, x: 0, z: 0 }); b.pop(); } else if (o.tag === 'sign') drawSign(b, it, 0, 0, 0); else { b.push(0, 0, 0, it.rot); drawCar(b, it.kind, it.col, 2); b.pop(); }
    const m = b.mesh(this.M.paint); m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = true; m.frustumCulled = false; out.add(m); this.disposables.push(m.geometry);
    if (it.words && it.words[1] > it.words[0]) {                               // the writing comes along
      const [a, e] = it.words, g = this.words.geometry, n = new THREE.BufferGeometry(), ix = []; for (const k of ['position', 'normal', 'uv']) { const s = g.attributes[k], w = s.itemSize; n.setAttribute(k, new THREE.Float32BufferAttribute(s.array.slice(a * 4 * w, e * 4 * w), w)); } n.translate(-it.u, -(it.y || 0), -it.v); for (let i = 0; i < e - a; i++) ix.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3); n.setIndex(ix);
      const p = g.attributes.position; p.array.fill(0, a * 12, e * 12); p.needsUpdate = true; const t = new THREE.Mesh(n, this.words.material); t.frustumCulled = false; out.add(t); this.disposables.push(n);
    }
    if (c) {
      if (o.lot) o.lot.items = o.lot.items.filter((q) => q !== it); else { c.cars = c.cars.filter((q) => q !== it); c.signs = c.signs.filter((q) => q !== it); }
      for (const l of [1, 2]) if (c.made[l]) this.cut(c.made[l], it);
    }
    this.root.parent.add(out); return out;
  }
  /** One thing out of a built cell: its triangles shrink to a point and only those few numbers go to the graphics card. Building the cell again took 15 to 30 ms, a hitch for every mailbox. */
  cut(g, it) {
    for (const [k, from, to] of g.cut.get(it) || []) { const ix = g[k]?.geometry.index; if (!ix) continue; ix.array.fill(ix.array[from], from, to); ix.addUpdateRange(from, to - from); ix.needsUpdate = true; }
    g.cut.delete(it); g.bushes = g.bushes.filter((q) => q.of !== it);
  }
  unmake(c, lod) { const g = c.made[lod]; if (lod === 2) c.stale = false; if (!g) return; for (const k of PARTS) if (g[k]) { g[k].removeFromParent(); g[k].geometry.dispose(); } c.made[lod] = null; }

  /** Pick each cell's level for someone at (x, z). Builds what is missing, nearest first, for up to `ms`. */
  look(x, z, ms) {
    const [near, mid, shade] = this.reach, t0 = performance.now(), todo = []; let refill = false; const far = new Set(); this.tick = (this.tick || 0) + 1;
    for (const c of this.cells) {
      const d = c.d = Math.hypot(Math.max(0, c.x0 - x, x - c.x1), Math.max(0, c.z0 - z, z - c.z1)), slack = (l) => (c.shown >= l ? 35 : 0);
      c.want = d < near + slack(2) ? 2 : d < mid + slack(1) ? 1 : 0;
      if (d < near + 70 && (!c.made[2] || c.stale)) todo.push([d, c, 2]); else if (d < mid + 90 && !c.made[1]) todo.push([d + 400, c, 1]);
    }
    todo.sort((a, b) => a[0] - b[0]); 
    const late = () => performance.now() - t0 > ms;
    while (this.work || todo.length) {
      if (!this.work) { const [, c, l] = todo.shift(); if (c.made[l] && !(c.stale && l === 2)) continue; this.work = this.steps(c, l); }
      if (this.work.next().done) this.work = null;
      if (late()) break;
    }
    for (const c of this.cells) {
      let l = c.want; while (!c.made[l]) l--; const g = c.made[l]; g.used = this.tick;
      if (l !== c.shown) { if (l === 2 || c.shown === 2) refill = true; if (l === 0 || c.shown <= 0) far.add(c.column); const was = c.made[c.shown]; for (const k of PARTS) { if (was?.[k]) was[k].visible = false; if (g[k]) g[k].visible = true; } c.shown = l; }
      const cast = c.d < shade; if (g.paint) g.paint.castShadow = cast; if (g.leaves) g.leaves.castShadow = cast;
    }
    for (const m of this.sides) { const e = m.userData.edge; m.castShadow = (e.side === 'W' || e.side === 'E' ? Math.abs(x - e.x) : Math.abs(z - e.z)) < shade; }
    for (const f of far) f.refill();
    if (refill || this.again) { this.again = false;
      const lists = {}; for (const k in this.plants) lists[k] = [];
      for (const c of this.cells) if (c.shown === 2) for (const l of [c.trees, c.bushes, c.made[2].bushes]) for (const t of l) lists[t.kind].push(t);
      for (const k in lists) this.plants[k].fill(lists[k]);
    }
    if (this.tick % 120 === 0) { const old = []; for (const c of this.cells) for (const l of [1, 2]) if (c.made[l] && c.shown !== l) old.push([c.made[l].used, c, l]); old.sort((a, b) => a[0] - b[0]); for (const [, c, l] of old.slice(0, Math.max(0, old.length - KEEP))) this.unmake(c, l); }
  }

  /** Beyond the town: fields, bush lots, hills. */
  country(S, M, add) {
    const { land } = S, I = S.inner, K = S.crosses, V = S.streets, T = S.town, u0 = I.u0 - 243, u1 = K[K.length - 1] + 15.2, v0 = V[0] - 15.2, v1 = V[V.length - 1] + 15.2, cu = (u0 + u1) / 2, W = u1 - u0, H = v1 - v0;
    /** A spot t (0..1) of the way round the far blocks and d feet out from them. */
    const round = (t, d) => { let q = t * 2 * (W + H), u, v; if (q < H) { u = u1; v = v0 + q; } else if ((q -= H) < W) { u = u1 - q; v = v1; } else if ((q -= W) < H) { u = u0; v = v1 - q; } else { u = u0 + q - H; v = v0; } const l = Math.hypot((u - cu) / W, v / H) || 1, dx = (u - cu) / W / l, dz = v / H / l, z = v + land.bend(u); return [u + dx * d, z + dz * d]; };
    const b = new Builder(), N = land.noise, rings = 44, seg = 168, pts = [];
    const fields = ['#7f9a45', '#a49c4e', '#6c8f3e', '#b09a50', '#62833c'].map((c) => C(c)), wood = C('#4c6b38');
    const exact = [0, H, H + W, 2 * H + W].map((q) => q / (2 * (W + H))), marks = exact.map((t) => Math.round(t * seg));   // the four corners, dead on
    for (let i = 0; i <= rings; i++) { const d = 24 * (Math.pow(380, i / rings) - 1), row = []; for (let k = 0; k <= seg; k++) { const m = marks.indexOf(k % seg), [x, z] = round(m >= 0 ? exact[m] : k / seg, d); row.push([x, land.height(x, z) - 0.06, z]); } pts.push(row); }
    const normal = (x, z) => { const e = 30, hx = land.height(x + e, z) - land.height(x - e, z), hz = land.height(x, z + e) - land.height(x, z - e), n = new THREE.Vector3(-hx / (2 * e), 1, -hz / (2 * e)).normalize(); return [n.x, n.y, n.z]; };
    const color = (x, z) => { const q = N.n(Math.floor(x / 520) * 1.7, Math.floor(z / 430) * 1.3), f = fields[Math.floor((q * 0.5 + 0.5) * 4.99)] || fields[0], w = smooth(-0.12, 0.04, N.fbm(x / 1100 + 5, z / 1100, 3)); return f.map((c, i) => c + (wood[i] - c) * w); };
    const idx = pts.map((row) => row.map((p) => b.vert(p, normal(p[0], p[2]), color(p[0], p[2]), 0, 0, SKIN.field)));
    for (let i = 0; i < rings; i++) for (let k = 0; k < seg; k++) { const a = idx[i][k], c = idx[i + 1][k], d = idx[i + 1][k + 1], e = idx[i][k + 1]; b.i.push(a, e, d, a, d, c); }
    // The four corners between the far blocks.
    const corners = [[I.u0 - 16, T.u0 - 15, 245], [I.u1 + 389, u1, 15]].flatMap(([a, c, g]) => [[v0, I.v0 - g], [I.v1 + g, v1]].map(([d, e]) => [a, c, d, e]));      // north and south of the farms, past what closes those sides, it is all country too
    for (const [a, c, d, e] of corners) { const n = Math.max(6, Math.round((c - a) / 90)), nk = 6, g = []; for (let i = 0; i <= n; i++) { g.push([]); for (let k = 0; k <= nk; k++) { const x = a + (c - a) * i / n, z = d + (e - d) * k / nk + land.bend(x); g[i].push(b.vert([x, land.height(x, z) - 0.06, z], normal(x, z), color(x, z), 0, 0, SKIN.field)); } } for (let i = 0; i < n; i++) for (let k = 0; k < nk; k++) b.i.push(g[i][k], g[i][k + 1], g[i + 1][k + 1], g[i][k], g[i + 1][k + 1], g[i + 1][k]); }
    const gm = b.mesh(M.paint); gm.frustumCulled = false; add(gm, false, false); if (land.mountain) { const m = drawMountain(land.mountain); add(m, false, false); this.own.push(m.material, m.userData.front.material); this.peak = m; }
    // Bush lots and tree lines. Thick along the edge of town, then wherever the land is wooded.
    const R = stream(S.seed, 'forest'), fir = [], leafy = [];
    const plant = (x, z, far) => { const f = R.chance(0.28), s = R.range(0.8, 1.35) * (1 + smooth(1400, 4600, far) * 1.3); (f ? fir : leafy).push({ x, z, s, rot: R.range(0, 6.28), tint: R.pick(f ? S.season.conifer : S.season.leaf) }); };
    for (const [a, c, d, e] of corners) for (let k = 0, n = c - a > 1200 ? 330 : 110; k < n; k++) { const x = R.range(a + 24, c - 24), v = R.range(d + 24, e - 30); if (!S.marks.some((m) => Math.hypot(m.u - x, m.v - v) < 75)) plant(x, v + land.bend(x), 0); }
    for (let i = 0; i < 40000 && fir.length + leafy.length < 7000; i++) {
      const d = 14 + 5200 * Math.pow(R.next(), 1.6), [x, z] = round(R.next(), d);
      const w = N.fbm(x / 1100 + 5, z / 1100, 3), edge = d < 170 ? 0.8 : 0, row = Math.min(Math.abs(((x / 520) % 1 + 1) % 1 - 0.5), Math.abs(((z / 430) % 1 + 1) % 1 - 0.5)) > 0.47 ? 0.75 : 0;
      if (R.chance(Math.max(edge, row, smooth(-0.14, 0.02, w) * 0.95, 0.03))) plant(x, z, d);
    }
    this.forest = []; const o = new THREE.Object3D();
    const quarter = (l, q) => l.filter((t) => (t.x > 0 ? 1 : 0) + (t.z > 0 ? 2 : 0) === q);   // quarters, so what is behind you is skipped
    for (const q of [0, 1, 2, 3]) for (const [list, f] of [[quarter(leafy, q), false], [quarter(fir, q), true]]) {
      if (!list.length) continue;
      const L = new Leaves(); growForestCard(L, f, 1, R); const geo = L.geometry(), m = new THREE.InstancedMesh(geo, M.leaf, list.length), tint = new Float32Array(list.length * 3); R.shuffle(list);
      list.forEach((t, i) => { o.position.set(t.x, land.height(t.x, t.z) - 2, t.z); o.rotation.set(0, t.rot, 0); o.scale.setScalar(t.s); o.updateMatrix(); m.setMatrixAt(i, o.matrix); const c = C(t.tint); tint.set([c[0] * 0.85, c[1] * 0.85, c[2] * 0.85], i * 3); });
      geo.setAttribute('iTint', new THREE.InstancedBufferAttribute(tint, 3)); m.computeBoundingSphere(); m.userData.full = list.length; this.forest.push(add(m, false, false));
    }
  }

  /** Grass tufts that stay around the camera. The card sheet has a grass tile; the mask says where. */
  grass(S, M, add) {
    const N = 7000, R = stream(5, 'tufts'), L = new Leaves(); growTuft(L, R); const geo = new THREE.InstancedBufferGeometry(), src = L.geometry();
    for (const k in src.attributes) geo.setAttribute(k, src.attributes[k]); geo.setIndex(src.index); geo.instanceCount = N;
    const off = new Float32Array(N * 4); for (let i = 0; i < N; i++) off.set([R.next(), R.next(), R.next(), R.next()], i * 4); geo.setAttribute('aOff', new THREE.InstancedBufferAttribute(off, 4));
    this.map = new GrassMap(S); this.uCam = { value: new THREE.Vector3() }; this.hill = { a: { value: new THREE.Vector3() }, b: { value: new THREE.Vector3() } };
    const m = new THREE.MeshLambertMaterial({ map: M.map, alphaTest: 0.4, side: THREE.DoubleSide, alphaToCoverage: true }), far = 42;
    dress(m, {
      out: true, vertPars: `${HILL_FN} attribute vec4 aOff; attribute float aSway; uniform sampler2D uMask; uniform vec3 uCam, uMaskAt; uniform vec4 uField; uniform float uTime; varying vec3 vTint; varying float vH;`,
      vertNormal: 'objectNormal = vec3(0.,1.,0.);',
      vert: /* glsl */`
        { vec2 c = aOff.xy*${(far * 2).toFixed(1)}; vec2 w = uCam.xz + mod(c - uCam.xz, ${(far * 2).toFixed(1)}) - ${far.toFixed(1)};
          vec4 q = texture2D(uMask, (w - uMaskAt.xy)/uMaskAt.z); vTint = q.rgb;
          float d = length(w-uCam.xz); float s = step(.17, q.g) * (1.-smoothstep(${(far * 0.3).toFixed(1)}, ${far.toFixed(1)}, d)) * (.34+.42*aOff.z) * (w.x > uField.x && w.y > uField.y && w.x < uField.z && w.y < uField.w ? 1.75 : 1.); if (w.x > uField.x && w.y > uField.y && w.x < uField.z && w.y < uField.w) vTint *= vec3(.66, .7, .56);      // pasture stands taller than a lawn, and that much pale leaf wants toning down
          float a = aOff.w*6.283; mat2 r = mat2(cos(a),-sin(a),sin(a),cos(a)); vec3 p = transformed; p.xz = r*p.xz; vH = clamp(p.y,0.,1.);
          p.x += sin(uTime*1.7+w.x*.11+w.y*.07)*.13*vH; p *= vec3(s*1.1, s, s*1.1); transformed = p + vec3(w.x, hillAt(w - uCam.xz), w.y); }`,
      pars: `varying vec3 vTint; varying float vH; ${LAWN_FN}`,
      color: 'diffuseColor.rgb = lawnColor((vRay+cameraPosition).xz, vTint, length(vRay)) * mix(.86, 1.2, vH) * (.8+.3*diffuseColor.g);',
      normal: 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;',
    });
    const old = m.onBeforeCompile; m.onBeforeCompile = (sh) => { old(sh); sh.uniforms.uMask = this.map.tex; sh.uniforms.uMaskAt = this.map.at; sh.uniforms.uField = { value: S.field ? new THREE.Vector4(...[S.field.lot].flatMap((l) => [l.u - l.w / 2, Math.min(l.v, l.v + l.side * l.depth), l.u + l.w / 2, Math.max(l.v, l.v + l.side * l.depth)])) : new THREE.Vector4(1, 1, 0, 0) }; sh.uniforms.uCam = this.uCam; sh.uniforms.uHillA = this.hill.a; sh.uniforms.uHillB = this.hill.b; };
    const mesh = new THREE.Mesh(geo, m); mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; this.tufts = add(mesh, false); this.own.push(m, this.map.tex.value); this.tuftCount = N;
  }

  birds(S, M, add) {
    const n = 22, geo = new THREE.InstancedBufferGeometry(); geo.instanceCount = n; const R = stream(S.seed, 'birds');
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, -0.9, -0.18, 0, 0.5, 0.18, 0, 0.5, 0, 0, -0.3, -1.9, 0, 0.35, -0.1, 0, 0.4, 0, 0, -0.3, 0.1, 0, 0.4, 1.9, 0, 0.35]), 3));
    const a = new Float32Array(n * 4), c = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { const g = Math.floor(i / 6), G = stream(S.seed, `flock${g}`), cx = G.range(-260, 260), cz = G.range(-260, 260), rad = G.range(90, 240), h = G.range(60, 130), w = G.pick([-1, 1]) * G.range(0.07, 0.12); a.set([cx + R.range(-14, 14), h + R.range(-6, 6), cz + R.range(-14, 14), rad + R.range(-10, 10)], i * 4); c.set([w, G.range(0, 6.28) + R.range(-0.16, 0.16), R.range(0, 6.28), R.range(8, 12)], i * 4); }
    geo.setAttribute('aA', new THREE.InstancedBufferAttribute(a, 4)); geo.setAttribute('aB', new THREE.InstancedBufferAttribute(c, 4));
    const m = dress(new THREE.MeshBasicMaterial({ color: '#23262b', side: THREE.DoubleSide }), { vertPars: 'attribute vec4 aA, aB; uniform float uTime;', vert: /* glsl */`
      { float t = uTime*aB.x + aB.y; float gl = smoothstep(-.2,.5,sin(uTime*.7+aB.z)); float fl = sin(uTime*aB.w+aB.z)*gl; vec3 p = transformed; p.y += abs(p.x)*(.15+.65*fl);
        float dir = sign(aB.x); vec3 f = vec3(-sin(t),0.,cos(t))*dir; vec3 s = vec3(f.z,0.,-f.x); vec3 w = vec3(aA.x+cos(t)*aA.w, aA.y+sin(t*2.3)*6., aA.z+sin(t)*aA.w); transformed = w + s*p.x - f*p.z + vec3(0.,p.y,0.); }` });
    const mesh = new THREE.Mesh(geo, m); mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; add(mesh, false, false); this.own.push(m);
  }

  quality(high) { this.reach = high ? REACH.high : REACH.low; this.tufts.geometry.instanceCount = high ? this.tuftCount : 0; this.tufts.visible = high; for (const f of this.forest) f.count = Math.floor(f.userData.full * (high ? 1 : 0.5)); }
  update(cam) {
    const p = cam.position; this.uCam.value.copy(p); hillAt(this.S.land.hills, p.x, p.z, this.hill); this.look(p.x, p.z, 2); if (this.peak) this.peak.userData.front.visible = U.uGrey.value > 0.01;
    this.tufts.visible = p.y - this.hill.a.value.x < 26 && U.uSnow.value < 0.3 && this.tufts.geometry.instanceCount > 0; if (this.tufts.visible) this.map.follow(p.x, p.z);
  }
  dispose() { this.over = true; this.root.removeFromParent(); for (const c of this.cells) for (const l of [0, 1, 2]) this.unmake(c, l); for (const k in this.plants) { this.plants[k].drop(); this.plants[k].geo.dispose(); } for (const g of this.disposables) g.dispose(); for (const m of this.own) m.dispose(); this.root.traverse((o) => { if (o.isInstancedMesh) o.dispose(); }); }
}

/** A water tower and a church steeple past the corners of town, so the skyline has something to steer by. */
function landmarks(S, out) {
  for (const m of S.marks) {
    const b = out[m.u < 0 ? 0 : 1].b, z = m.v + S.land.bend(m.u); b.push(m.u, 0, z);
    if (m.kind === 'tower') { const w = C('#dfe5e6'); b.cyl(0, -6, 0, 9, 5, 96, 12, w, SKIN.stucco); b.cyl(0, 90, 0, 5, 24, 14, 18, w, 0, { cap: false }); b.cyl(0, 104, 0, 24, 24, 16, 18, w, 0, { cap: false, ao: 1 }); b.cyl(0, 109, 0, 24.2, 24.2, 5, 18, C('#2f6d8c'), 0, { cap: false, ao: 1 }); b.cyl(0, 120, 0, 24, 4, 11, 18, w, 0, { ao: 1 }); b.cyl(0, 131, 0, 0.4, 0.2, 8, 4, C('#c2442f')); } else {
      const k = C('#9a5a44'); b.box(-8, -4, -8, 8, 56, 8, k, SKIN.brick, {}); b.box(-9, 56, -9, 9, 58, 9, C('#e4dfd2')); b.cyl(0, 58, 0, 9.5, 0.1, 50, 4, C('#4d6158'), SKIN.shingle, { cap: false }); b.box(-2.2, 44, 8.05, 2.2, 52, 8.15, C('#2a2420'), 0, {}); b.box(-2.2, 44, -8.15, 2.2, 52, -8.05, C('#2a2420'), 0, {});
      b.box(8, -4, -17, 70, 22, 17, k, SKIN.brick, {}); for (const s of [-1, 1]) b.out([[7, 21, s * 19], [71, 21, s * 19], [71, 42, 0], [7, 42, 0]], [0, 1, s], C('#4b4a4d'), SKIN.shingle); b.out([[70, 22, -17], [70, 22, 17], [70, 41, 0]], [1, 0, 0], k, SKIN.brick);
    }
    b.pop();
  }
}

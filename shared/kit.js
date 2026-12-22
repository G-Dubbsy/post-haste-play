// shared/kit.js: the Blender kit (models/kit/*.glb) at work. It comes in behind the start card; until a model is here, and for good
// when one will not come, everything is drawn in code as it always was.
//
//   startKit()                      ask for them all, once, after the start card is up. Never throws
//   whenKit(fn)                     fn() once they are here (at once when they already are). Hands back a way to take it back
//   whole('garden-gnome', { … })    one geometry, everything in its rest pose, ready for one draw; null when the model is not here
//   bits('kids-bike', ['wheelF'])   the same for named parts only, about the part's own middle; `not` leaves parts out
//   whole('band-saw', { skin: 5 })  the same in the finish of a tool level (shared/skins.js)
//   pile('top-rail', LONG, places)  pieces taken out of a bundle and laid where you say, one draw for the lot; showN(mesh, n) shows the first n
//   into(builder, 'bbq', { … })     poured into the street's own big mesh (view/builder.js): costs no draw at all
//
// Only the models named in KIT below go online: dev/package.mjs looks for them here.
import * as THREE from 'three';
import { load, raw } from './models.js';
import { SKINS, PAINTED } from './skins.js';

export const KIT = [
  'kit/pipe-bundle', 'kit/top-rail', 'kit/mesh-roll-standing', 'kit/mesh-roll-lying', 'kit/tension-wire', 'kit/barbed-wire', 'kit/concrete-bag', 'kit/concrete-pallet',
  'kit/fence-boards', 'kit/posts-4x4', 'kit/stringers-2x4', 'kit/ornamental-panels', 'kit/temp-panels', 'kit/fittings-box', 'kit/gate-frame',
  'kit/garbage-bin', 'kit/recycling-box', 'kit/mailbox', 'kit/lawn-chair', 'kit/bbq', 'kit/garden-gnome', 'kit/kids-bike', 'kit/wagon', 'kit/sprinkler', 'kit/birdbath',
  'kit/traffic-cone', 'kit/barricade', 'kit/fire-hydrant', 'kit/hose-reel', 'kit/doghouse', 'kit/bucket', 'kit/shovel', 'kit/wheelbarrow',
  'kit/tie-twister', 'kit/hog-ring-pliers', 'kit/fence-pliers', 'kit/impact-driver', 'kit/framing-nailer', 'kit/circular-saw', 'kit/band-saw', 'kit/rotary-hammer', 'kit/digging-bar', 'kit/clamshell',
  'kit/paint-can', 'kit/tape-measure', 'kit/line-reel', 'kit/post-level', 'kit/level', 'kit/ratchet', 'kit/come-along', 'kit/come-along-rusty', 'kit/wheelbarrow-rusty',
  'kit/farm-wire-roll', 'kit/farm-wire-standing', 'kit/t-post', 'kit/t-post-bundle', 'kit/farm-post-big', 'kit/farm-post-brace', 'kit/farm-post-line', 'kit/farm-post-bundle', 'kit/farm-rail', 'kit/farm-gate', 'kit/farm-gate-pins',
  'kit/staple-box', 'kit/t-post-clips', 'kit/claw-hammer', 'kit/twist-stick', 'kit/stretcher-bar', 'kit/hay-bale', 'kit/water-trough', 'kit/cow', 'kit/post-pounder', 'kit/post-driver',
];
let going = null, here = false; const waiting = new Set(), { min, max, abs, round, hypot, floor } = Math;
export const kitHere = () => here;
export function startKit() { return going ||= load(KIT).then(() => { here = true; for (const fn of [...waiting]) { waiting.delete(fn); try { fn(); } catch (e) { console.warn('kit:', e); } } }); }
export function whenKit(fn) { if (here) fn(); else waiting.add(fn); return () => waiting.delete(fn); }

// ── one model, all its points in one list, in feet ──
const flats = new Map(), M4 = new THREE.Matrix4(), V = new THREE.Vector3(), W = new THREE.Vector3(), N3 = new THREE.Matrix3();
function flat(name) {
  if (flats.has(name)) return flats.get(name); const N = raw(`kit/${name}`); if (!N) return null;
  const at = N.map((n) => new THREE.Matrix4().compose(n.at, n.turn, n.size)); N.forEach((n, i) => { if (n.parent >= 0) at[i].premultiply(at[n.parent]); });
  const up = N.map((n) => { const s = new Set([n.name]); for (let p = n.parent; p >= 0; p = N[p].parent) s.add(N[p].name); return s; });
  const P = [], Q = [], C = [], I = [], node = [], mat = []; let v = 0;
  N.forEach((n, i) => { N3.getNormalMatrix(at[i]); for (const { mat: k, geo } of n.meshes) { const a = geo.attributes, q = a.position.count, ix = geo.index.array; for (let j = 0; j < q; j++) { V.fromBufferAttribute(a.position, j).applyMatrix4(at[i]); W.fromBufferAttribute(a.normal, j).applyMatrix3(N3).normalize(); P.push(V.x, V.y, V.z); Q.push(W.x, W.y, W.z); C.push(a.color.getX(j), a.color.getY(j), a.color.getZ(j)); node.push(i); mat.push(k); } for (let j = 0; j < ix.length; j++) I.push(ix[j] + v); v += q; } });
  const f = { P, Q, C, I, node, mat, up, names: N.map((n) => n.name), at }; flats.set(name, f); return f;
}
/** Where a named part sits in the rest pose: { at: [x, y, z] }, or null. */
export function spot(name, part) { const f = flat(name), i = f ? f.names.indexOf(part) : -1; if (i < 0) return null; V.setFromMatrixPosition(f.at[i]); return [V.x, V.y, V.z]; }

const lin = new Map(), linear = (hex) => { let c = lin.get(hex); if (!c) { const k = new THREE.Color(hex); lin.set(hex, c = [k.r, k.g, k.b]); } return c; };
/** Another colour on the painted parts, whatever shade each one had; grey, black and steel stay as they are. */
function tinter(f, hex) {
  if (!hex) return null; const to = linear(hex), big = max(...to, 0.02), lum = []; for (let i = 0; i < f.C.length; i += 3) { const a = max(f.C[i], f.C[i + 1], f.C[i + 2]), b = min(f.C[i], f.C[i + 1], f.C[i + 2]); if (a > 0.012 && (a - b) / a > 0.45) lum.push(a); }
  if (!lum.length) return null; lum.sort((a, b) => a - b); const top = lum[Math.floor(lum.length * 0.85)] / big;
  return (r, g, b) => { const a = max(r, g, b), c = min(r, g, b); if (a <= 0.004 || (a - c) / a <= 0.45) return null; const k = min(1.25, a / top / big); return [to[0] * k, to[1] * k, to[2] * k]; };
}
/** The finish of a tool level: paint, steel, dark metal and rubber each get that level's colour, and keep the light and dark the model has. By point. */
function skinner(f, name, lv) {
  const S = SKINS[lv]; if (!S?.paint) return null; const to = [S.paint, S.steel, S.frame, S.rubber].map(linear), more = PAINTED[name] ? under(f, PAINTED[name]) : null, n = f.node.length, kind = new Uint8Array(n), tops = [[], [], [], []];
  for (let i = 0; i < n; i++) { const r = f.C[i * 3], g = f.C[i * 3 + 1], b = f.C[i * 3 + 2], a = max(r, g, b), c = min(r, g, b); kind[i] = a > 0.012 && (a - c) / a > 0.45 ? 0 : a < 0.036 ? 3 : more?.(i) ? 0 : a < 0.11 ? 2 : 1; tops[kind[i]].push(a); }
  const top = tops.map((l) => (l.length ? l.sort((x, y) => x - y)[floor(l.length * 0.8)] : 1)); return (r, g, b, i) => { const k = kind[i], v = to[k], d = 0.35 + 0.65 * min(1.25, max(r, g, b) / top[k]); return [v[0] * d, v[1] * d, v[2] * d]; };
}
/** Every colour times this one: a galvanized pipe turned black, a cedar board stained brown. */
const washer = (hex) => { if (!hex) return null; const w = linear(hex); return (r, g, b) => [r * w[0], g * w[1], b * w[2]]; };

const made = new Map(), keyed = (key, fn) => { if (!made.has(key)) { const g = fn(); if (!g) return null; made.set(key, g); } return made.get(key); };
function geometry(P, Q, C, I) {
  const g = new THREE.BufferGeometry(), n = P.length / 3; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(Q), 3));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(C), 3));      // three numbers, like everything drawn in code: the same shaders, nothing new to compile
  g.setIndex(new THREE.BufferAttribute(n > 65535 ? new Uint32Array(I) : new Uint16Array(I), 1)); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
}
/** The points of a model that pass `keep`, moved, tinted. */
function pour(f, keep, { m = null, tint = null, wash = null, skin = null } = {}) {
  const P = [], Q = [], C = [], I = [], to = new Int32Array(f.node.length).fill(-1), col = skin || tinter(f, tint) || washer(wash); if (m) N3.getNormalMatrix(m);
  for (let i = 0; i < f.node.length; i++) { if (!keep(i)) continue; to[i] = P.length / 3; V.set(f.P[i * 3], f.P[i * 3 + 1], f.P[i * 3 + 2]); W.set(f.Q[i * 3], f.Q[i * 3 + 1], f.Q[i * 3 + 2]); if (m) { V.applyMatrix4(m); W.applyMatrix3(N3).normalize(); } P.push(V.x, V.y, V.z); Q.push(W.x, W.y, W.z); const c = f.C.slice(i * 3, i * 3 + 3); C.push(...(col?.(...c, i) || c)); }
  for (let i = 0; i < f.I.length; i += 3) if (to[f.I[i]] >= 0 && to[f.I[i + 1]] >= 0 && to[f.I[i + 2]] >= 0) I.push(to[f.I[i]], to[f.I[i + 1]], to[f.I[i + 2]]);
  return P.length ? geometry(P, Q, C, I) : null;
}
const under = (f, parts) => { const S = new Set(parts); return (i) => [...f.up[f.node[i]]].some((n) => S.has(n)); };
/** m: a Matrix4 it is moved by. not: parts left out. mats: only what is made of these. key: a name for the move, so it is made once. */
export function whole(name, { m = null, key = '', not = null, mats = null, tint = null, wash = null, skin = null } = {}) {
  return keyed(`w ${name} ${key} ${not || ''} ${mats || ''} ${tint || ''} ${wash || ''} ${skin || ''}`, () => { const f = flat(name); if (!f) return null; const no = not ? under(f, not) : null; return pour(f, (i) => !(no && no(i)) && (!mats || mats.includes(f.mat[i])), { m, tint, wash, skin: skin && skinner(f, name, skin) }); });
}
export function bits(name, parts, { tint = null, s = 1, skin = null } = {}) {
  return keyed(`b ${name} ${parts} ${tint || ''} ${s} ${skin || ''}`, () => { const f = flat(name); if (!f) return null; const a = spot(name, parts[0]); if (!a) return null; return pour(f, under(f, parts), { tint, skin: skin && skinner(f, name, skin), m: new THREE.Matrix4().makeScale(s, s, s).multiply(M4.makeTranslation(-a[0], -a[1], -a[2]).clone()) }); });
}

// ── pieces out of a bundle ──
const split = new Map();
/** A model's loose pieces: everything that hangs together by its corners. Each { v, t, lo, hi, mat }. */
function comps(name) {
  if (split.has(name)) return split.get(name); const f = flat(name); if (!f) return null; const n = f.node.length, par = new Int32Array(n).map((_, i) => i), find = (a) => { while (par[a] !== a) a = par[a] = par[par[a]]; return a; }, weld = new Map();
  for (let i = 0; i < n; i++) { const k = `${round(f.P[i * 3] * 5000)},${round(f.P[i * 3 + 1] * 5000)},${round(f.P[i * 3 + 2] * 5000)}`, w = weld.get(k); if (w === undefined) weld.set(k, i); else par[find(i)] = find(w); } for (let i = 0; i < f.I.length; i += 3) { par[find(f.I[i])] = find(f.I[i + 1]); par[find(f.I[i + 1])] = find(f.I[i + 2]); }
  const by = new Map(); for (let i = 0; i < n; i++) { const r = find(i); let c = by.get(r); if (!c) by.set(r, c = { v: [], t: [], lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9], mat: f.mat[i], part: f.names[f.node[i]] }); c.v.push(i); for (let k = 0; k < 3; k++) { c.lo[k] = min(c.lo[k], f.P[i * 3 + k]); c.hi[k] = max(c.hi[k], f.P[i * 3 + k]); } } for (let i = 0; i < f.I.length; i += 3) by.get(find(f.I[i])).t.push(f.I[i], f.I[i + 1], f.I[i + 2]);
  const out = [...by.values()]; for (const c of out) c.size = c.hi.map((h, k) => h - c.lo[k]); split.set(name, out); return out;
}
/** What to take: LONG the pipes, boards and sticks; BAG the bags; SHEET the top panel of a stack, as one piece. */
export const LONG = (cs) => cs.filter((c) => c.size[2] > 5 && c.size[0] < 0.7 && c.mat !== 'wire').map((c) => [c]);
export const BAG = (cs) => cs.filter((c) => c.v.length === 48 && c.size[1] > 0.3).map((c) => [c]);
export const SHEET = (up, mats, part = null) => (cs) => { const q = cs.filter((c) => mats.includes(c.mat) && (!part || c.part === part)), top = max(...q.map((c) => c.hi[1])); return [q.filter((c) => c.lo[1] > top - up)]; };
/** Pieces laid at places [x, y, z, turn about y, tilt about z], the first one first. len: cut (or stretched) to this long, its ends kept as they are. turn: all of it, about y. */
export function pile(name, pick, places, { len = 0, turn = 0, wash = null, key = '', base = null, per = 1 } = {}) {
  return keyed(`p ${name} ${key} ${places?.length} ${len} ${turn} ${wash || ''} ${per}`, () => {
    const cs = comps(name), f = flat(name); if (!cs) return null; const set = pick(cs); if (!set.length || !set[0].length) return null; const P = [], Q = [], C = [], I = [], ends = [], col = washer(wash), T = new THREE.Matrix4().makeRotationY(turn);
    const lay = (list, m, mid, cut) => { N3.getNormalMatrix(m); for (const c of list) { const to = new Map(); for (const i of c.v) { to.set(i, P.length / 3); let z = f.P[i * 3 + 2] - mid[2]; if (cut) z -= Math.sign(z) * cut; V.set(f.P[i * 3] - mid[0], f.P[i * 3 + 1] - mid[1], z).applyMatrix4(m); W.set(f.Q[i * 3], f.Q[i * 3 + 1], f.Q[i * 3 + 2]).applyMatrix3(N3).normalize(); P.push(V.x, V.y, V.z); Q.push(W.x, W.y, W.z); const k = f.C.slice(i * 3, i * 3 + 3); C.push(...(col?.(...k) || k)); } for (const i of c.t) I.push(to.get(i)); } };
    if (base) lay(cs.filter(base), T, [0, 0, 0], 0); const from = I.length;
    const own = !places; if (own) { set.sort((a, b) => a[0].lo[1] - b[0].lo[1]); places = set.map((q) => [0, 1, 2].map((a) => (min(...q.map((c) => c.lo[a])) + max(...q.map((c) => c.hi[a]))) / 2)); }      // no places: where the model has them, bottom layer first
    places.forEach(([x, y, z, ry = 0, rz = 0], k) => { const q = set[k % set.length], lo = [0, 1, 2].map((a) => min(...q.map((c) => c.lo[a]))), hi = [0, 1, 2].map((a) => max(...q.map((c) => c.hi[a]))), mid = lo.map((v, a) => (v + hi[a]) / 2); lay(q, new THREE.Matrix4().makeTranslation(x, y, z).multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0, turn + ry, rz, 'YXZ'))), mid, len ? (hi[2] - lo[2] - len) / 2 : 0); if ((k + 1) % per === 0 || k === places.length - 1) ends.push(I.length); });
    const g = geometry(P, Q, C, I); g.userData.ends = ends; g.userData.from = from; return g;
  });
}
/** A whole model again and again, at each Matrix4 given: one draw, showN(mesh, n) shows the first n. */
export function repeat(name, mats4, { key = '', wash = null, not = null } = {}) {
  return keyed(`r ${name} ${key} ${mats4.length} ${wash || ''}`, () => { const g = whole(name, { wash, not }); if (!g) return null; const a = g.attributes, n = a.position.count, P = [], Q = [], C = [], I = [], ends = []; mats4.forEach((m, k) => { N3.getNormalMatrix(m); for (let i = 0; i < n; i++) { V.fromBufferAttribute(a.position, i).applyMatrix4(m); W.fromBufferAttribute(a.normal, i).applyMatrix3(N3).normalize(); P.push(V.x, V.y, V.z); Q.push(W.x, W.y, W.z); C.push(a.color.getX(i), a.color.getY(i), a.color.getZ(i)); } for (const i of g.index.array) I.push(i + k * n); ends.push(I.length); }); const o = geometry(P, Q, C, I); o.userData.ends = ends; return o; });
}
/** Several of the above, each moved by its Matrix4, as one thing: [[geometry, matrix], ...]. null when one is not here. */
export function join(key, list) {
  return keyed(`j ${key}`, () => { if (list.some(([g]) => !g)) return null; const P = [], Q = [], C = [], I = []; for (const [g, m] of list) { const a = g.attributes, b = P.length / 3; N3.getNormalMatrix(m); for (let i = 0; i < a.position.count; i++) { V.fromBufferAttribute(a.position, i).applyMatrix4(m); W.fromBufferAttribute(a.normal, i).applyMatrix3(N3).normalize(); P.push(V.x, V.y, V.z); Q.push(W.x, W.y, W.z); C.push(a.color.getX(i), a.color.getY(i), a.color.getZ(i)); } for (const k of g.index.array) I.push(k + b); } return geometry(P, Q, C, I); });
}
/** Show the first n pieces of a pile. */
export function showN(mesh, n) { const e = mesh.geometry.userData.ends; if (!e) { mesh.visible = n > 0; return; } mesh.visible = n > 0; if (n > 0) mesh.geometry.setDrawRange(0, e[min(e.length, Math.ceil(n)) - 1]); }
/** The same pieces for another stack: its own count, the same points on the graphics card. */
export function own(g) { if (!g) return null; const c = new THREE.BufferGeometry(); for (const k in g.attributes) c.setAttribute(k, g.attributes[k]); c.setIndex(g.index); c.boundingSphere = g.boundingSphere; c.boundingBox = g.boundingBox; c.userData = g.userData; return c; }

/** Poured into a view/builder.js Builder where it stands. s: size. turn: about y. Answers false when the model is not here. */
export function into(b, name, { x = 0, y = 0, z = 0, turn = 0, s = 1, tint = null, not = null } = {}) {
  const f = flat(name); if (!f) return false; const col = tinter(f, tint), no = not ? under(f, not) : null, to = new Int32Array(f.node.length).fill(-1); b.push(x, y, z, turn);
  for (let i = 0; i < f.node.length; i++) { if (no && no(i)) continue; const k = i * 3, c = [f.C[k], f.C[k + 1], f.C[k + 2]]; to[i] = b.vert([f.P[k] * s, f.P[k + 1] * s, f.P[k + 2] * s], [f.Q[k], f.Q[k + 1], f.Q[k + 2]], col?.(...c) || c, 0, 0, 0); }
  for (let i = 0; i < f.I.length; i++) if (to[f.I[i]] >= 0) b.i.push(to[f.I[i]]); b.pop(); return true;
}
void abs; void hypot;

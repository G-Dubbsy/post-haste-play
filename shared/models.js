// shared/models.js — loads the Blender models (models/*.glb) once and hands them out.
//
//   await load(['truck', 'trailer']);        before the thing is built. Never throws: a file that will not load is just not there
//   const m = take('truck');                 null when it is not there: draw the old way
//   m.root                                   a Group to add to the scene
//   m.part.door_L                            the Groups that move, by name; turn them about their own middle
//   take('truck', { dress: { paint: mat } }) give the parts your own materials; left out: the shared ones in actors/mats.js
//   take('truck', { skin: mat })             all the solid parts of a moving piece in one mesh, points of its own: actors/skin.js,
//                                            for something that gets dented and dirty. mesh['door_L.skin']
//
// ── How a model has to be made (every .glb in models/, whoever makes it) ──
//   Size       1 unit = 1 foot.
//   Directions +x right, +y up, the nose or the working end toward -z. In Blender (z up) that is +Y forward, Z up.
//   Origin     A vehicle or anything that stands: on the ground, in the middle (the trailer: on the ground between its two axles).
//              A tool in the hand: where the glove holds it, with the handle along y. A pile or a bundle: on the ground, in the middle.
//   Parts      Anything that moves is a node of its own, named by what it is, side last: door_L, door_R, mirror_L, wheel, ramp.
//              L is -x. The node's own middle is what it turns about (hinge, axle). Meshes hang under the node they move with.
//   Materials  By name only; colours live on the points. paint, metal, cloth (dull: rubber, wood, cloth, dirt), glass, lamp, decal,
//              wheel (a whole wheel in one mesh: the colour's fourth number is 0 on rubber, 1 on the rim).
//              lamp: the colour's fourth number is which lamp it is, divided by 16. decal: has uvs, v up, the game draws the picture.
//   Shading    Leave the normals out (ph_glb.py does): points are shared where a surface is smooth and split at a hard edge, and the
//              game works them out from that. A file that has them keeps them.
//   Colours    COLOR_0. Plain glTF (linear) is fine. asset.extras.colour = 'srgb8' means they are stored as a colour picker shows
//              them, one byte each, which keeps dark colours right in a small file.
//   Mirrored   A mesh under a node scaled -1 in x is the other side of a thing stored once: lamps 0 to 5 swap in pairs, a decal is
//              turned back to read the right way, and dents named ..l and ..r swap.
//   Dents      Shape keys, position only, named (mesh.extras.targetNames). They are never run on the graphics card: skin.js bends
//              the points when something is hit, and a frame costs nothing extra.
//   No textures, no animations, no lights. Flat colours. Look at models/truck.glb, made by dev/blender/truck.py with ph_glb.py.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mats } from '../actors/mats.js';

const got = new Map(), asked = new Map(), SHADE = { glass: 0, decal: 0 };
const linear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), LIN = Uint16Array.from({ length: 256 }, (_, i) => Math.round(linear(i / 255) * 65535));
const swap = (n) => (/^\w+l$/.test(n) ? `${n.slice(0, -1)}r` : /^\w+r$/.test(n) ? `${n.slice(0, -1)}l` : n);

/** All of them at once. wait: after this many ms the game goes on without. */
export function load(names, { wait = 15000 } = {}) {
  return Promise.all(names.map((n) => { if (!asked.has(n)) asked.set(n, fetchOne(n, wait).then((m) => { got.set(n, m); return true; }, (e) => { console.warn(`models/${n}.glb is not there, drawing it the old way:`, e?.message || e); return false; })); return asked.get(n); }));
}
async function fetchOne(name, wait) {
  if (typeof location !== 'undefined' && new URLSearchParams(location.search).get('models') === '0') throw new Error('turned off (?models=0)');
  const stop = new AbortController(), t = setTimeout(() => stop.abort(), wait);
  try {
    const r = await fetch(new URL(`../models/${name}.glb`, import.meta.url), { signal: stop.signal }); if (!r.ok) throw new Error(`answer ${r.status}`);
    const gltf = await new GLTFLoader().parseAsync(await r.arrayBuffer(), ''); return tidy(gltf, name.startsWith('kit/'));
  } finally { clearTimeout(t); }
}

/** The file's many small meshes become one per moving part and material, in feet, ready to draw. */
function tidy(gltf, kit = false) {
  const srgb = gltf.asset?.extras?.colour === 'srgb8', nodes = [], scene = gltf.scene; scene.updateMatrixWorld(true);
  const own = (o) => kit && o.isMesh && gltf.parser.associations.get(o)?.nodes !== undefined, isPart = (o) => o !== scene && (!o.isMesh || own(o));      // the kit: a part made of one material comes in as a mesh with the part's name
  const under = (o, m, list) => { if (own(o)) list.push([o, m.clone()]); for (const c of o.children) if (c.isMesh && !own(c)) list.push([c, m.clone().multiply(c.matrix)]); };
  const walk = (o, parent) => {
    const me = nodes.length, list = []; if (isPart(o)) nodes.push({ name: o.name, parent, at: o.position.clone(), turn: o.quaternion.clone(), size: o.scale.clone(), meshes: [] }); else if (o === scene) nodes.push({ name: '', parent: -1, at: new THREE.Vector3(), turn: new THREE.Quaternion(), size: new THREE.Vector3(1, 1, 1), meshes: [] });
    under(o, new THREE.Matrix4(), list); const by = new Map(); for (const [c, m] of list) { const k = (Array.isArray(c.material) ? c.material[0] : c.material).name || 'cloth'; if (!by.has(k)) by.set(k, []); by.get(k).push([c, m]); }
    for (const [k, l] of by) nodes[me].meshes.push({ mat: k, geo: pour(l, k, srgb) }); for (const c of o.children) if (isPart(c)) walk(c, me);
  };
  walk(scene, -1); return nodes;
}
/** Which way every point faces: the faces it belongs to, the big ones counting more. only: just these points, written to `to`, when I holds every
 *  triangle they belong to (N is then scratch paper). */
export function smooth(P, I, N, only = null, to = N) {
  N.fill(0);
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    N[a] += x; N[a + 1] += y; N[a + 2] += z; N[b] += x; N[b + 1] += y; N[b + 2] += z; N[c] += x; N[c + 1] += y; N[c + 2] += z;
  }
  if (only) { for (const p of only) { const i = p * 3, l = Math.hypot(N[i], N[i + 1], N[i + 2]); if (l > 1e-12) { to[i] = N[i] / l; to[i + 1] = N[i + 1] / l; to[i + 2] = N[i + 2] / l; } else { to[i] = N[i]; to[i + 1] = 1; to[i + 2] = N[i + 2]; } } return to; }
  for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]); if (l > 1e-12) { N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; } else N[i + 1] = 1; } return N;
}
const V = new THREE.Vector3(), W = new THREE.Vector3();
function pour(list, mat, srgb) {
  let n = 0, t = 0; for (const [c] of list) { const g = c.geometry; n += g.attributes.position.count; t += g.index ? g.index.count : g.attributes.position.count; }
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Uint16Array(n * 4), U = mat === 'decal' ? new Float32Array(n * 2) : null, I = n > 65535 ? new Uint32Array(t) : new Uint16Array(t), dents = {}; let v = 0, k = 0;
  for (const [c, m] of list) {
    const g = c.geometry, a = g.attributes, flip = m.determinant() < 0, nm = new THREE.Matrix3().getNormalMatrix(m), q = a.position.count, tint = c.material.color;
    for (let i = 0; i < q; i++) {
      V.fromBufferAttribute(a.position, i).applyMatrix4(m).toArray(P, (v + i) * 3); if (a.normal) V.fromBufferAttribute(a.normal, i).applyMatrix3(nm).normalize().toArray(N, (v + i) * 3); const o = (v + i) * 4;
      if (a.color) for (let j = 0; j < 3; j++) { const x = a.color.getComponent(i, j); C[o + j] = srgb ? LIN[Math.round(x * 255)] : Math.round(x * 65535); } else { C[o] = tint.r * 65535; C[o + 1] = tint.g * 65535; C[o + 2] = tint.b * 65535; }
      let al = a.color && a.color.itemSize > 3 ? a.color.getW(i) : 1; if (mat === 'lamp') { const L = Math.round(al * 16); al = (flip && L < 6 ? L ^ 1 : L) / 16; } C[o + 3] = Math.round(al * 65535);
      if (U && a.uv) { U[(v + i) * 2] = flip ? 1 - a.uv.getX(i) : a.uv.getX(i); U[(v + i) * 2 + 1] = a.uv.getY(i); }
    }
    const ix = (i) => (g.index ? g.index.getX(i) : i), w = g.index ? g.index.count : q; for (let i = 0; i < w; i += 3) { I[k++] = v + ix(i); I[k++] = v + ix(i + (flip ? 2 : 1)); I[k++] = v + ix(i + (flip ? 1 : 2)); }
    const names = c.userData.targetNames || Object.keys(c.morphTargetDictionary || {}), lin3 = new THREE.Matrix3().setFromMatrix4(m);
    (g.morphAttributes.position || []).forEach((d, j) => { const D = dents[flip ? swap(names[j]) : names[j]] ||= { at: [], by: [] }; for (let i = 0; i < q; i++) { V.fromBufferAttribute(d, i); if (V.x || V.y || V.z) { W.copy(V).applyMatrix3(lin3); D.at.push(v + i); D.by.push(W.x, W.y, W.z); } } }); v += q;
  }
  if (!list[0][0].geometry.attributes.normal) smooth(P, I, N);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 4, true)); if (U) g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeBoundingSphere();
  for (const d of Object.values(dents)) { d.at = Uint32Array.from(d.at); d.by = Float32Array.from(d.by); } g.userData.dents = Object.keys(dents).length ? dents : null; return g;
}

// One mesh out of a moving part's solid ones, so a truck costs no more to draw than a box. aSkin: [height, along, what, bare]:
// the first two in the whole thing's own feet, however deep the part hangs; what: 0 paint, 1 metal, 2 dull, 3 rubber, 4 rim, 5 + n lamp n;
// bare: how much paint is scraped off (actors/skin.js fills it in).
const SOLID = { paint: 0, metal: 1, cloth: 2, wheel: 3, lamp: 5 };
function fuse(list, up) {
  let n = 0, t = 0; for (const { geo } of list) { n += geo.attributes.position.count; t += geo.index.count; } const P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Uint16Array(n * 4), K = new Float32Array(n * 4), I = n > 65535 ? new Uint32Array(t) : new Uint16Array(t), dents = {}; let v = 0, k = 0;
  for (const { mat, geo } of list) {
    const a = geo.attributes, q = a.position.count, ix = geo.index.array, D = geo.userData.dents || {}; P.set(a.position.array, v * 3); N.set(a.normal.array, v * 3); C.set(a.color.array, v * 4);
    for (let i = 0; i < q; i++) { const o = (v + i) * 4, al = C[o + 3] / 65535; K[o] = P[(v + i) * 3 + 1] + up.y; K[o + 1] = P[(v + i) * 3 + 2] + up.z; K[o + 2] = SOLID[mat] + (mat === 'wheel' ? Math.round(al) : mat === 'lamp' ? Math.round(al * 16) : 0); C[o + 3] = 65535; }
    for (let i = 0; i < ix.length; i++) I[k++] = ix[i] + v; for (const key in D) { const d = dents[key] ||= { at: [], by: [] }; for (const i of D[key].at) d.at.push(i + v); for (const b of D[key].by) d.by.push(b); } v += q;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 4, true)); g.setAttribute('aSkin', new THREE.BufferAttribute(K, 4)); g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeBoundingSphere(); g.userData = { rest: P.slice(), dents }; return g;
}

export const has = (name) => got.has(name);
/** The parts as they came, for shared/kit.js. */
export const raw = (name) => got.get(name) || null;
export function take(name, { dress = {}, skin = null } = {}) {
  const N = got.get(name); if (!N) return null; const part = {}, mesh = {}, groups = N.map((n) => { const g = new THREE.Group(); g.name = n.name; g.position.copy(n.at); g.quaternion.copy(n.turn); g.scale.copy(n.size); if (n.name) part[n.name] = g; return g; });
  const put = (i, mat, geo, m) => { const o = new THREE.Mesh(geo, m); o.name = `${N[i].name}.${mat}`; o.castShadow = o.receiveShadow = !(mat in SHADE); if (mat === 'glass') o.renderOrder = 3; groups[i].add(o); mesh[o.name] = o; };
  N.forEach((n, i) => {
    if (n.parent >= 0) groups[n.parent].add(groups[i]); let list = n.meshes;
    if (skin) { const solid = list.filter((q) => q.mat in SOLID && !dress[q.mat]), up = new THREE.Vector3(); list = list.filter((q) => !solid.includes(q)); for (let j = i; j >= 0; j = N[j].parent) up.add(N[j].at); if (solid.length) put(i, 'skin', fuse(solid, up), skin); }
    for (const { mat, geo } of list) put(i, mat, geo, dress[mat] || mats[mat] || mats.cloth);
  });
  return { root: groups[0], part, mesh };
}

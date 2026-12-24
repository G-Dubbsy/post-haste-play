// actors/bodywork.js — the Blender truck and trailer put together for actors/truck.js and actors/trailer.js, and what breaks off them.
//   truckModel(logo) / trailerModel()     null when the file is not there: the caller draws it the old way
//   .show(wear, dt)                       once a frame: dents, dirt, broken lamps, cracked glass, a mirror gone, a bumper hanging (actors/wear.js)
import * as THREE from 'three';
import { stock } from '../shared/stock.js';
import { take, has } from '../shared/models.js';
import { Shape } from './shape.js';
import { mats, blob } from './mats.js';
import { pipe } from './props.js';
import { makeSkin } from './skin.js';

const { PI, max, min, abs, sin, exp } = Math;
// Lamp numbers, the same as LAMP in dev/blender/truck.py and trailer.py
const HEAD = [0, 1], TAIL = [2, 3], REV = [4, 5], THIRD = 6, ROOF = 7, MARK = 8;
/** Looks like a material to the old code: set emissiveIntensity and those lamps burn. */
const dial = (glow, ...n) => ({ get emissiveIntensity() { return glow[n[0]]; }, set emissiveIntensity(v) { for (const i of n) glow[i] = v; } });
const wheelOf = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; return m; };
const skinned = (T) => Object.values(T.mesh).filter((m) => m.name.endsWith('.skin') && m.name !== 'wheel.skin');

// A licence plate is a few flat boxes of paint, so bending it point by point sank it into what is behind and scraped its lettering off.
// It is taken out into a mesh of its own, stays flat and unscratched (the same material, so it still gets muddy), and only leans with what
// is behind it. from: the skinned mesh it is in. way: the way it faces, -1 the nose and 1 the tail. mine: is this paint point the plate's.
function takePlate(from, mat, way, name, is = () => true) {
  const g = from.geometry, K = g.attributes.aSkin.array, all = g.index.array, rest = g.userData.rest, mine = [], others = [];
  for (let t = 0; t < all.length; t += 3) (K[all[t] * 4 + 2] === 0 && is(rest[all[t] * 3], rest[all[t] * 3 + 1], rest[all[t] * 3 + 2]) ? mine : others).push(all[t], all[t + 1], all[t + 2]);
  if (!mine.length) return null;
  g.setIndex(new THREE.BufferAttribute(new all.constructor(others), 1));
  const used = [...new Set(mine)], to = new Map(used.map((v, i) => [v, i])), geo = new THREE.BufferGeometry();
  for (const [k, a] of Object.entries(g.attributes)) geo.setAttribute(k, new THREE.BufferAttribute(new a.array.constructor(used.flatMap((v) => [...a.array.subarray(v * a.itemSize, (v + 1) * a.itemSize)])), a.itemSize, a.normalized));
  geo.setIndex(mine.map((v) => to.get(v))); geo.computeBoundingBox(); geo.computeBoundingSphere();
  const mesh = new THREE.Mesh(geo, mat), flat = geo.attributes.position.array.slice(), box = geo.boundingBox.clone(); mesh.name = name; mesh.castShadow = mesh.receiveShadow = true; from.parent.add(mesh);
  // only what is close behind the plate counts: not the far end of the truck, and not the tow ball in front of it
  const face = way > 0 ? box.max.z : -box.min.z, behind = [];
  for (let t = 0; t < others.length; t += 3) {
    const q = [others[t], others[t + 1], others[t + 2]], span = (k) => { const v = q.map((i) => rest[i * 3 + k]); return [min(...v), max(...v)]; }, [x0, x1] = span(0), [y0, y1] = span(1), [z0, z1] = span(2), out = way > 0 ? z1 : -z0;
    if (x1 >= box.min.x && x0 <= box.max.x && y1 >= box.min.y && y0 <= box.max.y && out <= face + 0.02 && out > face - 1.2) behind.push(...q);
  }
  // how far out (the way the plate faces) that reaches at spots across the plate
  const spots = []; for (let i = 0; i < 9; i++) for (let j = 0; j < 7; j++) spots.push([box.min.x + (box.max.x - box.min.x) * i / 8, box.min.y + (box.max.y - box.min.y) * j / 6]);
  const reach = (P) => spots.map(([x, y]) => {
    let z = -Infinity;
    for (let t = 0; t < behind.length; t += 3) {
      const a = behind[t] * 3, b = behind[t + 1] * 3, c = behind[t + 2] * 3, d = (P[b + 1] - P[c + 1]) * (P[a] - P[c]) + (P[c] - P[b]) * (P[a + 1] - P[c + 1]);
      if (abs(d) < 1e-9) continue;
      const u = ((P[b + 1] - P[c + 1]) * (x - P[c]) + (P[c] - P[b]) * (y - P[c + 1])) / d, v = ((P[c + 1] - P[a + 1]) * (x - P[c]) + (P[a] - P[c]) * (y - P[c + 1])) / d;
      if (u >= 0 && v >= 0 && u + v <= 1) z = max(z, way * (u * P[a + 2] + v * P[b + 2] + (1 - u - v) * P[c + 2]));
    }
    return z;
  });
  const straight = reach(rest), mx = (box.min.x + box.max.x) / 2, my = (box.min.y + box.max.y) / 2;
  return {
    fit() {
      const now = reach(g.attributes.position.array), at = spots.map(([x, y], i) => [x - mx, y - my, now[i] - straight[i]]).filter((q) => Number.isFinite(q[2]));
      let n = 0, z = 0, xx = 0, xz = 0, yy = 0, yz = 0; for (const [x, y, d] of at) { n++; z += d; xx += x * x; xz += x * d; yy += y * y; yz += y * d; }
      const sx = xx ? max(-0.5, min(0.5, xz / xx)) : 0, sy = yy ? max(-0.5, min(0.5, yz / yy)) : 0;
      // then out as far as the spot that pokes furthest, so nothing comes through it
      const out = n ? max(...at.map(([x, y, d]) => d - sx * x - sy * y)) : 0, P = geo.attributes.position.array;
      for (let i = 0; i < P.length; i += 3) P[i + 2] = flat[i + 2] + way * (out + sx * (flat[i] - mx) + sy * (flat[i + 1] - my));
      geo.attributes.position.needsUpdate = true; geo.computeBoundingSphere();
    },
  };
}

export function truckModel(logo, spec) {
  if (!has(spec.model)) return null;
  const axles = [spec.front, spec.rear], { r } = spec, skin = makeSkin({ axles, mud: spec.mud }), T = take(spec.model, { skin: skin.mat, dress: { glass: skin.glass, decal: logo } }), { part, mesh } = T, obj = new THREE.Group(), body = part.body; obj.add(body); obj.rotation.order = body.rotation.order = 'YXZ';
  for (const k of [-1, 1]) { const s = k < 0 ? 'L' : 'R'; mesh[`door_${s}.skin`].userData.x = part[`door_${s}`].position.x; if (mesh[`mirror_${s}.skin`]) mesh[`mirror_${s}.skin`].userData.x = part[`door_${s}`].position.x + part[`mirror_${s}`].position.x; }
  // the pipe up top is as long as the Project's own (shared/stock.js), so it is drawn here
  const up = spec.rack - 7.72, M = new Shape(), row = [[0, 7.9], [0.27, 7.9], [0.54, 7.9], [0.81, 7.9], [1.08, 7.9], [1.35, 7.9], [0.135, 8.13], [0.405, 8.13], [0.675, 8.13], [0.945, 8.13]]; row.forEach(([x, y], i) => pipe(M, x + 0.1, y, stock.rail, 0.13, 0.4 + (i * 37 % 7) * 0.09 - 0.3, i % 3 ? '#b9c0c4' : '#a9b1b6')); for (const x of [1.85, 2.35]) pipe(M, x, 7.88, stock.rail, 0.1, 0.2, '#b9c0c4'); const rack = M.mesh(mats.metal); rack.name = 'rackpipe'; rack.position.y = up; body.add(rack);      // play/cargo.js puts the real load there and takes this off
  const wheels = [], wg = mesh['wheel.skin'].geometry; for (const [x, z] of [[-1, axles[0]], [1, axles[0]], [-1, axles[1]], [1, axles[1]]]) { const p = new THREE.Group(), m = wheelOf(wg, skin.mat), t = new THREE.Group(); t.rotation.y = x < 0 ? PI : 0; t.add(m); p.add(t); p.position.set(x * spec.wx, r, z); obj.add(p); const w = { p, m, x, z }; wheels.push(w); if (spec.twin && z === axles[1]) { const o = new THREE.Group(), m2 = w.m2 = wheelOf(wg, skin.mat); o.rotation.y = x < 0 ? 0 : PI; o.position.x = x * (spec.twin - spec.wx); o.add(m2); p.add(o); } }
  obj.add(blob(...spec.blob, 0.62)); if (mesh['hatch.decal']) mesh['hatch.decal'].renderOrder = 4; part.steer.rotation.x = -0.5;
  const bent = skinned(T), g = skin.glow, B = part.bumper, home = B.position.clone(), mir = ['L', 'R'].map((s) => { const o = part[`mirror_${s}`]; return { o, at: o.position.clone(), k: s === 'L' ? -1 : 1, off: false, t: 0 }; }); let hang = 0, seen = -1, sag = 0, sagV = 0, leaned = '';
  // in the Blender scripts the front plate is the only paint on the bumper, and the rear one is the paint just under the middle of the tailgate
  const plates = [takePlate(mesh['bumper.skin'], skin.mat, -1, 'bumper.plate'), takePlate(mesh['body.skin'], skin.mat, 1, 'rear.plate', (x, y, z) => abs(x) < 0.6 && y > spec.plate[0] && y < spec.plate[1] && z > spec.plate[2])].filter(Boolean);
  part.crack1.visible = part.crack2.visible = false;
  function show(w, dt) {
    skin.draw(); g[MARK] = g[TAIL[0]] > 0.3 ? 0.9 : 0.05; const news = skin.wear(bent, w), D = w.raw.dents;
    if (news && skin.bent !== leaned) { leaned = skin.bent; for (const q of plates) q.fit(); }
    if (news) {
      const front = max(D.fl, D.fc, D.fr), set = (i, v) => { skin.broke[i] = v; }; set(HEAD[0], D.fl > 0.38 ? 1 : 0); set(HEAD[1], D.fr > 0.38 ? 1 : 0); set(TAIL[0], D.rl > 0.38 ? 1 : 0); set(TAIL[1], D.rr > 0.38 ? 1 : 0); set(REV[0], D.rl > 0.6 ? 1 : 0); set(REV[1], D.rr > 0.6 ? 1 : 0);
      part.crack1.visible = front > 0.42; part.crack2.visible = front > 0.74;
      const side = D.fl >= D.fr ? -1 : 1; hang = front > 0.66 ? side * (0.05 + 0.11 * min(1, (front - 0.66) / 0.3)) : 0;
      for (const q of mir) { const v = max(D[q.k < 0 ? 'dl' : 'dr'], D[q.k < 0 ? 'fl' : 'fr'] * 0.62), gone = v > 0.52; if (gone && !q.off) { q.t = seen < 0 ? 0 : 0.9; q.v = 2; } if (!gone) { q.t = 0; q.o.visible = true; q.o.position.copy(q.at); q.o.rotation.set(0, v > 0.25 ? q.k * -0.75 : 0, v > 0.25 ? q.k * -0.18 : 0); } q.off = gone; if (gone && !q.t) q.o.visible = false; }
      seen = w.rev;
    }
    for (const q of mir) if (q.t > 0) { q.t -= dt; q.v -= 32 * dt; q.o.position.x += q.k * 3 * dt; q.o.position.y += q.v * dt; q.o.rotation.z += q.k * -7 * dt; if (q.t <= 0) q.o.visible = false; }      // knocked off: down it goes
    if (hang || sag) {                                                          // one end of the bumper let go; it swings a little when it drops
      const n = min(4, Math.ceil(dt / 0.01)); for (let i = 0; i < n; i++) { sagV += ((hang - sag) * 130 - sagV * 5) * dt / n; sag += sagV * dt / n; } if (!hang && Math.abs(sag) < 0.002) { sag = sagV = 0; } const x = sag < 0 ? 3.2 : -3.2; B.rotation.z = -sag; B.position.set(home.x + x - x * Math.cos(sag), home.y - Math.abs(3.2 * sin(sag)), home.z - Math.abs(sag) * 0.5);
    }
  }
  return { obj, body, wheels, rackpipe: rack, gate: part.gate || null, hatch: part.hatch || null, doors: [part.door_L, part.door_R], rim: part.steer, tail: dial(g, ...TAIL, THIRD), back: dial(g, ...REV), heads: dial(g, ...HEAD), beacon: dial(g, ROOF), show, skin };
}

/** P: which one (actors/trailers.js). A model file that is not there yet falls back to the first one. */
export function trailerModel(P) {
  const name = has(P.model) ? P.model : 'trailer', { axles, r, wx, twin } = P; if (!has(name)) return null;
  const skin = makeSkin({ axles, mud: P.mud }), T = take(name, { skin: skin.mat }), { part, mesh } = T, body = part.body, ramps = [part.ramp_L, part.ramp_R], wg = mesh['wheel.skin'].geometry, wheels = [];
  for (const s of ['L', 'R']) mesh[`ramp_${s}.skin`].userData.x = part[`ramp_${s}`].position.x; for (const p of ramps) p.rotation.x = -PI / 2;
  for (const z of axles) for (const k of [-1, 1]) { const t = new THREE.Group(), m = wheelOf(wg, skin.mat); t.position.set(k * wx, r, z); t.rotation.y = k < 0 ? PI : 0; t.add(m); body.add(t); m.userData.way = -k; wheels.push(m); if (twin) { const u = t.clone(); u.position.x = k * twin; body.add(u); u.children[0].userData.way = -k; wheels.push(u.children[0]); } }
  if (part.spare) { const spare = wheelOf(wg, skin.mat); spare.rotation.y = PI / 2; part.spare.add(spare); } const bent = skinned(T), g = skin.glow;
  return { body, ramps, wheels, tail: dial(g, ...TAIL), skin, show(w) { skin.draw(); g[MARK] = g[TAIL[0]] > 0.3 ? 0.9 : 0.05; skin.wear(bent, w); } };
}

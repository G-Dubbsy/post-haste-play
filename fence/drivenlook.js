// fence/drivenlook.js: driven posts that are not pipe (fence/driven.js): a steel T-post with its studs and its plate, a round wood post with
// a point. One shape per kind and length, its zero at the depth mark, so it only has to be put at the ring. Also what is on his shoulder.
import * as THREE from 'three';
import { Shape } from '../actors/shape.js';
import { mats } from '../actors/mats.js';
import { POSTS, makeOf, tallOf, driveDepth } from './driven.js';
import { postPoint } from './shape.js';
import { lying, lyingAt } from './model.js';

/** Upright, the ring at y = 0. */
export function drivenShape(Y, deep, tall) {
  const S = new Shape(), L = deep + tall, y = (tall - deep) / 2, r = Y.r;
  if (Y.shape === 'tee') {
    S.box(r * 2, L, 0.024, 0, y, 0.042, Y.color, { r: 0 }); S.box(0.026, L, r * 1.6, 0, y, 0.03 - r * 0.8, Y.color, { r: 0 }); for (let h = 0.3; h < tall - 0.2; h += 0.22) S.box(r * 0.9, 0.05, 0.03, 0, h, 0.064, Y.color, { r: 0 });
    S.box(r * 2.04, 0.42, 0.03, 0, tall - 0.208, 0.042, Y.top, { r: 0 }); S.box(0.032, 0.42, r * 1.64, 0, tall - 0.208, 0.03 - r * 0.8, Y.top, { r: 0 }); S.box(0.42, 0.5, 0.02, 0, -0.65, 0.064, Y.color, { r: 0 });
  } else { S.bar([0, 0.4 - deep, 0], [0, tall, 0], r, Y.color, 14); S.bar([0, -deep, 0], [0, 0.4 - deep, 0], r * 0.25, Y.color, 14, null, r); S.bar([0, tall - 0.02, 0], [0, tall + 0.006, 0], r * 0.97, '#d3b27f', 14); }
  return S;
}
/** The same lying along z, for a shoulder. */
export const drivenHeld = (id, len = 7) => { const S = new Shape(); S.merge(drivenShape(POSTS[id], 2, len - 2), new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(0, 0, len / 2 - 2.4)); return S; };

/** The ones of a fence: put(p) places one, or hides it. False: it is pipe, the fence's own view draws it. */
export function makeDrivenLook(root, f) {
  const kinds = new Map(), M = new THREE.Matrix4(), A = new THREE.Vector3(), B = new THREE.Vector3(), Q = new THREE.Quaternion(), Y = new THREE.Quaternion(), ONE = new THREE.Vector3(1, 1, 1), UP = new THREE.Vector3(0, 1, 0), NIL = new THREE.Matrix4().makeScale(0, 0, 0);
  return {
    put(p) {
      if (!p.driven) return false; const T = makeOf(f, p); if (T.shape === 'own') return false; let k = kinds.get(T);
      if (!k) { k = new THREE.InstancedMesh(drivenShape(T, driveDepth(f, p), tallOf(f, p)).geometry(), mats.cloth, f.posts.length); k.castShadow = k.receiveShadow = true; k.frustumCulled = false; for (let i = 0; i < f.posts.length; i++) k.setMatrixAt(i, NIL); root.add(k); kinds.set(T, k); }
      if (lying(p)) { const d = driveDepth(f, p), l = d + tallOf(f, p), [e, g] = lyingAt(f, p, l); B.set(g[0] - e[0], 0, g[1] - e[1]).normalize(); A.set(e[0], T.r + 0.04, e[1]).addScaledVector(B, d); k.setMatrixAt(p.id, M.compose(A, Q.setFromUnitVectors(UP, B), ONE)); }
      else if (p.state !== 'post' && p.state !== 'set') k.setMatrixAt(p.id, NIL); else { const sd = f.sides[p.sd ?? 0], h = p.high / 12, a = postPoint(f, p, h), b = postPoint(f, p, h + 1); A.set(...a); B.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(); Q.setFromUnitVectors(UP, B).multiply(Y.setFromAxisAngle(UP, Math.atan2(sd.nx, sd.nz))); k.setMatrixAt(p.id, M.compose(A, Q, ONE)); }
      k.instanceMatrix.needsUpdate = true; return true;
    },
  };
}

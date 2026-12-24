// fence/slideview.js: what a cantilever slide gate looks like (fence/slide.js): the long frame, wherever it is, its mesh as far as it is tied, the rollers, the catches and the stop, and the orange outline the forks take it to.
//   const V = makeSlideView({ root, fence, run, steel, zinc, meshMat, wire });      V.update({ pass })  every drawn frame      V.dispose()
// The frame's own measures: x from its nose (0) to the end of its tail, y up from its bottom rail. fence.frameAt() (play/load.js) says what it rides on while it is not on its rollers: { on, kind: 'forks' | 'trailer' }, or null.
import * as THREE from 'three';
import { odOf } from './model.js';
import { postPoint } from './shape.js';
import { SLIDE, partsOf, frameLen, middle, tiesOnGate, lineUp, carrier, fittings, bitsOf } from './slide.js';

const { PI, atan2, abs, sin, exp } = Math, UP = new THREE.Vector3(0, 1, 0), BAY = 6;
export function makeSlideView({ root, fence: f, run, steel, zinc, meshMat, wire = null }) {
  const P = partsOf(f, run), len = frameLen(f, run), H = f.spec.height - SLIDE.top - SLIDE.low, cyl = new THREE.CylinderGeometry(1, 1, 1, 12, 1), pivot = new THREE.Group(), g = new THREE.Group(), A = new THREE.Vector3(), B = new THREE.Vector3(); pivot.add(g); pivot.visible = false; pivot.rotation.order = 'YXZ';
  const bar = (x0, y0, x1, y1, r, mat = steel, z = 0) => { const m = new THREE.Mesh(cyl, mat); A.set(x0, y0, z); B.set(x1, y1, z); m.position.copy(A).add(B).multiplyScalar(0.5); B.sub(A); const l = B.length(); m.quaternion.setFromUnitVectors(UP, B.normalize()); m.scale.set(r, l, r); m.castShadow = true; g.add(m); return m; };
  // the frame: heavy rails top and bottom, an upright every few feet, a brace in every bay of it, and the last bays, past the opening, are the tail
  const n = Math.max(3, Math.round(len / BAY)), at = (i) => len * i / n; bar(-0.12, 0, len + 0.12, 0, 0.14); bar(-0.12, H, len + 0.12, H, 0.12); for (let i = 0; i <= n; i++) bar(at(i), 0, at(i), H, i === 0 || i === n ? 0.1 : 0.075); for (let i = 0; i < n; i++) bar(at(i) + 0.08, i % 2 ? H - 0.1 : 0.1, at(i + 1) - 0.08, i % 2 ? 0.1 : H - 0.1, 0.03);
  if (f.spec.barb) { for (let i = 0; i <= n; i++) bar(at(i), H, at(i), H + 1.05, 0.05); for (let k = 1; k <= f.spec.barb; k++) bar(0, H + k * 0.33, len, H + k * 0.33, 0.014, wire || zinc).castShadow = false; }
  const T = tiesOnGate(f, run), sheets = T.map((x, i) => { const a = i ? T[i - 1] : 0, b = i === T.length - 1 ? len : x, pl = new THREE.PlaneGeometry(b - a, H), u = pl.attributes.uv; for (let k = 0; k < u.count; k++) u.setXY(k, a + u.getX(k) * (b - a), u.getY(k) * H); pl.translate((a + b) / 2, H / 2, 0.1); const m = new THREE.Mesh(pl, meshMat); m.renderOrder = 5; m.visible = false; g.add(m); return m; });
  // what is bolted on the posts: a wheel in a yoke, a cup the nose runs into, a stop
  const yaw = atan2(-P.sd.uz * P.d, P.sd.ux * P.d), wheel = new THREE.CylinderGeometry(0.26, 0.26, 0.2, 18), plate = new THREE.BoxGeometry(0.5, 0.42, 0.12), cup = new THREE.BoxGeometry(0.5, 0.5, 0.08), stop = new THREE.BoxGeometry(0.22, 0.5, 0.9), dark = new THREE.MeshStandardMaterial({ color: '#2b2e30', roughness: 0.7 });
  const put = (post, y, kind) => { const o = new THREE.Group(), r = odOf(f, post) / 2, add = (geo, mat, x, dy, z, rx = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, dy, z); m.rotation.x = rx; m.castShadow = true; o.add(m); }; o.rotation.y = atan2(P.sd.nx, P.sd.nz);
    if (kind === 'roller') { add(plate, zinc, 0, 0, r + 0.06); for (const k of [-1, 1]) { const m = new THREE.Mesh(wheel, dark); m.position.set(0, k * 0.36, SLIDE.off - 0.02); m.rotation.x = PI / 2; m.castShadow = true; o.add(m); } add(new THREE.BoxGeometry(0.12, 0.9, Math.max(0.1, SLIDE.off - r - 0.12)), zinc, 0, 0, (SLIDE.off + r) / 2 - 0.05); }
    else if (kind === 'catch') { add(plate, zinc, 0, 0, r + 0.06); for (const k of [-0.2, 0.2]) add(cup, zinc, 0, 0, SLIDE.off + k); add(new THREE.BoxGeometry(0.1, 0.3, SLIDE.off - r), zinc, 0, 0, (SLIDE.off + r) / 2); } else { add(plate, zinc, 0, 0, r + 0.06); add(stop, zinc, 0, 0, r + 0.45); }
    const q = postPoint(f, post, y); o.position.set(q[0], y, q[2]); o.visible = false; root.add(o); return o; };
  const fits = ['sroll', 'scatch'].flatMap((k) => fittings(f, run, k).flatMap((o) => o.bits.map((q) => ({ k, b: q.b, y: q.y, post: o.post, o: put(o.post, q.y, k === 'sroll' ? 'roller' : q.word.includes('stop') ? 'stop' : 'catch') }))));
  // the outline: where the frame belongs, orange, and green once it is near enough
  const paint = new THREE.MeshBasicMaterial({ color: '#ff8a1e', transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false }), mark = new THREE.Group(), c = middle(f, run); for (const [w, h, x, y] of [[len, 0.14, 0, 0.1], [len, 0.14, 0, H + 0.3], [0.14, H, -len / 2, H / 2 + 0.2], [0.14, H, len / 2, H / 2 + 0.2]]) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.14), paint); m.position.set(x, y, 0); m.renderOrder = 6; mark.add(m); } mark.position.set(c.x, 0, c.z); mark.rotation.y = yaw; mark.visible = false; root.add(mark);
  // on the forks its nose points the way it will when he stands square to the opening
  const flip = Math.cos(c.h) * P.sd.ux * P.d - Math.sin(c.h) * P.sd.uz * P.d > 0 ? 0 : PI; let as = '';
  const go = (parent) => { if (pivot.parent !== parent) parent.add(pivot); };
  return {
    update({ pass = null } = {}) {
      const L = run.leaf, on = L.hs === 2, w = on ? null : f.frameAt?.() || null; as = on ? 'line' : w?.kind || ''; pivot.visible = !!as; for (let i = 0; i < sheets.length; i++) sheets[i].visible = i < (L.gm || 0) && (L.gm || 0) > 1;
      if (as === 'line') {
        go(root); const swing = L.swing || 0, far = run.len - 0.6, s = P.nose + P.d * swing * far, front = (P.front.x - P.sd.ax) * P.sd.ux + (P.front.z - P.sd.az) * P.sd.uz, px = abs(front - s), age = (f.t || 0) - (L.hit ?? -99), shake = age > 0 && age < 0.9 ? sin(age * 46) * 0.05 * exp(-age * 5) : 0, [x, z] = P.at(front, SLIDE.off);
        pivot.position.set(x, SLIDE.low, z); pivot.rotation.set(shake * 0.3, yaw, (L.sag || 0) * 0.005); g.position.set(-px + shake, 0, 0);
      } else if (as === 'forks') { go(w.on); pivot.position.set(L.wob || 0, 0.42, -2.2); pivot.rotation.set(0, flip, 0); g.position.set(-len / 2, 0, 0); }
      else if (as === 'trailer') { go(w.on); pivot.position.set(...w.at); pivot.rotation.set(0, PI / 2, 0); pivot.rotateX(0.08); g.position.set(-len / 2, 0, 0); }
      for (const q of fits) { const v = ((L[bitsOf(L, q.k)] || 0) & q.b) === q.b, now = pass?.kind === q.k && pass.run === run && pass.bit === q.b; q.o.visible = v || now; q.o.position.y = now && !v ? pass.y : q.y; }
      const m = on ? null : carrier(f); mark.visible = !!m; if (m) paint.color.set(lineUp(f, run, m).ok ? '#4fe06a' : '#ff8a1e');
    },
    dispose() { pivot.removeFromParent(); pivot.traverse((o) => o.geometry?.dispose?.()); },
  };
}

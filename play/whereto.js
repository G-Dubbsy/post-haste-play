// play/whereto.js — a light on the ground where you need to go next: a bright ring on the grass, a ripple running out of
// it, and a soft column you can see from across the yard. It is wherever the arrow of play/hud.js points.
//
//   const beacon = makeBeacon({ scene, y: (x, z) => ground height });
//   beacon.set([x, y, z] | null)      once a frame, from the hud
//   beacon.update(dt, me.state)       once a frame
// NOT named beacon.js: ad and tracker blockers refuse any address with "beacon" in it, and one blocked file stops the whole game loading (found 2026-12-20).
import * as THREE from 'three';
import { AIM } from '../fence/look.js';

const { hypot, min, max, PI, sin } = Math, clamp = (v, a = 0, b = 1) => max(a, min(b, v));

/** Pointing (?point=1): a small thin ring in the colour of the thing itself, and a little arrowhead bouncing over it. Sizes: AIM.go in fence/look.js. */
function makeSmall({ scene, y }) {
  const S = AIM.go, g = new THREE.Group(); g.visible = false; scene.add(g); const mat = () => new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, toneMapped: false, fog: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4 });
  const ring = new THREE.Mesh(new THREE.RingGeometry(S.r - S.line, S.r, 48).rotateX(-PI / 2), mat()), tip = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.62, 4).rotateX(PI), mat()); ring.renderOrder = tip.renderOrder = 4; g.add(ring, tip); let t = 0, on = 0, has = false, tx = 0, tz = 0, col = AIM.color.work;
  return {
    obj: g, small: true, set(mark, o = null) { has = !!mark; if (!mark) return; const [x, z] = o && !o.area ? [o.x, o.z] : [mark[0], mark[2]]; if (hypot(x - tx, z - tz) > 14) on = 0; tx = x; tz = z; col = AIM.color[o?.sort || 'work']; ring.visible = !(o?.obj && o.sort !== 'work' && o.sort !== 'machine'); },      // a thing with a body: only the arrowhead over it
    update(dt, st) {
      t += dt; on += ((has ? 1 : 0) - on) * min(1, dt * 5); g.visible = on > 0.02; if (!g.visible) return; const far = clamp((hypot(tx - st.x, tz - st.z) - 4) / 26), k = on * (S.near + (S.far - S.near) * far), beat = 0.5 + 0.5 * sin(t * 3.2); ring.material.color.set(col); tip.material.color.set(col);
      g.position.set(tx, y(tx, tz) + 0.1, tz); ring.scale.setScalar(1 + 0.06 * beat); ring.material.opacity = k * (0.75 + 0.25 * beat); tip.material.opacity = k; tip.position.y = S.low + (S.high - S.low) * far + 0.45 * Math.abs(sin(t * 3.2)); tip.rotation.y = t * 1.5; tip.scale.setScalar(1 + far * 1.1);
    },
    dispose() { g.removeFromParent(); for (const m of [ring, tip]) { m.geometry.dispose(); m.material.dispose(); } },
  };
}

export function makeBeacon({ scene, y = () => 0, small = false }) {
  if (small) return makeSmall({ scene, y });
  const g = new THREE.Group(); g.visible = false; g.renderOrder = 4; scene.add(g);
  const mat = (o) => { const m = new THREE.MeshBasicMaterial({ color: '#ffd23a', transparent: true, opacity: o, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4 }); m.userData.o = o; return m; };
  const flat = (geo, o) => { const m = new THREE.Mesh(geo.rotateX(-PI / 2), mat(o)); m.renderOrder = 4; g.add(m); return m; };
  const ring = flat(new THREE.RingGeometry(2.3, 2.75, 48), 0.95), fill = flat(new THREE.CircleGeometry(2.3, 48), 0.2), wave = flat(new THREE.RingGeometry(0.9, 1, 48), 0.8);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 1.1, 34, 20, 1, true).translate(0, 17, 0), mat(0.26)); beam.material.blending = THREE.AdditiveBlending; beam.renderOrder = 4; g.add(beam);
  const parts = [ring, fill, wave, beam]; let t = 0, on = 0, has = false, tx = 0, tz = 0, was = false;
  return {
    obj: g,
    /** Where to go: [x, y, z, ...] as the hud's arrow has it, or null for nowhere. */
    set(mark) { has = !!mark; if (mark) { if (!was || hypot(mark[0] - tx, mark[2] - tz) > 14) on = 0; tx = mark[0]; tz = mark[2]; } was = has; },      // a new place: it comes up fresh, it doesn't slide there
    update(dt, st) {
      t += dt; on += ((has ? 1 : 0) - on) * min(1, dt * 5); g.visible = on > 0.02; if (!g.visible) return;
      g.position.set(tx, y(tx, tz) + 0.09, tz); const d = hypot(tx - st.x, tz - st.z), far = clamp((d - 2.5) / 5), k = (t * 0.8) % 1, beat = 0.82 + 0.18 * sin(t * 5);
      ring.material.opacity = 0.95 * on * beat * (0.35 + 0.65 * far); fill.material.opacity = 0.2 * on * far; wave.scale.setScalar(2.4 + k * 3.4); wave.material.opacity = 0.8 * on * (1 - k) * (0.3 + 0.7 * far);
      beam.material.opacity = 0.26 * on * clamp((d - 9) / 14) * beat;      // close up it is only the ring: nothing standing in the way of the work
    },
    dispose() { g.removeFromParent(); for (const m of parts) { m.geometry.dispose(); m.material.dispose(); } },
  };
}

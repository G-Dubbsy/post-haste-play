// play/glint.js: a gold tool glints. Now and then a small star flashes on one that can be seen: in somebody's hand, on the truck or on the grass.
//   const glint = makeGlint(scene);   glint.step(dt, any)   once a drawn frame. any: has the company a gold tool at all?   glint.dispose()
import * as THREE from 'three';
import { mats } from '../actors/mats.js';

const N = 5, LIFE = 0.5, EVERY = 0.35, SIZE = 0.8, { sin, floor, random, PI } = Math;
let tex = null; function star() {
  if (tex) return tex; const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 14); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,214,120,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  x.fillStyle = 'rgba(255,246,214,.95)'; for (let k = 0; k < 4; k++) { x.save(); x.translate(32, 32); x.rotate(k * PI / 2); x.beginPath(); x.moveTo(-2.6, 0); x.lineTo(0, -31); x.lineTo(2.6, 0); x.fill(); x.restore(); } tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; return tex;
}
export function makeGlint(scene) {
  const all = [], v = new THREE.Vector3(), seen = []; let wait = 0, on = 0;
  const add = () => { const m = new THREE.SpriteMaterial({ map: star(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, opacity: 0 }), s = new THREE.Sprite(m); s.visible = false; s.t = 1; s.renderOrder = 9; scene.add(s); all.push(s); };
  return {
    step(dt, any) {
      if (!any && !on) return; if (any && !all.length) for (let i = 0; i < N; i++) add(); on = 0;
      for (const s of all) if (s.t < 1) { s.t += dt / LIFE; const k = sin(PI * Math.min(1, s.t)); s.visible = s.t < 1; s.scale.setScalar(SIZE * (0.25 + 0.75 * k)); s.material.opacity = k; s.material.rotation = s.t * 0.7; on++; }
      if (!any || (wait -= dt) > 0) return; wait = EVERY * (0.6 + 0.8 * random()); const s = all.find((q) => q.t >= 1); if (!s) return;
      seen.length = 0; scene.traverseVisible((o) => { if (o.isMesh && o.material === mats.gold) seen.push(o); }); if (!seen.length) return;
      const m = seen[floor(random() * seen.length)], p = m.geometry.attributes.position, n = m.geometry.attributes.normal, c = m.geometry.attributes.color; let i = 0; for (let k = 0; k < 8; k++) { i = floor(random() * p.count); if (c.getX(i) > 0.3) break; }      // on the gold, not on the rubber
      v.fromBufferAttribute(n, i).multiplyScalar(0.06); s.position.fromBufferAttribute(p, i).add(v).applyMatrix4(m.matrixWorld); s.t = 0; on = 1;
    },
    dispose() { for (const s of all) { s.removeFromParent(); s.material.dispose(); } all.length = 0; },
  };
}

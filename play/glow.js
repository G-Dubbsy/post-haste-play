// play/glow.js: the light on the thing you point at (play/aim.js): a thin edge all round it and a soft glow, in the colour of its sort. The thing's own
// material is never touched: each mesh of it gets two twins, and they go when you point at something else. (play/pick.js has its own, in yellow.)
import * as THREE from 'three';
import { AIM } from '../fence/look.js';

/** Mesh by mesh, everything in a thing that can have an edge. A pile you see through has a box round it for that (cage, play/load.js); 'only': that box and no soft glow, for a deep stack. put(mesh, edge?, glow?) */
const solids = (all, most, put) => { let n = 0; for (const o of all) o.traverse((m) => { const box = !!o.userData.cage, it = m !== o && !!m.userData.cage; if (m.isMesh && n < most && !m.material?.transparent && m.geometry?.attributes.normal) { n++; put(m, box === it, !it && o.userData.cage !== 'only'); } }); };
const RIM = (near, far) => (s) => { s.vertexShader = s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
    vec3 nE = normal;
    #ifdef USE_INSTANCING
      nE = mat3(instanceMatrix) * nE;
    #endif
    nE = normalize(mat3(modelViewMatrix) * nE + vec3(1e-5)); gl_Position = projectionMatrix * vec4(mvPosition.xyz + nE * (${near} + ${far} * -mvPosition.z), 1.0);`); };

/** wide: a wider edge, for the one thing he has to find (play/toolglow.js). */
export function makeGlow(scene, wide = false) {
  const root = new THREE.Group(); root.name = 'aim glow'; root.matrixWorldAutoUpdate = false; scene.add(root); let on = '', parts = [], t = 0;
  const edge = new THREE.MeshBasicMaterial({ side: THREE.BackSide, toneMapped: false, fog: false }), glow = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  edge.onBeforeCompile = wide ? RIM('0.02', '0.0056') : RIM('0.015', '0.0032'); edge.customProgramCacheKey = () => (wide ? 'wide edge' : 'edge');
  // the faint edge on everything near that can be pointed at: thinner, see-through, one material each so it can fade by itself
  const thin = new Map(), spare = [], paper = () => { const m = new THREE.MeshBasicMaterial({ side: THREE.BackSide, transparent: true, opacity: 0, toneMapped: false, fog: false }); m.onBeforeCompile = RIM('0.012', '0.0026'); m.customProgramCacheKey = () => 'faint edge'; return m; };
  const bar = new THREE.BoxGeometry(1, 1, 1), warm = [edge, glow].map((m) => { const q = new THREE.Mesh(bar, m); q.scale.setScalar(0.001); q.position.y = -5; scene.add(q); return q; });      // drawn once, too small to see, so the first real one doesn't stall the picture
  const frame = [0, 1, 2, 3].map(() => { const m = new THREE.Mesh(bar, new THREE.MeshBasicMaterial({ toneMapped: false, transparent: true, opacity: 0.7 })); m.visible = false; scene.add(m); return m; });
  function twin(m, mat) { let q; if (m.isInstancedMesh) { q = new THREE.InstancedMesh(m.geometry, mat, 0); q.instanceMatrix = m.instanceMatrix; q.count = m.count; } else if (m.isSkinnedMesh) { q = new THREE.SkinnedMesh(m.geometry, mat); q.bindMode = m.bindMode; q.bind(m.skeleton, m.bindMatrix); } else q = new THREE.Mesh(m.geometry, mat); q.matrixAutoUpdate = q.matrixWorldAutoUpdate = false; q.frustumCulled = false; q.renderOrder = mat === glow ? 6 : 0; q.userData.of = m; root.add(q); return q; }
  function follow(q) { const m = q.userData.of; q.visible = shows(m); if (!q.visible) return; if (q.geometry !== m.geometry) q.geometry = m.geometry; if (q.isInstancedMesh) q.count = m.count; q.matrixWorld.copy(m.matrixWorld); if (q.isSkinnedMesh) q.bindMatrixInverse.copy(m.bindMatrixInverse); }
  function away(q) { q.removeFromParent(); if (q.isInstancedMesh) q.instanceMatrix = new THREE.InstancedBufferAttribute(new Float32Array(16), 16); }
  const shows = (m) => { for (let o = m; o; o = o.parent) { if (!o.visible) return false; if (o === scene) return true; } return false; };
  function clear() { parts.forEach(away); parts = []; }
  function drop(id) { const e = thin.get(id); e.parts.forEach(away); spare.push(e.mat); thin.delete(id); }
  return {
    /** c: the lit one, or null. y: how high the ground is. */
    set(dt, c, y) {
      const all = [].concat(c?.obj || []).filter((o) => o?.parent), id = all.map((o) => o.id).join(); if (id !== on) { clear(); on = id; if (id) { warm.forEach((q) => q.removeFromParent()); solids(all, 80, (m, a, b) => { if (a) parts.push(twin(m, edge)); if (b) parts.push(twin(m, glow)); }); } }
      t += dt; if (c) { edge.color.set(AIM.color[c.sort]); glow.color.set(AIM.color[c.sort]); } glow.opacity = AIM.glow * (0.7 + 0.3 * Math.sin(t * 5)) * (c?.soft ? 0.4 : 1); if (c?.beat) { edge.color.multiplyScalar(0.7 + 0.3 * Math.sin(t * 4)); if (c.flash) { edge.color.set('#ffffff'); glow.opacity = 0.2 + 0.7 * c.flash; } }      // beat: the edge breathes. flash: 1 to 0, once
      parts.forEach(follow);
      const F = c?.frame; frame.forEach((m, i) => { m.visible = !!F; if (!F) return; const [ax, az, bx, bz, h] = F, L = Math.hypot(bx - ax, bz - az), g = y(ax, az); m.material.color.set(AIM.color[c.sort]); m.rotation.y = -Math.atan2(bz - az, bx - ax); if (i < 2) { m.position.set(i ? bx : ax, g + h / 2, i ? bz : az); m.scale.set(0.12, h, 0.12); } else { m.position.set((ax + bx) / 2, g + (i === 2 ? 0.15 : h), (az + bz) / 2); m.scale.set(L, 0.12, 0.12); } });
    },
    /** The things near him that he could point at: list as play/grabs.js has it, how(o) how strong. Not the lit one, not a machine or a person, and the nearest twenty at most. */
    faint(list, lit, how) {
      const now = new Set(); let n = 0; for (const o of list) {
        if (o === lit || o.soft || o.moving || o.line || o.area || !o.obj || n >= 20) continue; const all = [].concat(o.obj).filter((q) => q?.parent); if (!all.length) continue; n++; const id = o.key, as = all.map((q) => q.id).join(); now.add(id);
        let e = thin.get(id); if (e && e.as !== as) { drop(id); e = null; } if (!e) { const mat = spare.pop() || paper(); mat.color.set(AIM.color[o.sort]); e = { as, mat, parts: [] }; solids(all, 24, (m, a) => { if (a) e.parts.push(twin(m, mat)); }); thin.set(id, e); } e.mat.opacity = how(o); e.parts.forEach(follow);
      }
      for (const id of [...thin.keys()]) if (!now.has(id)) drop(id);
    },
    get edges() { let n = 0; for (const e of thin.values()) n += e.parts.length; return [thin.size, n]; },
    dispose() { clear(); for (const id of [...thin.keys()]) drop(id); root.removeFromParent(); for (const m of [...frame, ...warm]) m.removeFromParent(); },
  };
}

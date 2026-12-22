// play/standing.js — the fences already built on this street, drawn where they stand and hidden when far off.
import { createFenceView } from '../fence/view.js';
export function makeStanding({ list, scene, gl, env, dress }) {
  const all = list.map((f) => { const v = createFenceView({ scene, renderer: gl, fence: f, dress, env, seed: 5 }), P = f.points; for (let i = 0; i < 3; i++) v.update(1 / 60, {}); return { f, v, x: P.reduce((a, p) => a + p[0], 0) / P.length, z: P.reduce((a, p) => a + p[1], 0) / P.length }; });
  return { all, update(cam) { for (const a of all) a.v.root.visible = Math.hypot(cam.position.x - a.x, cam.position.z - a.z) < 420; },
    relight(e) { for (const a of all) a.v.root.traverse((o) => { if (o.material?.envMap) o.material.envMap = e; }); },
    /** Career: a fence just finished in this page stays standing with the rest (its own view, already drawn). */
    keep(f, v) { const P = f.points; all.push({ f, v, x: P.reduce((a, p) => a + p[0], 0) / P.length, z: P.reduce((a, p) => a + p[1], 0) / P.length }); } };
}

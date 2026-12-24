// play/standing.js — the fences already built on this street, drawn where they stand and hidden when far off.
import { createFenceView } from '../fence/view.js';
import { wallsOf } from './site.js';
export function makeStanding({ list, scene, gl, env, dress, world = null }) {
  const all = list.map((f) => { const v = createFenceView({ scene, renderer: gl, fence: f, dress, env, seed: 5 }), P = f.points; for (let i = 0; i < 3; i++) v.update(1 / 60, {}); return { f, v, x: P.reduce((a, p) => a + p[0], 0) / P.length, z: P.reduce((a, p) => a + p[1], 0) / P.length }; });
  return { all, update(cam) { for (const a of all) a.v.root.visible = Math.hypot(cam.position.x - a.x, cam.position.z - a.z) < 420; },
    relight(e) { for (const a of all) a.v.root.traverse((o) => { if (o.material?.envMap) o.material.envMap = e; }); },
    /** Career: a fence just finished in this page stays standing with the rest (its own view, already drawn). */
    /** at: the address, for one that is not finished yet (play/site.js): it is solid by itself, and drop(at) takes it away again when he goes on with it. */
    keep(f, v, at = null) { const P = f.points, walls = at ? wallsOf(f) : []; for (const w of walls) world?.add(w); all.push({ at, walls, f, v, x: P.reduce((a, p) => a + p[0], 0) / P.length, z: P.reduce((a, p) => a + p[1], 0) / P.length }); },
    half(f, at) { const v = createFenceView({ scene, renderer: gl, fence: f, dress, env, seed: 5 }); for (let i = 0; i < 3; i++) v.update(1 / 60, {}); this.keep(f, v, at); },
    drop(at) { const i = all.findIndex((a) => a.at === at); if (i < 0) return; const [a] = all.splice(i, 1); for (const w of a.walls) world?.remove(w); a.v.dispose(); } };
}

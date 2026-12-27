// play/standing.js — the fences already built on this street, drawn where they stand and hidden when far off.
import { createFenceView } from '../fence/view.js';
import { wallsOf } from './site.js';
import { standing } from './loosebox.js';
import { Frustum, Matrix4, Sphere } from 'three';
export function makeStanding({ list, scene, gl, env, dress, world = null }) {
  const see = new Frustum(), M = new Matrix4(), ball = new Sphere();
  /** How far it reaches from its middle, and some more: what stands just outside the picture still throws a shadow into it. */
  const reach = (a) => a.r ??= a.f.points.reduce((m, p) => Math.max(m, Math.hypot(p[0] - a.x, p[1] - a.z)), 0) + 25;
  const all = list.map((f) => { const v = createFenceView({ scene, renderer: gl, fence: f, dress, env, seed: 5, kept: true }), P = f.points; for (let i = 0; i < 3; i++) v.update(1 / 60, {}); return { f, v, x: P.reduce((a, p) => a + p[0], 0) / P.length, z: P.reduce((a, p) => a + p[1], 0) / P.length }; });
  return { all, update(cam, dt = 1 / 60) { if (!all.length) return; for (const a of all) if (a.live && (a.turn = (a.turn || 0) + 1) % 90 === 0) { for (const w of a.walls) world?.remove(w); a.walls = [...wallsOf(a.f), ...standing(a.f)]; for (const w of a.walls) world?.add(w); } for (const a of all) if (a.live && a.v.root.visible) { a.v.update(dt, {}); a.o?.update(dt, {}); } see.setFromProjectionMatrix(M.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); for (const a of all) { a.v.root.visible = Math.hypot(cam.position.x - a.x, cam.position.z - a.z) < 420 + reach(a) * 0.5; if (a.v.root.visible) { ball.center.set(a.x, 3, a.z); ball.radius = reach(a); a.v.root.visible = see.intersectsSphere(ball); } if (a.o) a.o.root.visible = a.v.root.visible; } },
    relight(e) { for (const a of all) for (const v of [a.v, a.o]) v?.root.traverse((o) => { if (o.material?.envMap) o.material.envMap = e; }); },
    /** Career: a fence just finished in this page stays standing with the rest (its own view, already drawn). */
    /** at: the address, for one that is not finished yet (play/site.js): it is solid by itself, and drop(at) takes it away again when he goes on with it. */
    /** An old fence that is not all out of the ground yet stands there with it (tear-outs). */
    keep(f, v, at = null, live = false) { const P = f.points, walls = [...(at ? [...wallsOf(f), ...(f.old && !live ? wallsOf(f.old) : [])] : []), ...standing(f), ...(at && f.old && !live ? standing(f.old) : [])], o = at && f.old?.posts.some((p) => p.state !== 'out') ? createFenceView({ scene, renderer: gl, fence: f.old, dress, env, seed: 5 }) : null; if (o) { for (let i = 0; i < 3; i++) o.update(1 / 60, {}); } for (const w of walls) world?.add(w); all.push({ at, walls, f, v, o, live, x: P.reduce((a, p) => a + p[0], 0) / P.length, z: P.reduce((a, p) => a + p[1], 0) / P.length }); },
    /** live: somebody is at work on it (play/outplay.js), so it is drawn again as it goes up. */
    half(f, at, live = false) { const v = createFenceView({ scene, renderer: gl, fence: f, dress, env, seed: 5 }); for (let i = 0; i < 3; i++) v.update(1 / 60, {}); this.keep(f, v, at, live); },
    drop(at) { const i = all.findIndex((a) => a.at === at); if (i < 0) return; const [a] = all.splice(i, 1); for (const w of a.walls) world?.remove(w); a.v.dispose(); a.o?.dispose(); } };
}

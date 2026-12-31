// play/poundview.js: the post pounder, what you see of it. The piece itself in its two shapes, and what goes on in it while it is on a machine: the post that hangs in the cup on a short chain, and
// the grey block that drops on the post with every blow. Where the piece is: play/gear.js while it lies about or is changed, and the machine it is on (actors/loader.js, actors/excavator.js, actors/cup.js).
// The work is fence/passes/drive.js; this only looks. play/driveview.js runs it.
//
//   const P = makePounder('loader' | 'ex')      { g, kind, link, block(y), top }: the piece. g's middle: the heel of the skid steer's plate, or the pin at the end of the mini excavator's stick. The models come when they are
//                                               there (shared/models.js); until then, without them and with ?models=0 it is drawn here, plainly, the same size
//   const V = makePoundView();   V.update(dt, { fence, pass })      pass: your own, while you pound      V.clear()      the next Project
import * as THREE from 'three';
import { load, take } from '../shared/models.js';
import { Shape } from '../actors/shape.js';
import { mats } from '../actors/mats.js';
import { POSES } from '../actors/poses.js';
import { postPoint } from '../fence/shape.js';
import { makeOf, tallOf, driveDepth, byMachine } from '../fence/driven.js';
import { strokeOf, swingOf, beatOf } from '../fence/passes/drive.js';

const { min, max, acos, hypot, sin, PI } = Math, clamp = (v, a = 0, b = 1) => max(a, min(b, v)), ORANGE = '#e2601a', GREY = '#7d8589', DARK = '#2b2e30', BLACK = '#1d1f20', STEEL = '#a7afb3';
/** In a seat, both hands on the sticks. */
POSES.ride = POSES.drive;
const FILE = { loader: 'post-pounder-skid-steer', ex: 'post-pounder-mini-excavator' }, /** Where the end of the post goes in, on the piece. */ CUP = { loader: [0, 0.1, -0.98], ex: [0, -0.62, -2.1] };
/** How far the block drops on a blow, how high a post hangs over the grass, and feet from the middle of the cup to a post that still counts as under it. */
export const FALL = 0.3, HANG = 0.3, UNDER = 1;
/** The models, asked for once, when the first pounder is seen. A page without a web server (a check in node) has none. */
let asked = null; const ask = () => (asked ||= import.meta.url.startsWith('file:') && !globalThis.PHMODELS ? Promise.resolve([]) : load(Object.values(FILE)));

/** Drawn in code: two orange side plates, the grey block between them, the black cup under it, a hose. */
function plain(kind) {
  const B = new Shape(), C = new Shape(), H = new Shape(), L = new Shape(), [, cy, cz] = CUP[kind], w = kind === 'ex' ? 0.62 : 0.7, y0 = cy + 0.62, y1 = y0 + (kind === 'ex' ? 2.7 : 3.1);
  for (const k of [-1, 1]) { B.box(0.1, y1 - y0, 1.2, k * w, (y0 + y1) / 2, cz, ORANGE, { r: 0.04 }); for (const y of [y0 + 0.35, y1 - 0.4]) for (const z of [-0.4, 0.4]) C.add(new THREE.CylinderGeometry(0.09, 0.09, 0.08, 8).rotateZ(PI / 2), BLACK, new THREE.Matrix4().makeTranslation(k * (w + 0.08), y, cz + z)); }
  H.box(w * 2 - 0.24, y1 - y0 - 0.5, 0.86, 0, (y0 + y1) / 2 + 0.2, cz, GREY, { r: 0.05 }); C.add(new THREE.CylinderGeometry(0.2, 0.41, 0.46, 18), BLACK, new THREE.Matrix4().makeTranslation(0, cy + 0.13, cz)); C.add(new THREE.CylinderGeometry(0.2, 0.2, 0.5, 12), STEEL, new THREE.Matrix4().makeTranslation(0, cy + 0.55, cz));
  if (kind === 'loader') { for (const y of [0.3, 2.3]) B.box(4, 0.3, 0.22, 0, y, 0, ORANGE, { r: 0.03 }); for (const x of [-1.9, 1.9]) B.box(0.2, 2.3, 0.22, x, 1.2, 0, ORANGE, { r: 0.03 }); for (const k of [-1, 1]) B.box(0.12, 1.9, 0.7, k * w, 1.4, -0.3, ORANGE, { r: 0 }); for (const k of [-1, 1]) C.bar([k * 0.5, 0, -0.5], [k * 0.5, 0.8, -0.5], 0.08, DARK, 6); }
  else { for (const k of [-1, 1]) B.slab([[-1.6, -0.6], [0.3, -0.35], [0.3, 0.3], [-0.4, 1.05], [-1.6, 1.2]], 0.1, k * 0.36, ORANGE, { bevel: 0.02 }); C.bar([-0.42, 0, 0], [0.42, 0, 0], 0.1, STEEL, 10); C.box(0.6, 0.1, 0.6, 0, -0.67, -0.4, DARK, { r: 0 }); for (const k of [-1, 1]) L.box(0.08, 1.2, 0.16, k * 0.3, 0.6, 0, DARK, { r: 0 }); }
  const end = kind === 'ex' ? 0.4 : 0.2; C.bar([0.24, y1 - 0.5, cz + 0.45], [0.3, y1 - 0.1, end - 0.5], 0.05, BLACK, 6); C.bar([0.3, y1 - 0.1, end - 0.5], [0.2, y1 - 1, end], 0.05, BLACK, 6);
  const root = new THREE.Group(), hammer = H.mesh(mats.paint), link = kind === 'ex' ? L.mesh(mats.paint) : null; root.add(B.mesh(mats.paint), C.mesh(mats.cloth), hammer); if (link) { link.position.set(0, 0.823, -0.475); root.add(link); } return { root, part: { hammer, link } };
}
/** What holds the post: a short chain down each side, from under the plates to a ring round it. The end of the post is at the origin. */
function buildChain() {
  const S = new Shape(); for (const k of [-1, 1]) for (let i = 0; i < 6; i++) { const u = i / 5, d = max(0, (u - 0.45) / 0.55), x = k * (0.5 - 0.3 * d), y = 0.36 - 1.16 * u; S.box(i % 2 ? 0.05 : 0.12, 0.27, i % 2 ? 0.12 : 0.05, x, y, 0, STEEL, { r: 0, rz: d ? k * 0.42 : 0 }); }
  S.add(new THREE.TorusGeometry(0.21, 0.045, 6, 14).rotateX(PI / 2), STEEL, new THREE.Matrix4().makeTranslation(0, -0.92, 0)); return S.mesh(mats.metal);
}

export function makePounder(kind) {
  const g = new THREE.Group(), end = new THREE.Group(); g.name = `post pounder, ${kind}`; end.position.set(...CUP[kind]); let m = null;
  const P = { g, kind, link: null, /** What hangs in the cup goes in here: the end of the post is its middle. */ end, real: false, /** The grey block: 0 up, 1 down on the post. */ block(k) { if (m?.part.hammer) m.part.hammer.position.y = P.y0 - FALL * k; }, y0: 0 };
  const dress = (q, real) => { if (m) g.remove(m.root); m = q; P.real = real; g.add(m.root); P.link = m.part.link || null; P.y0 = m.part.hammer?.position.y || 0; if (P.link) P.link.visible = false; };
  g.add(end); const q0 = take(FILE[kind]); dress(q0 || plain(kind), !!q0); if (!q0) ask().then(() => { const q = take(FILE[kind]); if (q) dress(q, true); }); return P;
}

/** The top end of post p, in feet over the ground it stands on, with where it is and which way it leans: { x, z, y, ax }. */
export function topOf(f, p) { const h = tallOf(f, p) + p.high / 12, a = postPoint(f, p, 0), b = postPoint(f, p, h), l = hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1; return { x: b[0], y: b[1], z: b[2], ax: [(b[0] - a[0]) / l, (b[1] - a[1]) / l, (b[2] - a[2]) / l] }; }
/** The post for the machine that is on its way into the ground at x, z, or null. */
export function halfIn(f, x, z, far = UNDER) { let b = null, bd = far; for (const p of f?.posts || []) if (p.state === 'post' && byMachine(f, p)) { const d = hypot(p.x - x, p.z - z); if (d < bd) { bd = d; b = p; } } return b; }
/** The highest end of a post that stands within `far` of x, z, or 0. */
export function standing(f, x, z, far) { let y = 0; for (const p of f?.posts || []) if ((p.state === 'post' || p.state === 'set') && hypot(p.x - x, p.z - z) < far) y = max(y, topOf(f, p).y); return y; }
/** The post in the cup (f.rig.n; no number: it is never empty): the kind that is wanted next, or null when it is empty. */
export function hungIn(f) { const R = f?.rig; if (!R || R.n === 0) return null; return f.posts.find((o) => byMachine(f, o) && o.state === 'stake') || (R.n ? f.posts.find((o) => byMachine(f, o)) : null) || null; }
export const longOf = (f, p) => tallOf(f, p) + driveDepth(f, p);

export function makePoundView() {
  const posts = new Map(), at = new THREE.Vector3(); let on = null, box = null, chain = null, key1 = null, a = 0, va = 0, v0 = 0;
  /** The post that hangs there: its end at the origin. */
  function hung(f, p) {
    const Y = p && makeOf(f, p), h = p ? longOf(f, p) : 0, key = p ? `${Y.name} ${Y.r} ${h}` : ''; if (key !== key1) { key1 = key; for (const o of posts.values()) o.visible = false; if (p) { let o = posts.get(key); if (!o) { const S = new Shape(), c = Y.color || (Y.wood ? '#b48f5c' : f.spec.colour === 'black' || f.spec.panel ? '#26292b' : f.spec.colour === 'green' ? '#2c5a3f' : '#b4babd'); if (Y.shape === 'own' && (Y.wood || f.spec.panel)) S.box(Y.r * 2, h, Y.r * 2, 0, -h / 2, 0, c, { r: 0 }); else S.bar([0, -h, 0], [0, 0, 0], Y.r, c, 10); posts.set(key, o = S.mesh(mats.paint)); box.add(o); } o.visible = true; } }
    chain.visible = !!p; return h;
  }
  const V = {
    /** What there is to look at (checks and page scripts): the machine, the post that hangs, how far it leans out, how far down the block is. */ seen: { m: null, hung: null, tilt: 0, block: 0 },
    clear() { on?.end.remove(box); on = null; box = chain = null; posts.clear(); key1 = null; a = va = 0; },
    update(dt, { fence: f, pass = null }) {
      const m = f?.rig?.m || null, P = m?.piece || null, S = V.seen; S.m = m; if (!P) { if (on) V.clear(); S.hung = null; return; } if (!box) { box = new THREE.Group(); box.add(chain = buildChain()); } if (on !== P) { on?.end.remove(box); on?.block(0); on = P; P.end.add(box); }
      const c = m.cup, p = halfIn(f, c.x, c.z), rest = m.hold > 0; let k = 0;
      if (p) { const mine = pass?.kind === 'drivem' && pass.swing > 0 ? pass.swing : null; k = 1 - strokeOf(mine ?? swingOf(f, p, beatOf(p, 'mach'))); } P.block(k); S.block = k;      // up between blows, down on the shank with each
      const q = p || rest ? null : hungIn(f), h = hung(f, q); S.hung = q; if (!q) { a = va = S.tilt = 0; return; }
      // it swings a little when he drives off or stops. While the arms still come up its foot is on the grass ahead of him, and it stands up as they rise
      if (dt > 0) { const v = m.state.speed, acc = clamp((v - v0) / dt, -14, 14); v0 = v; const n = max(1, Math.ceil(dt / 0.02)), d = dt / n; for (let i = 0; i < n; i++) { va += (-a * 22 - va * 3.2 - acc * 0.055) * d; a += va * d; } a = clamp(a, -0.12, 0.12); } box.getWorldPosition(at);
      const foot = c.y < h + 0.12 ? acos(clamp((c.y - 0.12) / h, 0.02, 1)) : 0; box.rotation.x = S.tilt = max(foot, foot ? 0 : a);
    },
  };
  return V;
}

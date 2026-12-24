// play/armful.js — round H: the rest of a piled-high armful, on top of what the body already holds (actors/props.js draws
// three posts, five sticks, one roll or one bag; the gate it doesn't draw at all).
//   pileOn(person, kind, n)   n pieces in his arms, or nothing when kind or n is missing. Cheap: call it every step.
import * as THREE from 'three';
import { stock } from '../shared/stock.js';
import { arms, lay, showN, themeKey } from './cargo.js';
import { kitHere, own } from '../shared/kit.js';
import { E as EP } from '../shared/press.js';

const { min, max, ceil, PI } = Math, lie = (r, l) => new THREE.CylinderGeometry(r, r, l, 8).rotateX(PI / 2);
const steel = (c) => new THREE.MeshLambertMaterial({ color: c }); let G = null;
const make = () => ({ post: lie(0.1, 9), stick: lie(0.07, stock.rail), roll: lie(0.42, 4.2), bag: new THREE.BoxGeometry(1.62, 0.36, 0.95), bar: lie(0.09, 4), up: new THREE.CylinderGeometry(0.09, 0.09, 4, 8), wire: new THREE.CylinderGeometry(0.02, 0.02, 4, 4), m: steel('#c5cbce'), w: steel('#a9b2b6'), b: steel('#cbb893') });
const AT = {
  posts: [[-0.1, 0.18], [0.3, 0.18], [0, 0.36], [0.2, 0.36], [0.1, 0.54], [-0.2, 0.36], [0.4, 0.36], [0.3, 0.54], [-0.1, 0.54]],
  pipe: [[0.29, 0.13], [0, 0.26], [0.15, 0.26], [-0.14, 0.13], [0.07, 0.39], [0.22, 0.39], [0.36, 0.26]],
};
/** How many extra pieces to show for n in his arms. */
const more = (k, n) => (wood && k === 'panel' ? n - 1 : k === 'posts' ? n - 3 : k === 'pipe' ? n - 5 : k === 'mesh' ? n - 1 : k === 'concrete' ? ceil(n / 2) - 1 : n);
/** Wood fence (play/woodload.js): 4x4s, 2x4s and bundles of boards instead. play/load.js turns it on for a wood Project. */
let wood = false; export const armWood = (on) => { wood = !!on; };
function woodBuild(k) {
  const g = new THREE.Group(), m = new THREE.MeshLambertMaterial({ color: '#c49565' }), put = (w, h, l, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), m); o.position.set(x, y, z); o.castShadow = true; g.add(o); };
  if (k === 'posts') AT.posts.forEach(([x, y], i) => put(0.29, 0.29, 9, x * 1.4, y * 1.5, -0.3 + (i % 3) * 0.2)); else if (k === 'pipe') AT.pipe.forEach(([x, y], i) => put(0.125, 0.29, 8, x, y * 2.2, -0.5 + i * 0.12)); else if (k === 'panel') for (let i = 0; i < 4; i++) put(1.4, 0.13, 6, 0, 0.3 + i * 0.14, -0.2); else return null;
  return g;
}
function build(k) {
  if (wood) { const w = woodBuild(k); if (w) return w; }
  G ||= make(); const g = new THREE.Group(), put = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; g.add(m); return m; };
  if (k === 'posts') AT.posts.forEach(([x, y], i) => put(G.post, G.m, x, y, -0.3 + (i % 3) * 0.2)); else if (k === 'pipe') AT.pipe.forEach(([x, y], i) => put(G.stick, G.m, x, y, -0.7 + i * 0.2));
  else if (k === 'mesh') put(G.roll, G.w, 0.04, 0.83, 0.1); else if (k === 'concrete') for (let i = 0; i < 5; i++) { const m = put(G.bag, G.b, (i % 2) * 0.12 - 0.06, 0.38 * (i + 1), 0.04 * (i % 3)); m.rotation.y = (i % 2 ? 1 : -1) * 0.12; }
  else if (k === 'panel') { const f = new THREE.Group(), m = new THREE.MeshLambertMaterial({ color: '#25282a' }); for (const y of [0.3, 4.2, 4.6]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 7.8), m); b.position.y = y; f.add(b); } for (let z = -3.8; z <= 3.8; z += 0.4) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.08, 4.7, 0.08), m); b.position.set(0, 2.45, z); f.add(b); } f.position.set(0.9, 0.4, 0); f.traverse((o) => { o.castShadow = true; }); g.add(f); }      // V5: an 8 ft picket panel on edge, at his side
  else { const f = new THREE.Group(); for (const y of [0, 4]) { const m = new THREE.Mesh(G.bar, G.m); m.position.set(0, y, 0); f.add(m); } for (const z of [-2, 0, 2]) { const m = new THREE.Mesh(G.up, G.m); m.position.set(0, 2, z); f.add(m); } for (let z = -1.7; z < 2; z += 0.34) { const m = new THREE.Mesh(G.wire, G.w); m.position.set(0, 2, z); f.add(m); } f.position.set(0.15, 2.3, 0.75); f.rotation.set(0.1, PI / 2, 0); g.add(f); }      // across his back
  return g;
}
export function pileOn(person, kind, n) {
  if (themeKey().startsWith('temp')) { const m = person?.prop, e = m?.userData.ends; if (e && n) { if (!m.userData.own) { m.geometry = own(m.geometry); m.userData.own = true; } m.geometry.setDrawRange(0, e[min(e.length, n) - 1]); } kind = null; }      // temp fence: as many as he has, each player his own count. A panel is twelve feet long: fence/tempview.js draws the real one in his arms
  if (kind && kind !== 'pipe' && kind !== 'gate' && themeKey() === 'farm') kind = null;      // farm fence: what he holds is all of it, only T-posts and the gate have more on top
  if (!person) return; const now = `${kitHere()} ${themeKey()}`; if (person.pilesAs !== now) { for (const k in person.piles) person.piles[k].removeFromParent(); person.piles = null; person.pilesAs = now; }      // the kit came in, or it is another kind of fence now
  const P = person.piles ||= {}; for (const k in P) if (k !== kind || !n) P[k].visible = false; if (!kind || !n) return;
  const host = kind === 'gate' || (kind === 'panel' && !wood) ? person.obj : person.prop; if (!host) return; if (EP.point && person.prop && (kind === 'posts' || kind === 'pipe')) person.prop.traverse((m) => { if (m.geometry?.userData.ends) showN(m, min(n, kind === 'posts' ? 3 : 5)); });      // one at a time (play/aim.js): one post looks like one post
  const g = P[kind] ||= lay(arms(kind)) || build(kind); if (g.parent !== host) host.add(g); g.visible = true;
  if (kind !== 'gate' && (kind !== 'panel' || wood)) { const c = max(0, more(kind, n)); if (g.isMesh) showN(g, c); else g.children.forEach((m, i) => { m.visible = i < c; }); }
}

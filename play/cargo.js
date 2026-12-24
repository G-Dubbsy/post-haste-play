// play/cargo.js: what the material looks like, with the kit's own models (shared/kit.js): in the orange boxes, on the grass, on the
// forks, in somebody's arms, and on the truck and trailer. Every pile is one draw and shows exactly how many are left.
//
//   theme(fence.spec)            steel, wood or temp, and its colour: said once per Project (play/load.js)
//   box(k) heap(k) fork(k)       { geo, mat } or null (no kit, or a thing it has no model for: the caller draws its own)
//   arms(k)                      the pieces on top of what the body already holds (play/armful.js)
//   makeCargo({ truck, trailer }).show(spec, onTruck)      the load itself: as many of each as are still to come off
// Counted: one post, one stick, one roll, one gate, one panel, one bag a post. Never more than is there, never less, up to the size of the pile.
import * as THREE from 'three';
import { pile, repeat, whole, own, showN, whenKit, kitHere, LONG, BAG, SHEET } from '../shared/kit.js';
import { stock } from '../shared/stock.js';
import { mats } from '../actors/mats.js';
import { DECK_Y } from '../actors/trailer.js';
import { washProps } from '../actors/props.js';
import { washThings } from '../mayhem/shapes.js';

const { PI, floor } = Math, H = PI / 2, M = (x, y, z, ry = 0, rx = 0, rz = 0, s = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(s, s, s));
const LONGBAG = (cs) => BAG(cs).filter(([c]) => c.size[2] > c.size[0]), PLATE = (cs) => cs.filter((c) => c.part === 'temp-panels' && c.size[0] > 2.2 && c.size[0] < 2.8 && c.size[2] < 0.9).map((c) => [c]);
const STAND = 2, BLACK = '#565a5e', GREEN = '#3f6a4c', BROWN = '#a08478';
let T = { kind: 'steel', wash: null, key: 'steel' };
export function theme(spec = {}) { const kind = spec.farm ? 'farm' : spec.temp ? 'temp' : spec.wood ? 'wood' : 'steel', c = spec.colour, wash = kind === 'steel' ? (c === 'black' ? BLACK : c === 'green' ? GREEN : null) : kind === 'wood' && c === 'brown' ? BROWN : null; T = { kind, wash, key: `${kind}${spec.panel || spec.kind === 'panel' ? 'p' : ''}${wash || ''}`, barb: !!spec.barb, panel: !!spec.panel || spec.kind === 'panel' }; washProps(wash); washThings(kind === 'steel' ? wash : null); return T; }
export const themeKey = () => T.key;

/** n places in rows: `row` of them side by side, dx apart, each row dy higher and half a step over, a little uneven end to end. */
const rows = (n, row, dx, dy, y0, { half = true, jag = 0.12, x0 = 0, z0 = 0 } = {}) => Array.from({ length: n }, (_, i) => { const r = floor(i / row), c = i % row; return [x0 + (c - (row - 1) / 2) * dx + (half && r % 2 ? dx / 2 : 0), y0 + r * dy, z0 + (((i * 37) % 7) / 7 - 0.5) * 2 * jag]; });
const swing = (list, x, z) => list.map(([a, y, b]) => [x + b, y, z - a]);      // rows made along x, laid so the lengths run along x instead
/** Farm fence: round posts, T-posts and rails lying in rows, rolls of page wire standing up, the tube gate on its long side. The kit's posts stand up: `lie` puts them down. */
function farmStack(k, n, row, { x, y, z, along, key, jag }) {
  const ax = along === 'x', o = { key: `${key}farm` }, lie = (l, L) => l.map(([a, b, c]) => (ax ? M(x + c - L / 2, b, z - a, 0, 0, -H) : M(x + a, b, z + c - L / 2, 0, H)));
  if (k === 'posts') return [repeat('farm-post-big', lie(rows(n, row, 0.64, 0.55, y + 0.31, { jag }), 8), o), 'cloth'];
  if (k === 'pipe') return [repeat('t-post', lie(rows(n, row, 0.21, 0.17, y + 0.1, { jag }), 7), o), 'paint'];
  if (k === 'panel') return [repeat('farm-rail', rows(n, row, 0.38, 0.32, y + 0.18, { jag }).map(([a, b, c]) => (ax ? M(x + c, b, z - a) : M(x + a, b, z + c, H))), o), 'cloth'];
  if (k === 'mesh') return [repeat('farm-wire-standing', Array.from({ length: n }, (_, i) => M(x + (i % row) * 2.02, y + STAND, z + floor(i / row) * 2.02, i * 1.3)), o), 'cloth'];
  if (k === 'gate') return [repeat('farm-gate', Array.from({ length: n }, (_, i) => (ax ? M(x - 6.7, y + 0.06, z + i * 0.4, 0, -0.14) : M(x - i * 0.4, y + 0.06, z + 6.7, H, 0))), { ...o, not: null }), 'metal'];
  return null;
}
/** The six kinds, as steel, wood and temp have them. x: laid along x (boxes, grass, forks); otherwise along z. */
function stack(k, n, row, { x = 0, y = 0, z = 0, along = 'x', key = '', jag = 0.12 } = {}) {
  const t = along === 'x' ? H : 0, lay = (l) => (along === 'x' ? swing(l, x, z) : l.map(([a, b, c]) => [a + x, b, c + z])), o = { turn: t, wash: T.wash, key: `${key}${T.key}` };
  if (T.kind === 'wood') {
    if (k === 'posts') return [pile('posts-4x4', LONG, lay(rows(n, row, 0.3, 0.295, y + 0.15, { half: false, jag })), o), 'cloth'];
    if (k === 'pipe') return [pile('stringers-2x4', LONG, lay(rows(n, row, 0.3, 0.127, y + 0.07, { half: false, jag })), o), 'cloth'];
    if (k === 'panel') { const l = []; for (let b = 0; b < n; b++) for (let i = 0; i < 12; i++) l.push([(i % 6 - 2.5) * 0.465, y + 0.04 + (b * 2 + floor(i / 6)) * 0.066, ((b * 5) % 4 - 1.5) * 0.05]); return [pile('fence-boards', LONG, lay(l), { ...o, per: 12 }), 'cloth']; }
    if (k !== 'concrete' && k !== 'mesh') return null;
  }
  if (T.kind === 'temp') {
    if (k === 'posts') return [pile('temp-panels', PLATE, Array.from({ length: n }, (_, i) => [x + (i % 2) * 0.12, y + 0.06 + floor(i / row) * 0.11, z + (i % row) * 0.75]), { key: `${key}temp` }), 'metal'];
    if (k === 'panel') return [pile('temp-panels', SHEET(0.2, ['metal', 'wire'], 'body'), Array.from({ length: n }, (_, i) => [x + (i % 3 - 1) * 0.05, y + 0.12 + i * 0.15, z]), { turn: t, key: `${key}temp` }), 'wire'];
    if (k === 'mesh') return [repeat('bucket', Array.from({ length: n }, (_, i) => M(x + (i % 2) * 1.2, y, z + floor(i / 2) * 1.2)), { key: `${key}temp` }), 'cloth'];
    if (k === 'gate') return [pile('temp-panels', SHEET(0.2, ['metal', 'wire'], 'body'), Array.from({ length: n }, (_, i) => [x - 0.6 + i * 0.3, y + 3.3, z, 0, H - 0.1]), { key: `${key}tempgate` }), 'wire'];
    return null;
  }
  if (T.kind === 'farm') return farmStack(k, n, row, { x, y, z, along, key, jag });
  if (k === 'posts') return [pile('pipe-bundle', LONG, lay(rows(n, row, 0.215, 0.186, y + 0.105, { jag })), { ...o, len: 9 }), 'metal'];
  if (k === 'pipe') return [pile('top-rail', LONG, lay(rows(n, row, 0.155, 0.133, y + 0.075, { jag })), { ...o, len: stock.rail }), 'metal'];
  if (k === 'concrete') return [pile('concrete-pallet', LONGBAG, Array.from({ length: n }, (_, i) => [x + (i % row - (row - 1) / 2) * 1.37, y + 0.2 + floor(i / row) * 0.375, z + ((i * 3) % 5 - 2) * 0.03, ((i * 5) % 3 - 1) * 0.05]), { key }), 'cloth'];
  if (k === 'mesh') return [repeat('mesh-roll-standing', Array.from({ length: n }, (_, i) => M(x + (i % row) * 1.53, y, z + floor(i / row) * 1.53, i * 1.3)), { wash: T.wash, key: `${key}${T.key}` }), 'cloth'];
  if (k === 'panel') return [pile('ornamental-panels', SHEET(0.2, ['paint']), Array.from({ length: n }, (_, i) => [x + (i % 2) * 0.1, y + 0.08 + i * 0.13, z]), { turn: t, key }), 'paint'];
  if (k === 'gate') return [repeat('gate-frame', Array.from({ length: n }, (_, i) => M(x, y, z + i * 0.36, H, 0, 0).multiply(M(0, 0, 0, 0, -0.18))), { wash: T.wash, key: `${key}${T.key}` }), 'wire'];
  return null;
}
const out = (s) => (s && s[0] ? { geo: s[0], mat: mats[s[1]] } : null);
/** In an orange box, everything where it always lay (play/wrap.js looks for the mesh at 1.35, 0.15). */
const FARMAT = { posts: [-3, 0, -4.4, 4], pipe: [0, 0, 4.4, 8], mesh: [2.2, 0, -0.4, 2], gate: [0, 0, 6.1, 1], panel: [-4, 0, 0.6, 4] };
export const BOXN = { posts: 30, concrete: 30, pipe: 36, mesh: 6, gate: 2, panel: 12 };
export function box(k) {
  if (!kitHere()) return null; const n = BOXN[k], at = { posts: [-3, 0, -4.6, T.kind === 'wood' ? 5 : 6], concrete: [-5.6, 0, 0.6, 3], pipe: [0, 0, 4.9, T.kind === 'wood' ? 5 : 8], mesh: [T.kind === 'temp' ? 1 : 0.6, 0, -0.6, 2], gate: [6.4, 0, -1.6, 1], panel: [1.4, 0, 1.4, 1] }[k]; if (T.kind === 'temp' && k === 'posts') { at[2] = -5.2; at[3] = 3; } if (T.kind === 'farm') { const a = FARMAT[k]; return a ? out(stack(k, k === 'panel' ? 16 : k === 'pipe' ? 48 : n, a[3], { x: a[0], y: a[1], z: a[2], key: 'box' })) : null; }
  return out(stack(k, n, at[3], { x: at[0], y: at[1], z: at[2], key: 'box' }));
}
/** Temp fence on the trailer (play/temp.js): the panels flat with their long side along it, the feet, the buckets of clamps, the gate standing on its long edge. */
export function tempStack(k) { return !kitHere() ? null : k === 'gate' ? out([pile('temp-panels', SHEET(0.2, ['metal', 'wire'], 'body'), [[0, 3.05, 0, 0, H]], { key: 'trucktempgate' }), 'wire']) : out(k === 'panel' ? stack('panel', 30, 1, { along: 'z', key: 'truck' }) : stack(k, k === 'posts' ? 28 : 4, 2, { key: 'truck' })); }
/** Dropped on the grass: nine at the most, as before. */
export function heap(k) {
  if (!kitHere()) return null; if (T.kind === 'farm') return k === 'mesh' ? out([repeat('farm-wire-roll', Array.from({ length: 4 }, (_, i) => M(0, 0.97, i * 2 - 1)), { key: 'heapfarm' }), 'cloth']) : k === 'gate' ? out([repeat('farm-gate', [M(-6.7, 0.12, 2, 0, -H)], { key: 'heapfarm' }), 'metal']) : out(stack(k, 9, k === 'pipe' ? 5 : 4, { key: 'heap', jag: 0.5 }));
  if (k === 'mesh' && T.kind === 'steel') return out([repeat('mesh-roll-lying', Array.from({ length: 4 }, (_, i) => M(0, 0, i * 1.5 - 0.5, H)), { wash: T.wash, key: `heap${T.key}` }), 'cloth']);
  if (k === 'gate' && T.kind === 'steel') return out([repeat('gate-frame', [M(0, 0.16, 2.4, 0, -H)], { wash: T.wash, key: `heap${T.key}` }), 'wire']);
  if (k === 'concrete' && T.kind !== 'temp') return out([pile('concrete-pallet', LONGBAG, [[-0.9, 0.2, 0], [0.7, 0.2, 0.3, 1.1], [-0.2, 0.58, 0.1, 0.5], [0.9, 0.2, -1.7, 0.3], [-0.8, 0.2, 2.1, 1.4], [0.3, 0.58, -0.6, 1.7], [-1.9, 0.2, -1.2, 0.8], [2.1, 0.2, 0.9, 0.2], [0, 0.95, 0, 1]], { key: 'heap' }), 'cloth']);
  if (k === 'gate' && T.kind === 'temp') return out(stack('panel', 1, 1, { key: 'heapgate' }));      // flat on the grass, like a panel
  return out(stack(k, 9, k === 'posts' ? 4 : 5, { key: 'heap', jag: 0.5 }));
}
/** On the skid steer's forks: they run from z -0.25 to -4.3, their top at 0.17. */
export function fork(k) {
  if (!kitHere()) return null; const y = 0.18; if (T.kind === 'farm') return k === 'mesh' ? out([repeat('farm-wire-roll', [M(0, y + 0.97, -1.2), M(0, y + 0.97, -3.2), M(0, y + 2.6, -2.2), M(0, y + 0.97, -5.1)], { key: 'forkfarm' }), 'cloth']) : k === 'gate' ? out([repeat('farm-gate', [M(-6.7, y + 0.14, -1, 0, -H)], { key: 'forkfarm' }), 'metal']) : out(stack(k, k === 'pipe' ? 40 : 12, k === 'pipe' ? 10 : 4, { y, z: -2.3, key: 'fork' }));
  if (k === 'gate') return T.kind === 'steel' ? out([repeat('gate-frame', [M(0, y + 0.16, -0.2, 0, -H), M(0, y + 0.52, -0.3, 0, -H)], { wash: T.wash, key: `fork${T.key}` }), 'wire']) : null;
  if (k === 'concrete' && T.kind !== 'temp') return { ...out([pile('concrete-pallet', BAG, null, { key: 'fork', base: (c) => !(c.v.length === 48 && c.size[1] > 0.3) }), 'cloth']), at: [0, 0, -2.45] };
  if (k === 'mesh' && T.kind === 'steel') return out([repeat('mesh-roll-lying', [M(0, y, -1.1, H), M(0, y, -2.65, H), M(0, y + 1.32, -1.88, H), M(0, y, -4.2, H)], { wash: T.wash, key: `fork${T.key}` }), 'cloth']);
  return out(stack(k, k === 'panel' ? 10 : 30, k === 'posts' || k === 'pipe' ? (T.kind === 'temp' ? 3 : 10) : 2, { y, z: T.kind === 'temp' && k === 'posts' ? -3 : -2.3, key: 'fork' }));
}
/** On top of what the body holds on his shoulder (that is along z, a little back): `more` pieces of it. */
export function arms(k) {
  if (!kitHere() || T.kind === 'temp') return null; const w = T.kind === 'wood'; if (T.kind === 'farm') return k === 'pipe' ? out(stack(k, 9, 3, { along: 'z', x: 0.1, y: 0.24, z: -0.4, key: 'arm', jag: 0.3 })) : k === 'gate' ? out([repeat('farm-gate', [M(-6.7, 1.7, 0.75, 0, 0.1)], { key: 'armfarm' }), 'metal']) : null;
  if (k === 'posts') return out(stack(k, 9, 3, { along: 'z', x: 0.1, y: w ? 0.34 : 0.17, z: -0.4, key: 'arm', jag: 0.35 })); if (k === 'pipe') return out(stack(k, 9, w ? 3 : 4, { along: 'z', x: 0.08, y: w ? 0.28 : 0.13, z: -0.6, key: 'arm', jag: 0.5 }));
  if (k === 'panel' && w) return out(stack(k, 4, 1, { along: 'z', y: 0.14, z: -0.2, key: 'arm' })); if (k === 'panel') return out([pile('ornamental-panels', SHEET(0.2, ['paint']), [[0.95, 2.8, 0, 0, H]], { key: 'arm' }), 'paint']);
  if (k === 'concrete') return out([pile('concrete-pallet', LONGBAG, [1, 2, 3, 4, 5].map((i) => [(i % 2) * 0.1 - 0.05, 0.37 * i, 0.03 * (i % 3), H + (i % 2 ? 0.1 : -0.1)]), { key: 'arm' }), 'cloth']);
  if (k === 'mesh') return out([repeat('mesh-roll-lying', [M(0.04, 0.42, 0.1, 0, 0, 0, 0.56)], { wash: T.wash, key: `arm${T.key}` }), 'cloth']);
  if (k === 'gate' && !w) return out([repeat('gate-frame', [M(0.15, 2.1, 0.75, 0, 0.1)], { wash: T.wash, key: `arm${T.key}` }), 'wire']); return null;
}
/** The small stuff that rides with the pipe and the mesh: a box of fittings, a coil of tension wire (or the barbed wire), beside them in the box. */
export function beside(which) { if (!kitHere() || T.kind !== 'steel') return null; const g = which === 'fit' ? whole('fittings-box') : whole(T.barb ? 'barbed-wire' : 'tension-wire', { wash: T.barb ? null : T.wash }); return g && { geo: g, mat: mats[which === 'fit' ? 'cloth' : 'metal'] }; }

/** A mesh for one of those. */
export function lay(s) { if (!s?.geo) return null; const m = new THREE.Mesh(own(s.geo), s.mat); if (s.at) m.position.set(...s.at); m.castShadow = m.receiveShadow = true; return m; }
export { showN };

/** The load on the truck and the trailer. Pipe and posts on the rack, the pallet of concrete in the box, rolls and the gate at the front of the trailer. */
export function makeCargo({ truck, trailer }) {
  let key = '', on = {}, last = null; const g = new THREE.Group(), t = new THREE.Group(); trailer.body.add(t); let mine = null, rackPipe = null; const P = () => truck.spec, had = () => { if (mine !== truck.id) { if (rackPipe) rackPipe.visible = true; mine = truck.id; key = ''; rackPipe = truck.rackpipe; if (rackPipe) truck.body.add(g); } }; had();      // the truck in use: its rack and its box are where the load lies
  const put = (k, s, host, n) => { if (!s?.[0]) return; const m = lay(out(s)); m.userData.n = n; host.add(m); on[k] = [...(on[k] || []), m]; };
  function dress() {
    for (const l of Object.values(on)) for (const m of l) m.removeFromParent(); on = {}; key = T.key; const w = T.kind === 'wood', RK = P().rack + 0.04;
    if (T.kind === 'farm') {      // T-posts and wood posts on the rack, the rolls, the brace rails and the tube gate on the trailer
      if (rackPipe) { put('pipe', stack('pipe', 48, 10, { along: 'z', x: 1.6, y: RK, z: 3.2, key: 'truck' }), g); put('posts', stack('posts', 24, 4, { along: 'z', x: -0.5, y: RK, z: 3.2, key: 'truck' }), g); }
      put('mesh', stack('mesh', 8, 2, { x: -1.6, y: DECK_Y, z: -7.2, key: 'truck' }), t); put('panel', stack('panel', 16, 4, { along: 'z', x: 1.9, y: DECK_Y + 0.02, z: -5.5, key: 'truck' }), t); put('gate', stack('gate', 2, 1, { along: 'z', x: 3.1, y: DECK_Y, z: -2, key: 'truck' }), t);
    } else if (T.kind !== 'temp') {
      if (rackPipe) { put('pipe', stack('pipe', 30, w ? 5 : 10, { along: 'z', x: 1.72, y: RK, z: w ? 3.4 : stock.rail > 12 ? 0.4 : 3.2, key: 'truck' }), g); put('posts', stack('posts', w ? 16 : 24, w ? 4 : 5, { along: 'z', x: 0.2, y: RK, z: 3.4, key: 'truck' }), g); const p = [pile('concrete-pallet', BAG, null, { key: 'fork', base: (c) => !(c.v.length === 48 && c.size[1] > 0.3) }), 'cloth']; put('concrete', p, g); on.concrete?.[0].position.set(0, P().bed, P().bags); }
      if (!w) { put('mesh', stack('mesh', 8, 4, { x: -2.3, y: DECK_Y, z: -7.25, key: 'truck' }), t); put('gate', [repeat('gate-frame', [0, 1].map((i) => M(0.1, DECK_Y + 0.02, (T.panel ? -6.2 : -8.2) + i * 0.36, 0, -0.06)), { wash: T.wash, key: `truck${T.key}` }), 'wire'], t); }
      if (w) put('panel', stack('panel', 16, 1, { y: DECK_Y + 0.02, z: -7.0, key: 'truck' }), t); else put('panel', [pile('ornamental-panels', SHEET(0.2, ['paint']), Array.from({ length: 12 }, (_, i) => [0, DECK_Y + 2.6, -8.3 + i * 0.14, H, H]), { key: 'edge' }), 'paint'], t);
    }
    // a model that did not come: the pipe on the rack, the rolls and the gate stay as they were drawn in code
    const temp = T.kind === 'temp', rackOk = temp || !!on.pipe, deckOk = temp || !!(w ? on.panel : on.mesh && on.gate), drop = (...ks) => { for (const k of ks) { for (const m of on[k] || []) m.removeFromParent(); delete on[k]; } };
    if (!rackOk) drop('posts'); if (!deckOk) drop('mesh', 'gate'); if (rackPipe) rackPipe.visible = !rackOk; trailer.kitLoad = deckOk; trailer.load({ rolls: Math.min(6, last?.mesh || 0), gate: last?.gate || 0 }); show();
  }
  function show() { if (!last) return; for (const k in on) for (const m of on[k]) showN(m, last[k] || 0); }
  whenKit(() => { if (last) dress(); });
  return { /** The pile of one kind, to light it up (play/pick.js). */ objs: (k) => on[k] || null, /** Is there concrete on the pallet in the box? */ get pallet() { return !!on.concrete && last?.concrete > 0; }, show(spec, onTruck) { theme(spec); last = { ...onTruck }; had(); if (!kitHere()) return; if (key !== T.key) dress(); else show(); } };
}

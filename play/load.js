// play/load.js — round H: what the Project needs, the orange drop spots, the grab strip at the truck, and the helper.
//
//   const L = makeLoad({ S, yard, me, truck, trailer, world, scene, help, calm });
//   L.step(input)   fixed step, before the yard: E at the truck takes an armful, E in a spot drops it there
//   L.short(pass)   what this piece of work is still waiting for, or null      L.begin(pass)  it starts: take its stuff off the pile
//   L.hint(K)       { h, mark, loud } for the bottom line, or null
// Five kinds, counted in pieces: posts, concrete (one piece sets one post), pipe (sticks: 10 ft residential, 21 ft industrial), mesh (50 ft rolls), gate.
// Fittings, ties and wire ride with the pipe and the mesh. Any spot takes anything; the work only looks at its own spot.
import { byMachine, makeOf } from '../fence/driven.js';
import * as THREE from 'three';
import { KINDS, BOX, CAP, needs, layout } from './spots.js';
import { stock } from '../shared/stock.js';
import { pileOn, armWood } from './armful.js';
import { emit } from '../shared/bus.js';
import { wayRound, seen, straight } from '../actors/way.js';
import { E as EP, mine as myE } from '../shared/press.js';
import { WOOD, woodCount, woodIcon, woodPile, woodLook } from './woodload.js';
import { dressLoad } from './tempload.js';
import { dressFarm } from './farmload.js';
import { FIRST, openFor } from '../fence/temphands.js';
import { theme, box, heap, beside, lay as kitMesh, showN } from './cargo.js';
import { whenKit } from '../shared/kit.js';
import { makeOnHand, PILE, BED } from './onhand.js';
import { AIM } from '../fence/look.js';
import { slideOf, lineUp, middle as gateAt, slideWhy, BY_FORKS } from '../fence/slide.js';
import { nameAs, nameOf, outside } from './grabs.js';
import { middle, real, sizeAs, spot as zoneAt, TIER } from './outline.js';
import { vary } from './groove.js';
import { beatOn } from '../fence/now/grammar.js';
import { jawsAt, rigKind, rigLeft } from '../duo/drivework.js';

/** ONE SWITCH (M4): does the post pounder load itself in Calm? No: a post is set in it by hand there too, or brought. Set this to true and in Calm it always has one, off the pile. */
export const CALM_LOADS_THE_POUNDER = false;

const { hypot, sin, cos, abs, min, max, ceil, sign, PI } = Math;
export { KINDS };
/** Career, Calm: does the truck load itself and fill the orange boxes, as it did until 2026-12-30? No: he loads and hauls there too. Turn it here and nowhere else (play/shopload.js and play/careerplay.js read this one). Quick Build's Calm is always as it was. */
export const CALM_LOADS_THE_TRUCK = false;
export const ARM = { posts: [6, 12], concrete: [6, 12], pipe: stock.rail > 12 ? [3, 6] : [6, 12], mesh: [1, 2], gate: [1, 1], panel: [1, 1] };      // a tap, and piled high
const STEP = { posts: 1, concrete: 2, pipe: stock.rail > 12 ? 1 : 2, mesh: 1, gate: 1, panel: 1 }, CARRY = { posts: 'posts', concrete: 'bag', pipe: 'sticks', mesh: 'mesh', gate: 'gate', panel: 'gate' };
const WORD = { posts: 'posts', concrete: 'concrete', pipe: 'pipe', mesh: 'mesh', gate: 'the gate', panel: 'panels' }, USES = { drive: ['posts'], stringer: ['pipe'], board: ['panel'], set: ['posts', 'concrete'], rail: ['pipe'], mesh: ['mesh'], gate: ['gate'], plate: ['posts'], panel: ['panel'], base: ['posts'], tpanel: ['panel'], clamp: ['mesh'], bag: ['concrete', 'pipe'], tgate: ['gate'], fset: ['posts'], fbrace: ['panel'], fwire: ['mesh'], smesh: ['mesh'] };      // stringer, board: wood. The last five: temp fence (play/tempload.js)
const FLUNG = { posts: 3, pipe: 3, mesh: 1, concrete: 1 };      // how many of them mayhem/people.js throws itself
const FORKN = { posts: 24, concrete: 24, pipe: stock.rail > 12 ? 12 : 24, mesh: 4, gate: 1, panel: 6 };      // a bundle on the skid steer's forks
const count = (k, n) => (woodOn && woodCount(k, n)) || (k === 'gate' ? 'The gate' : k === 'panel' ? `${n} ${n === 1 ? 'panel' : 'panels'}` : k === 'mesh' ? `${n} ${n === 1 ? 'roll' : 'rolls'} of mesh` : k === 'concrete' ? `Concrete for ${n} posts` : k === 'pipe' ? `${n} sticks of pipe` : `${n} posts`);
// a wood fence puts its own words, armfuls and pictures over these (play/woodload.js); the next Project puts them back
const SKIN = [ARM, STEP, CARRY, WORD, FORKN], BASE = SKIN.map((o) => ({ ...o })), WSKIN = [WOOD.ARM, WOOD.STEP, WOOD.CARRY, WOOD.WORD, WOOD.FORKN]; let woodOn = false;
function skin(wood) { woodOn = !!wood; armWood(wood); SKIN.forEach((o, i) => { Object.assign(o, BASE[i]); if (wood) Object.assign(o, WSKIN[i]); }); }
const BACK = { post: 'posts', posts: 'posts', rail: 'pipe', sticks: 'pipe', mesh: 'mesh', bag: 'concrete', gate: 'gate' };

/** A small picture of each kind, drawn here, for the strip and over the spots. */
export function icon(kind, size = 96) {
  if (woodOn) { const w = woodIcon(kind, size); if (w) return w; }
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'), s = size / 96; g.scale(s, s); g.lineCap = 'round'; g.lineJoin = 'round';
  const steel = '#c8ced1', dark = '#3a4246';
  if (kind === 'posts') { for (let i = 0; i < 3; i++) { g.fillStyle = i === 1 ? '#dfe4e6' : steel; g.strokeStyle = dark; g.lineWidth = 3; g.fillRect(26 + i * 16, 14 + (i % 2) * 6, 12, 70); g.strokeRect(26 + i * 16, 14 + (i % 2) * 6, 12, 70); g.fillStyle = dark; g.fillRect(24 + i * 16, 10 + (i % 2) * 6, 16, 7); } }
  else if (kind === 'concrete') { g.fillStyle = '#d6c49b'; g.strokeStyle = '#6b5a3a'; g.lineWidth = 3; g.beginPath(); g.moveTo(20, 30); g.quadraticCurveTo(48, 18, 76, 30); g.lineTo(80, 78); g.quadraticCurveTo(48, 88, 16, 78); g.closePath(); g.fill(); g.stroke(); g.fillStyle = '#9a8660'; g.fillRect(30, 46, 36, 14); g.fillStyle = '#fff'; g.font = 'bold 11px Arial'; g.textAlign = 'center'; g.fillText('MIX', 48, 57); }
  else if (kind === 'pipe') { for (let i = 0; i < 3; i++) { const y = 30 + i * 16; g.fillStyle = steel; g.strokeStyle = dark; g.lineWidth = 3; g.fillRect(10, y, 76, 10); g.strokeRect(10, y, 76, 10); g.fillStyle = dark; g.beginPath(); g.ellipse(86, y + 5, 3, 5, 0, 0, PI * 2); g.fill(); } }
  else if (kind === 'mesh') { g.fillStyle = '#b3bcc0'; g.strokeStyle = dark; g.lineWidth = 3; g.beginPath(); g.arc(48, 48, 34, 0, PI * 2); g.fill(); g.stroke(); g.strokeStyle = '#6d777c'; g.lineWidth = 2; for (let r = 8; r < 34; r += 7) { g.beginPath(); g.arc(48, 48, r, 0, PI * 2); g.stroke(); } g.strokeStyle = '#d9822b'; g.lineWidth = 4; g.beginPath(); g.moveTo(14, 48); g.lineTo(82, 48); g.stroke(); }
  else if (kind === 'panel') { g.fillStyle = '#25282a'; for (const y of [22, 70]) g.fillRect(8, y, 80, 7); for (let x = 12; x < 88; x += 9) g.fillRect(x, 14, 5, 70); }      // V5: a black picket panel
  else { g.strokeStyle = dark; g.lineWidth = 5; g.strokeRect(16, 18, 64, 62); g.strokeStyle = '#8d979b'; g.lineWidth = 2; for (let k = -60; k < 70; k += 10) { g.beginPath(); g.moveTo(16 + max(0, k), 18 + max(0, -k)); g.lineTo(16 + min(64, k + 62), 18 + min(62, 62 - k)); g.stroke(); } g.fillStyle = dark; g.fillRect(74, 44, 10, 8); }
  return c;
}

/** Career, on every page: the next Project. What is on the skid steer's forks was for the last one: it stays at the shop. Answers what to say about it, '' when there was nothing. */
export function clearForks(m) { const F = m?.forks?.load; if (!F) return ''; m.forks.load = null; return F.k === 'gate' ? 'The gate on the forks went back to the shop' : `Off the forks and back to the shop: ${WORD[F.k].replace('the ', '')}, ${F.n}`; }

export function makeLoad({ S, yard, me, truck, trailer, world, scene, help = null, calm = false, duo = null, you = () => null, cargo = null, wet = () => [] }) {
  const TH = !!yard.fence.spec.temp, own = !!yard.fence.book, still = calm && !TH && (!own || CALM_LOADS_THE_TRUCK);      // TH: temp fence, where it goes from the truck straight to the fence (fence/temphands.js). The orange box is for whoever wants to bring things closer first. own: Career, where every yard keeps a book. still: Calm, nothing to haul
  // two players: the host keeps the count. The friend's own takes and drops go to the host as they happen (tell) and the host's count comes back (unpack).
  // wood puts its skin on first (and takes any earlier one off: it puts back ARM STEP CARRY WORD FORKN); temp dresses after it. Only temp touches BACK and FLUNG, so a temp Project before this one is undone there
  USES.drive = USES.drivem = yard.fence.spec.farm ? ['pipe'] : ['posts'];      // farm fence: the driven posts ride where the pipe rides
  skin(yard.fence.spec.wood); const T = yard.fence.spec.farm ? (dressLoad({ BACK, FLUNG }, false), dressFarm({ ARM, STEP, CARRY, WORD, FORKN, BACK, FLUNG })) : yard.fence.spec.temp ? dressLoad({ ARM, STEP, CARRY, WORD, FORKN, BACK, FLUNG }, true) : dressLoad({ BACK, FLUNG }, false);      // temp fence: the same kinds mean bases, sandbags, braces, clamps (play/tempload.js)
  sizeAs(TH && 'temp'); theme(yard.fence.spec);      // play/cargo.js: the kit's own steel, wood or temp pieces, once they are in
  const job = () => yard.build.pass || yard.build.what?.at?.q || yard.build.plan || null,      // what he is at, else what he stands at, else what is suggested
     keyOf = (P) => `${P.kind}:${P.side.i}:${P.run?.id ?? -1}`, host = !duo || duo.boss, offs = new Set(), tell = (d) => { if (!host) duo.ask('haul', me.on?.kind === 'loader' && me.on.tool === 'forks' ? { ...d, f: 1 } : d); } /* f: with the forks, not with his hands */, did = new Set();
  const { fence } = yard, st = me.state, { need, runNeed, padN, drvN = null, total } = needs(fence), drv = (i) => drvN?.[i].posts || 0, driving = (P) => { const k = fence.spec.farm ? 'pipe' : 'posts', had = new Set(); let n = 0; for (const s of fence.sides) for (const id of s.posts) { if (had.has(id)) continue; had.add(id); const p = fence.posts[id]; if (s.i === P.side.i && p.driven && byMachine(fence, p) === (P.kind === 'drivem')) n++; } return { [k]: n }; }, want = (P) => (P.run ? runNeed[P.run.id] : P.kind === 'plate' ? padN[P.side.i] : P.kind === 'drive' || P.kind === 'drivem' ? driving(P) : P.kind === 'set' ? { ...need[P.side.i], posts: need[P.side.i].posts - padN[P.side.i].posts - drv(P.side.i) } : need[P.side.i]), onTruck = { ...total };
  // ── The frame of a slide gate (fence/slide.js) ── it is on the trailer until a skid steer has it on its forks, and that is all there is to know: nobody can lose it. Too heavy for anybody's arms
  const SG = slideOf(fence), rigged = () => (fence.rigs?.() || []).filter((m) => m.kind === 'loader' && m.forks), rider = () => rigged().find((m) => m.forks.load?.k === 'gate') || null; let frameT = 0;
  function frameStep() {
    if (!SG) return; const V = SG.leaf; for (const m of rigged()) { m.forks.bare = true; if (V.hs === 2 && m.forks.load?.k === 'gate') { m.forks.load = null; m.forks.slip = 0; } }
    const on = V.hs !== 2 && !rider() && !frameWaits() ? 1 : 0; if (onTruck.gate !== on) { onTruck.gate = on; if (cargo) carrying(); } if (host && V.hs === 1 && (!rider() || !lineUp(fence, SG, rider()).ok) && (frameT += 1 / 60) > 1) { frameT = 0; V.hs = 0; }      // driven off again with one end on: that end comes off
  }
  if (SG) fence.frameAt = () => { const m = rider(); return m ? { on: m.carriage, kind: 'forks' } : SG.leaf.hs === 2 || frameWaits() ? null : { on: trailer.hold, kind: 'trailer', at: [-2.75, 2.1, 3.5] }; };
  // ── The drop spots: one for every 75 to 115 ft of fence, on open grass inside the line, or beside a yard too small for it ──
  const { spots, spotOf } = yard.lay || layout(fence, need, (i, s, r) => yard.spot(i, s, r), (x, z, r) => world.free(x, z, r));
  // ── Pictures: orange paint on the grass, a glow when it wants what you carry, stacks that grow and go down ──
  const spray = new THREE.MeshBasicMaterial({ color: '#ff6a10', transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -3 });
  const glowM = () => new THREE.MeshBasicMaterial({ color: '#ffa040', transparent: true, opacity: 0, depthWrite: false, toneMapped: false });
  const pile = { posts: new THREE.CylinderGeometry(0.12, 0.12, 9, 8).rotateZ(PI / 2), concrete: new THREE.BoxGeometry(1.5, 0.36, 1.0), pipe: new THREE.CylinderGeometry(0.08, 0.08, stock.rail, 8).rotateZ(PI / 2), mesh: new THREE.CylinderGeometry(0.62, 0.62, 5, 16), gate: new THREE.BoxGeometry(4, 4, 0.15), panel: new THREE.BoxGeometry(8, 0.12, 4.8) };
  const look = { posts: new THREE.MeshLambertMaterial({ color: '#c5cbce' }), concrete: new THREE.MeshLambertMaterial({ color: '#c8b48a' }), pipe: new THREE.MeshLambertMaterial({ color: '#b9c0c4' }), mesh: new THREE.MeshLambertMaterial({ color: '#a9b2b6' }), gate: new THREE.MeshLambertMaterial({ color: '#9aa4a9', transparent: true, opacity: 0.85 }), panel: new THREE.MeshLambertMaterial({ color: '#25282a' }) };
  if (woodOn) { Object.assign(pile, woodPile()); Object.assign(look, woodLook(yard.fence.spec.colour)); }
  if (T) T.look(pile, look); const pic = T ? T.icon : icon;
  const tagAt = new THREE.Vector3(), tex = {}; for (const k of KINDS) { tex[k] = new THREE.CanvasTexture(pic(k, 64)); tex[k].colorSpace = THREE.SRGBColorSpace; }
  for (const sp of spots) {
    const g = new THREE.Group(); g.position.set(sp.x, 0, sp.z); g.rotation.y = sp.h; sp.g = g; scene.add(g);
    const bw = BOX.w / 2, bd = BOX.d / 2; for (const [w, d, x, z] of [[BOX.w, 0.5, 0, bd], [BOX.w, 0.5, 0, -bd], [0.5, BOX.d, bw, 0], [0.5, BOX.d, -bw, 0]]) { const n = Math.round(max(w, d) / 2.6); for (let k = 0; k < n; k++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w > 1 ? w / n - 0.5 : w, d > 1 ? d / n - 0.5 : d).rotateX(-PI / 2), spray); m.position.set(w > 1 ? -bw + (k + 0.5) * w / n : x, 0.05, d > 1 ? -bd + (k + 0.5) * d / n : z); m.renderOrder = 2; g.add(m); } }
    sp.glow = new THREE.Mesh(new THREE.PlaneGeometry(BOX.w, BOX.d).rotateX(-PI / 2), glowM()); sp.glow.position.y = 0.06; g.add(sp.glow);
    sp.stacks = {}; KINDS.forEach((k, j) => { const list = []; const n = k === 'posts' ? 12 : k === 'concrete' ? 8 : k === 'pipe' ? 12 : k === 'mesh' ? 4 : k === 'panel' ? 8 : 2; for (let i = 0; i < n; i++) { const m = new THREE.Mesh(pile[k], look[k]); m.castShadow = true; m.visible = false; if (k === 'posts') m.position.set(-3 + (i % 3) * 0.27, 0.13 + Math.floor(i / 4) * 0.24, -5 + (i % 4) * 0.28); else if (k === 'concrete') m.position.set(-6.4 + (i % 2) * 1.6, 0.2 + Math.floor(i / 2) * 0.37, 0.6); else if (k === 'pipe') m.position.set((i % 3) * 0.4 - 0.4, 0.09 + Math.floor(i / 4) * 0.17, 4.6 + (i % 4) * 0.2); else if (k === 'mesh') m.position.set(0.6 + (i % 2) * 1.5, 2.5, -0.6 + Math.floor(i / 2) * 1.5); else if (k === 'panel') m.position.set(1.4, 0.1 + i * 0.14, 1.4); else { m.position.set(6.4, 2.05, -1.6 + i * 0.3); m.rotation.set(0, PI / 2, -0.18); } g.add(m); list.push(m); } sp.stacks[k] = list; void j; });
    sp.tags = KINDS.map((k, i) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex[k], transparent: true, depthTest: false, toneMapped: false })); s.scale.set(2.2, 2.2, 1); s.position.set((i - 2) * 2.4, 6.5, 0); s.renderOrder = 9; s.visible = false; s.onBeforeRender = (r, sc, cam) => { const d = cam.position.distanceTo(tagAt.setFromMatrixPosition(s.matrixWorld)), k = min(1, max(0.35, d / 26)); s.material.opacity = min(1, max(0, (d - 7) / 8)); s.scale.set(2.2 * k, 2.2 * k, 1); }; g.add(s); return s; });
  }
  const left = (sp, k) => sp.want[k] - sp.used[k] - sp.have[k];      // still to be brought there
  // ── You walk yourself: the material goes by the piece, and the orange box is up to you (play/onhand.js) ──
  const OH = makeOnHand(fence), foot = () => !TH && !still && !!yard.build.foot, /** The pounder holds one post, and somebody puts it there (the end of this file). Not in the older games, not for a page that plays by itself. */ byHand = () => !!fence.rig && !TH && vary.on && beatOn && EP.point && !!yard.build.foot, RK = rigKind(fence), calmPosts = () => still && byHand(), /** Calm: everything lies ready, so the posts for the pounder are all there is to pick up. */ takes = (k) => !still || k === RK, onGrass = (k) => loose.reduce((a, q) => a + (q.k === k && !L.shopAt?.(q.x, q.z) ? q.n : 0), 0), bedBy = (x, z) => byTruck(x, z, BED);
  // a corner post belongs to two sides: it is the same post whichever side he starts it from
  const pieceOf = (P, at) => { const o = OH.one(P, at); return o ? { n: o.n, key: o.cp >= 0 ? `${o.cp < 1000 ? `${P.kind === 'drivem' ? 'drive' : P.kind}:-1:-1` : keyOf(P)}:${o.cp}` : null } : { n: Object.fromEntries((USES[P.kind] || []).map((k) => [k, want(P)?.[k] || 0])), key: keyOf(P) }; };
  /** How many of a kind this piece of work can be given where it is, arms and all. */
  const reach = (P, at, k, arms = true) => { const o = at || P.side && { x: st.x, z: st.z }, box = spots[spotOf[P.side.i]]; let n = arms && arm?.k === k ? arm.n : 0; for (const sp of spots) if (sp === box || OH.gap(P, at, sp.x, sp.z) < PILE) n += sp.have[k]; for (const q of loose) if (q.k === k && OH.gap(P, at, q.x, q.z) < PILE) n += q.n; if (k === 'concrete') for (const q of wet()) if (OH.gap(P, at, q.x, q.z) < PILE) n += q.n; if (at && bedBy(o.x, o.z)) n += onTruck[k]; return n; };
  /** Lying where he works, or on the way to it. What fell off the truck further back (play/shed.js) is there for whoever goes and gets it, but the work never waits for it: then it is lost, and the crew brings more. */
  const by = (q) => !L.shopAt?.(q.x, q.z) && (!EP.point || hypot(q.x - S.truck.x, q.z - S.truck.z) < 150 || spots.some((sp) => hypot(q.x - sp.x, q.z - sp.z) < 150));
  /** Is there any left to bring? */
  const anyLeft = (k, sp) => onTruck[k] > 0 || L.rest?.[k] > 0 || arm?.k === k || trip?.k === k || L.pal?.(k)?.k === k || onForks(k) > 0 || loose.some((q) => q.k === k && by(q)) || spareAt(k, sp);
  function shortOf(P, at) { const { n, key } = pieceOf(P, at); if (key && did.has(key)) return null; for (const k of KINDS) if (n[k] && reach(P, at, k) < n[k] && anyLeft(k, spots[spotOf[P.side.i]])) return k; return null; }
  /** Host: it is used up, nearest pile first, then the box, then the truck beside it. */
  function spend(P, at, n) {
    const box = spots[spotOf[P.side.i]]; for (const k of KINDS) {
      let c = n[k] || 0; if (!c) continue; box.used[k] += c;
      for (const q of [...loose.filter((o) => o.k === k), ...(k === 'concrete' ? wet() : [])].map((o) => [OH.gap(P, at, o.x, o.z), o]).filter((o) => o[0] < PILE).sort((a, b) => a[0] - b[0]).map((o) => o[1])) { if (!c) break; const u = min(q.n, c); c -= u; if (q.use) { q.use(u); takeOff(k, u); continue; } loose = loose.filter((o) => o !== q); q.g.removeFromParent(); if (q.n > u) lay(k, q.n - u, q.x, q.z, q.h, q.id); }
      for (const sp of [box, ...spots.filter((o) => o !== box && OH.gap(P, at, o.x, o.z) < PILE)]) { const u = min(sp.have[k], c); if (u) { sp.have[k] -= u; c -= u; show(sp); } }
      if (c && at && bedBy(at.x, at.z)) { const u = min(onTruck[k], c); onTruck[k] -= u; c -= u; carrying(); }
      if (c) { L.extra += 60; yard.build.money -= 60; emit('digNote', { text: `The crew brought more ${WORD[k].replace('the ', '')}. -$60`, who: 'you' }); }      // none left anywhere: never stuck, it just costs
    } show(box);
  }
  /** The work nearest to him that these would do for: where to put an armful down. Looked up twice a second. */
  let wantT = 0, wantHit = null; function wantAt(k) { if (performance.now() - wantT > 500) { wantT = performance.now(); wantHit = null; let bd = 1e9; for (const s of yard.build.spotsNow || []) { const { n, key } = pieceOf(s.q, s); if (!n[k] || (key && did.has(key)) || reach(s.q, s, k, false) >= n[k]) continue; const d = hypot(s.x - st.x, s.z - st.z); if (d < bd) { bd = d; wantHit = s; } } } return wantHit; }
  const spare = (sp, k) => (TH || L.tidy ? sp.have[k] : max(0, -left(sp, k))), spareAt = (k, not) => spots.find((q) => q !== not && spare(q, k) > 0) || null;      // more there than it will use
  /** Taken for the posts of a side that is being set, but not in the ground yet: still lying there. */
  const waiting = (sp, only) => { let n = 0; for (const i of sp.sides) for (const driven of [false, true]) if ((did.has(`${driven ? 'drive' : 'set'}:${i}:-1`) || (driven && did.has(`drivem:${i}:-1`))) && !(driven && only)) { const s = fence.sides[i]; n += min(driven ? drv(i) : need[i].posts - drv(i), s.posts.filter((p) => fence.posts[p].state !== 'set' && !!fence.posts[p].driven === driven).length); } return n; };      // only: the ones that take concrete
  function show(sp) {
    const w = waiting(sp), wet = waiting(sp, true); for (const k of KINDS) { const list = sp.stacks[k], n = sp.have[k] + (k === 'posts' ? min(w, sp.used[k]) : k === 'concrete' ? min(wet, sp.used[k]) : 0), f = k === 'posts' ? n : k === 'concrete' ? ceil(n / 2) : n; if (sp.kit?.[k]) showN(sp.kit[k], n); else list.forEach((m, i) => { m.visible = i < min(list.length, f); }); }
    if (sp.kit?.fit) sp.kit.fit.visible = sp.have.pipe > 0; if (sp.kit?.coil) sp.kit.coil.visible = sp.have.mesh > 0;
    let i = 0; for (const [j, k] of KINDS.entries()) { const s = sp.tags[j], v = left(sp, k) > 0 && !still; s.visible = v; if (v) s.position.x = (i++ - 1) * 2.4; }
  }
  spots.forEach(show);
  // the kit is in: one mesh a kind takes over from the many, and shows exactly how many are left
  const unkit = whenKit(() => { for (const sp of spots) { sp.kit = {}; for (const k of KINDS) { const m = kitMesh(box(k)); if (!m) continue; sp.kit[k] = m; sp.g.add(m); for (const o of sp.stacks[k]) o.removeFromParent(); } for (const [q, x, z] of [['fit', -5.2, 4.2], ['coil', 3.9, 0.4]]) { const m = kitMesh(beside(q)); if (m) { m.position.set(x, 0, z); m.rotation.y = 0.3; sp.kit[q] = m; sp.g.add(m); } } show(sp); } });
  // ── Strip: big pictures at the bottom when you're at the truck ──
  const strip = document.createElement('div'); strip.id = 'grab'; strip.style.cssText = 'position:fixed;left:50%;bottom:calc(11vh + 44px);transform:translateX(-50%);display:flex;gap:10px;padding:8px 10px;border-radius:14px;background:rgba(20,24,28,.55);transition:opacity .2s;opacity:0;pointer-events:none;z-index:5';
  const tiles = KINDS.map((k) => { const d = document.createElement('div'); d.style.cssText = 'width:76px;height:76px;border-radius:10px;background:rgba(255,255,255,.12);border:3px solid transparent;display:flex;align-items:center;justify-content:center;transition:transform .15s,opacity .2s;cursor:pointer;position:relative'; const c = pic(k, 64); c.style.cssText = 'width:64px;height:64px'; d.append(c); const n = document.createElement('small'); n.style.cssText = 'position:absolute;bottom:2px;right:6px;font:700 13px Arial;color:#fff;text-shadow:0 1px 3px #000'; d.append(n); d.onpointerdown = (e) => { e.preventDefault(); e.stopPropagation(); pick = KINDS.indexOf(k); tap = true; manual = true; }; strip.append(d); return { d, n, k }; });
  document.body.append(strip);
  let gid = 0, weave = 0, shownT = 0; const picked = new Map();
  let pick = 0, tap = false, holdT = 0, arm = null, wheel = 0, loose = [], hand = 0, helperOn = false, hT = 0, trip = null, trips = { me: 0, helper: 0 }, calmFilled = false, lastE = false, manual = false, heavy = false, lastH = 0, rush = 0;
  addEventListener('wheel', (e) => { if (strip.style.opacity === '1') wheel += Math.sign(e.deltaY); }, { passive: true }); addEventListener('keydown', (e) => { if (e.code === 'KeyQ' && !e.repeat && !menu && strip.style.opacity === '1') wheel += 1; });
  /** Temp fence: how many of these can go on the fence now, less what the other one has in their arms. */
  const open = (k) => max(0, openFor(fence, k).length - (L.held?.(k) || 0));
  const grass = (k) => (foot() ? onGrass(k) : 0);      // lying by the fence already. What still lies at the shop is not there
  const nextNeed = () => { if (TH) return FIRST.find((k) => onTruck[k] > 0 && open(k) > 0) || FIRST.find((k) => onTruck[k] > 0 && spots.some((sp) => left(sp, k) > 0)) || null; const lk = yard.lacking; if (lk && onTruck[lk] > 0 && L.pal?.(lk)?.k !== lk) return lk; const P = job(); if (P && USES[P.kind]) { const sp = spots[spotOf[P.side.i]]; for (const k of USES[P.kind]) if (left(sp, k) - grass(k) > 0 && onTruck[k] > 0) return k; } const i = P ? spotOf[P.side.i] : 0; for (let j = 0; j < spots.length; j++) { const sp = spots[(i + j) % spots.length]; for (const k of KINDS) if (left(sp, k) - grass(k) > 0 && onTruck[k] > 0) return k; } return null; };      // his own box first, then the next ones along
  const wantsMost = (k) => { const P = job(), i = P ? spotOf[P.side.i] : 0; let best = null; for (let j = 0; j < spots.length; j++) { const sp = spots[(i + j) % spots.length]; if (left(sp, k) > 0) { best = sp; break; } } return best || spots[i] || spots[0]; };
  /** Close enough to the trailer in use to take something off it: a is where he is on its own measures. */
  const byTow = (a, pad = 0) => { const Q = trailer.spec; return abs(a.lx) < Q.half + 5.25 + pad && a.lz > Q.front - 4.9 - pad && a.lz < Q.back + 6.1 + pad; };
  const atTruck = (raw = false) => { if (me.on || L.busy?.() || (!raw && (st.near || L.toolNear?.()))) return false; const a = trailer.local(st.x, st.z); if (byTow(a)) return true; const s = sin(truck.state.heading), c = cos(truck.state.heading), dx = st.x - truck.state.x, dz = st.z - truck.state.z, lx = dx * c - dz * s, lz = dx * s + dz * c; return abs(lx) < truck.spec.hx + 4.6 && lz > 0 && lz < truck.spec.hz + 3.9; };
  /** The edge of the truck or the trailer you are nearest to: that is what you would be reaching into. */
  const edgeAt = () => { const a = trailer.local(st.x, st.z), on = byTow(a), o = on ? trailer.state : truck.state, c = cos(o.heading), s = sin(o.heading), dx = st.x - o.x, dz = st.z - o.z, Q = trailer.spec, W = on ? Q.half + 0.35 : truck.spec.hx + 0.25, lx = max(-W, min(W, dx * c - dz * s)), lz = max(on ? Q.front - 1.4 : 1, min(on ? Q.back + 2.6 : truck.spec.hz - 0.1, dx * s + dz * c)); return [o.x + lx * c + lz * s, o.z - lx * s + lz * c]; };
  const inSpot = (x, z, pad = 2) => spots.find((sp) => { const dx = x - sp.x, dz = z - sp.z, c = cos(sp.h), s = sin(sp.h); return abs(dx * c - dz * s) < BOX.w / 2 + pad && abs(dx * s + dz * c) < BOX.d / 2 + pad; });
  /** What one box will still take of a kind: what its fence needs and a few more. If every box is full, anything goes: never stuck with it. */
  const roomFor = (sp, k) => { const n = max(0, left(sp, k) + CAP[k]); return n || spots.some((q) => left(q, k) + CAP[k] > 0) ? n : 99; };
  const carrying = () => { trailer.load(T ? T.truck(onTruck) : { rolls: min(6, onTruck.mesh), gate: SG ? 0 : onTruck.gate }); cargo?.show(yard.fence.spec, SG ? { ...onTruck, gate: 0 } : onTruck); };
  const takeOff = (k, n) => { n = min(n, onTruck[k]); onTruck[k] -= n; carrying(); if (n) tell({ t: k, n: -n }); return n; };
  function drop(sp, k, n, who = 'you') { const wanted = left(sp, k) > 0; sp.have[k] += n; show(sp); tell({ s: spots.indexOf(sp), k, n }); emit('stack', { x: sp.x, y: 1, z: sp.z, kind: k, n, who }); if (who === 'you') { trips.me++; const back = sp.out > 0; if (back) sp.out = max(0, sp.out - n); if (wanted && !back) { /* out: taken from this box a moment ago, no money for putting it back */ yard.build.money += 5; emit('money', { amount: 5, x: sp.x, y: 2, z: sp.z }); } } else trips.helper++; }
  /** A pile on the grass that E picks up again. Both players see the same ones: the host keeps the list. */
  function heapOf(k, n) {
    const g = new THREE.Group(), list = min(n, 9), km = kitMesh(heap(k)), per = TIER.per(k); if (km) { showN(km, list); g.add(km); for (let i = 1; i < TIER.of(k, n); i++) { const m = kitMesh(heap(k)); showN(m, min(per, n - per * i)); m.position.y = i * TIER.up(k); g.add(m); } /* the shop's piles (play/shopload.js) */ } else for (let i = 0; i < (k === 'concrete' && !TH ? ceil(list / 2) : list); i++) { const m = new THREE.Mesh(pile[k], look[k]), row = k === 'posts' ? 4 : k === 'pipe' ? 3 : 2; m.castShadow = true; if (k === 'posts') m.position.set(0, 0.13 + Math.floor(i / row) * 0.22, (i % row) * 0.26 - 0.4); else if (k === 'pipe') m.position.set(0, 0.1 + Math.floor(i / row) * 0.16, (i % row) * 0.18 - 0.2); else if (k === 'concrete') { m.position.set((i % 2) * 1.1 - 0.5, 0.2 + Math.floor(i / 2) * 0.37, (i % 2) * 0.3); m.rotation.y = i * 1.3; } else if (k === 'mesh') { m.position.set(0, 0.63, i * 1.3); m.rotation.z = PI / 2; } else { m.position.y = 0.12; m.rotation.x = -PI / 2; } g.add(m); }
    return g;
  }
  /** Pointing: how much ground a pile takes, measured off the pile itself (play/outline.js knows the ones of a chain link fence). */
  const sizes = new Map(), box3 = new THREE.Box3(), at3 = new THREE.Vector3();
  const back = new THREE.Matrix4(), to0 = new THREE.Matrix4();
  function bounds(g) {
    g.updateWorldMatrix(true, true); back.copy(g.matrixWorld).invert(); box3.makeEmpty();
    g.traverse((m) => { const P = m.geometry?.attributes.position, I = m.geometry?.index, R = m.geometry?.drawRange; if (!P || (m !== g && m.userData.cage)) return; to0.multiplyMatrices(back, m.matrixWorld); const all = I ? I.count : P.count, to = min(all, R.start + R.count); for (let i = R.start; i < to; i++) box3.expandByPoint(at3.fromBufferAttribute(P, I ? I.getX(i) : i).applyMatrix4(to0)); });
    return box3.isEmpty() ? null : [box3.min.x, box3.max.x, box3.min.z, box3.max.z, max(0.12, box3.max.y)];
  }
  const inBoxes = new Map();
  function heaps() {
    const out = []; for (const [i, sp] of spots.entries()) for (const k of KINDS) {
      const L = (sp.kit?.[k] ? [sp.kit[k]] : sp.stacks[k]).filter((m) => m.visible && m.parent), key = L.map((m) => m.geometry.drawRange.count).join(), id = `${i}${k}`; if (!L.length) { inBoxes.delete(id); continue; }
      let q = inBoxes.get(id); if (q?.key !== key) { let B = null; for (const m of L) { m.updateMatrix(); const b = bounds(m), a = new THREE.Box3(new THREE.Vector3(b[0], 0, b[2]), new THREE.Vector3(b[1], b[4], b[3])).applyMatrix4(m.matrix); B = B ? B.union(a) : a; } inBoxes.set(id, q = { key, u: (B.min.x + B.max.x) / 2, v: (B.min.z + B.max.z) / 2, hx: (B.max.x - B.min.x) / 2, hz: (B.max.z - B.min.z) / 2, top: B.max.y }); }
      const s = sin(sp.h), c = cos(sp.h); out.push({ id, x: sp.x + q.u * c + q.v * s, z: sp.z - q.u * s + q.v * c, hx: q.hx, hz: q.hz, rot: sp.h, top: q.top });
    } return out;
  }
  function measure(k, n) {
    n = min(n, 4 * TIER.per(k)); const id = `${k}${n}${kitMesh(heap(k)) ? 'k' : ''}`; if (sizes.has(id)) return sizes.get(id); const o = bounds(heapOf(k, n)); sizes.set(id, o); return o;
  }
  /** A pile you see through, all thin wires or bars (page wire, iron panels), gets one thin box round it to light, not every wire: play/glow.js takes the edges of this when there is one. */
  const stick = new THREE.BoxGeometry(1, 1, 1), unseen = new THREE.MeshBasicMaterial({ visible: false });
  function cage(k, n) {
    const o = EP.point && ((fence.spec.farm && k === 'mesh') || ((TH || (real.by && !fence.spec.farm && !fence.spec.wood)) && k === 'panel')) ? measure(k, n) : null; return o && boxRound(o);
  }
  /** o: the five numbers of measure. m: a box to use again. */
  function boxRound(o, m = new THREE.InstancedMesh(stick, unseen, 12)) {
    const M = new THREE.Matrix4(), [x0, x1, z0, z1, top] = o, y0 = 0.05, X = (x0 + x1) / 2, Z = (z0 + z1) / 2, w = 0.03; let i = 0;
    const bar = (x, y, z, a, b, c) => m.setMatrixAt(i++, M.makeScale(a, b, c).setPosition(x, y, z)); for (const y of [y0, top]) { for (const z of [z0, z1]) bar(X, y, z, x1 - x0, w, w); for (const x of [x0, x1]) bar(x, y, Z, w, w, z1 - z0); } for (const x of [x0, x1]) for (const z of [z0, z1]) bar(x, (y0 + top) / 2, z, w, top - y0, w);
    m.instanceMatrix.needsUpdate = true; m.userData.cage = true; m.castShadow = false; return m;
  }
  { const s = fence.spec, kind = s.wood ? 'wood' : s.farm ? 'farm' : ''; nameAs(TH ? 'temp' : kind); real.by = kind || s.panel || s.kind === 'panel' ? measure : null; }
  /** Temp fence: the panels and the gate on the trailer get that box too, as big as what is left of the stack. */
  const deckBox = {}, deckN = {};
  function onDeck(k) {
    const g = L.deckObj?.(k) || null, m = EP.point && ((k === 'panel' && g?.length === 1) || (k === 'gate' && g?.[0].geometry.userData.ends)) ? g?.[0] : null, n = m?.geometry?.drawRange.count; if (!m || (n === deckN[k] && deckBox[k]?.parent === m)) return g;
    const o = bounds(m); if (o) { deckN[k] = n; deckBox[k] = boxRound(o, deckBox[k]); m.userData.cage = 'only'; if (deckBox[k].parent !== m) m.add(deckBox[k]); } return g;
  }
  function lay(k, n, x, z, h, id = ++gid) {
    const g = heapOf(k, n), c = cage(k, n); if (c) { g.userData.cage = true; g.add(c); }
    g.position.set(x, EP.point ? world.y?.(x, z) || 0 : 0, z); g.rotation.y = h; scene.add(g); const q = { id, k, n, g, x, z, h }; loose.push(q); return q;
  }
  // ── Point at it (?point=1, play/aim.js and play/grabs.js) ── one piece at a time off the grass, and a menu at the storage places: the orange boxes, and one orange pad beside the trailer
  let menu = null, padAt = null, padG = null, padKey = '', beds = [], bedKey = ''; const PT = EP.point ? (TH ? () => true : () => foot() || calmPosts()) : null;
  /** Temp fence: what lies on the trailer is pointed at from either side of it, where it lies (play/temp.js): the middle and half the size of its place, seen from above. */
  const DECK = { panel: [0, -2.9, 4.2, 5.2], pipe: [0, 3.72, 4.2, 0.4], posts: [2.1, 4.95, 2.1, 0.8], mesh: [2.1, 6.75, 2.1, 0.75], concrete: [-2.1, 5.7, 2.1, 1.5], gate: [-3.4, 1.7, 0.9, 0.9] };      // the first things he needs on the curb side. The gate stands along all of the road side, but he takes it by its wheel end: the rest of that side is panels
  /** The pad: on the grass or the road beside the trailer, on the side toward the house when there is room, clear of the truck's door and the machines' steps. */
  const frame = (g) => { for (const [w, d, x, z] of [[AIM.pad.w, 0.4, 0, AIM.pad.d / 2], [AIM.pad.w, 0.4, 0, -AIM.pad.d / 2], [0.4, AIM.pad.d, AIM.pad.w / 2, 0], [0.4, AIM.pad.d, -AIM.pad.w / 2, 0]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-PI / 2), spray); m.position.set(x, 0.06, z); m.renderOrder = 2; g.add(m); } };
  function pad() {
    const o = trailer.state, key = `${trailer.id}${Math.round(o.x)},${Math.round(o.z)},${Math.round(o.heading * 20)}`; if (key === padKey) return padAt; padKey = key; const steps = me.machines.filter((m) => hypot(m.state.x - o.x, m.state.z - o.z) < 45).flatMap((m) => m.doorsAt()), mid = (L.shop && L.shopMid) || yard.room?.mid || [spots[0].x, spots[0].z]; let best = null, bs = 1e9;
    for (const sd of [-1, 1]) for (const lz of [-3, -5, -1, 1.5, 4]) {
      const p = trailer.at(sd * (trailer.spec.half + 0.7 + AIM.pad.d / 2), lz), a = { x: p.x, z: p.z, h: o.heading + PI / 2, w: AIM.pad.w, d: AIM.pad.d }; let bad = 0; for (const k of [-0.5, 0, 0.5]) { const q = trailer.at(sd * (trailer.spec.half + 0.7 + AIM.pad.d + 1.4), lz + k * AIM.pad.w); if (!world.free(q.x, q.z, 0.9)) bad++; } for (const q of steps) if (outside(a, q.x, q.z) < AIM.r.machine + AIM.size) bad += 0.6;
      const s = bad * 100 + hypot(p.x - mid[0], p.z - mid[1]) + abs(lz + 3) * 0.3; if (s < bs) { bs = s; best = a; } }
    padAt = { key: 'store:truck', sp: null, ...best, tx: o.x, tz: o.z };
    if (!padG) { padG = new THREE.Group(); scene.add(padG); frame(padG); }
    padG.position.set(padAt.x, world.y?.(padAt.x, padAt.z) || 0, padAt.z); padG.rotation.y = padAt.h; return padAt;
  }
  /** At the shop: the spots at the truck itself, beside its box on either side and at the tailgate, wherever somebody can stand. */
  function bedPads() {
    const o = truck.state, W = truck.spec.hx, B = truck.spec.bags - 0.3, E = truck.spec.hz + 2.2, key = truck.id + [o.x, o.z, trailer.state.x, trailer.state.z].map((v) => Math.round(v)).join() + Math.round(o.heading * 20); if (key === bedKey) return beds; bedKey = key; for (const p of beds) p.g.removeFromParent(); const { w, d } = AIM.pad, free = (x, z) => { const q = truck.at(x, z); return world.free(q.x, q.z, 0.9); };
    beds = [['left', -(W + 0.7 + d / 2), B, PI / 2, [-1, 0, 1].filter((k) => free(-(W + 0.7 + d + 1.4), B + k * w / 2)).length > 1], ['right', W + 0.7 + d / 2, B, PI / 2, [-1, 0, 1].filter((k) => free(W + 0.7 + d + 1.4, B + k * w / 2)).length > 1], ['back', 0, truck.spec.hz + 0.3 + d / 2 + 0.2, 0, free(-W - 1.25, E) || free(W + 1.25, E)]].filter((q) => q[4]).map(([n, x, z, h]) => { const p = truck.at(x, z), g = new THREE.Group(); frame(g); g.position.set(p.x, world.y?.(p.x, p.z) || 0, p.z); g.rotation.y = o.heading + h; scene.add(g); return { key: `store:truck:${n}`, sp: null, x: p.x, z: p.z, h: o.heading + h, w, d, g }; });
    return beds;
  }
  /** What rides on the trailer, not in the truck's box or on its rack: there it lies once it is on (play/cargo.js). */
  const rides = (k) => !!TH || k === 'panel' || k === 'mesh' || k === 'gate';
  /** A closed box: bags go in over the tailgate, so only from behind it, as long as somebody can stand there. */
  const overGate = (k) => k === 'concrete' && !!truck.spec.shut && bedPads().some((p) => p.key.endsWith(':back')), behind = () => { const o = truck.state; return (st.x - o.x) * sin(o.heading) + (st.z - o.z) * cos(o.heading) > truck.spec.hz - 3; };
  /** Things go onto the truck now: at the shop, or the fence is up and he clears the yard (play/shopload.js). */
  const onto = () => L.shop || L.tidy;
  const stockAt = (p, k) => (p.sp ? p.sp.have[k] : onTruck[k]);
  // ── Who has what ── the host keeps the count of every piece. A friend takes and puts down at once on his own page and asks for it (tell); what he has in his arms and on the forks comes by itself, a moment later, and
  // on a slow line much later. Until it is here the host goes by what was asked for (hands). So no piece is nowhere, none is in two places, and it does not matter how many players there are.
  const hands = {}, rig1 = me.machines?.find?.((m) => m.kind === 'loader' && m.forks) || null, frame1 = (k) => !!SG && k === 'gate', mateOf = (no) => duo?.mates?.find((m) => m.n === no) || null;
  const onF = () => { const F = rig1?.forks.load; return F && !frame1(F.k) ? F : null; }, sayF = () => { const F = onF(); return F ? `${F.k}:${F.n}` : ''; }, sayA = (m) => `${m?.me?.c || ''}:${m?.me?.n || 0}`, bump = (o, k, n) => { o[k] = (o[k] || 0) + n; };
  /** Host: what friend no asked for since his own page last said what he has. arm, fork: { kind: pieces }. owes: he took it, and somebody else had it already (deny). k: what he picked up last. put: where he put something last. */
  function handsOf(no) { const h = hands[no] ||= { arm: {}, fork: {}, owes: {}, k: null, put: '', said: sayA(mateOf(no)), had: sayF() }, a = sayA(mateOf(no)), f = sayF(); if (h.said !== a) { h.said = a; h.arm = {}; } if (h.had !== f) { h.had = f; h.fork = {}; } return h; }
  const moved = (no, k, n, fork) => { if (!no || !n || frame1(k)) return; const h = handsOf(no); bump(fork ? h.fork : h.arm, k, n); if (n > 0) { if (fork) h.put = 'f'; else h.k = k; } };
  /** Before anything given back: what is in the arms of m (one of duo.mates), { kind: pieces }. Two kinds can look the same in somebody's arms, a gate and a panel: then what he picked up last says it. */
  const inArms = (m) => { const h = host ? handsOf(m.n) : null, c = m.me?.c, o = {}, k = m.me?.n > 0 ? (h?.k && CARRY[h.k] === c ? h.k : KINDS.find((q) => CARRY[q] === c && total[q] > 0) || KINDS.find((q) => CARRY[q] === c)) : null; if (k) o[k] = m.me.n; if (h) for (const q in h.arm) bump(o, q, h.arm[q]); return o; };
  const owed = (k, fork) => { let n = 0; if (host) for (const m of duo?.mates || []) if ((m.machine === rig1 && !!rig1) === fork) n += handsOf(m.n).owes[k] || 0; return n; };
  /** How many of a kind the others have in their arms, and how many lie on the forks, whoever drives them. */
  const others = (k) => (!duo?.mates ? L.held?.(k) || 0 : max(0, duo.mates.reduce((a, m) => a + max(0, inArms(m)[k] || 0), 0) - owed(k, false)));
  function onForks(k) { const F = onF(); let n = F?.k === k ? F.n : 0; if (host) for (const no in hands) n += handsOf(+no).fork[k] || 0; return max(0, n - owed(k, true)); }
  /** What the crew has in its hands: the helper on his way with an armful, and whoever brings posts for the pounder. */
  const withCrew = (k) => (trip?.k === k ? trip.n : 0) + (k === RK && fence.rig ? Object.values(pound.hand).reduce((a, n) => a + (n > 0 ? n : 0), 0) : 0);
  function setForks(k, n) { rig1.forks.load = n > 0 ? { k, n } : null; }
  /** Host, every step. He got off the machine before his page could say what he did with the forks: they are as he left them. */
  function reckon() {
    for (const no in hands) { const h = handsOf(+no), L1 = Object.entries(h.fork).filter((q) => q[1]).sort((a, b) => a[1] - b[1]); if (!L1.length || !rig1 || mateOf(+no)?.machine === rig1) continue; for (const [k, n] of L1) { const F = onF(); setForks(k, (F?.k === k ? F.n : 0) + n); } h.fork = {}; h.had = sayF(); }
  }
  /** Host: n of a kind that a friend put somewhere, and never had: they come off again, where he put them first. */
  function strike(k, n, put = '') {
    const F1 = ['f', () => { const F = onF(), u = F?.k === k ? min(n, F.n) : 0; n -= u; if (u) setForks(k, F.n - u); }], T1 = ['t', () => { const u = min(n, onTruck[k]); onTruck[k] -= u; n -= u; if (u) L.refresh(); }], B1 = spots.map((sp, i) => [`s${i}`, () => { const u = min(n, sp.have[k]); sp.have[k] -= u; n -= u; if (u) show(sp); }]), P1 = loose.filter((q) => q.k === k).map((q) => [`p${q.id}`, () => { const u = min(n, q.n); n -= u; less(q, u); }]);
    for (const [, go] of [T1, ...B1, ...P1, F1].sort((a, b) => (b[0] === put) - (a[0] === put))) if (n > 0) go();
  }
  /** On the ground beside whoever put it there. */
  const layBy = (k, n, x, z, h) => { const [u, v] = EP.fit?.({ k, n }, x, z, h) || [x, z]; return heapUp(k, n, u, v, h); };
  /** Both reached for the last one in the same moment: the host had it, so the friend gives it back, he and nobody else. Host: deny (n: the number of who asked, c: how many of k; k 'full': the truck took no more of what he put on, 'crew': the yard crew took what he had). Friend: lose. */
  let denied = '', heardX = null; const denials = {}, lost = {}, deny = (n, k, c = 1) => { if (!n || !(c > 0) || !EP.point || frame1(k) || !(k === 'full' || k === 'crew' || KINDS.includes(k))) return; bump(denials, `${n}:${k}`, c); if (KINDS.includes(k)) bump(handsOf(n).owes, k, c); denied = Object.entries(denials).map(([q, v]) => { const [a, b] = q.split(':'); return `${a}:${v}:${b}`; }).join(); };
  function lose(all, no = 1) {
    if (host || all == null || all === heardX) return; const first = heardX === null; heardX = all;      // first: he has only just come in. That was about what somebody with his number had before him
    const crew = all.split(',').some((q) => { const [a, v, k] = q.split(':'); return +a === no && k === 'crew' && +v > (lost.crew || 0); });
    for (const q of all.split(',')) {
      const [a, v, k] = q.split(':'); if (!k || +a !== no) continue; const n = +v - (lost[k] || 0); lost[k] = +v; if (first || n <= 0) continue;
      if (k === 'full') { emit('digNote', { text: 'The truck is full. The rest lies beside it', who: 'you' }); continue; } if (k === 'crew') continue;
      const u = arm?.k === k ? min(arm.n, n) : 0; if (u) { arm.n -= u; if (arm.n <= 0) letGo(); } const F = me.on === rig1 ? onF() : null, w = F?.k === k ? min(F.n, n - u) : 0; if (w) setForks(k, F.n - w);
      tell({ dn: [k, u, w, n - u - w] }); emit('handsFull', { x: st.x, y: 4, z: st.z, q: 0.3 }); if (u + w) emit('digNote', { text: crew ? 'The yard crew took what you had' : `Somebody got to ${u + w === 1 ? 'that one' : 'those'} first`, who: 'you' });      // the last number: he had put it somewhere already. The host takes it off there
    }
  }
  /** One more of a kind in his arms. */
  function gain(k, n = 1) { if (!arm) return carry(k, n); arm.n += n; emit('carryGrab', { x: st.x, y: 3, z: st.z, q: 0.4 }); }
  /** On the grass, joined to a pile of the same kind when it lands on one. */
  /** Set down on something else, it slides off to where it lies (play/grabs.js says where). */
  function slideIn(q, from) { if (from && hypot(from[0] - q.x, from[1] - q.z) > 0.1) q.from = { x: from[0], z: from[1], k: 0 }; }
  function slides() { for (const q of loose) if (q.from) { const F = q.from, k = min(1, F.k += 1 / 24), e = k * k * (3 - 2 * k); q.g.position.set(F.x + (q.x - F.x) * e, q.g.position.y, F.z + (q.z - F.z) * e); if (k >= 1) q.from = null; } }
  function heapUp(k, n, x, z, h) { const q = EP.point && loose.find((o) => o.k === k && hypot(o.x - x, o.z - z) < 1.5); if (!q) return lay(k, n, x, z, h); loose = loose.filter((o) => o !== q); q.g.removeFromParent(); return lay(k, q.n + n, q.x, q.z, q.h, q.id); }
  /** One off a pile: the pile stays where it is, one shorter. */
  function less(q, m = 1) { loose = loose.filter((o) => o !== q); q.g.removeFromParent(); if (q.n > m) lay(q.k, q.n - m, q.x, q.z, q.h, q.id).took = performance.now(); }
  /** An armful off a pile, or all of a small one. */
  function some(q, most) { if (q.n <= most) { lift(q); return q.n; } less(q, most); tell({ g1: q.id, k1: q.k, n1: most }); return most; }
  function fromStore(p, k) { const why = L.room(k); if (why !== true) return why; if (stockAt(p, k) <= 0) return 'none'; if (p.sp) { p.sp.have[k]--; p.sp.out = (p.sp.out || 0) + 1; show(p.sp); tell({ s: spots.indexOf(p.sp), k, n: -1 }); } else takeOff(k, 1); gain(k); return true; }
  const cap = document.createElement('div'); cap.style.cssText = 'position:absolute;left:50%;bottom:100%;transform:translate(-50%,-8px);white-space:nowrap;padding:4px 12px;border-radius:9px;background:rgba(16,20,24,.74);color:#fff;font:700 16px "Segoe UI",Arial;display:none'; strip.append(cap);
  function paintMenu() {
    if (!menu) { if (cap.style.display !== 'none') { cap.style.display = 'none'; for (const t of tiles) t.d.style.display = 'flex'; } return; } const k0 = menu.kinds[menu.i], n = stockAt(menu.p, k0); strip.style.opacity = '1'; strip.style.pointerEvents = 'auto'; cap.style.display = 'block';
    const said = `${nameOf(k0, 2).replace(/^./, (c) => c.toUpperCase())}: ${n} ${menu.p.sp ? 'in the box' : 'on the truck'}${arm?.k === k0 ? `, ${arm.n} in your arms` : ''}`; const dev = menu.dev || 'keys'; if (menu.said !== said + dev) { menu.said = said + dev; cap.innerHTML = `${said}${dev === 'touch' ? '' : `<div style="font-size:13px;font-weight:600;opacity:.8;text-align:center">Q and R choose. E takes one, hold for more. Walk off to close</div>`}`; }
    for (const t of tiles) { const i = menu.kinds.indexOf(t.k), on = i === menu.i; t.d.style.display = i < 0 ? 'none' : 'flex'; if (i < 0) continue; const c = stockAt(menu.p, t.k); t.d.style.opacity = c ? '1' : '0.3'; t.d.style.borderColor = on ? AIM.color.material : 'transparent'; t.d.style.transform = on ? 'scale(1.1)' : ''; t.d.style.boxShadow = on ? `0 0 18px ${AIM.color.material}` : ''; t.n.textContent = c ? String(c) : ''; }
  }
  const digit = (e) => { const n = /^(?:Digit|Numpad)([1-9])$/.exec(e.code)?.[1]; if (menu && n && !e.repeat && menu.kinds[n - 1]) menu.i = n - 1; }; if (EP.point) addEventListener('keydown', digit);
  const lift = (q) => { loose = loose.filter((o) => o !== q); q.g.removeFromParent(); picked.set(q.id, performance.now()); tell({ g: q.id, k1: q.k, n1: q.n }); };
  function spill(k, n, ahead = -1.6) { if (n <= 0) return; const side = ahead < 0 ? 1.4 : 0, h = st.heading; let x = st.x - sin(st.heading) * ahead + cos(st.heading) * side, z = st.z - cos(st.heading) * ahead - sin(st.heading) * side; if (EP.point) { const p = (ahead > 0 && EP.put) || EP.fit?.({ k, n }, x, z, h) || [x, z]; [x, z] = p; if (host) slideIn(heapUp(k, n, x, z, h), p.from); else tell({ p: [k, n, x, z, h] }); emit('thud', { x: st.x, y: 0.4, z: st.z, q: 0.5 }); return; } if (host) lay(k, n, x, z, h); else tell({ p: [k, n, x, z, h] }); emit('thud', { x: st.x, y: 0.4, z: st.z, q: 0.5 }); }
  const nearLoose = () => (arm || st.carry || me.on ? null : loose.find((q) => hypot(q.x - st.x, q.z - st.z) < 3.8));
  function carry(k, n) { arm = { k, n }; st.carry = CARRY[k]; st.pose = 'carry'; emit('carryGrab', { x: st.x, y: 3, z: st.z, q: 0.6 }); }
  // ── The skid steer: a whole bundle on the forks ──
  const byTruck = (x, z, pad) => { const a = trailer.local(x, z); if (byTow(a, pad)) return true; const s = sin(truck.state.heading), c = cos(truck.state.heading), dx = x - truck.state.x, dz = z - truck.state.z, lx = dx * c - dz * s, lz = dx * s + dz * c; return abs(lx) < truck.spec.hx + 4.6 + pad && lz > -pad && lz < truck.spec.hz + 3.9 + pad; };
  const forkAtTruck = (m) => { const t = m.forks.tip(); return byTruck(m.state.x, m.state.z, 6.5) || byTruck(t.x, t.z, 3.5); };
  /** A bundle: what the boxes still want of it, up to what the forks take. */
  const bundle = (k) => max(1, min(FORKN[k], spots.reduce((a, sp) => a + max(0, left(sp, k)), 0) || FORKN[k]));
  /** Too hard a turn, or a bump: half of it goes over the side and lies on the grass. */
  function slide(side) { const m = me.on, F = m?.forks; if (!F?.load) return; if (SG && F.load.k === 'gate') { emit('digNote', { text: 'Easy! The gate frame nearly went over', who: 'you' }); emit('thud', { x: m.state.x, y: 1, z: m.state.z, q: 0.5 }); return; } const k = F.load.k, n = min(F.load.n, max(1, ceil(F.load.n / 2))), t = F.tip(), h = m.state.heading, x = t.x + cos(h) * side * 4.6, z = t.z - sin(h) * side * 4.6; F.load.n -= n; if (F.load.n <= 0) F.load = null; if (host) lay(k, n, x, z, h + PI / 2); else tell({ p: [k, n, x, z, h + PI / 2] }); L.slid = (L.slid || 0) + 1; emit('thud', { x, y: 0.4, z, q: 0.9 }); emit('digNote', { text: F.load ? 'Half the load slid off the forks!' : 'The load slid off the forks!', who: 'you' }); }
  /** What to take out of this box: what the work waits for, then what can go up now. */
  const inBoxK = (sp, lk) => (lk && spare(sp, lk) > 0 ? lk : (TH && FIRST.find((q) => spare(sp, q) > 0 && open(q))) || KINDS.find((q) => spare(sp, q) > 0));
  /** The nearest place that has some of these: the truck, an orange box, a pile on the grass. */
  function from(k, p = st, man = false) {
    const a = []; if (onTruck[k] > 0 && !(man && truckAway())) { const D = TH && PT && DECK[k], q = D && trailer.at(D[0] < 0 || (!D[0] && trailer.local(p.x, p.z).lx < 0) ? -trailer.spec.half - 0.35 : trailer.spec.half + 0.35, D[1] + trailer.spec.shift), [x, z] = q ? [q.x, q.z] : PT?.() ? [pad().x, pad().z] : edgeAt(); a.push({ x, y: 5, z, text: 'Grab', off: 'off the truck' }); } for (const sp of spots) if ((TH ? sp.have[k] : spare(sp, k)) > 0) a.push({ x: sp.x, y: 3, z: sp.z, text: 'Grab', off: 'out of the orange box', sp }); for (const q of loose) if (q.k === k && by(q)) a.push({ x: q.x, y: 3, z: q.z, text: 'Pick up', off: 'off the grass', q });
    return a.reduce((b, o) => (!b || hypot(o.x - p.x, o.z - p.z) < hypot(b.x - p.x, b.z - p.z) ? o : b), null);
  }
  /** One of them is on the fence now: which box's share that was. */
  function placed(k, side) { const s0 = spots[spotOf[side.i]], sp = s0.want[k] > s0.used[k] ? s0 : spots.find((q) => q.want[k] > q.used[k]) || s0; sp.used[k]++; show(sp); tell({ us: spots.indexOf(sp), k }); }
  /** Temp fence: none of a kind left anywhere and the fence still wants some (it flew off somewhere): the crew brings more, and it costs. Never stuck. */
  let gone = 0; function stock1() { if (!host || !helperOn || (gone += 1 / 60) < 2) return; gone = 0; for (const k of KINDS) { const pk = L.pal?.(k)?.k; const n = openFor(fence, k).length; if (!n || from(k) || L.rest?.[k] > 0 || arm?.k === k || trip?.k === k || pk === k || onForks(k) > 0) continue; onTruck[k] += k === 'mesh' ? 1 : n; carrying(); L.extra += 60; yard.build.money -= 60; emit('digNote', { text: `The crew brought more ${WORD[k].replace('the ', '')}. -$60`, who: 'you' }); } }
  const L = {
    /** What stands in the orange boxes, by how it is drawn (play/loosebox.js): { id, x, z, hx, hz, rot, top }. */ heaps,
    spots, spotOf, need, total, onTruck, trips, extra: 0, gain, /** A slide gate's frame rides along: nobody loads it by hand (play/shopload.js). */ frame: !!SG,
    /** For a yard that stays as it is overnight (play/site.js): what lies in every box, with what lies about or is in his arms in the nearest one, and which pieces have had their material. */
    kept() { const H = spots.map((s) => ({ ...s.have })), add = (k, n, x, z) => { if (L.shopAt?.(x, z)) return; let b = 0; spots.forEach((s, i) => { if (hypot(s.x - x, s.z - z) < hypot(spots[b].x - x, spots[b].z - z)) b = i; }); if (hypot(spots[b].x - x, spots[b].z - z) < 300) H[b][k] += n; }; for (const q of loose) add(q.k, q.n, q.x, q.z); if (arm) add(arm.k, arm.n, st.x, st.z); if (fence.rig) for (const n of Object.values(pound.hand)) if (n > 0) add(RK, n, ...jx1); /* and what the helper and the hired men have in their hands for the pounder */ return H; }, get did() { return [...did]; }, set did(a) { did.clear(); for (const k of a) did.add(k); spots.forEach(show); },
    // ── Point at it ── what play/grabs.js and play/aim.js ask for
    get ready() { return (helperOn || L.road) && (!still || calmPosts()); }, get menu() { return menu; },
    /** Can he take one more of these? true, 'full', or 'other': there is something else in his hands. */
    /** How many of a kind one man carries at the most. */ most(k) { return ARM[k][1]; },
    room(k) { return arm ? (arm.k !== k ? 'other' : arm.n < ARM[k][1] || 'full') : st.carry ? 'other' : true; },
    /** Still on the way: he may get out, pick up what fell off and put it back (play/haul.js sets it). */ road: false, by,
    /** One that fell off lies still, its middle here (play/shed.js). */
    fell(k, x, z, h) { return lay(k, 1, ...middle({ k, n: 1 }, x, z, h), h); },
    takeOne(q) { less(q); tell({ g1: q.id, k1: q.k }); gain(q.k); return true; },
    /** The storage places: each orange box as big as it is painted, and the pad beside the trailer. */
    places() { if (!L.ready || !(foot() || PT?.())) return []; const T0 = pad(); return [...spots.map((sp, i) => ({ key: `store:${i}`, sp, x: sp.x, z: sp.z, h: sp.h, w: BOX.w, d: BOX.d, any: KINDS.some((k) => sp.have[k] > 0 && takes(k)) })), ...(still && !(onTruck[RK] > 0) ? [] : !onto() || (arm && rides(arm.k)) ? [{ ...T0, trailer: onto(), any: !TH && !L.tidy && KINDS.some((k) => onTruck[k] > 0 && takes(k) && !(SG && k === 'gate')) }] : []), ...(onto() ? bedPads().filter((p) => !overGate(arm?.k) || p.key.endsWith(':back')).map((p) => ({ ...p, any: false })) : [])]; },
    /** At the shop: where to go with this, the nearest spot for it. */
    spotFor(k = null, x = st.x, z = st.z) { const R = !!k && rides(k), P = R && PT?.() ? [pad()] : bedPads().filter((p) => !overGate(k) || p.key.endsWith(':back')), b = [...P].sort((p, q) => hypot(p.x - x, p.z - z) - hypot(q.x - x, q.z - z))[0] || trailer.state; return [b.x, 5, b.z, R ? 'Trailer' : 'Truck']; },      // temp fence: everything is taken off the trailer itself, the pad is only for putting it back
    canStore: (c) => !!BACK[c], /** Swinging a post or a pipe round: let go now and one of them flies. */ get flying() { return !!arm && (arm.k === 'posts' || arm.k === 'pipe') && !!L.swing && abs(you()?.pipe?.om || 0) > 2.4; }, /** Is Space held down? (play/aim.js) */ swing: false,
    /** Temp fence: the stacks on the trailer. deckObj: what is drawn of each (play/temp.js). */
    decks() { if (!TH || !L.ready || L.shop) return []; const s = trailer.state; return Object.entries(DECK).filter(([k]) => onTruck[k] > 0).map(([k, [x, z, a, b]]) => { const p = trailer.spot(x, z); return { k, n: onTruck[k], obj: onDeck(k), zone: { ...zoneAt(p.x, p.z, AIM.round), h: s.heading, c: cos(s.heading), s: sin(s.heading), a, b, top: 3, spot: false } }; }); }, fromDeck(k) { const why = L.room(k); if (why !== true) return why; if (onTruck[k] <= 0) return 'none'; takeOff(k, 1); gain(k); return true; },
    /** What he carries goes in the box, or back on the truck. */
    storeIn(p) {
      const k = arm ? arm.k : BACK[st.carry], n = arm ? arm.n : 1; if (!k) return 'other'; const fit = p.sp ? min(n, roomFor(p.sp, k)) : L.space ? L.space(k, n) : n;
      if (fit < n && !p.sp) emit('digNote', { text: `The truck is full${fit ? '. You still have some' : ''}`, who: 'you' }); else if (fit < n) emit('digNote', { text: `That box is full of ${WORD[k].replace('the ', '')}${fit ? '. You still have some' : ''}`, who: 'you' }); if (!fit) return true; if (p.sp) drop(p.sp, k, fit); else { onTruck[k] += fit; tell({ t: k, n: fit }); L.refresh(); emit('carryGrab', { x: st.x, y: 3, z: st.z, q: 0.5 }); }
      if (arm && fit < n) arm.n -= fit; else { arm = null; st.carry = null; st.pose = 'idle'; } return true;
    },
    openMenu(p) { const kinds = KINDS.filter((k) => stockAt(p, k) > 0 && takes(k) && !(SG && k === 'gate')); if (!kinds.length) return 'none'; const lk = pound.empty && pound.near(60) ? RK : yard.lacking, nx = lk && kinds.includes(lk) ? lk : p.sp ? null : nextNeed(); menu = { key: p.key, p, kinds, i: max(0, kinds.indexOf(nx)) }; wheel = 0; tap = false; emit('carryGrab', { x: st.x, y: 3, z: st.z, q: 0.25 }); return true; },
    closeMenu() { menu = null; },
    /** While it is open he walks as always. Q and R choose (a pad: LB and RB or the d-pad), or the mouse wheel, or a number. E or Space takes one and held down keeps taking. It closes when he walks off or points away (play/aim.js). Answers why not, when he can't take it. */
    menuStep(input) {
      const M = menu, U = input.use, A = input.act; M.dev = input.device; const turn = input.choose || sign(wheel); wheel = 0; input.alt.pressed = input.swap.pressed = false; input.run = input.runOnly ?? input.run; if (turn) M.i = (M.i + turn + M.kinds.length) % M.kinds.length;
      if (tap) M.i = max(0, M.kinds.indexOf(KINDS[pick])); const go = tap || U.pressed || A.pressed; tap = false; U.pressed = A.pressed = false; if (go) M.hold = 0; else if (M.hold == null || !(U.down || A.down)) { M.hold = null; return true; } else if ((M.hold += 1 / 60) < 0.35) return true; else M.hold -= 0.13; const w = fromStore(M.p, M.kinds[M.i]); if (w !== true) M.hold = null; return w;
    },
    /** In one of the orange boxes. */
    inBox(x, z) { return !!inSpot(x, z, 1.5); },
    /** A wheelbarrow of wet concrete tipped out in a box (mayhem/barrow.js): concrete for six posts, without the walk to the truck. 0: not in a box. -1: that box has all it needs. */
    boxTakes(x, z) { const sp = !still && inSpot(x, z, 1.5); return !!sp && left(sp, 'concrete') + CAP.concrete > 0; },
    barrow(x, z, who = 'you', most = 6) { const sp = inSpot(x, z, 1.5); if (!sp || still) return 0; const n = min(most, left(sp, 'concrete') + CAP.concrete); if (n <= 0) { if (who === 'you') emit('digNote', { text: 'That box has all the concrete it needs', who: 'you' }); return -1; } takeOff('concrete', n); drop(sp, 'concrete', n, who === 'you' ? 'you' : 'helper'); if (who === 'you') emit('digNote', { text: `Concrete for ${n} posts, wheeled in`, who: 'you' }); return n; },
    /** Auger wrap (play/wrap.js): mesh stacked in a box, within reach of a spinning bit. take: one roll is ruined, and its replacement is back on the truck. */
    meshAt(x, z, take = false) { if (yard.fence.spec.farm) return null; const q = loose.find((o) => o.k === 'mesh' && hypot(o.x - x, o.z - z) < 3.2), sp = q ? null : spots.find((o) => o.have.mesh > 0 && hypot(o.x + 1.35 * cos(o.h) + 0.15 * sin(o.h) - x, o.z - 1.35 * sin(o.h) + 0.15 * cos(o.h) - z) < 3.4); if (!q && !sp) return false; if (take && host) { if (q) { lift(q); if (q.n > 1) lay('mesh', q.n - 1, q.x, q.z, q.h); } else { sp.have.mesh--; show(sp); } L.back('mesh'); } return true; },
    /** One more of them on the truck: the one that was out is scrap. */
    back(k) { if (!host) return; onTruck[k]++; carrying(); },
    get arm() { return arm; }, get trip() { return trip; }, get loose() { return loose; }, get strip() { return strip.style.opacity === '1'; },
    word: (k) => WORD[k],
    // ── At the shop (play/shopload.js) ── shop: is there loading going on. shopAt(x, z): is that at the shop. space(k, n): how many of them the truck still takes. The host puts the piles there
    /** The fence is up: what is left lying goes on the truck. cart(true): the wheelbarrow he is pushing as well, cart(): could it from here. */ tidy: false, cart: null,
    shop: false, shopAt: null, shopMid: null, space: null, close: (pad = 1.5) => byTruck(st.x, st.z, pad) && (!overGate(arm?.k) || !onto() || behind()), /** What is in his arms goes on the truck from here. */ get onIt() { return onto() && !!arm && !me.on && L.close() && (!L.space || L.space(arm.k, 1) > 0); }, stock: (k, n, x, z, h) => lay(k, n, x, z, h), more(q, n) { loose = loose.filter((o) => o !== q); q.g.removeFromParent(); lay(q.k, q.n + n, q.x, q.z, q.h, q.id); }, fewer: (q, n) => less(q, n),
    /** Temp fence, a hired man (play/gang.js): the nearest place that has some, and taking up to n of them there. Only the host asks. The bucket of clamps stays where it is, he takes a pocketful. */
    men: !TH ? null : { from: (k, p) => from(k, p, true), back(k, n) { if (k !== 'mesh') { onTruck[k] += n; carrying(); } }, used: (k, side) => { if (k !== 'mesh') placed(k, side); }, take(k, n, p) { const a = from(k, p, true); if (!a) return 0; if (k === 'mesh') return 12; n = min(n, ARM[k][1]); if (a.q) { n = min(n, a.q.n); less(a.q, n); } else if (a.sp) { n = min(n, a.sp.have[k]); a.sp.have[k] -= n; show(a.sp); } else n = takeOff(k, n); return n; } },
    /** Temp fence: what is in his arms, for duo/tempwork.js. use: one of them is on the fence now. next: what to fetch, and the nearest place that has it. */
    hold: !TH ? null : {
      get k() { return arm?.k || null; }, get n() { return arm?.n || 0; }, get word() { return arm ? WORD[arm.k].replace('the ', '') : ''; }, get say() { return arm ? T.count(arm.k, arm.n) : ''; },
      use(k, side) { if (k === 'mesh' || !arm || arm.k !== k) return; arm.n--; placed(k, side); if (arm.n <= 0) arm = null; },      // a bucket of clamps lasts
      back(s) { if (arm) { s.carry = CARRY[arm.k]; s.pose = 'carry'; } },
      next() { for (const k of FIRST) { if (!open(k)) continue; const a = from(k); if (a) return { ...a, k, say: T.name(k), text: `${a.text} the ${WORD[k].replace('the ', '')} ${a.off}` }; } return null; },
    },
    /** What this piece of work still waits for at its spot: the first kind short, or null. None of it left anywhere: null, and the crew brings more when it starts (begin). */
    short(P, at = null) { if (TH || !P || !USES[P.kind] || still || (P.kind === 'drivem' && byHand())) return null; if (foot()) return shortOf(P, at); if (did.has(keyOf(P))) return null; const sp = spots[spotOf[P.side.i]], n = want(P); for (const k of USES[P.kind]) if (sp.have[k] < n[k]) { if (onTruck[k] > 0 || L.rest?.[k] > 0 || arm?.k === k || trip?.k === k || L.pal?.(k)?.k === k || onForks(k) > 0 || loose.some((q) => q.k === k && by(q)) || spareAt(k, sp)) return k; }
      return null; },
    /** It starts: its own stuff comes off the pile. */
    begin(P, at = null) { if (TH || !P || !USES[P.kind]) return; const mach = P.kind === 'drivem' && byHand(); /* that post was counted when it went into the pounder */ if (foot() || at) { const { n, key } = pieceOf(P, at); if (!key || did.has(key)) return; did.add(key); const cp = key.split(':')[3]; tell({ b: [P.kind, P.side.i, P.run?.id ?? -1, cp === undefined ? -1 : +cp, at?.x ?? 0, at?.z ?? 0] }); if (host && !still && !mach) spend(P, at, n); return; } if (mach) return; const key = keyOf(P); if (did.has(key)) return; did.add(key); tell({ b: [P.kind, P.side.i, P.run?.id ?? -1] }); const sp = spots[spotOf[P.side.i]], n = want(P); if (host && !still) for (const k of USES[P.kind]) if (sp.have[k] < n[k]) { sp.have[k] = n[k]; L.extra += 60; yard.build.money -= 60; emit('digNote', { text: `The crew brought more ${WORD[k]}. -$60`, who: 'you' }); }      // none left anywhere: never stuck, it just costs
      for (const k of USES[P.kind]) { const u = min(sp.have[k], n[k]); sp.have[k] -= u; sp.used[k] += u; } show(sp); },
    /** Is there a wheelbarrow with wet concrete near enough to him to set posts from? */
    get mixNear() { return foot() && wet().some((q) => hypot(q.x - st.x, q.z - st.z) < PILE); },
    /** An armful goes down on the grass beside him when he starts work: from there it counts. */
    get armful() { return (foot() || !!PT?.()) && !!arm; }, putDown() { if (!(foot() || PT?.()) || !arm) return; const a = arm; arm = null; st.carry = null; st.pose = 'idle'; holdT = -1; spill(a.k, a.n); },
    /** He came to the next bay of a stretch, or the machine to its next post: what is it short of there? null: it is taken off the pile, carry on. */
    feed(P, at) { if (P.kind === 'drivem' && byHand()) { L.begin(P, at); return null; } if (!foot() || !(P.kind === 'board' || P.kind === 'stringer' || P.kind === 'drivem')) return null; const k = shortOf(P, at); if (!k) L.begin(P, at); return k; },
    /** A stretch came back down (fence/passes/down.js): what hung on it goes back to its box, so it can always be put up again. Everybody forgets it was begun, the host moves the count. */
    returned(run) {
      const i = run.side, sp = spots[spotOf[i]], n = runNeed[run.id]; for (const key of [...did]) { const [kind, side, id, cp] = key.split(':'); if (Number(side) !== i || Number(id) !== run.id) continue; did.delete(key); const m = cp === undefined ? n : OH.unit(kind) || {}; if (host) for (const k of USES[kind] || []) { const u = min(sp.used[k], m[k] || 0); sp.used[k] -= u; sp.have[k] += u; } } show(sp);
    },
    /** The run in the truck is over and the machine is off: the crew can start bringing things. */
    start() { helperOn = true; if (still && host && !calmFilled) { /* the host's page alone: everybody else's hears the count from it */ calmFilled = true; for (const sp of spots) for (const k of KINDS) { const n = takeOff(k, left(sp, k)); sp.have[k] += n; show(sp); } } },
    step(input) {
      if (host) reckon(); frameStep(); jaws(input);
      if (EP.point) { slides(); if (padG) padG.visible = hypot(trailer.state.x - padAt.tx, trailer.state.z - padAt.tz) < 1.5 && (onto() ? !!arm && rides(arm.k) : !TH || !!arm); for (const p of beds) p.g.visible = onto() && (!TH || !arm); }
      const U = input.use, busy = st.busy || yard.working || !!st.path, ok = !me.on && !busy && (helperOn || L.road) && (!still || calmPosts()), m = you()?.mode;
      // knocked over: the mayhem throws what was in his hands, the rest of the armful lies where he went down
      const lent = !!yard.build.lent; if (arm && ((!lent && st.carry !== CARRY[arm.k]) || m === 'floppy' || m === 'inHole')) { const n = arm.n - (FLUNG[arm.k] || 0); if (st.carry === CARRY[arm.k]) st.carry = null; spill(arm.k, n); arm = null; }
      if (arm && (arm.k === 'mesh' || arm.k === 'gate') && input.honk?.pressed && !L.goose?.()) input.honk.pressed = false;      // no second man on this one
      if ((shownT -= 1 / 60) <= 0) { shownT = 0.4; for (const r of fence.runs) if (r.dn === 2 && !offs.has(r.id)) { offs.add(r.id); L.returned(r); } else if (r.dn !== 2) offs.delete(r.id); for (const sp of spots) show(sp); }
      // a pile at your feet comes first, then the truck
      const at = busy || PT?.() ? null : EP.on ? loose.find((q) => myE('loose:' + q.id)) || null : nearLoose(); if (at && U.pressed) { const n = some(at, L.shop ? ARM[at.k][0] : max(ARM[at.k][1], 12)); carry(at.k, n); holdT = L.shop ? 0 : -1; U.pressed = false; }
      // the strip: by itself, near the truck, with empty hands
// on the skid steer: E sets the bundle down in a box, puts it back on the truck, or scoops a pile up off the grass
      const FK = me.on?.kind === 'loader' && me.on.tool === 'forks' && !me.hopping && (helperOn || L.shop) && (!still || SG) && !busy && !L.tied?.() ? me.on : null, F = FK?.forks, tipF = F?.tip(); if (F) F.onSlide = slide;
      if (SG && F?.load?.k === 'gate') { if (U.pressed && forkAtTruck(FK) && !lineUp(fence, SG, FK).ok) { F.load = null; U.pressed = false; emit('carryGrab', { x: st.x, y: 3, z: st.z, q: 0.6 }); } }      // back on the trailer. Anywhere else E is for getting off, and it stays on the forks
      else if (F?.load && U.pressed) { const k = F.load.k, sp = inSpot(tipF.x, tipF.z, 2.5) || inSpot(st.x, st.z, 1); if (sp) { const fit = min(F.load.n, roomFor(sp, k)); U.pressed = false; if (fit) { drop(sp, k, fit); F.load.n -= fit; if (F.load.n <= 0) F.load = null; emit('thud', { x: tipF.x, y: 0.4, z: tipF.z, q: 0.7 }); } else emit('digNote', { text: `That box is full of ${WORD[k].replace('the ', '')}`, who: 'you' }); } else if (forkAtTruck(FK)) { const fit = L.space ? L.space(k, F.load.n) : F.load.n; U.pressed = false; if (fit < F.load.n) emit('digNote', { text: `The truck is full${fit ? '. The rest is still on the forks' : ''}`, who: 'you' }); if (fit) { onTruck[k] += fit; tell({ t: k, n: fit }); F.load.n -= fit; if (F.load.n <= 0) F.load = null; L.refresh(); emit('carryGrab', { x: st.x, y: 3, z: st.z, q: 0.5 }); } } }
      else if (F && !F.load && U.pressed) { const q = loose.find((o) => hypot(o.x - tipF.x, o.z - tipF.z) < 5.5); if (q) { F.load = { k: q.k, n: some(q, max(FORKN[q.k], 24)) }; U.pressed = false; emit('carryGrab', { x: tipF.x, y: 2, z: tipF.z, q: 0.6 }); } }
      const forkNear = !!F && !F.load && !L.shop && forkAtTruck(FK) && (!still || onTruck.gate > 0);      // calm: everything lies ready, but the frame of a slide gate still comes on the forks
      const near = forkNear || (!PT?.() && !L.shop && ok && !at && !arm && !st.carry && (EP.on ? myE('strip') : atTruck())); strip.style.opacity = near ? '1' : '0'; strip.style.pointerEvents = near ? 'auto' : 'none';
      if (near) {
        if (!lastE) manual = false; if (!manual) { const k = SG && forkNear && onTruck.gate && (still || SG.leaf.rb === 15) ? 'gate' : nextNeed(); if (k) pick = KINDS.indexOf(k); } lastE = true;      // what you need next, until you pick something else
        const turn = sign(wheel) || (input.device === 'pad' ? input.choose || 0 : 0); wheel = 0; if (turn) { pick = (pick + turn + KINDS.length) % KINDS.length; manual = true; }
        tiles.forEach((t, i) => { const want = spots.some((sp) => left(sp, t.k) > 0) && onTruck[t.k] > 0; t.d.style.opacity = want ? '1' : '0.3'; t.d.style.borderColor = i === pick ? '#ffb02e' : 'transparent'; t.d.style.transform = i === pick ? 'scale(1.1)' : ''; t.d.style.boxShadow = i === pick ? '0 0 18px #ffb02e' : ''; t.n.textContent = onTruck[t.k] ? String(onTruck[t.k]) : ''; });
        if ((U.pressed || tap) && onTruck[KINDS[pick]] > 0) { const k = KINDS[pick]; if (forkNear) { F.load = { k, n: takeOff(k, bundle(k)) }; emit('carryGrab', { x: st.x, y: 3, z: st.z, q: 0.8 }); holdT = -1; } else if (SG && k === 'gate') emit('digNote', { text: BY_FORKS, who: 'you' }); else { carry(k, takeOff(k, ARM[k][0])); holdT = tap ? -1 : 0; } U.pressed = false; tap = false; }
      } else if (!menu) { lastE = false; tap = false; wheel = 0; } if (PT?.()) { if (menu && (busy || me.on || !ok)) menu = null; paintMenu(); }
      if (arm && L.shop && holdT >= 0 && U.down && !PT?.()) { const q = (holdT += 1 / 60) > 0.35 && arm.n < ARM[arm.k][1] && (hand += 1 / 60) > 0.3 && loose.find((o) => o.k === arm.k && hypot(o.x - st.x, o.z - st.z) < 5); if (q) { hand = 0; arm.n += some(q, min(STEP[arm.k], ARM[arm.k][1] - arm.n)); emit('carryGrab', { x: st.x, y: 4, z: st.z, q: 0.4 }); } }      // off the pile at the shop
      else if (arm && holdT >= 0 && U.down) { holdT += 1 / 60; if (holdT > 0.35 && arm.n < ARM[arm.k][1] && onTruck[arm.k] > 0 && (hand += 1 / 60) > 0.3) { hand = 0; arm.n += takeOff(arm.k, min(STEP[arm.k], ARM[arm.k][1] - arm.n)); emit('carryGrab', { x: st.x, y: 4, z: st.z, q: 0.4 }); } } else holdT = -1;
      // piled high: slower, a sway, and a hard turn or a run sends the top ones over the lawn
      const big = !!arm && arm.n > ARM[arm.k][0] && !me.on; if (big) { const k = (arm.n - ARM[arm.k][0]) / max(1, ARM[arm.k][1] - ARM[arm.k][0]); st.heavy = 1 - 0.28 * k; heavy = true; weave += 1 / 60; if (hypot(input.mx, input.my) > 0.2) input.mx = max(-1, min(1, input.mx + sin(weave * 3.1) * 0.3 * k)); } else if (heavy) { heavy = false; st.heavy = 0; }
      if (big) { let dh = st.heading - lastH; dh = Math.atan2(sin(dh), cos(dh)); rush = input.run && st.speed > 6 ? rush + 1 / 60 : max(0, rush - 1 / 30); if ((abs(dh) * 60 > 4.2 && st.speed > 4.5) || rush > 1.1) { const n = arm.n - ARM[arm.k][0]; arm.n = ARM[arm.k][0]; rush = 0; spill(arm.k, n); emit('digNote', { text: 'The top ones went over!', who: 'you' }); } }
      lastH = st.heading;
      // E with an armful: into a spot it goes, anywhere else it goes down on the grass where you can pick it up again
      if (PT?.() && U.pressed && !busy && !me.on && L.flying) { const { k, n } = arm; arm = null; if (n > 1) spill(k, n - 1); st.armful = 0; }      // and mayhem/index.js throws the one
      else if (arm && U.pressed && !busy && !me.on) {
        const sp = PT?.() ? null : inSpot(st.x, st.z), fit = sp ? min(arm.n, roomFor(sp, arm.k)) : 0; U.pressed = false;
        if (sp && fit < arm.n) { if (fit) drop(sp, arm.k, fit); arm.n -= fit; emit('digNote', { text: `That box is full of ${WORD[arm.k].replace('the ', '')}${fit ? '. You still have some' : ''}`, who: 'you' }); }      // the rest stays in your arms
        else if (L.onIt) L.storeIn({ sp: null });      // at the shop: anywhere beside the truck will do
        else { st.carry = null; st.pose = 'idle'; if (sp) drop(sp, arm.k, arm.n); else if (!PT?.() && atTruck()) { onTruck[arm.k] += arm.n; tell({ t: arm.k, n: arm.n }); L.refresh(); emit('carryGrab', { x: st.x, y: 3, z: st.z, q: 0.5 }); } else spill(arm.k, arm.n, 1.8); arm = null; }
      }
      // empty hands in a box with more than it needs: pick some up again, what the work is waiting for first
      if (!PT?.() && !arm && !st.carry && U.pressed && !me.on && !busy && helperOn && (EP.on ? myE('spare') : !st.near && !L.toolNear?.())) { const sp = inSpot(st.x, st.z, 1), lk = yard.lacking, k = sp && inBoxK(sp, lk); if (k) { const n = min(spare(sp, k), ARM[k][TH ? 0 : 1]); sp.have[k] -= n; show(sp); tell({ s: spots.indexOf(sp), k, n: -n }); carry(k, n); U.pressed = false; } }
      // the mayhem's own things carried into a spot count too: a post, a roll, a bag
      if (!PT?.() && !arm && st.carry && BACK[st.carry] && U.pressed && !me.on && !busy && helperOn) { const sp = inSpot(st.x, st.z, 1); if (sp) { const k = BACK[st.carry], n = st.carry === 'posts' ? 3 : st.carry === 'sticks' ? 3 : 1; U.pressed = false; st.carry = null; st.pose = 'idle'; drop(sp, k, n); } }
      // glow: the spot that wants what you hold
      const want = arm ? wantsMost(arm.k) : null; for (const sp of spots) { const m = sp.glow.material; m.opacity += (((sp === want) ? 0.22 + 0.12 * sin(performance.now() / 160) : 0) - m.opacity) * 0.2; }
      st.armful = arm && !lent ? arm.n : 0; if (TH && !L.shop) stock1(); pileOn(me.person, lent ? null : T ? T.arm(arm?.k) : arm?.k, arm?.n); if (helperOn && !still && host) helper();
    },
    /** For play/pick.js: a pile on the grass, the truck, a box with more than it needs. */
    choices() {
      if (PT?.() || !(helperOn || L.shop) || still || me.on || arm || st.carry || st.busy || yard.working || st.path) return []; const O = [], lk = yard.lacking, bare = (k) => WORD[k].replace('the ', '');
      for (const q of loose) if (hypot(q.x - st.x, q.z - st.z) < 3.8) O.push({ key: `loose:${q.id}`, x: q.x, z: q.z, y: 2.4, r: 0.8, w: q.k === lk ? -2 : 1.5, say: `Pick up the ${bare(q.k)}${L.shop ? '' : ' off the grass'}`, obj: q.g, ...(L.shop ? { more: [['hold E', 'pile on more']] } : null) }); if (L.shop) return O;
      if (atTruck(true) && KINDS.some((k) => onTruck[k] > 0)) { const k0 = manual && lastE ? KINDS[pick] : nextNeed() || KINDS[pick], k = onTruck[k0] > 0 ? k0 : KINDS.find((q) => onTruck[q] > 0), [x, z] = edgeAt(); if (lastE || k !== KINDS[pick]) { if (!manual) pick = KINDS.indexOf(k); } O.push({ key: 'strip', x, z, y: 5, w: lk && onTruck[lk] > 0 ? 0 : 2, say: onTruck[KINDS[pick]] > 0 ? `Take ${bare(KINDS[pick])} off the truck` : `No ${bare(KINDS[pick])} left. Pick another`, more: [['wheel', 'other material'], ['hold E', 'pile on more']], obj: cargo?.objs?.(KINDS[pick]) || null, bare: true }); }
      const sp = inSpot(st.x, st.z, 1), sk = sp && inBoxK(sp, lk); if (sk) O.push({ key: 'spare', x: sp.x, z: sp.z, y: 3.4, r: 3, w: sk === lk ? -2 : 5, say: `Take ${TH ? '' : 'the spare '}${bare(sk)} out of the box`, obj: sp.kit?.[sk] || null });
      return O;
    },
    hint(K) {
      const ph = helperOn && poundHint(K); if (ph) return ph; if (!helperOn || still) return null; const P = job(), lack = yard.lacking;
      if (TH && arm && !me.on) { if (yard.build.pass) return null; const t = yard.tell(K); return { h: `${t?.text || ''} &nbsp; ${K('E', ((it) => (atTruck() ? `put ${it} back` : inSpot(st.x, st.z) ? `leave ${it} in the box` : `put ${it} down`))(arm.n === 1 ? 'it' : 'them'))}`, mark: t?.mark || null, loud: false }; }
      if (arm && foot()) {
        const at = me.on ? null : yard.build.what?.at, it = arm.n === 1 ? 'it' : 'them', w = WORD[arm.k].replace('the ', ''), inn = inSpot(st.x, st.z), E = K('E', atTruck() ? `put ${it} back` : inn ? `leave ${it} in the box` : `put ${it} down`), bare = (k) => WORD[k].replace('the ', '');
        if (at?.pt && !at.stop && !at.lack) { const s = at.pt.say || yard.build.sayOf?.(at.q) || 'Get to work here'; return { h: `${K('Space', s[0].toLowerCase() + s.slice(1))} &nbsp; ${E}`, mark: null, loud: true }; }
        if (at?.pt && at.lack && at.lack !== arm.k) { const a = from(at.lack); return { h: `${bare(at.lack)[0].toUpperCase()}${bare(at.lack).slice(1)} needed here too &nbsp; ${E}`, mark: a ? [a.x, a.y, a.z, bare(at.lack)[0].toUpperCase() + bare(at.lack).slice(1)] : null, loud: false }; }
        if (at?.pt && at.lack) return { h: `It takes more than that. ${E} and get the rest`, mark: null, loud: false };
        const s = wantAt(arm.k), sp = wantsMost(arm.k), box = !s && left(sp, arm.k) > 0; return { h: `${arm.n > ARM[arm.k][0] ? 'Piled high! ' : ''}${w[0].toUpperCase()}${w.slice(1)}: to the fence, or the orange box &nbsp; ${E}`, mark: s ? hypot(s.x - st.x, s.z - st.z) > 6 ? [s.x, 3, s.z, 'Needed here'] : null : box ? [sp.x, 3, sp.z, 'Orange box'] : null, loud: false };
      }
      if (arm) { const sp = wantsMost(arm.k), d = hypot(sp.x - st.x, sp.z - st.z), inn = inSpot(st.x, st.z); if (inn && !roomFor(inn, arm.k)) return { h: `This box has enough ${WORD[arm.k].replace('the ', '')}`, mark: inn === sp ? null : [sp.x, 3, sp.z, 'Drop here'], loud: true }; return { h: inn ? K('E', 'Drop it in the box') : arm.n > ARM[arm.k][0] ? 'Piled high! Into the orange box' : `${WORD[arm.k][0].toUpperCase()}${WORD[arm.k].slice(1)}: into the orange box`, mark: d > 6 ? [sp.x, 3, sp.z, 'Drop here'] : null, loud: !!inn };  }
      const nl = nearLoose(); if (nl && !yard.working) return { h: K('E', `Pick up the ${WORD[nl.k].replace('the ', '')}`), loud: true };
      if (strip.style.opacity === '1') return { h: `${K('E', 'Grab')} &nbsp; ${K('hold E', 'pile on more')} &nbsp; ${K('wheel', 'change')}`, loud: false };
      if (lack && foot()) { const pk = L.pal?.(lack), a = from(lack), w = WORD[lack].replace('the ', ''); if (pk?.k === lack) return { h: `${pk.name} is bringing the ${w}`, loud: false }; if (a) return { h: me.on ? `${K('E', 'Get off')} and get the ${w} ${a.off}` : `${w[0].toUpperCase()}${w.slice(1)} next: grab ${lack === 'gate' ? 'it' : 'some'} ${a.off}`, mark: [a.x, a.y, a.z, w[0].toUpperCase() + w.slice(1)], loud: true }; }
      if (lack && !onTruck[lack] && onForks(lack) > 0 && me.on !== rig1) { const w = WORD[lack].replace('the ', ''); return { h: `${w[0].toUpperCase()}${w.slice(1)} next: on the skid steer's forks`, mark: [rig1.state.x, 6, rig1.state.z, 'On the forks'], loud: true }; }
      const pk = lack && L.pal?.(lack); if (pk && pk.k === lack) return { h: `${pk.name} is bringing the ${WORD[lack]}`, loud: false };
      if (lack && P && !onTruck[lack] && spareAt(lack, spots[spotOf[P.side.i]])) { const q = spareAt(lack, spots[spotOf[P.side.i]]), inn = inSpot(st.x, st.z, 1) === q; return { h: inn ? K('E', `Pick up the spare ${WORD[lack]}`) : `Bring ${WORD[lack]} from the other orange box`, mark: inn ? null : [q.x, 3, q.z, `Spare ${WORD[lack]}`], loud: true }; }
      const ly = lack && !onTruck[lack] && loose.find((q) => q.k === lack && by(q)); if (ly) return { h: `Go and pick up the ${WORD[lack].replace('the ', '')}`, mark: [ly.x, 3, ly.z, 'On the grass'], loud: true };
      if (lack && P) { const r = trailer.rear(); return { h: me.on ? `${K('E', 'Get off')} and bring ${WORD[lack]} to the orange box` : `Bring ${WORD[lack]} to the orange box`, mark: [r.x, 5, r.z, 'Truck'], loud: true }; }
      // two players, nothing ready for you: you're the one who hauls (never what the other one is already carrying)
      if (duo && !P && !me.on) { const k = nextNeed(), pk = L.pal?.(k); if (k && (!pk || pk.k !== k)) { const r = trailer.rear(); return { h: foot() || TH ? `Bring ${WORD[k]} from the truck` : `Bring ${WORD[k]} to the orange box`, mark: [r.x, 5, r.z, 'Truck'], loud: false }; } }
      return null;
    },
    /** On the skid steer: what the forks can do here. */
    forkHint(K) {
      const m = me.on; if (m?.kind !== 'loader' || m.tool !== 'forks' || !(helperOn || L.shop) || (still && !SG)) return null; const F = m.forks, t = F.tip(), UD = K('Space', F.up ? 'forks down' : 'forks up');
      if (onto() && F.load && !frame1(F.load.k)) return { h: forkAtTruck(m) ? K('E', 'Put it on the truck') : `${(T ? T.count : count)(F.load.k, F.load.n)} on the forks. Easy on the turns`, mark: L.spotFor(F.load.k, m.state.x, m.state.z), loud: forkAtTruck(m) };
      if (SG && F.load?.k === 'gate') { const o = lineUp(fence, SG, m), why = SG.leaf.rb !== 15 ? 'The rollers go on the posts first. Keep it on the forks' : slideWhy(fence, SG, 'shang'), c = gateAt(fence, SG); return { h: forkAtTruck(m) && !o.ok ? `${K('E', 'Put it back on the trailer')} &nbsp; or drive the frame to the orange outline` : why || (duo && yard.build.ctx?.hands?.(c, 40) ? `Hold it there: whoever is on foot guides it on. Or ${K('E', 'Get off')} and do it yourself` : `${K('E', 'Get off')} and guide it onto the rollers`), mark: o.ok ? null : [c.x, 6, c.z, 'The gate goes here'], loud: !why }; }
      if (F.load) { const k = F.load.k, w = WORD[k].replace('the ', ''), sp = wantsMost(k), inn = inSpot(t.x, t.z, 2.5) || inSpot(st.x, st.z, 1); if (inn) return roomFor(inn, k) ? { h: K('E', `Set the ${w} down in the box`), loud: true } : { h: `This box has enough ${w}`, mark: inn === sp ? null : [sp.x, 3, sp.z, 'Drop here'], loud: true }; return { h: forkAtTruck(m) ? K('E', 'Put it back on the truck') : `${(T ? T.count : count)(k, F.load.n)} on the forks. Easy on the turns`, mark: [sp.x, 3, sp.z, 'Drop here'], loud: false }; }
      if (forkAtTruck(m) && !L.shop) { const k = KINDS[pick]; return { h: onTruck[k] > 0 ? `${K('E', SG && k === 'gate' ? 'Take the gate frame on the forks' : `Fork a bundle of ${WORD[k].replace('the ', '')}`)} &nbsp; ${K('wheel', 'change')}` : 'None of that left on the truck', loud: true }; }
      const q = loose.find((o) => hypot(o.x - t.x, o.z - t.z) < 5.5); if (q) return { h: K('E', `Scoop up the ${WORD[q.k].replace('the ', '')}`), loud: true };
      if (nextNeed() && !L.shop) { const r = trailer.rear(); return { h: `Fork a bundle off the truck &nbsp; ${UD}`, mark: [r.x, 5, r.z, 'Truck'], loud: false }; }
      return { h: `${K('E', 'Get off')} &nbsp; ${UD}`, loud: false };
    },
    /** The helper: always the next thing you will need, slowly, dropping some now and then. */
    get helper() { return help?.hauler || null; }, /** The helpers' way round everything (play/bring.js). */ way: walk,
    /** For the pretend player: the picture to pick. */
    pickKind(k) { pick = max(0, KINDS.indexOf(k)); manual = true; },
    /** Host: what the friend did with the load. */
    apply(d, no = 0) {      // no: the number of the friend who asks. 0: the host's own page (play/mix.js)
      if (!host || !d) return; const fork = !!d.f, put = (k, n, where) => { moved(no, k, -n, fork); if (no) handsOf(no).put = where; };
      if (d.dn) { const [k, u, w, r] = d.dn; if (!no || !KINDS.includes(k)) return; const h = handsOf(no); moved(no, k, -u, false); moved(no, k, -w, true); h.owes[k] = max(0, (h.owes[k] || 0) - u - w - r); if (r > 0) strike(k, r, h.put); return; }      // he gave back what somebody else had first (lose)
      if (d.j) { moved(no, RK, -1, false); if (pound.empty && pound.left) seat(); else heapUp(RK, 1, +d.x || 0, +d.z || 0, +d.h || 0); /* two at once: the second one lies on the grass beside him */ return; }
      if (d.us != null && spots[d.us] && KINDS.includes(d.k)) { moved(no, d.k, -1, false); spots[d.us].used[d.k]++; show(spots[d.us]); return; }
      if (d.t && KINDS.includes(d.t)) {
        const k = d.t; if (d.n < 0) { const u = min(-d.n, onTruck[k]); moved(no, k, -d.n, fork); deny(no, k, -d.n - u); onTruck[k] -= u; }
        else { const u = L.space && !frame1(k) ? max(0, L.space(k, d.n)) : d.n, by = mateOf(no)?.state || st; put(k, d.n, 't'); onTruck[k] += u; if (u < d.n) { const q = layBy(k, d.n - u, by.x, by.z, by.heading || 0); if (no) handsOf(no).put = `p${q.id}`; deny(no, 'full'); } } L.refresh();      // others put theirs on in the same moment and it is full: the rest lies beside the truck, where he stands
      } else if (d.s != null && spots[d.s] && KINDS.includes(d.k)) {
        const sp = spots[d.s], k = d.k; if (d.n < 0) { const u = min(-d.n, sp.have[k]); moved(no, k, -d.n, fork); deny(no, k, -d.n - u); sp.have[k] -= u; } else { put(k, d.n, `s${d.s}`); sp.have[k] += d.n; } show(sp); if (d.n > 0) { trips.pal = (trips.pal || 0) + 1; emit('stack', { x: sp.x, y: 1, z: sp.z, kind: d.k, n: d.n, who: 'pal', far: 1 }); }
      } else if (d.p && KINDS.includes(d.p[0])) { const q = heapUp(...d.p); put(d.p[0], d.p[1], `p${q.id}`); }
      else if (d.g || d.g1) { const q = loose.find((o) => o.id === (d.g || d.g1)), k = q?.k || d.k1, n = d.g ? d.n1 || q?.n || 0 : max(1, d.n1 | 0), u = min(n, q?.n || 0); if (!KINDS.includes(k)) return; moved(no, k, n, fork); deny(no, k, n - u); if (u) less(q, u); }      // g: he took all of a pile, as big as it was on his page. g1: n1 off it
      else if (d.b) { const [kind, i, r, cp, x, z] = d.b, P = { kind, side: fence.sides[i], run: r >= 0 ? fence.runs[r] : null }; if (cp === undefined) L.begin(P); else L.begin(P, cp < 0 ? { x, z } : { x, z, post: cp < 1000 ? fence.posts[cp] : null, bay: cp >= 1000 && cp < 2000 ? fence.bays[cp - 1000] : null, brace: cp >= 2000 ? fence.braces[cp - 2000] : null }); } },
    /** The whole count, flat, for the link. */
    pack() { const a = KINDS.map((k) => onTruck[k]); for (const sp of spots) a.push(...KINDS.map((k) => sp.have[k]), ...KINDS.map((k) => sp.used[k])); a.push(L.extra); if (L.rest) a.push(...KINDS.map((k) => L.rest[k] || 0)); return a; },
    /** Friend: the host's count. */
    unpack(a) { if (host || !Array.isArray(a)) return; let i = 0; for (const k of KINDS) onTruck[k] = a[i++] ?? onTruck[k]; for (const sp of spots) { for (const k of KINDS) sp.have[k] = a[i++] ?? sp.have[k]; for (const k of KINDS) sp.used[k] = a[i++] ?? sp.used[k]; show(sp); } L.extra = a[i++] ?? 0; L.rest = a.length > i ? Object.fromEntries(KINDS.map((k) => [k, a[i++]])) : null; L.refresh(); },
    /** What has been begun, and what lies on the grass: short words for the link. */
    packGround() { const r = (v) => Math.round(v * 10) / 10; return { ...(EP.point ? { hx: denied } : null), hb: [...did].join(), hp: loose.map((q) => [q.id, q.k, q.n, r(q.x), r(q.z), EP.point ? Math.round(q.h * 100) / 100 : r(q.h)].join(':')).join() }; },
    unpackGround(hb, hp) {
      if (host) return; if (hb != null && hb !== L.hb) { L.hb = hb; for (const k of hb.split(',')) if (k) did.add(k); } if (hp == null || hp === L.hp) return; L.hp = hp; const now = new Map(hp.split(',').filter(Boolean).map((s) => { const [id, k, ...v] = s.split(':'); return [+id, [k, ...v.map(Number)]]; }));
      for (const q of [...loose]) if (!now.has(q.id)) { loose = loose.filter((o) => o !== q); q.g.removeFromParent(); } for (const [id, v] of now) { const q = loose.find((o) => o.id === id); if (q?.took && v[1] > q.n && performance.now() - q.took < 900) { L.hp = null; continue; } if (q && q.n !== v[1]) { loose = loose.filter((o) => o !== q); q.g.removeFromParent(); lay(...v, id); } } for (const [id, v] of now) if (!loose.some((q) => q.id === id)) { if (performance.now() - (picked.get(id) ?? -1e9) < 3000) L.hp = null; /* he has just picked it up. Still there after that: there was more of it */ else lay(...v, id); }
    },
    spareAt, lose, others, onForks, withCrew, /** The skid steer's frame of a slide gate is no material. */ onF,
    /** Host: the yard crew takes what the friends have in their arms, and what one of them has on the forks. */
    crewTakes() { for (const m of duo?.mates || []) { let c = 0; for (const k of KINDS) { const n = (inArms(m)[k] || 0) + (m.machine === rig1 && rig1 ? onForks(k) : 0) - (m.machine === rig1 ? 0 : handsOf(m.n).owes[k] || 0); if (n > 0) { deny(m.n, k, n); c = 1; } } deny(m.n, 'crew', c); } },
    /** Host: friend no has left the game, at x, z. What he had in his arms lies there. What was on the forks is still on them. */
    left(no, x, z, h) {
      const m = host && mateOf(no); if (!m) return; const H = handsOf(no), A = inArms(m), F = { ...H.fork }, f0 = onF(); if (f0) bump(F, f0.k, f0.n); const his = m.machine === rig1 && !!rig1 || Object.values(H.fork).some(Boolean);
      for (const k in H.owes) { let n = H.owes[k]; const u = min(n, max(0, A[k] || 0)); if (u) A[k] -= u; n -= u; const w = his ? min(n, max(0, F[k] || 0)) : 0; if (w) F[k] -= w; n -= w; if (n > 0) strike(k, n, H.put); }
      if (his) { const q = KINDS.find((k) => F[k] > 0); if (q || f0) setForks(q || f0.k, q ? F[q] : 0); } delete hands[no]; for (const k of KINDS) if (A[k] > 0) layBy(k, A[k], x, z, h);
    }, /** The post in the pounder, for play/grabs.js, play/bring.js and play/gang.js. */ get pound() { return pound; },
    /** The trailer shows what is on it again (after something fell off or went back on). */
    refresh() { carrying(); }, /** Career: what did not fit on the truck and waits at the shop (play/careerplay.js), and is that the only place left with any of k? */ rest: null, atShop: (k) => L.rest?.[k] > 0 && !from(k) && arm?.k !== k && trip?.k !== k,
    dispose() { if (own) letGo(); removeEventListener('keydown', digit); menu = null; unkit(); strip.remove(); padG?.removeFromParent(); for (const p of beds) p.g.removeFromParent(); beds = []; bedKey = ''; for (const q of loose) if (EP.point || L.shopAt?.(q.x, q.z)) q.g.removeFromParent(); for (const sp of spots) sp.g.removeFromParent(); },
  };
  /** The helper's way round the house and every fence that stands (actors/way.js). */
  function walk(ax, az, bx, bz) {
    const W = wayRound(world, ax, az, bx, bz); for (let i = 0; i < W.length - 1; i++) { const [x, z] = W[i]; if (world.free(x, z, 0.8)) continue; const p = i ? W[i - 1] : [ax, az], n = W[i + 1];      // a corner nobody can stand on, in the end of a fence: the nearest place with a clear way there and on
      find: for (let d = 0.5; d <= 5; d += 0.5) for (let k = 0; k < 16; k++) { const u = x + sin(k * Math.PI / 8) * d, v = z + cos(k * Math.PI / 8) * d; if (world.free(u, v, 0.9) && straight(world, ...p, u, v) && straight(world, u, v, ...n)) { W[i] = [u, v]; break find; } } }
    return W;
  }
  function helper() {
    const c = help?.hauler; if (!c) return; const p = c.state; hT -= 1 / 60; const away = truckAway(); if (away && trip?.leg === 'truck' && !trip.src && !trip.ly) { trip = null; c.give([{ do: 'idle', secs: 99 }]); }      // Career: the truck is at the shop, or still where the last Project was. He never walks after it
    const go = (to, carry, face) => { const w = walk(p.x, p.z, to[0], to[1]); trip.end = w.at(-1); trip.moved = [p.x, p.z]; trip.still = 0; c.give([...w.map((q) => ({ go: q, carry, run: true })), { do: 'idle', secs: 99, carry, face }]); };
    if (!trip) {
      if (hT > 0) return; let k = away ? null : nextNeed(), src = null; const P = job(), lk = yard.lacking;
      if (!k && lk && P) { src = spareAt(lk, spots[spotOf[P.side.i]]); if (src) k = lk; }      // none on the truck: from the box that has too many
      const ly = !k && lk && P ? loose.find((q) => q.k === lk && by(q)) : null; if (ly) k = lk;      // dropped on the grass: he tidies up after you. Never all the way back along the road: the work would wait for him
      if (!k) return; const at = src || ly, sp = at ? spots[spotOf[P.side.i]] : wantsMost(k), r = at ? { x: at.x, z: at.z } : trailer.rear(); trip = { k, sp, src, ly, n: 0, leg: 'truck', r }; help.hauling = true; go([r.x, r.z], null, at ? [at.x, at.z] : [trailer.state.x, trailer.state.z]); return;
    }
    // stuck behind something the grid didn't see: he finds his own way
    if (hypot(p.x - trip.moved[0], p.z - trip.moved[1]) > 2) { trip.moved = [p.x, p.z]; trip.still = 0; } else if ((trip.still += 1 / 60) > 6 && !seen(p.x, p.z) && !seen(...trip.end)) { p.x = trip.end[0]; p.z = trip.end[1]; trip.still = 0; }
    const there = hypot(p.x - trip.end[0], p.z - trip.end[1]) < 2.5, hold = CARRY[trip.k] === 'gate' ? 'mesh' : CARRY[trip.k];
    // at the truck (or the box with too many): just what that box still wants
    if (trip.leg === 'truck' && there) { const q = trip.src; const want = max(1, min(ARM[trip.k][1], left(trip.sp, trip.k) || ARM[trip.k][1])); if (trip.ly) { trip.n = loose.includes(trip.ly) ? trip.ly.n : 0; if (trip.n) { loose = loose.filter((o) => o !== trip.ly); trip.ly.g.removeFromParent(); } } else trip.n = q ? min(spare(q, trip.k), want) : takeOff(trip.k, want); if (q) { q.have[trip.k] -= trip.n; show(q); } if (!trip.n) { trip = null; return; } trip.leg = 'spot'; go([trip.sp.x, trip.sp.z], hold, [trip.sp.x, trip.sp.z]); }
    else if (trip.leg === 'spot' && there) { const slip = trip.n > 1 && Math.random() < 0.15 ? ceil(trip.n / 3) : 0; drop(trip.sp, trip.k, trip.n - slip, 'helper'); if (slip) onTruck[trip.k] += slip; c.give([{ do: 'set', secs: 1.2, face: [trip.sp.x, trip.sp.z] }, { do: 'idle', secs: 99 }]); trip = null; hT = 1.2; }
  }
  // ── Career: between two Projects (play/shopload.js) ──
  /** The truck stands neither at this Project nor beside one of its boxes. */
  function truckAway() { const t = truck.state, by = (q) => hypot(t.x - q.x, t.z - q.z) < 150; return own && (L.shop || !(by(S.truck) || spots.some(by))); }
  /** The frame of a slide gate waits at the shop: noFrame, set by the host. The others hear it with what waits there (rest). */
  function frameWaits() { return host ? !!L.noFrame : L.rest?.gate > 0; }
  /** What is in his arms is gone. */
  function letGo() { if (!arm) return; arm = null; st.carry = null; st.pose = 'idle'; st.armful = 0; }
  /** Host: nothing is left in the orange boxes. */
  function emptied() { for (const sp of spots) { for (const k of KINDS) sp.have[k] = 0; show(sp); } }
  // ── The post pounder holds one post (M4) ── fence.rig.n: 1 there is one in it, 0 it is empty (duo/drivework.js). A post out of somebody's arms goes in with Space, right under the mast, also while a friend
  // sits on the machine. The host alone says that it is in: two who set one at the same moment put one in, and the other one lies on the grass. Taking it out of there is the work's own (fence/passes/drive.js).
  let jT = 0, jx = 0, jz = 0, jv = 99, jn = 1, waitT = 0, quiet = false, dryT = 0; const got = {}; const ins = new Set(); let out = null, stood = null, gone1 = 0, awayT = 0, jx1 = [spots[0]?.x ?? 0, spots[0]?.z ?? 0], spareT = 0;      // out: the post that came out of the pounder and is not in yet. stood: the ones that stand half driven
  const pound = {
    /** Does somebody have to load it at all here? */ get on() { return byHand(); }, k: RK, /** Nothing in it, and there is a post left for it. */ get empty() { return byHand() && !pound.away && fence.rig.n === 0 && pound.left > 0; }, /** On no machine, on the trailer or at the shop: nobody loads it there. */ get away() { const R = fence.rig; return !R || !R.m || !!R.aboard; }, /** The post it holds stands in the ground already, part of the way. */ get half() { return !!out; }, get left() { return fence.rig ? rigLeft(fence) : 0; }, /** How many more it can use besides the one that is in it. */ get need() { return pound.away ? 0 : max(0, pound.left - (fence.rig.n === 1 && !out ? 1 : 0)); }, /** How many of those are on their way, or in somebody's hands. not: his own do not count. */ due: (not = '') => Object.entries(got).reduce((a, [k, v]) => a + (k === not ? 0 : +v || 0), 0), at: () => jawsAt(fence.rig),
    /** It stands: nobody sets a post in a machine that rolls. */ get still() { return jv < 1.5; }, near: (r) => !!fence.rig && hypot(fence.rig.x - st.x, fence.rig.z - st.z) < r, get takes() { return pound.empty && pound.still && jT > waitT; },
    /** One out of his arms goes in. */
    set() { if (arm?.k !== RK) return 'other'; if (!pound.takes) return true; if (--arm.n <= 0) { arm = null; st.carry = null; st.pose = 'idle'; } quiet = true; emit('carryGrab', { x: st.x, y: 3, z: st.z, q: 0.6 }); if (host) seat(); else { waitT = jT + 1.5; tell({ j: 1, x: st.x, z: st.z, h: st.heading }); } return true; },
    // Host: for the helper (play/bring.js) and a hired man (play/gang.js). from: the nearest place with a post, also the ones a box keeps for its own fence: they are all for this fence. take: up to n off it, and how many that were. put: into the pounder, false when there is one in it already.
    from(p) { const a = []; for (const sp of spots) if (sp.have[RK] > 0) a.push({ x: sp.x, z: sp.z, sp, off: 'out of the orange box' }); for (const q of loose) if (q.k === RK && by(q)) a.push({ x: q.x, z: q.z, q, off: 'off the grass' }); if (onTruck[RK] > 0 && !truckAway()) { const t = PT?.() ? pad() : trailer.rear(); a.push({ x: t.x, z: t.z, off: 'off the truck' }); } return a.reduce((b, o) => (!b || hypot(o.x - p.x, o.z - p.z) < hypot(b.x - p.x, b.z - p.z) ? o : b), null); },
    take(a, n = 1) { if (a?.q) { if (!loose.includes(a.q)) return 0; const m = min(n, a.q.n); less(a.q, m); return m; } if (a?.sp) { const m = min(n, a.sp.have[RK]); if (!(m > 0)) return 0; a.sp.have[RK] -= m; show(a.sp); return m; } return a ? takeOff(RK, n) : 0; },
    /** Where a man with one stands: beside the mast or in front of it, else at a corner of it, wherever there is room, and on the machine's side of a fence. was: the place he had, which he keeps. [x, z, which] */ beside(p, was = -1) { const R = fence.rig, [x, z] = jawsAt(R), s = sin(R.h), c = cos(R.h), L3 = [[c, -s], [-c, s], [-s, -c], [c - s, -s - c], [-c - s, s - c], [c + s, c - s], [s - c, c + s]].map(([a, b], i) => { const k = 2.8 / hypot(a, b); return [x + a * k, z + b * k, i]; }), good = (q) => world.free(q[0], q[1], 0.8, (s) => s === R.m?.solid) /* right against the machine is fine */ && !world.cross?.(q[0], q[1], R.x, R.z), /* never over somebody's fence */ ok = L3.slice(0, 3).filter(good), L5 = ok.length ? ok : L3.filter(good), L4 = L5.length ? L5 : L3.slice(0, 3); return L4.find((q) => q[2] === was) || L4.reduce((b, q) => (hypot(q[0] - p.x, q[1] - p.z) < hypot(b[0] - p.x, b[1] - p.z) ? q : b)); },
    /** What more than one of them looks like on his shoulder. */ looks: (n) => (n > 1 ? (fence.spec.farm ? 'fposts' : 'posts') : pound.look), /** What one of them looks like in his hands. */ get look() { const p = fence.posts.find((q) => q.driven && q.state !== 'set' && q.state !== 'post' && byMachine(fence, q)); return p ? makeOf(fence, p).carry : 'post'; },
    /** Is he there with it? Near his place, and no fence between him and the machine: else he walks the last bit. */ there: (p, d, r) => d < 0.7 || (d < r && !world.cross?.(p.x, p.z, fence.rig.x, fence.rig.z)),
    put() { if (!host || !pound.empty) return false; seat(); return true; }, lay: (x, z, h, n = 1) => { heapUp(RK, n, x, z, h); }, /** Host: the pounder comes off machine m, and the cup was at x, z (play/gear.js onOff, handed over by play/bring.js): the one in it lies there. */ off(m, x, z) { if (host && byHand()) comesOut(x, z, m?.state.heading || 0, `The ${nameOf(RK, 1)} from the pounder lies in the grass`); }, /** Who is on his way with how many: then it isn't out of posts. */ got, /** And how many each of them has in his hands now. */ hand: {},
  };
  /** Host: it is in, and counted for the box whose share it was. */
  function seat() { fence.rig.n = 1; let b = null; for (const sp of spots) if (sp.want[RK] > sp.used[RK] && (!b || hypot(sp.x - fence.rig.x, sp.z - fence.rig.z) < hypot(b.x - fence.rig.x, b.z - fence.rig.z))) b = sp; if (b) { b.used[RK]++; show(b); } }
  /** Host: the one in it comes out onto the grass at x, z, and the box whose share it was wants one more. */
  function comesOut(x, z, h, words) { const R = fence.rig; if (R?.n !== 1) return; R.n = 0; if (out) { out = null; return; } /* it stands in the ground */ let b = null; for (const sp of spots) if (sp.used[RK] > 0 && (!b || hypot(sp.x - x, sp.z - z) < hypot(b.x - x, b.z - z))) b = sp; if (b) { b.used[RK]--; show(b); } heapUp(RK, 1, x, z, h); if (words) emit('digNote', { text: words, who: 'you' }); }
  /** Host: the post pounder left the yard, or no machine here wears it (an old save, another machine drove off with it): the post stays here. */
  function stays(R) { if (R.n !== 1 || !pound.away) { awayT = 0; return; } if ((awayT += 1 / 60) < 0.5) return; awayT = 0; comesOut(jx1[0], jx1[1], R.h, `The ${nameOf(RK, 1)} from the pounder stays here. It lies in the grass`); }
  /** Every step, for everybody. */
  function jaws(input) {
    const R = fence.rig; if (!R) return; if (quiet) { quiet = false; input.act.down = false; }      // that press was for the pounder: the ones still in his arms don't swing round
    jT += 1 / 60; const on = byHand(), [x, z] = jawsAt(R); jv = hypot(x - jx, z - jz) * 60; jx = x; jz = z; if (R.m && !R.aboard) jx1 = [x, z];      // jx1: where the mast stood last
    if (host) { if (!on) { if (R.n !== undefined) R.n = undefined; } else { R.n ??= 0; if (calm && CALM_LOADS_THE_POUNDER && pound.empty) { pound.take(pound.from(R)); seat(); } stays(R); dry(R); spareOut(R); } }
    half(R); pulled(R); if (!host) over(R); const n = R.n ?? 1; if (n !== jn) { if (n && on) emit('postDrop', { x, y: 1, z, q: 0.7, far: hypot(x - st.x, z - st.z) > 12 ? 1 : 0 }); jn = n; waitT = 0; }
  }
  /** Which post came out of it and still goes in. Whoever drove it went home, or fell out of the game: it stands there, so it is not in the pounder any more. */
  function half(R) {
    if (out && (R.n !== 1 || out.state !== 'post')) out = null; const now = new Set(); for (const p of fence.posts) if (p.state === 'post' && p.driven) { now.add(p.id); if (stood && R.n === 1 && !out && !stood.has(p.id) && byMachine(fence, p)) out = p; } stood = now;
    if (host && out && !R.on) { if ((gone1 += 1 / 60) > 1.5) { gone1 = 0; out = null; R.n = 0; } } else gone1 = 0;
  }
  /** A finished one was pulled right out again (fence/passes/drive.js takeOut), here or on a friend's page: the host lays it on the grass where it stood, and a box wants one more. */
  function pulled(R) {
    for (const p of fence.posts) { if (p.state === 'set') { if (byMachine(fence, p)) ins.add(p.id); continue; } if (!ins.delete(p.id) || !host || !pound.on || p.state !== 'stake') continue; const b = spots.filter((sp) => sp.used[RK] > 0).sort((a, c) => hypot(a.x - p.mx, a.z - p.mz) - hypot(c.x - p.mx, c.z - p.mz))[0]; if (b) { b.used[RK]--; show(b); } heapUp(RK, 1, p.mx, p.mz, R.h); }
  }
  /** Host: every post is in and there is one in it still: out it comes, onto the grass where the mast stands, so it goes on the truck like the rest. */
  function spareOut(R) {
    if (!pound.on || R.n !== 1 || out || pound.left > 0) { spareT = 0; return; } if ((spareT += 1 / 60) < 1) return; spareT = 0; R.n = 0; heapUp(RK, 1, jx1[0], jx1[1], R.h); emit('digNote', { text: `One ${nameOf(RK, 1)} left over. It lies by the pounder`, who: 'you' });
  }
  /** A friend's page: the host took the one left over out of it (spareOut). He reads that as well. */
  let had = 0, lastIn = false, fell = -9, offT = -9, half1 = null, wore = null; function over(R) { const n = R.n ?? 0, m1 = R.m; if (had === 1 && n === 0 && !half1 && pound.left > 0) fell = jT; if (wore && !m1) offT = jT; half1 = out; wore = m1; if (fell > 0 && offT > 0 && abs(fell - offT) < 1.5) { fell = offT = -9; if (pound.on && pound.near(60)) emit('digNote', { text: `The ${nameOf(RK, 1)} from the pounder lies in the grass`, who: 'you' }); } /* it came off with a post in it (off, on the host's page): read here as well */ const now = pound.on && pound.left === 0 && !out && n === 1; if (lastIn && had === 1 && n === 0 && pound.left === 0) emit('digNote', { text: `One ${nameOf(RK, 1)} left over. It lies by the pounder`, who: 'you' }); lastIn = now; had = n; }
  /** Host: it is empty and there is not one post left anywhere, in a box, on the grass, on the truck or in somebody's arms: the crew brings more, and it costs. Never stuck. */
  function dry(R) {
    if (!helperOn || !pound.empty || (dryT += 1 / 60) < 2) return; dryT = 0; if (pound.from(R) || onTruck[RK] > 0 || arm?.k === RK || trip?.k === RK || L.held?.(RK) > 0 || onForks(RK) > 0 || L.pal?.(RK)?.k === RK || L.rest?.[RK] > 0 || Object.values(got).some(Boolean)) return;
    onTruck[RK] += min(6, pound.left); carrying(); L.extra += 60; yard.build.money -= 60; emit('digNote', { text: `The crew brought more ${WORD[RK].replace('the ', '')}. -$60`, who: 'you' });
  }
  /** The line at the bottom while it wants a post: where they are, and with one in his arms where it goes. */
  function poundHint(K) {
    if (pound.on && fence.rig.n === 1 && arm?.k === RK && !me.on && pound.near(30)) return { h: `There is one in the pounder already. ${K('E', arm.n === 1 ? 'put it down' : 'put them down')}`, mark: null, loud: false };
    if (!pound.empty || me.on) return null; const R = fence.rig, d = hypot(R.x - st.x, R.z - st.z), w = nameOf(RK, 1), [x, z] = jawsAt(R);
    if (arm) { if (arm.k !== RK) return null; const s = wantAt(RK); return s && hypot(s.x - st.x, s.z - st.z) < d ? null : { h: `Set the ${w} in the pounder`, mark: hypot(x - st.x, z - st.z) > 3 ? [x, 6, z, 'Pounder'] : null, loud: false }; }
    if (st.carry || d > (job()?.kind === 'drivem' ? 90 : 16)) return null; const a = pound.from(st); if (!a && onForks(RK) > 0) return { h: `The pounder is empty. The ${nameOf(RK, 2)} are on the skid steer's forks`, mark: [rig1.state.x, 6, rig1.state.z, 'On the forks'], loud: true }; return a && { h: `The pounder is empty. Get a ${w} ${a.off}`, mark: [a.x, 4, a.z, w.replace(/^./, (c) => c.toUpperCase())], loud: true };
  }
  yard.armsDown = () => L.putDown();      // he tells them it is done with an armful: it lies beside him, and it is on the list
  return Object.assign(L, { letGo, emptied, noFrame: false });
}

// play/temp.js — temp fence panels on the page: what is on the trailer, the wind, and who a falling panel lands on.
//
//   const T = makeTemp({ fence, yard, haul, trailer, mh: () => mh, level: () => how.level, me, duo, seed });   T.step()   every fixed step
// Only for a temp fence Project (fence.spec.temp); null otherwise. The host runs the wind (fence/wind.js) and counts; the friend
// sees the panels go over through the fence data (duo/fencesync.js).
import * as THREE from 'three';
import { makeWind } from '../fence/wind.js';
import { TRUCK, braceGeo } from './tempload.js';
import { sandbagGeo } from '../actors/props.js';
import { DECK_Y } from '../actors/trailer.js';
import { tempStack, lay as kitMesh, showN } from './cargo.js';
import { whenKit } from '../shared/kit.js';
import { emit } from '../shared/bus.js';
import { meshTex } from './tempload.js';

const { hypot, min, max, abs, sin, cos, PI } = Math;

export function makeTemp({ fence: f, yard, haul, trailer, mh, level, me, duo = null, seed = 1 }) {
  if (!f.spec.temp) return null;
  const host = !duo || duo.boss, L = () => haul.load, H = f.spec.height;
  // ── on the trailer: a stack of panels lying flat, the feet, the sandbags, the bucket of clamps, the braces, the gate ──
  const g = new THREE.Group(), galv = new THREE.MeshLambertMaterial({ color: '#c3cace' }), t = meshTex(); t.repeat.set(18, H * 3 / 16);
  const pm = new THREE.MeshLambertMaterial({ color: '#cfd6d9', map: t, transparent: true, opacity: 0.95 }), sand = new THREE.MeshLambertMaterial({ color: '#c2a96f' }), orange = new THREE.MeshLambertMaterial({ color: '#e06a1c' });
  const slab = new THREE.BoxGeometry(H - 0.2, 0.14, 11.6), panels = [], feet = [], bags = [];
  for (let i = 0; i < 24; i++) { const m = new THREE.Mesh(slab, [galv, galv, pm, pm, galv, galv]); m.position.set(0, DECK_Y + 0.1 + i * 0.15, -2.7); m.castShadow = true; m.visible = false; g.add(m); panels.push(m); }
  for (let i = 0; i < 12; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.12, 0.34), galv); m.position.set(1.5 + (i % 2) * 0.2, DECK_Y + 0.08 + Math.floor(i / 2) * 0.13, 4.7 + (i % 2) * 0.4); m.visible = false; g.add(m); feet.push(m); }
  for (let i = 0; i < 8; i++) { const m = new THREE.Mesh(sandbagGeo(), sand); m.position.set(-1.4 + (i % 2) * 0.1, DECK_Y + 0.17 + Math.floor(i / 2) * 0.33, 4.9 + (i % 2) * 0.95); m.visible = false; g.add(m); bags.push(m); }
  const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.45, 1.2, 14), orange); bucket.position.set(1.7, DECK_Y + 0.6, 6.6); g.add(bucket);
  // the braces lie across it behind the panels, the gate stands on its long edge on the road side, its wheel at the back
  const poles = [], stay = braceGeo(); for (let i = 0; i < 9; i++) { const m = new THREE.Mesh(stay, galv); m.position.set(0, DECK_Y + 0.08 + Math.floor(i / 3) * 0.16, 3.42 + (i % 3) * 0.3); m.castShadow = true; m.visible = false; g.add(m); poles.push(m); }
  const leaf = new THREE.Mesh(slab, [galv, galv, pm, pm, galv, galv]), wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.22, 16).rotateZ(PI / 2), new THREE.MeshLambertMaterial({ color: '#1c1d1f' })); leaf.rotation.z = PI / 2; leaf.position.set(-3.0, DECK_Y + 3.05, -2.7); wheel.position.set(-3.22, DECK_Y + 0.5, 2.3); g.add(leaf, wheel);
  trailer.hold.add(g);
  const K = {}, unkit = whenKit(() => { for (const [k, list, x, z] of [['panel', panels, 0, -2.7], ['posts', feet, 1.5, 4.5], ['mesh', [bucket], 1.1, 6.5], ['gate', [leaf], -3.0, -2.7]]) { const m = kitMesh(tempStack(k)); if (!m) continue; for (const o of list) o.removeFromParent(); m.position.set(x, DECK_Y, z); g.add(m); K[k] = m; } });
  const showTruck = () => { panels.forEach((m, i) => { m.visible = i < min(panels.length, TRUCK.panel || 0); }); feet.forEach((m, i) => { m.visible = i < ceilDiv(TRUCK.posts || 0, 2); }); bags.forEach((m, i) => { m.visible = i < ceilDiv((TRUCK.concrete || 0), 2); }); bucket.visible = (TRUCK.mesh || 0) > 0; poles.forEach((m, i) => { m.visible = i < (TRUCK.pipe || 0); }); leaf.visible = wheel.visible = (TRUCK.gate || 0) > 0; if (K.gate) showN(K.gate, TRUCK.gate || 0); if (K.panel) showN(K.panel, TRUCK.panel || 0); if (K.posts) showN(K.posts, TRUCK.posts || 0); if (K.mesh) showN(K.mesh, TRUCK.mesh || 0); };
  const ceilDiv = (a, b) => Math.ceil(a / b);
  // ── the wind ──
  const W = makeWind(f, 0, seed); let told = 0, lastLevel = -1, toldFall = 0;
  const mates = () => (duo ? duo.mates.map((m) => m.state) : []);
  /** Somebody holding it up stops it going over: the other player standing at that joint, hands free. */
  const held = (p) => { return mates().some((q) => !q.carry && hypot(q.x - p.x, q.z - p.z) < 2.6); };
  /** Who stands where a panel lands gets flattened: anyone in the strip it sweeps, except whoever is working (the game keeps him on his feet). */
  function land(b) {
    const s = W.lies(b), M = mh(), list = M?.M?.folk?.list || [];
    for (const p of list) {
      if (!p.st || p.mode !== 'free' || (p.kind === 'you' && M.busy)) continue; const dx = p.st.x - (s.a.x + s.c.x) / 2, dz = p.st.z - (s.a.z + s.c.z) / 2, ux = (s.c.x - s.a.x), uz = (s.c.z - s.a.z), Lb = hypot(ux, uz) || 1;
      const along = abs((dx * ux + dz * uz) / Lb), out = dx * s.nx + dz * s.nz; if (along > Lb / 2 + 0.5 || out < 0.2 || out > s.h + 0.4) continue;
      M.knock?.(p, { v: [s.nx * 7, 6, s.nz * 7], spin: [s.nz * 4, 0, -s.nx * 4], by: 'panel', how: 'thing', speed: 9 });
      if (p.kind === 'you') emit('digNote', { text: 'Flattened by a panel!', who: 'you' });
    }
  }
  /** What is drawn of a stack, for the light on it when somebody points at it (play/load.js decks). */
  const drawn = (k) => (k === 'gate' ? [K.gate || leaf, wheel] : K[k] ? [K[k]] : { pipe: poles, panel: panels, posts: feet, mesh: [bucket], concrete: bags }[k]);
  return {
    wind: W,
    step() {
      if (L() && !L().deckObj) L().deckObj = drawn; showTruck(); if (!host) return;
      const k = level?.() ?? 0; if (k !== lastLevel) { lastLevel = k; W.level = k; }
      const out = W.step(1 / 60, { held }); told -= 1 / 60; toldFall -= 1 / 60;
      for (const e of out) {
        if (e.gust && f.bays.some((b) => !b.gate && b.pan === 1 && b.rail !== 1) && told <= 0) { told = 12; const p = me.state; emit('whoosh', { who: 'wind', x: p.x, y: 6, z: p.z, q: min(1, e.gust) }); emit('digNote', { text: 'Gust! Clamp them and bag them before they go over', who: 'you' }); }
        if (e.fell) { const s = W.lies(e.fell); emit('whoosh', { who: 'wind', x: s.x, y: 5, z: s.z, q: 1 }); emit('thud', { x: s.x, y: 0.4, z: s.z, q: 1 }); land(e.fell); if (toldFall <= 0) { toldFall = 4; emit('digNote', { text: 'A panel blew over! Stand it up again', who: 'you' }); } if (!duo) yard.build.reopen(); }      // the fallen panel is back on the list by itself (duo/tempwork.js)
        if (e.rattle) { const p = e.rattle; emit('tie', { x: p.x, y: 5, z: p.z, q: 0.15 }); }
      }
    },
    dispose() { unkit(); g.removeFromParent(); },
  };
}
void max; void sin; void cos;

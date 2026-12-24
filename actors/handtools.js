// actors/handtools.js: the tools in people's hands, out of the Blender kit, with the parts that move. actors/props.js asks for them by
// the name a task gives (st.carry), so the same name over the link puts the same tool in the friend's hand.
//
//   HOLD[kind]              which model, how it sits in the glove, which parts move, where its working end is
//   makeHandTool(kind, fallback)  an Object3D to hang in the glove. Until the kit is in it shows `fallback`, drawn in code
//   o.userData.tick(dt)     once a drawn frame: blades and bits turn while o.userData.on, jaws and noses jump when o.userData.fire is set to 1
//   tipOf(o, v)             where its working end is, in the world. null when the kit is not in
//
// In the glove +Y runs along the bar in the fist, toward the thumb, and -Z goes on past the knuckles the way the forearm points.
import * as THREE from 'three';
import { mats } from './mats.js';
import { lookOf, onRust } from '../shared/rust.js';
import { SKINS } from '../shared/skins.js';
import { kitHere, whenKit, whole, bits, spot } from '../shared/kit.js';

const { PI, sin, min, max, exp } = Math, IN = 1 / 12;
/** how: 'gun' the nose goes where the forearm points, 'stick' the tool goes on past the thumb. grip: the point of the model in the fist, feet, or the name of a mark.
 *  parts: name -> [how it moves, about which axis, how much]. spin: turns a second while it runs. belt: runs along, k is how far apart its teeth are. jaw: radians it closes. push: feet it is knocked back. */
export const HOLD = {
  twister: { m: 'tie-twister', how: 'stick', tip: 'tip', parts: { hook: ['spin', 'y', 3] } },
  hogrings: { m: 'hog-ring-pliers', how: 'stick', tip: 'ring', parts: { jaw: ['jaw', 'z', -0.32], ring: ['still'] } },
  pliers: { m: 'fence-pliers', how: 'stick', tip: 'bite', parts: { jaw: ['jaw', 'z', -0.3] } },
  ratchet: { m: 'ratchet', how: 'stick', tip: 'tip', parts: { socket: ['spin', 'z', -0.8] } },
  impact: { m: 'impact-driver', how: 'gun', tip: 'tip', kick: 0.03, parts: { bit: ['spin', 'z', 9] } },
  nailer: { m: 'framing-nailer', how: 'gun', tip: 'muzzle', kick: 0.13, parts: { tip: ['push', 'z', -0.05] } },
  saw: { m: 'circular-saw', how: 'gun', grip: [0, 2.35 * IN, 0.8 * IN], tip: 'cut', parts: { blade: ['spin', 'x', 14], guard: ['jaw', 'x', 0.9] } },
  bandsaw: { m: 'band-saw', how: 'gun', tip: 'cut', buzz: 0.004, parts: { blade: ['belt', 'z', 0.045], wheel: ['spin', 'x', -5] }, front: 'gripFront' },
  drill: { m: 'rotary-hammer', how: 'gun', tip: 'tip', buzz: 0.012, parts: { bit: ['spin', 'z', 5] }, front: 'gripFront' },
  shovel: { m: 'shovel', how: 'shaft', grip: [0, 3.38, 0], tip: [0, 0.35, 0], u: { dig: 1.15, carry: 0.2, scoop: 1.15 } },
  bar: { m: 'digging-bar', how: 'shaft', grip: [0, 3.6, 0], tip: [0, 0, 0] },
  clamshell: { m: 'clamshell', how: 'pistol', grip: 'gripR', tip: [0, 0, 0], parts: { left: ['open', 'z', 1], right: ['open', 'z', -1] }, front: 'gripL' },
  pounder: { m: 'post-pounder', how: 'pistol', grip: 'gripR', tip: [0, 0, 0], front: 'gripL' },
  driver: { m: 'post-driver', how: 'pistol', grip: 'gripR', tip: [0, 0, 0], front: 'gripL' },      // the hand driver, between two posts (play/tools.js)
  paint: { m: 'paint-can', how: 'pistol', tip: 'spray', parts: { nozzle: ['push', 'y', 0.03] } },
  hammer: { m: 'claw-hammer', how: 'stick', tip: 'strike' },
  twiststick: { m: 'twist-stick', how: 'stick', tip: 'bite' },      // farm fence: it winds the brace wire tight
  tape: { m: 'tape-measure', how: 'gun', tip: 'hook', parts: { tape: ['reel', 'z', 1], hook: ['ride', 'z', 1] } },
};
const TURN = { gun: [0, PI, 0], stick: [0, 0, 0], pistol: [0, 0, 0], shaft: [PI, 0, 0] }, Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), at = (H, p) => (typeof p === 'string' ? spot(H.m, p) : p) || [0, 0, 0];
const live = new Set(), redo = () => { for (const r of live) { const o = r.deref(); if (o) o.userData.fit(); else live.delete(r); } }; whenKit(redo); onRust(() => { if (kitHere()) redo(); });
/** Whose level a tool in the hand has: the shovel goes with the wheelbarrow, the small tools have none. */
const LOOKS = { nailer: 'nailer', saw: 'saw', bandsaw: 'bandsaw', pounder: 'pounder', shovel: 'mixbarrow' };

export function makeHandTool(kind, fallback = null) {
  const H = HOLD[kind], o = new THREE.Group(), inner = new THREE.Group(), u = o.userData, moving = []; o.name = `tool ${kind}`; o.add(inner); u.kind = kind; u.on = false; u.fire = 0; u.open = 0; u.reach = 0.6; Object.assign(u, H.u || {}); let turn = 0, pulse = 0, run = 0, t = 0;
  const part = (g, m = 'cloth') => { const x = new THREE.Mesh(g, mats[m]); x.castShadow = x.receiveShadow = true; return x; };
  u.fit = () => {
    inner.clear(); moving.length = 0; const names = Object.keys(H.parts || {}), lv = LOOKS[kind] ? lookOf(LOOKS[kind]) || 0 : 0, fin = SKINS[lv].mat, skin = lv || null, body = kitHere() ? whole(H.m, { not: names.length ? names : null, key: 'hand', skin }) : null; if (!body) { if (fallback) { inner.position.set(0, 0, 0); inner.rotation.set(0, 0, 0); inner.add(fallback()); } return; }
    inner.rotation.set(...TURN[H.how]); const g = at(H, H.grip || [0, 0, 0]); inner.position.set(-g[0], -g[1], -g[2]).applyQuaternion(Q.setFromEuler(E.set(...TURN[H.how]))); inner.add(part(body, fin));
    for (const n of names) { const q = bits(H.m, [n], { skin }), p = spot(H.m, n); if (!q) continue; const x = part(q, fin || (/blade|wheel|bit|hook/.test(n) ? 'metal' : 'cloth')); x.position.set(...p); x.userData.p = p; inner.add(x); moving.push([x, ...H.parts[n]]); }
    const tip = u.tip = at(H, H.tip); u.home = inner.position.clone(); V.set(...tip).applyQuaternion(Q).add(inner.position); u.tipAt = V.toArray(); if (H.front) u.front = at(H, H.front);
  };
  u.fit(); if (!kitHere() || LOOKS[kind]) live.add(new WeakRef(o));
  u.tick = (dt) => {
    t += dt; if (u.fire) { pulse = u.fire; u.fire = 0; } pulse = max(0, pulse - dt * 5.5); run += ((u.on ? 1 : 0) - run) * min(1, dt * 9); if (!u.home) return; turn += dt * run * PI * 2;
    for (const [x, how, ax, k] of moving) {
      if (how === 'spin') x.rotation[ax] = turn * k; else if (how === 'belt') x.position[ax] = x.userData.p[['x', 'y', 'z'].indexOf(ax)] + (turn * 0.37 % 1) * k; else if (how === 'jaw') x.rotation[ax] = k * (kind === 'saw' ? run : 1 - max(pulse, u.on ? 0.5 + 0.5 * sin(t * 15) : 0)); else if (how === 'push') x.position[ax] = x.userData.p[['x', 'y', 'z'].indexOf(ax)] + k * max(pulse, how === 'push' && kind === 'paint' && u.on ? 1 : 0);
      else if (how === 'open') x.rotation[ax] = k * u.open * 0.24; else if (how === 'reel') x.scale[ax] = max(0.1, u.reach / 0.45); else if (how === 'ride') x.position[ax] = x.userData.p[2] + u.reach - 0.45;
    }
    const b = (H.kick || 0) * pulse, z = (H.buzz || 0) * run * sin(t * 170); inner.position.copy(u.home); inner.position.z += b + z; inner.position.y += b * 0.35 + z * 0.7;
  };
  return o;
}
export function tipOf(o, v = new THREE.Vector3()) { if (!o?.userData.tipAt || !o.parent) return null; o.updateWorldMatrix(true, false); return v.set(...o.userData.tipAt).applyMatrix4(o.matrixWorld); }
/** Where the other hand goes on a tool for two. */
export function frontOf(o, v = new THREE.Vector3()) { if (!o?.userData.front || !o.parent) return null; const inner = o.children[0]; inner.updateWorldMatrix(true, false); return v.set(...o.userData.front).applyMatrix4(inner.matrixWorld); }
void exp;

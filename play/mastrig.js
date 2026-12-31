// play/mastrig.js: the machine with the post pounder on it, what you see and hear of it. A skid steer or a mini excavator (fence.rig.kind) with a
// tall mast on its arm: a block of steel is lifted up the mast and dropped on the post. The work is fence/passes/drive.js; this only looks, and
// keeps the parked machine solid. play/driveview.js runs it.
//
//   const M = makeMastRig({ scene, world, place, ex });      ex: the mini excavator he drives onto the trailer (Career): while fence.rig is aboard, that is the machine with the mast on
//   M.update(dt, { fence, riders })     riders: everybody on this Project, [{ person, state, pass, mine }]. Whoever has the pose 'ride' is on it
//   M.clear()                           the next Project
// It never says where the machine stands or who has it (fence.rig): play/rigride.js and duo/game.js do, in the step.
import * as THREE from 'three';
import { Shape } from '../actors/shape.js';
import { mats } from '../actors/mats.js';
import { makeLoader } from '../actors/loader.js';
import { makeExcavator } from '../actors/excavator.js';
import { POSES } from '../actors/poses.js';
import { boarding, go } from '../actors/aboard.js';
import { postPoint } from '../fence/shape.js';
import { makeOf, tallOf, driveDepth, byMachine } from '../fence/driven.js';
import { MACH, strokeOf, swingOf, beatOf } from '../fence/passes/drive.js';

const { sin, cos, min, max, hypot, atan2, abs } = Math, wrap = (a) => atan2(sin(a), cos(a)), clamp = (v, a = 0, b = 1) => max(a, min(b, v));
/** In the seat, both hands on the sticks: the way he sits in every machine. */
POSES.ride = POSES.drive;
const RED = '#c8341c', STEEL = '#a7afb3', DARK = '#2b2e30', BLACK = '#1d1f20', LIFT = 1.15;

/** The mast, `high` feet of it, standing on the ground at the origin. The post stands at the origin too; the machine is behind, at +z. */
function buildMast(high) {
  const M = new Shape(), H = new Shape();
  for (const k of [-1, 1]) { M.box(0.16, high, 0.24, k * 0.44, high / 2, 0.86, DARK, { r: 0 }); M.box(0.05, high - 0.4, 0.1, k * 0.33, high / 2, 0.74, STEEL, { r: 0 }); M.bar([k * 0.44, high * 0.62, 0.9], [k * 0.62, 1.2, 2.0], 0.07, DARK, 6); }
  for (let y = 0.5; y < high; y += 2.1) M.box(0.8, 0.16, 0.12, 0, y, 0.92, DARK, { r: 0 }); M.box(1.2, 0.34, 0.6, 0, high, 0.8, RED, { r: 0.05 }); M.box(1.5, 0.1, 0.9, 0, 0.05, 1.0, STEEL, { r: 0.02 });
  M.add(new THREE.CylinderGeometry(0.3, 0.3, 0.16, 16).rotateZ(Math.PI / 2), STEEL, new THREE.Matrix4().makeTranslation(0, high + 0.12, 0.6)); M.bar([0.24, 0.8, 1.05], [0.24, high - 0.6, 1.05], 0.09, BLACK, 8); M.bar([0.24, 0.8, 1.05], [0.24, high * 0.5, 1.05], 0.12, RED, 8);
  M.box(1.5, 1.5, 0.3, 0, 1.6, 1.5, RED, { r: 0.05 }); for (const k of [-1, 1]) M.bar([k * 0.4, 2.3, 1.4], [k * 0.3, 2.9, 3.0], 0.05, BLACK, 6);      // the plate that hangs on the arm, and its hoses
  for (const k of [-1, 1]) M.box(0.1, 0.16, 0.9, k * 0.34, 3.0, 0.34, STEEL, { r: 0 });      // the two arms that keep the post in the middle
  H.box(0.86, 2.1, 0.86, 0, 1.05, 0, '#3a3f42', { r: 0.08 }); H.box(0.9, 0.16, 0.9, 0, 1.75, 0, RED, { r: 0 }); H.box(0.62, 0.12, 0.62, 0, 0.06, 0, STEEL, { r: 0.02 }); H.box(0.94, 1.3, 0.3, 0, 1.1, 0.56, DARK, { r: 0.03 });
  const g = new THREE.Group(), block = H.mesh(mats.paint); g.add(M.mesh(mats.paint), block); return { g, block };
}

export function makeMastRig({ scene, world = null, place = null, ex = null }) {
  const last = new Map(), ground = place?.y ? (x, z) => place.y(x, z) : null; let leaving = null, R = null, F = null, m = null, mast = null, high = 10, box = null, rode = null; const S = { x: 0, z: 0, h: 0, y: 5 }, seat = new THREE.Vector3(), q = new THREE.Quaternion();
  const solid = (on) => { if (!world || R?.boxed) return; if (on && !box) { box = { x: R.x, z: R.z, hx: 3.1, hz: 4, rot: R.h, top: 8, tag: 'yardrig' }; world.add(box); } else if (!on && box) { world.remove(box); box = null; } };
  /** The mast hangs on this one: the yard's machine, or the mini excavator at the shop, on the trailer and in between. What it had on is not seen meanwhile. */
  function wear(q) { const hang = q === ex ? ex.tool : R.kind === 'ex' ? m.tool : m.carriage; if (mast.g.parent === hang) return; bare(); if (q === ex) for (const c of hang.children) { c.userData.off = c.visible; c.visible = false; } hang.add(mast.g); }
  const bare = () => { if (!ex || mast?.g.parent !== ex.tool) return; mast.g.removeFromParent(); for (const c of ex.tool.children) c.visible = c.userData.off !== false; };
  function clear() { bare(); solid(false); m?.dispose(); m = mast = R = F = rode = leaving = null; last.clear(); hangs.clear(); hangs1 = null; }
  function build(f) {
    clear(); F = f; R = f.rig; const D = f.posts.filter((p) => byMachine(f, p)); high = max(...D.map((p) => tallOf(f, p))) + driveDepth(f) + 2.9; m = (R.kind === 'ex' ? makeExcavator : makeLoader)({ x: R.x, z: R.z, heading: R.h, world: place ? { y: place.y, add() {}, remove() {} } : null, surface: place?.surface }); Object.assign(S, { x: R.x, z: R.z, h: R.h, y: high * 0.6 });
    mast = buildMast(high); const hang = R.kind === 'ex' ? m.tool : m.carriage; for (const c of [...hang.children]) c.visible = false; hang.add(mast.g); scene.add(m.obj);
  }
  /** The post in the jaws (f.rig.n, no number: there is one): the kind that is wanted next, or null when they are empty. */
  function nextUp(f, p) { if (R.n === 0) return null; if (p && p.driven && p.state === 'stake') return p; return f.posts.find((o) => byMachine(f, o) && o.state === 'stake') || (R.n ? f.posts.find((o) => byMachine(f, o)) : null) || null; }
  /** Hanging in the mast, a hand off the grass, till it is driven. */
  const hangs = new Map(); let hangs1 = null;
  function inJaws(f, p) {
    const Y = p && makeOf(f, p), key = p ? `${Y.name} ${Y.r} ${tallOf(f, p)}` : ''; if (key === hangs1) return; hangs1 = key; for (const o of hangs.values()) o.visible = false; if (!p) return;
    let o = hangs.get(key); if (!o) { const S1 = new Shape(), h = tallOf(f, p) + driveDepth(f, p), c = Y.color || (Y.wood ? '#b48f5c' : f.spec.colour === 'black' || f.spec.panel ? '#26292b' : f.spec.colour === 'green' ? '#2c5a3f' : '#b4babd'); if (Y.shape === 'own' && (Y.wood || f.spec.panel)) S1.box(Y.r * 2, h, Y.r * 2, 0, 0.3 + h / 2, 0, c, { r: 0 }); else S1.bar([0, 0.3, 0], [0, 0.3 + h, 0], Y.r, c, 10); hangs.set(key, o = S1.mesh(mats.paint)); mast.g.add(o); } o.visible = true;
  }
  return {
    clear, get machine() { return m; }, get mast() { return mast; },
    update(dt, { fence: f, riders }) {
      if (!f?.rig) { if (m) clear(); return; } if (F !== f) build(f); if (!(dt > 0)) dt = 1e-3;
      const w = riders.find((k) => k.state?.pose === 'ride' && k.state.mode === 'walk') || null, o = w?.person.obj, up = w && w.person !== rode?.person, x0 = S.x, z0 = S.z, h0 = S.h;
      if (w) { if (up || w.person.going) { S.x = R.x; S.z = R.z; S.h = R.h; } else { S.x = o.position.x; S.z = o.position.z; S.h = o.rotation.y; } solid(false); }
      else { const dx = R.x - S.x, dz = R.z - S.z, d = hypot(dx, dz), k = d > 0.01 ? min(1, dt * max(5, d * 0.8) / d) : 1; S.x += dx * k; S.z += dz * k; S.h += wrap(R.h - S.h) * k; /* drawn the way it counts, not only where */ if (d < 0.05) { if (!box && !R.on) solid(true); } else solid(false); }
      if (rode && rode.person !== w?.person) leaving = { ...rode, t: 0 }; rode = w; const jump = hypot(S.x - x0, S.z - z0) > 8, v = jump ? 0 : ((S.x - x0) * -sin(S.h) + (S.z - z0) * -cos(S.h)) / dt; if (jump) m.place(S.x, S.z, S.h);
      // a skid steer keeps its arms low with the mast on; an excavator holds its boom out
      if (R.kind === 'ex') m.bit.depth = -2.2; m.follow(dt, S.x, S.z, S.h, clamp(v, -14, 14), !!w, R.kind === 'ex' ? { swing: 0, reach: MACH.ex.reach } : { fy: 1.2, up: 0 }); m.draw(dt, 1);
      const far = !!ex && !!R.aboard && ex.obj.visible; wear(far ? ex : m); const hang = mast.g.parent; mast.g.position.set(0, -hang.position.y + (far ? 0.8 : 0.06), R.kind === 'ex' ? 0 : -MACH.loader.reach - hang.position.z);
      // the block: up on the mast while he drives about, down on the end of the post while he works, and up and down with every blow
      const P = w?.pass, p = P && P.post != null ? (typeof P.post === 'number' ? f.posts[P.post] : P.post) : null, at = p && p.driven && p.state === 'post' && P.kind === 'drivem' && P.phase !== 'walk' && P.phase !== 'ride', hung = nextUp(f, p); let y = hung ? tallOf(f, hung) + driveDepth(f, hung) + 0.35 : high * 0.6, lean = 0;
      if (at) { const top = tallOf(f, p) + p.high / 12, a = postPoint(f, p, 0), b = postPoint(f, p, top), ax = b[0] - a[0], az = b[2] - a[2]; y = b[1]; if (P.phase === 'stand') y = tallOf(f, p) + driveDepth(f) + 0.5; else if (P.phase === 'pound' || P.swing > 0) y += LIFT * strokeOf(P.swing ?? swingOf(f, p, beatOf(p, 'mach'))); lean = -atan2(ax * cos(S.h) - az * sin(S.h), max(1, b[1] - a[1])); if (P.phase === 'stand') lean = 0; }
      S.y = at && P.phase !== 'stand' && y < S.y && S.y - y < LIFT * 1.6 ? y : S.y + (y - S.y) * min(1, dt * (at && P.phase !== 'stand' ? 40 : 5));      // down in the same moment as the post
      mast.block.position.y = S.y; mast.g.rotation.z += (lean - mast.g.rotation.z) * min(1, dt * 14); inJaws(f, at ? null : hung);
      // on it: up from where he stood, then in the seat. Off it: down to where he stands now. The friend's place comes in a moment after the news, so he sits until it does
      const inSeat = (p) => { m.obj.updateMatrixWorld(true); m.seat.getWorldPosition(seat); m.seat.getWorldQuaternion(q); p.obj.position.copy(seat); p.obj.quaternion.copy(q); };
      if (up) { const from = last.get(w.person); w.person.going = from && hypot(from.x - S.x, from.z - S.z) < 12 ? boarding(m, from, 1, ground) : null; if (w.person.going) go(w.person, 0); }
      if (w && !w.person.going) inSeat(w.person);
      if (leaving) { const L = leaving, p = L.person, s = L.state, d = hypot(s.x - S.x, s.z - S.z); L.t += dt; if (p === w?.person || s.mode !== 'walk') leaving = null; else if (d < 3 && L.t < 0.4) inSeat(p); else { leaving = null; if (d < 12) { const to = { x: s.x, z: s.z, h: s.heading }; p.going = boarding(m, to, -1, ground); go(p, 0, to); } } }
      for (const k of riders) { const O = k.person.obj; if (k !== w && !k.person.going && hypot(O.position.x - S.x, O.position.z - S.z) > 3) last.set(k.person, { x: O.position.x, z: O.position.z, h: O.rotation.y }); }
      void abs; void wrap; void makeOf;
    },
  };
}

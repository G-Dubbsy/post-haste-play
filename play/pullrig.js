// play/pullrig.js: the truck or the skid steer that stretches the page wire, when a player picked one (WAYS in fence/farm.js). It backs up to the
// end post with somebody from the crew at the wheel, is hooked to the stretcher bar, leans on the wire while the button is held, and drives off.
// The work and the numbers are in fence/passes/farm.js: this only looks, keeps the machine solid, and says when it is there (fence.hitched).
//
//   const T = makePullRig({ scene, world, place, folk });      folk(): everybody and every animal it has to wait for, [[x, z], ...]
//   T.update(dt, fence)      once a frame, for every run that is being stretched, whoever is at it
//   T.clear()                the next Project
import * as THREE from 'three';
import { mats } from '../actors/mats.js';
import { makeLoader } from '../actors/loader.js';
import { makeTruck } from '../actors/truck.js';
import { makePerson } from '../actors/person.js';
import { WAYS, pullSpot } from '../fence/farm.js';
import { deepIn } from '../life/cars.js';
import { emit } from '../shared/bus.js';

const { min, max, abs, sin, cos, hypot } = Math;
/** half: how wide and long it is for whoever stands about. hook: where the chain goes on, behind it. far: how far off it starts. */
const RIG = { truck: { hx: 3.35, hz: 10.1, hook: [10.6, 1.9], far: 28, v: 13, top: 7 }, skid: { hx: 3.1, hz: 4.6, hook: [4.4, 1.5], far: 24, v: 10, top: 7 } }, GIVE = 1.6, KEEP = 3.2;
/** What it stops for besides people: every machine, truck and trailer, a wheelbarrow, what lies about. room: feet it keeps, side and ends. tell: seconds it stands there before it says so, and again after that. gone: seconds stood on its way off, and from so many feet nobody minds that it is gone. */
const HIS = /^(truck|trailer|loader|auger|ex|crewtruck|traffic|delivery|part|yard(cart|pile|rig|thing|lift|roll))$/, STOP = { room: [0.3, 0.7], tell: [4, 14], gone: [[6, 60], [25, 14]] };

export function makePullRig({ scene, world = null, place = null, folk = () => [] }) {
  const pool = [], chainG = new THREE.CylinderGeometry(1, 1, 1, 6), UP = new THREE.Vector3(0, 1, 0), a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3(), q = new THREE.Quaternion(); let F = null;
  const solid = (R, on) => { if (!world) return; if (R.box) { world.remove(R.box); R.box = null; } if (on) { const K = RIG[R.kind]; world.add(R.box = { x: R.x, z: R.z, hx: K.hx, hz: K.hz, rot: R.h, top: K.top, tag: 'yardrig' }); } };
  function make(kind) {
    const w = place ? { y: place.y, add() {}, remove() {} } : null, m = (kind === 'truck' ? makeTruck : makeLoader)({ x: 0, z: 0, heading: 0, world: w, surface: place?.surface }), man = makePerson({ seed: kind === 'truck' ? 31 : 44, role: 'crew' }), g = new THREE.Group();
    man.obj.rotation.order = 'YXZ'; const lines = [0, 1].map(() => { const c = new THREE.Mesh(chainG, mats.metal); c.geometry = chainG; c.castShadow = true; g.add(c); return c; }); g.visible = false; scene.add(m.obj, man.obj, g); const R = { kind, m, man, g, lines, run: null, off: 0, was: 0, go: '', x: 0, z: 0, h: 0, box: null, T: 0 }; hide(R); pool.push(R); return R;
  }
  function hide(R) { R.run = null; R.go = ''; R.m.obj.visible = R.man.obj.visible = R.g.visible = false; if (R.box) solid(R, false); }
  /** The first clear stretch out from the spot, up to `far` feet: it comes from there and goes back there. */
  const roomOut = (f, S, far, half) => { let k = 0; const ok = (d) => !f.freeAt || [-3, 0, 3].every((w) => f.freeAt(S.x + S.dx * d - S.dz * w, S.z + S.dz * d + S.dx * w)); while (k < far && ok(k + half + 2)) k += 2; return max(6, k); };
  /** Is anybody standing where it is about to be? It waits: nothing and nobody gets driven into. */
  function inWay(R, x, z) { const K = RIG[R.kind], c = cos(R.h), s = sin(R.h); for (const [px, pz] of folk()) { const ex = px - x, ez = pz - z, lx = ex * c - ez * s, lz = ex * s + ez * c; if (abs(lx) < K.hx + KEEP && abs(lz) < K.hz + KEEP) return true; } return false; }
  /** One of his things there, deeper in it than it stands now? At x, z, coming from x0, z0. */
  const one0 = { x: 0, z: 0, hx: 0, hz: 0, rot: 0 }, one1 = { ...one0 }; function met(R, x, z, x0 = 1e9, z0 = 1e9) {
    if (!world?.all) return false; const K = RIG[R.kind]; Object.assign(one0, { x, z, hx: K.hx + STOP.room[0], hz: K.hz + STOP.room[1], rot: R.h }); Object.assign(one1, one0, { x: x0, z: z0 });
    for (const s of world.all()) { if (s === R.box || s.off || !HIS.test(s.tag || '') || abs(s.x - x) > 34 || abs(s.z - z) > 34) continue; const o = { x: s.x, z: s.z, hx: s.r ?? s.hx, hz: s.r ?? s.hz, rot: s.rot || 0 }, d = deepIn(one0, o); if (d > 0 && d > deepIn(one1, o) + 1e-3) return true; } return false;
  }
  const tell = (R, dt) => { if ((R.say -= dt) > 0) return; R.say = STOP.tell[1]; emit('digNote', { text: `The ${R.kind === 'truck' ? 'truck' : 'skid steer'} can't get ${R.go === 'out' ? 'away from' : 'to'} the end post. Something is in the way`, who: 'you' }); };
  function line(m, A, B, r) { d.subVectors(B, A); const L = d.length(); m.position.copy(A).addScaledVector(d, 0.5); m.quaternion.copy(q.setFromUnitVectors(UP, d.divideScalar(L || 1))); m.scale.set(r, L, r); }
  function start(f, run) {
    const kind = run.mesh.way, W = WAYS.find((w) => w.id === kind), R = pool.find((r) => r.kind === kind && !r.run) || make(kind), S = pullSpot(f, run, run.mesh.from ? 0 : 1, W.back), K = RIG[kind];
    Object.assign(R, { run, S, h: S.h, go: 'in', far: roomOut(f, S, K.far, K.hz), T: 0, v: 0, held: 0, say: STOP.tell[0] }); R.off = R.far; while (R.off > 0 && met(R, S.x + S.dx * R.off, S.z + S.dz * R.off)) R.off = max(0, R.off - 1);      /* it never turns up in one of his things: nearer, where it is clear */
    R.x = S.x + S.dx * R.off; R.z = S.z + S.dz * R.off; R.m.place(R.x, R.z, R.h); R.m.obj.visible = R.man.obj.visible = true; return R;
  }
  function one(R, dt, f) {
    const M = R.run.mesh, K = RIG[R.kind], busy = M.way === R.kind && (M.state === 'limp' || M.state === 'pull' || (M.state === 'snap' && M.front < R.run.len)); if (!busy && R.go !== 'out') { R.go = 'out'; solid(R, false); }
    if (R.go === 'on' && M.state === 'pull') R.T += ((M.T || 0) - R.T) * min(1, dt * 12); else if (R.go !== 'on') R.T = 0;
    const want = R.go === 'in' ? 0 : R.go === 'out' ? R.far : R.T * GIVE, gap = want - R.off, top = R.go === 'on' ? 6 : min(K.v, 1.5 + abs(gap) * 1.6); let v = max(-top, min(top, gap / max(dt, 1e-3)));
    const nx = R.S.x + R.S.dx * (R.off + v * dt), nz = R.S.z + R.S.dz * (R.off + v * dt); const his = R.go !== 'on' && abs(v) > 0.05 && met(R, nx + R.S.dx * Math.sign(v) * 2, nz + R.S.dz * Math.sign(v) * 2, R.x, R.z); if (his || (R.go !== 'on' && abs(v) > 0.05 && inWay(R, nx + R.S.dx * Math.sign(v) * 2, nz + R.S.dz * Math.sign(v) * 2))) { v = 0; R.held += dt; if (his) { R.v = 0; tell(R, dt); } } else if (R.go !== 'on' && R.held) { R.held = 0; R.say = STOP.tell[0]; if (R.box) solid(R, false); }
    if (R.held > 0.5 && !R.box) solid(R, true); if (R.go === 'out' && STOP.gone.some(([t, d]) => R.held > t && folk().every(([px, pz]) => hypot(px - R.x, pz - R.z) > d))) { hide(R); return; }      // nobody close: it has found its way off
     R.v += (v - R.v) * min(1, dt * 9); if (abs(R.v * dt) > abs(gap)) R.v = gap / max(dt, 1e-3);
    R.off += R.v * dt; R.x = R.S.x + R.S.dx * R.off; R.z = R.S.z + R.S.dz * R.off; if (R.go === 'in' && R.off < 0.15) { R.go = 'on'; solid(R, true); } if (R.go === 'out' && R.off > R.far - 0.3) { hide(R); return; }
    const pull = R.go === 'on' && M.state === 'pull' ? min(1, 0.35 + R.T * 0.6) : 0; if (R.kind === 'truck') R.m.follow(dt, R.x, R.z, R.h, R.v, 0, true, pull, false); else R.m.follow(dt, R.x, R.z, R.h, R.v, true, { fy: 0.6, up: false }); R.m.draw(dt, 1);
    R.m.obj.updateMatrixWorld(true); R.m.seat.getWorldPosition(R.man.obj.position); R.m.seat.getWorldQuaternion(R.man.obj.quaternion); R.man.update(dt, { pose: R.m.pose, carry: 'none', steer: 0, gas: pull, shake: 0 });
    const B = f.barAt, hook = R.go === 'on' && B && B.run === R.run.id; R.g.visible = hook; if (!hook) return; a.set(R.x - R.S.dx * K.hook[0], (place?.y?.(R.x, R.z) ?? 0) + K.hook[1], R.z - R.S.dz * K.hook[0]); line(R.lines[0], a, b.set(...B.lo), 0.035); line(R.lines[1], a, b.set(...B.hi), 0.035);
  }
  return {
    pool,
    update(dt, f) {
      if (F !== f) { this.clear(); F = f; } if (!f?.spec.farm) return; f.hitched ||= (run) => pool.some((R) => R.run === run && R.go === 'on');
      for (const r of f.runs) { const M = r.mesh; if (r.gate || !M || !RIG[M.way] || (M.state !== 'limp' && M.state !== 'pull') || pool.some((R) => R.run === r && R.kind === M.way && R.go !== 'out')) continue; start(f, r); }
      for (const R of pool) if (R.run) one(R, max(dt, 1e-3), f);
    },
    clear() { for (const R of pool) hide(R); if (F) F.hitched = null; F = null; },
  };
}

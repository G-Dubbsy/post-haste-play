// play/driveview.js: driven posts of any kind (fence/driven.js), what you see and hear of it. The gas post pounder or the hand driver on the top end of the post, his
// hands on its handles, the step ladder he is up on while the post is still tall, the orange ring painted where the post meets the grass, and
// the exhaust, dust and dirt. The machine with the post pounder on it is play/mastrig.js. For you and for everybody else on the Project. It only looks: the work is fence/passes/drive.js.
//
//   const dv = makeDriveView({ scene, me, duo, air, place, soil });
//   dv.aim({ fence, pass, others })            before the people are drawn: where everybody's hands go
//   dv.update(dt, { fence, pass, others })     after: the driver, the ladder, the ring, and what flies off
//   dv.clear()                                 the next Project
import * as THREE from 'three';
import { emit, on } from '../shared/bus.js';
import { mats } from '../actors/mats.js';
import { lookOf } from '../shared/rust.js';
import { SKINS } from '../shared/skins.js';
import { POSES, K, SIDES } from '../actors/poses.js';
import { kitHere, whole, bits, spot } from '../shared/kit.js';
import { postPoint } from '../fence/shape.js';
import { makeOf, tallOf, anyDriven } from '../fence/driven.js';
import { stepFor, LADDER } from '../fence/passes/drive.js';
import { Shape } from '../actors/shape.js';
import { makeMastRig } from './mastrig.js';
import { hue } from '../view/fxpool.js';

const V3 = THREE.Vector3, { sin, cos, abs, min, max, hypot, random, PI } = Math, UP = new V3(0, 1, 0), clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v), smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const ON = new Set(['stand', 'climb', 'hold', 'pound', 'deep']), DRIVES = new Set(['drive', 'drivem']);
// how far down over the post each one sits, and where its handles are. How high he likes them is LADDER in fence/passes/drive.js
const GAS = { m: 'post-pounder', in: 0.62, grip: 1.17, wide: 0.72 }, HAND = { m: 'post-driver', in: 1.86, grip: 1.04, wide: 0.38, lift: 1.15 };
const SMOKE = hue('#9a9791'), DARK = hue('#4a4742'), REV = { grow: 2.4, rise: 1.2, drag: 1.9, drop: 0 }, LOW = { grow: 2.2, rise: 0.1, drag: 2.2, drop: 0 };

/** Both hands up on the handles, feet apart. The hands themselves are led to the handles (dv.aim). gas: the post is still on its way up. */
POSES.pound = (P, c) => {
  const q = sin(c.pt * 47) * 0.012, lift = c.gas || 0, put = (k, v) => { P[K[k]] = v; };
  for (const [s, k] of SIDES) { put(`${s}x`, k * 0.5); put(`${s}y`, 5.1 - lift * 1.4 + q); put(`${s}z`, -1.05); put(`${s}px`, k); put(`${s}py`, -0.5); put(`${s}pz`, 0.3); put(`${s}curl`, 1.7); }
  P[K.sp] += 0.05 + lift * 0.25; P[K.hp] += 0.03 + lift * 0.2; P[K.np] += -0.18 + lift * 0.3; P[K.drop] += 0.1 + lift * 0.3; P[K.wide] += 0.2;
};

/** Without the kit: near enough, drawn in code. */
const plain = (r, h) => { const a = new THREE.CylinderGeometry(r, r, h, 12).translate(0, h / 2, 0), n = a.attributes.position.count, c = new Float32Array(n * 3).fill(0.12); a.setAttribute('color', new THREE.BufferAttribute(c, 3)); return a; };
const mesh = (g, m = 'cloth') => { const o = new THREE.Mesh(g, mats[m]); o.castShadow = o.receiveShadow = true; return o; };

/** A step ladder, open, `high` feet: its feet on the ground at the origin, the steps toward +z (him). */
const ladders = new Map();
function ladderOf(high) {
  if (ladders.has(high)) return ladders.get(high); const S = new Shape(), Y = '#e3b21c', z0 = 0.95, z1 = 0.16, zAt = (y) => z0 + (z1 - z0) * y / high;
  for (const k of [-1, 1]) { S.bar([k * 0.8, 0.04, z0], [k * 0.52, high, z1], 0.055, Y, 6); S.bar([k * 0.8, 0.04, -z0], [k * 0.5, high, -z1], 0.045, Y, 6); S.bar([k * 0.72, high * 0.36, zAt(high * 0.36)], [k * 0.72, high * 0.36, -zAt(high * 0.36)], 0.025, '#8d979b', 5); for (const z of [z0, -z0]) S.box(0.2, 0.1, 0.24, k * 0.8, 0.05, z, '#26292b', { r: 0 }); }
  for (let y = 1; y < high - 0.4; y++) { const w = 1.6 - 0.56 * y / high; S.box(w, 0.07, 0.4, 0, y - 0.035, zAt(y) - 0.1, '#c9d0d3', { r: 0 }); if (y % 2) S.bar([-w / 2, y, -zAt(y)], [w / 2, y, -zAt(y)], 0.03, '#c9d0d3', 5); } S.box(1.2, 0.12, 0.62, 0, high, 0, Y, { r: 0.02 });
  const g = S.geometry(); ladders.set(high, g); return g;
}

export function makeDriveView({ scene, me, duo = null, air = null, place = null, soil = null, world = null }) {
  const root = new THREE.Group(); root.name = 'post driving'; scene.add(root); const recs = new Map(), q = new THREE.Quaternion(), qy = new THREE.Quaternion(), v = new V3(), w = new V3(), ax = new V3(); let t = 0;
  const paints = new Map(), paint = (c) => { if (!paints.has(c)) paints.set(c, new THREE.MeshBasicMaterial({ color: c, toneMapped: false })); return paints.get(c); }, ringG = new THREE.CylinderGeometry(1, 1, 0.13, 14, 1, true), mast = makeMastRig({ scene, world, place }); let sized = null, rung = 0;
  /** One ladder for the whole Project: tall enough for its tallest post. */
  const tallest = (f) => { if (sized !== f) { sized = f; rung = 0; for (const p of f.posts) if (p.driven) rung = max(rung, stepFor(f, { ...p, state: 'stake' }, true)); } return max(5, rung + 1.2); };
  const rec = (key, person) => { let h = recs.get(key); if (!h || h.person !== person) { h?.g.removeFromParent(); recs.set(key, h = { person, key, g: new THREE.Group(), held: false, r: new V3(), l: new V3(), bar: new V3(), up: 0, to: 0, own: null, st: 0, ex: 0, du: 0, at: new V3(), axis: new V3(0, 1, 0), yaw: 0, live: false }); root.add(h.g); } return h; };
  function build(h) {
    const lv = lookOf('pounder') || 0, now = kitHere() && `kit ${lv}`; if (h.kit === now) return; h.kit = now; h.g.clear(); const skin = lv || null, fin = SKINS[lv].mat, a = kitHere() && whole(GAS.m, { not: ['barrel'], key: 'drive', skin }), b = kitHere() && bits(GAS.m, ['barrel'], { skin }), d = kitHere() && whole(HAND.m);
    h.gas = new THREE.Group(); h.gas.add(mesh(a || plain(0.3, 1.9), fin)); h.barrel = b ? mesh(b, fin) : null; if (h.barrel) h.gas.add(h.barrel); h.tube = mesh(d || plain(0.15, 2)); h.ring = new THREE.Mesh(ringG);
    h.lad = new THREE.Mesh(undefined, mats.cloth); h.lad.castShadow = h.lad.receiveShadow = true; h.lad.visible = false;
    h.g.add(h.gas, h.tube, h.ring, h.lad);
  }
  let fenceOf = null; const postOf = (f, pass) => (typeof pass.post === 'number' ? f.posts[pass.post] : pass.post) || null;
  /** 0..1: how high the hand driver is lifted, s through its stroke. Up, a breath, and down hard. */
  const stroke = (s) => smooth(0, 0.5, s) * (1 - clamp((s - 0.6) / 0.12) ** 2);

  /** Where the driver sits, for this frame. true: this person is at it. */
  function seat(h, st, pass, f) {
    const p = DRIVES.has(pass?.kind) ? postOf(f, pass) : null; h.live = false; h.mach = pass?.kind === 'drivem'; if (!p || !p.driven || !(p.state === 'post' || (p.state === 'set' && pass.phase !== 'walk')) || !(ON.has(pass.phase) || (pass.phase === 'walk' && p.state === 'post'))) return false;
    const T = pass.byHand ? HAND : GAS, Y = makeOf(f, p), H = tallOf(f, p) + p.high / 12, a = postPoint(f, p, 0), b = postPoint(f, p, H); h.T = T; h.p = p; h.fat = Y.fat; h.mark = Y.ring; h.live = true; h.low = pass.phase === 'deep'; ax.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(); h.axis.copy(ax); let y = -T.in;
    if (T === HAND) { const s = pass.swing ?? h.st; y += HAND.lift * (pass.phase === 'pound' ? stroke(s) : 0); } else if (pass.phase === 'pound') y += abs(sin(t * 46)) * (pass.rock ? 0.12 : 0.05);
    h.at.set(b[0], b[1], b[2]).addScaledVector(ax, y); h.yaw = Math.atan2(-(p.x - st.x), -(p.z - st.z)); if (hypot(p.x - st.x, p.z - st.z) < 0.2) h.yaw = st.heading; return true;
  }
  function hands(h, st, pass) {
    const o = h.person.obj, near = h.live && !h.mach && pass.phase !== 'walk' && pass.phase !== 'lset' && hypot(h.p.x - o.position.x, h.p.z - o.position.z) < 3.4; if (!near) { h.to = 0; if (h.held) { h.held = false; h.person.reach('r', null); h.person.reach('l', null); h.person.twist(0, 0); } return; }
    const T = h.T, c = cos(h.yaw), n = sin(h.yaw), gy = place?.y?.(o.position.x, o.position.z) ?? 0; v.copy(h.at).addScaledVector(h.axis, T.grip); h.held = true;
    if (pass.phase === 'stand') {      // walking it up: hands on the post, the driver rides on its end
      const k = min(4.4, 2.6 + 2.2 * (1 - h.p.drop)); v.set(h.p.x, gy, h.p.z).addScaledVector(h.axis, k); h.r.copy(v); h.l.copy(v).addScaledVector(h.axis, 0.9); h.bar.copy(h.axis); h.person.reach('r', h.r, h.bar); h.person.reach('l', h.l, h.bar); const a = clamp(Math.atan2(sin(Math.atan2(-(v.x - o.position.x), -(v.z - o.position.z)) - st.heading), cos(Math.atan2(-(v.x - o.position.x), -(v.z - o.position.z)) - st.heading)), -0.9, 0.9); h.person.twist(a * 0.8, h.p.drop * 0.6); h.to = 0; return;
    }
    if (h.low) {      // on the grass and both hands round the post: pulling it, or walking it over
      const lift = 0.16 * abs(sin(t * 5)); v.set(h.p.x, gy, h.p.z).addScaledVector(h.axis, 3.1 + lift); h.r.copy(v); h.l.copy(v).addScaledVector(h.axis, 0.95); h.bar.copy(h.axis); h.person.reach('r', h.r, h.bar); h.person.reach('l', h.l, h.bar); h.person.twist(0, 0.12); h.to = 0; return;
    }
    // how far up the ladder he is: the pass says it for you (step), and it is worked out from the post for everybody else
    h.to = pass.step ?? (pass.phase === 'climb' ? min(h.to + 0.06, stepFor(fenceOf, h.p, T === HAND)) : stepFor(fenceOf, h.p, T === HAND, true)); if (pass.phase === 'climb') v.y = min(v.y, gy + h.up + LADDER.reach[0] + 0.2);
    const down = h.up, wide = T.wide * h.fat; h.r.set(v.x + c * wide, v.y - down, v.z - n * wide); h.l.set(v.x - c * wide, v.y - down, v.z + n * wide); h.bar.copy(h.axis); h.person.reach('r', h.r, h.bar); h.person.reach('l', h.l, h.bar); h.person.twist(0, 0);
  }
  function show(h, st, pass, f, dt, own) {
    build(h); const on1 = seat(h, st, pass, f), k = min(1, dt * 11), G = h.gas, D = h.tube, o = h.person.obj; h.up += (h.to - h.up) * k; if (abs(h.to - h.up) < 0.01) h.up = h.to; const gy = place?.y?.(o.position.x, o.position.z) ?? 0;
    const fat = on1 ? h.fat : DRIVES.has(pass?.kind) && pass.post != null ? makeOf(f, postOf(f, pass)).fat : 1; G.scale.set(fat, 1, fat); D.scale.set(fat, 1, fat); G.visible = on1 && !h.mach && h.T === GAS; D.visible = on1 && !h.mach && h.T === HAND; h.ring.visible = false;
    if (on1) { qy.setFromAxisAngle(UP, h.yaw); q.setFromUnitVectors(UP, h.axis).multiply(qy); const m = h.T === GAS ? G : D; m.position.copy(h.at); m.quaternion.copy(q); const up = h.p.high / 12; if (h.barrel) h.barrel.position.y = h.T === GAS && pass.phase === 'pound' ? -abs(sin(t * 46 + 1)) * 0.07 : 0; if (up > -0.05) { const a = postPoint(f, h.p, up); h.ring.visible = true; h.ring.material = paint(h.mark[0]); h.ring.scale.set(h.mark[1], 1, h.mark[1]); h.ring.position.set(a[0], a[1], a[2]); h.ring.quaternion.setFromUnitVectors(UP, h.axis); } }
    else if (pass?.kind === 'drive' && pass.phase === 'walk' && h.person.prop?.visible && st.carry && st.carry === makeOf(f, postOf(f, pass)).carry) {      // on the end of the post on his shoulder
      const u = h.person.prop, bb = u.geometry && (u.geometry.boundingBox || (u.geometry.computeBoundingBox(), u.geometry.boundingBox)); if (bb) { const m = pass.byHand ? D : G, T = pass.byHand ? HAND : GAS; u.updateWorldMatrix(true, false); ax.set(0, 0, 1).transformDirection(u.matrixWorld).negate(); v.set((bb.min.x + bb.max.x) / 2, (bb.min.y + bb.max.y) / 2, bb.min.z).applyMatrix4(u.matrixWorld).addScaledVector(ax, -T.in); m.visible = true; m.position.copy(v); m.quaternion.setFromUnitVectors(UP, ax); } }
    // the step ladder: under his boots, in his hands while he stands it up, or on the grass where he left it
    { const setting = own && pass?.phase === 'lset', L = own ? f.lad : null, his = !own && on1 && !h.mach && (h.to > 0 || pass.phase === 'climb'), lad = h.lad; lad.visible = (setting || his || !!L) && !(own && pass?.lad && !setting); if (lad.visible) { lad.geometry = ladderOf(tallest(f)); const x = setting || his ? o.position.x : L.x, z = setting || his ? o.position.z : L.z, r = setting ? pass.tiltL * 0.7 : L?.at != null && h.up > 0.5 ? L.rock * sin(t * 5) * 0.03 : 0; lad.position.set(x, place?.y?.(x, z) ?? 0, z); lad.rotation.set(0, setting || his ? h.person.obj.rotation.y : L.h, r); } }
    if (h.up > 0.02) { if (o.position.y !== h.own) o.position.y += h.up; h.own = o.position.y; } else h.own = null;
    if (!on1) { h.st = 0; return; } const p = h.p, gas = h.T === GAS, hot = pass.phase === 'pound';
    if (!own && pass.phase === 'pound') h.st = (h.st + dt / 0.66) % 1; else if (pass.phase !== 'pound') h.st = 0;
    if (gas && !h.mach && pass.phase !== 'walk') emit('engine', { who: makeOf(f, p).wood ? 'pounderWood' : 'pounder', x: p.x, z: p.z, y: h.at.y, rate: (hot ? 1 : 0.2) * (SKINS[lookOf('pounder') ?? -1]?.tone || 1), load: hot ? 1 : 0 });
    if (!air || !gas) return; const py = place?.y?.(p.x, p.z) ?? 0, dirt = hue(soil?.(p.x, p.z) || p.ground?.dirt || '#6b4a2c'), much = air.much ?? 1;
    if (h.mach) h.ex = 0; else h.ex += dt * (hot ? 11 : 3.5) * much; while (h.ex >= 1) { h.ex--; const e = spot(GAS.m, 'exhaust') || [-0.1, 1.7, -0.4]; w.set(...e).applyQuaternion(q).add(h.at); v.set(-0.2, 0.25, -1).applyQuaternion(q); const s = 1.5 + random() * 2.5; air.haze(w.x, w.y, w.z, v.x * s + random() - 0.5, v.y * s + 0.7, v.z * s + random() - 0.5, 0.7 + random() * 0.7, hot ? 0.42 : 0.28, hot && random() < 0.35 ? DARK : SMOKE, hot ? 0.36 : 0.2, REV); }
    if (hot) { h.du += dt * 22 * much; while (h.du >= 1) { h.du--; const a = random() * PI * 2, c = cos(a), n = sin(a), s = 0.6 + random() * 2; air.lump(p.x + c * 0.16, py + 0.06, p.z + n * 0.16, c * s, 1.2 + random() * 2.6, n * s, 3 + random() * 9, 0.035 + random() * 0.06, dirt, py); if (random() < 0.36) air.haze(p.x + c * 0.2, py + 0.12, p.z + n * 0.2, c * 1.5, 0.35, n * 1.5, 0.8 + random() * 0.6, 0.55, dirt, 0.24, LOW); } }
  }
  // the hand driver lands: the friend's stroke falls in with it, and the dirt round the post jumps
  const off = [on('blow', (d) => { for (const h of recs.values()) if (h.key !== 'me' && h.live && h.p && hypot(h.p.x - d.x, h.p.z - d.z) < 1) h.st = 0.72; if (!air) return; const x = d.x, z = d.z, y = place?.y?.(x, z) ?? 0, c = hue(soil?.(x, z) || '#6b4a2c'); air.clods({ x, y, z }, 4, 3, 1.8, soil?.(x, z) || '#6b4a2c'); for (let i = 0; i < 2; i++) air.haze(x, y + 0.15, z, (random() - 0.5) * 3, 0.4, (random() - 0.5) * 3, 0.9, 0.6, c, 0.24, LOW); })];
  const each = (fn, { pass, others }) => { fn(rec('me', me.person), me.state, pass, true); if (duo?.body) fn(rec('pal', duo.body.person), duo.body.state, others?.pass || null, false); };
  const dv = {
    root, recs,
    mast, aim(o) { if (!o.fence || !anyDriven(o.fence)) return; fenceOf = o.fence; each((h, st, pass) => { seat(h, st, pass, o.fence); hands(h, st, pass); }, o); },
    update(dt, o) { if (!o.fence || !anyDriven(o.fence)) return; t += dt; fenceOf = o.fence; each((h, st, pass, own) => show(h, st, pass, o.fence, dt, own), o); if (o.fence.rig) { const riders = []; each((h, st, pass, own) => riders.push({ person: h.person, state: st, pass, mine: own }), o); mast.update(dt, { fence: o.fence, riders }); } },
    clear() { mast.clear(); for (const h of recs.values()) { if (h.held) { h.person.reach('r', null); h.person.reach('l', null); } h.g.removeFromParent(); } recs.clear(); },
    dispose() { dv.clear(); off.forEach((f) => f()); root.removeFromParent(); },
  };
  return dv;
}

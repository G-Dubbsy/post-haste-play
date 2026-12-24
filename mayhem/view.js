// mayhem/view.js — draws what the mayhem worked out. Reads it, never changes it.
// Free people are drawn by their own controller; this only sets their feet on the hill. Everyone else is drawn here:
// floppy ones straight from the ragdoll, the rest through person.js poses (mayhem/poses.js).
import * as THREE from 'three';
import './poses.js';
import { B } from '../actors/body.js';
import { mats } from '../actors/mats.js';
import { outOf, go } from '../actors/aboard.js';
import { on } from '../shared/bus.js';
import { P as PART, NP } from './ragdoll.js';
import { lerp, clamp, wrap } from './people.js';
import { rollRadius } from './world.js';
import { makeThing, makeSplat, splitHat, muddy, meshTexture } from './shapes.js';
import { makeTroublesView } from './troubles-view.js';

const { sin, cos, abs, min, max, PI, hypot } = Math, V3 = THREE.Vector3, Qt = THREE.Quaternion;
/** The grips on its model (shapes.js): half the width between them, height, back. */
const FIST = [0.923, 1.789, 2.75];
const POSE = { stumble: 'windmill', duck: 'duck', hop: 'hop', brace: 'brace', dust: 'dust', fist: 'fist', laugh: 'laugh', dizzy: 'dizzy', haul: 'pull', grab: 'grab', hatOn: 'hatOn', inHole: 'inHole', rescue: 'run', yank: 'pull', joinCarry: 'run' };
// the lowest part of each bone that could go through the grass: [bone, how far it reaches below its own middle]
const LOW = [['footl', 0.29], ['footr', 0.29], ['toel', 0.1], ['toer', 0.1], ['shinl', 0.17], ['shinr', 0.17], ['hips', 0.36], ['forel', 0.14], ['forer', 0.14], ['fingl', 0.07], ['fingr', 0.07], ['chest', 0.3], ['head', 0.2]];

export function makeView(M, { scene, dust = null } = {}) {
  const { W } = M, gy = W.gy, F = M.folk, root = new THREE.Group(), shown = new Map(), ribbons = new Map(), splatM = new Map(), pairM = new Map(), off = []; scene.add(root); root.name = 'mayhem';
  const TV = M.troubles ? makeTroublesView(M, { scene, dust }) : null;
  const wetCol = new THREE.Color('#5a6166'), hardCol = new THREE.Color('#b4b8bb'), tmpCol = new THREE.Color();
  const q1 = new Qt(), q2 = new Qt(), q3 = new Qt(), v1 = new V3(), v2 = new V3(), W2 = Array.from({ length: NP }, () => new Qt()), X2 = Array.from({ length: NP }, () => new V3()), mid = new Qt(), spine = new Qt(), neck = new Qt(), e1 = new THREE.Euler();

  // ── People ──
  function person(p) {
    const bones = p.person.bones, split = splitHat(p.person.looks); p.v = { full: p.person.mesh.geometry, bare: split?.bare || null, hatG: split?.hat || null, hand: null, from: bones.map(() => new Qt()), fromHip: new V3(), falling: false, mudN: 0, rose: 0, bend: null, soft: p.person.obj.children.find((c) => c !== p.person.rig) };
    if (split) { const h = new THREE.Mesh(split.hat, mats.cloth); h.castShadow = true; h.visible = false; h.scale.setScalar(p.tall); root.add(h); p.v.hand = h; } p.person.obj.rotation.order = 'YXZ';
  }
  const slopeAt = (x, z, fx, fz, r = 1.2) => (gy(x + fx * r, z + fz * r) - gy(x - fx * r, z - fz * r)) / (2 * r);
  function settle(p, lift = 0) {                                               // feet on the hill, leaning a little with it
    const o = p.person.obj, h = o.rotation.y, x = o.position.x, z = o.position.z; o.position.y = gy(x, z) + lift; o.rotation.x = Math.atan(slopeAt(x, z, -sin(h), -cos(h))) * 0.7; o.rotation.z = -Math.atan(slopeAt(x, z, -cos(h), sin(h))) * 0.7;
    p.v.soft.position.y = 0.035 - lift;
  }
  /** Turn a list of 11 world parts into bone turns. Hips go to hipAt (in rig space). */
  function pose(p, parts, objQ, w) {
    const b = p.person.bones, inv = q3.copy(objQ).invert(), rel = (bone, a, par) => { q1.copy(par).invert().multiply(a); if (w >= 1) b[bone].quaternion.copy(q1); else b[bone].quaternion.slerp(q1, w); };
    const hips = parts[PART.hips], chest = parts[PART.chest], head = parts[PART.head]; spine.copy(hips).slerp(chest, 0.5); neck.copy(chest).slerp(head, 0.5);
    q1.copy(inv).multiply(hips); if (w >= 1) b[B.hips].quaternion.copy(q1); else b[B.hips].quaternion.slerp(q1, w); rel(B.spine, spine, hips); rel(B.chest, chest, spine); rel(B.neck, neck, chest); rel(B.head, head, neck);
    for (const s of 'lr') { const A = parts[PART['arm' + s]], T = parts[PART['thigh' + s]]; rel(B['arm' + s], A, chest); rel(B['fore' + s], parts[PART['fore' + s]], A); rel(B['thigh' + s], T, hips); rel(B['shin' + s], parts[PART['shin' + s]], T); const h = b[B['hand' + s]], f = b[B['fing' + s]], t = b[B['foot' + s]]; h.quaternion.slerp(mid.identity(), w); f.quaternion.slerp(mid.setFromEuler(e1.set(0, 0, (s === 'l' ? 1 : -1) * 0.35)), w); t.quaternion.slerp(mid.setFromEuler(e1.set(-0.45, 0, 0)), w); b[B['toe' + s]].quaternion.slerp(mid.identity(), w); }
  }
  function clear(p, both) {                                                    // nothing pokes through the lawn
    const o = p.person.obj; o.updateMatrixWorld(true); let gap = 9; for (const [n, r] of LOW) { v1.setFromMatrixPosition(p.person.bones[B[n]].matrixWorld); gap = min(gap, v1.y - r * p.tall - gy(v1.x, v1.z)); }
    if (gap < 0 || both) o.position.y -= both ? clamp(gap, -2, 0.5) : gap; p.v.soft.position.y = gy(o.position.x, o.position.z) - o.position.y + 0.035;
  }
  function floppy(p, a) {
    const d = p.doll, o = p.person.obj, b = p.person.bones, v = p.v, t = p.tall; if (!v.falling) { v.falling = true; o.updateMatrixWorld(true); b.forEach((q, i) => v.from[i].copy(q.quaternion)); v.fromRot = o.quaternion.clone(); v.fromHip.setFromMatrixPosition(b[B.hips].matrixWorld); }
    for (let i = 0; i < NP; i++) { const k = i * 7, A = d.prev, C = d.cur; X2[i].set(lerp(A[k], C[k], a), lerp(A[k + 1], C[k + 1], a), lerp(A[k + 2], C[k + 2], a)); q1.set(A[k + 3], A[k + 4], A[k + 5], A[k + 6]); W2[i].set(C[k + 3], C[k + 4], C[k + 5], C[k + 6]); W2[i].copy(q1.slerp(W2[i], a)); }
    const w = clamp((d.t - 1 / 60 + a / 60) / 0.11, 0, 1); if (w < 1) { b.forEach((q, i) => q.quaternion.copy(v.from[i])); b[B.hips].quaternion.premultiply(v.fromRot); X2[0].lerpVectors(v.fromHip, X2[0], w); }   // slides out of whatever he was doing
    o.rotation.set(0, 0, 0); o.position.set(X2[0].x, X2[0].y - 3.02 * t, X2[0].z); b[B.hips].position.set(0, 3.02, 0); pose(p, W2, o.quaternion, w); if (p.person.prop) p.person.prop.visible = false; clear(p, false);
  }
  function rise(p, dt, a) {
    const o = p.person.obj, v = p.v, u = min(1, p.u + a / 60 / p.dur), kind = p.faceUp ? 'riseBack' : 'riseFront'; o.position.set(p.st.x, 0, p.st.z); o.rotation.set(0, p.st.heading, 0);
    if (v.rose !== p.riseN) { v.rose = p.riseN; p.person.look(null); p.person.jump(p.st.x, p.st.z, p.st.heading); for (let i = 0; i < 6; i++) p.person.update(0.1, { pose: kind, gas: 0, carry: 'none' }); }
    p.person.update(dt, { pose: kind, gas: u, carry: 'none' }); settle(p); const w = 1 - clamp(u * p.dur / 0.34, 0, 1), f = p.fall;
    if (w > 0 && f) {                                                         // from where he lay into the get-up
      const k = w * w * (3 - 2 * w), b = p.person.bones; for (let i = 0; i < NP; i++) W2[i].set(f[i * 7 + 3], f[i * 7 + 4], f[i * 7 + 5], f[i * 7 + 6]); pose(p, W2, o.quaternion, k);
      o.updateMatrixWorld(true); v1.set(f[0], f[1], f[2]); p.person.rig.worldToLocal(v1); b[B.hips].position.lerp(v1, k);
    }
    clear(p, u < 0.8);
  }
  function drawPerson(p, dt, a) {
    const o = p.person.obj, v = p.v, s = p.st; let lift = lerp(p.prev.y, p.y, a);
    const out = v.sunk && p.mode === 'free' ? v.sunk : null; v.sunk = null; if (p.mode !== 'free' && p.person.going) p.person.going = null;
    if (p.mode === 'floppy') floppy(p, a);
    else {
      v.falling = false;
      if (out && hypot(s.x - out.x, s.z - out.z) < 6) { p.person.going = outOf(out, gy); go(p.person, 0, { x: s.x, z: s.z, h: s.heading }); }      // out of a hole: up over the edge
      if (p.mode === 'rise') rise(p, dt, a);
      else if (!out && (p.ctl || p.mode !== 'free')) {
        o.position.set(lerp(p.prev.x, s.x, a), 0, lerp(p.prev.z, s.z, a)); o.rotation.set(0, p.prev.h + wrap(s.heading - p.prev.h) * a, 0); if (p.eye) { v2.set(...p.eye); p.person.look(v2); } else p.person.look(null);
        p.person.update(dt, { pose: POSE[p.mode] || (p.kind === 'you' && s.pose === 'dust' ? 'dust' : 'idle'), carry: s.carry || s.prop, gas: p.u, speed: s.speed, steer: p.mode === 'inHole' ? (p.rock || 0) : p.pipe ? clamp(p.pipe.om / 6, -1, 1) : (s.steer || 0) }); settle(p, lift); if (p.mode === 'inHole') v.sunk = { x: o.position.x, y: o.position.y, z: o.position.z, h: o.rotation.y };
      } else if (F.driving(p)) { const m = p.me; if (m?.hopping) o.position.y = max(o.position.y, gy(o.position.x, o.position.z)); }
      else { settle(p, lift + (p.person.over || 0)); if (s.tip) o.rotation.x += s.tip; }      // over: up a ladder, on the step box, in the air (actors/player.js, duo/puppet.js)
    }
    // hat, mud, loads
    const g = p.hat || !v.bare ? v.full : v.bare; if (p.person.mesh.geometry !== g && !(g === v.full && p.person.mesh.geometry === p.person.far)) p.person.mesh.geometry = g;
    if (v.hand) { const show = p.holding || (p.mode === 'hatOn' && !p.hat); v.hand.visible = show; if (show) { o.updateMatrixWorld(true); p.person.hand('r').getWorldPosition(v.hand.position); v.hand.position.y += 0.1; v.hand.quaternion.copy(o.quaternion); } }
    if (v.mudN !== p.mud.n) { v.mudN = p.mud.n; const side = p.faceUp ? 'back' : 'front'; if (p.mud.n <= 3) for (const q of [v.full, v.bare, p.person.far]) if (q) muddy(q, side, 0.06 + p.mud[side] * 0.3, p.person.seed * 1.7 + p.mud.n * 2.1); }
    const prop = p.person.prop; if (prop && s.carry === 'mesh') { prop.scale.setScalar(1.75); prop.position.y = 0.74; }
    if (s.carry === 'rail' && p.pipe && F.standing(p)) { if (prop) prop.visible = false; pipeOn(p, a); } else { if (v.bend) v.bend.visible = false; if (prop && s.carry && F.standing(p)) prop.visible = true; }
  }

  // ── The long one: bends as it swings ──
  const RN = 17, SG = 8;
  function pipeOn(p, a) {
    const v = p.v, P = p.pipe, o = p.person.obj; if (!v.bend) { const g = new THREE.BufferGeometry(), n = RN * SG, idx = []; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n }, (_, i) => { const e = i < SG || i >= n - SG; return e ? [0.02, 0.025, 0.03] : [0.5, 0.55, 0.57]; }).flat(), 3)); for (let i = 0; i < RN - 1; i++) for (let j = 0; j < SG; j++) { const k = (j + 1) % SG, A = i * SG + j, D = i * SG + k; idx.push(A, D, A + SG, D, D + SG, A + SG); } g.setIndex(idx); v.bend = new THREE.Mesh(g, mats.metal); v.bend.castShadow = v.bend.receiveShadow = true; v.bend.frustumCulled = false; root.add(v.bend); }
    v.bend.visible = true; const th = P.pth + wrap(P.th - P.pth) * a, bend = lerp(P.pb, P.bend, a), y = lerp(P.py, P.y, a), fx = -sin(th), fz = -cos(th), out = lerp(0.56, 0.5, P.low) * p.tall, cx = o.position.x - fz * out, cz = o.position.z + fx * out, base = gy(o.position.x, o.position.z), pos = v.bend.geometry.attributes.position, nor = v.bend.geometry.attributes.normal, r = 0.085, dy = P.tip + P.slope;
    for (let i = 0; i < RN; i++) { const s = (i / (RN - 1) * 2 - 1) * P.half, k = s / P.half, b = k * abs(k) * bend, x = cx + fx * s + fz * b, z = cz + fz * s - fx * b, h = base + y - P.sag * k * k + dy * s; for (let j = 0; j < SG; j++) { const q = j / SG * PI * 2, c = cos(q), n = sin(q), m = i * SG + j; pos.setXYZ(m, x - fz * c * r, h + n * r, z + fx * c * r); nor.setXYZ(m, -fz * c, n, fx * c); } } pos.needsUpdate = nor.needsUpdate = true;
  }

  // ── Loose things ──
  function things(a) {
    for (const t of W.things.values()) {
      let m = shown.get(t.id); if (!m) { if (t.kind === 'hat') { const p = F.list.find((q) => q.id === t.data.owner); m = new THREE.Mesh(p.v.hatG, mats.cloth); m.scale.setScalar(p.tall); m.castShadow = true; } else m = makeThing(t.kind, t.data); m.userData.t = t; shown.set(t.id, m); root.add(m); m.userData.fresh = true; }
      if (!t.awake && !m.userData.fresh && t.kind !== 'roll' && t.kind !== 'barrow') continue; m.userData.fresh = t.awake; const A = t.prev, C = t.cur; m.position.set(lerp(A[0], C[0], a), lerp(A[1], C[1], a), lerp(A[2], C[2], a)); q1.set(A[3], A[4], A[5], A[6]); q2.set(C[3], C[4], C[5], C[6]); m.quaternion.copy(q1.slerp(q2, a));
      if (t.kind === 'roll') { const r = t.data.r ?? rollRadius(t.data.left); m.scale.set(r, r, 1); if (t.data.trail?.length) ribbon(t.data.trail, t, a); }
      if (t.kind === 'barrow' && m.userData.fill) {
        const fill = t.data.fill ?? 1, st = t.data.set ?? 0, f = m.userData.fill;
        f.visible = fill > 0.05;
        if (f.visible) {
          f.scale.set(1, 0.55 + 0.45 * fill, 1);
          f.rotation.z = -(t.data.tilt || 0) * (1 - st) * 0.45;
          f.material.color.copy(tmpCol.copy(wetCol).lerp(hardCol, st));
        }
      }
      if (t.kind === 'bit') m.scale.setScalar(clamp((14 - t.age) / 2, 0.01, 1));
    }
    for (const [id, m] of shown) if (m.userData.t.gone) { root.remove(m); shown.delete(id); }
  }
  /** Whoever pushes a wheelbarrow has his fists on its handles. */
  function fists() {
    for (const p of F.list) { let t = null; if (p.mode === 'free' && p.st.carry === 'barrow') for (const q of W.things.values()) if (q.kind === 'barrow' && !q.gone && (p.barrow === q || p.holds === q || q.data.pusher === p || q.data.pusher === p.id)) { t = q; break; } const m = t && shown.get(t.id); if (m || p.v.fists) p.person.grab?.(m || null, FIST); p.v.fists = !!m; }
  }
  function drawSplats() {
    const alive = new Set();
    for (const sp of M.splats || []) {
      alive.add(sp.id);
      let m = splatM.get(sp.id);
      if (!m) { m = makeSplat(); splatM.set(sp.id, m); root.add(m); }
      m.position.set(sp.x, gy(sp.x, sp.z) + 0.02, sp.z);
      m.scale.set(sp.r, lerp(1.15, 0.48, sp.wet), sp.r);
      m.material.color.copy(tmpCol.copy(hardCol).lerp(wetCol, sp.wet));
    }
    for (const [id, m] of splatM) if (!alive.has(id)) { root.remove(m); m.material.dispose(); splatM.delete(id); }
  }
  function drawPairs() {
    const alive = new Set();
    for (const pr of M.pairs || []) {
      alive.add(pr.id);
      let m = pairM.get(pr.id);
      if (!m) { m = makeThing(pr.kind === 'pipe' ? 'pipe' : pr.kind === 'gate' ? 'gate' : 'roll'); m.rotation.order = 'YXZ'; pairM.set(pr.id, m); root.add(m); }
      m.position.set(pr.x, pr.y, pr.z);
      if (pr.kind === 'gate') m.rotation.set(0, pr.heading, PI / 2 + (pr.tilt || 0));
      else if (pr.kind === 'roll') { const r = rollRadius(pr.left ?? 50); m.scale.set(r, r, 1); m.rotation.set(0, pr.heading, pr.tilt || 0); }
      else m.rotation.set(0, pr.heading, (pr.tilt || 0) * 0.5);
    }
    for (const [id, m] of pairM) if (!alive.has(id)) { root.remove(m); pairM.delete(id); }
  }
  // ── Mesh on the ground behind a roll ──
  const NR = 90;
  function ribbon(trail, t, a) {
    let R = ribbons.get(trail); if (!R) { const g = new THREE.BufferGeometry(), idx = []; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NR * 6), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(NR * 4), 2).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Array.from({ length: NR * 2 }, () => [0, 1, 0]).flat(), 3)); for (let i = 0; i < NR - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); g.setIndex(idx); const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: meshTexture(), transparent: true, alphaTest: 0.25, side: THREE.DoubleSide })); m.frustumCulled = false; m.receiveShadow = true; root.add(m); R = { m, y: [], t: null, gone: 0 }; ribbons.set(trail, R); }
    if (t) { R.t = t; R.tip = [lerp(t.prev[0], t.cur[0], a), lerp(t.prev[1], t.cur[1], a) - (t.data.r || 0.3), lerp(t.prev[2], t.cur[2], a)]; R.lying = t.data.loose; }
  }
  function drawRibbons(dt) {
    for (const [trail, R] of ribbons) {
      const g = R.m.geometry, P = g.attributes.position, U = g.attributes.uv; if (R.gone) { R.gone -= dt; if (R.gone <= 0) { root.remove(R.m); g.dispose(); ribbons.delete(trail); continue; } } const n = min(NR - 1, R.gone ? Math.ceil(trail.length * R.gone / 0.6) : trail.length); let run = 0, k = 0;
      const put = (x, y, z, ax, az) => { P.setXYZ(k * 2, x - ax * 2.5, y, z - az * 2.5); P.setXYZ(k * 2 + 1, x + ax * 2.5, y, z + az * 2.5); U.setXY(k * 2, 0, run); U.setXY(k * 2 + 1, 9, run); k++; };
      for (let i = 0; i < n; i++) { const [x, y, z, ax, az] = trail[i], low = gy(x, z) + 0.07; if (R.y[i] == null) R.y[i] = max(low, y); R.y[i] += (low - R.y[i]) * (1 - Math.exp(-dt * 1.4)); if (i) run += hypot(x - trail[i - 1][0], z - trail[i - 1][2]) * 1.8; put(x, R.y[i], z, ax, az); }
      const last = trail[n - 1]; if (last && R.tip && !R.gone && R.lying) { run += hypot(R.tip[0] - last[0], R.tip[2] - last[2]) * 1.8; put(R.tip[0], max(gy(R.tip[0], R.tip[2]) + 0.07, R.tip[1]), R.tip[2], last[3], last[4]); } g.setDrawRange(0, max(0, k - 1) * 6); P.needsUpdate = U.needsUpdate = true;
    }
  }
  off.push(on('rollUp', (d) => { const R = ribbons.get(d.trail); if (R) R.gone = 0.6; }));

  // ── Dirt and dust ──
  if (dust) {
    off.push(on('thud', (d) => { dust.puff({ x: d.x, y: gy(d.x, d.z) + 0.3, z: d.z, n: 6 + Math.round(d.q * 8), color: '#8a6a45', size: 1.7, up: 2.2, spread: 4.5, life: 0.9, alpha: 0.42 }); dust.puff({ x: d.x, y: gy(d.x, d.z) + 0.4, z: d.z, n: 8, color: '#5d7a35', size: 0.2, up: 9, spread: 5, life: 0.7, alpha: 0.95, drop: 26 }); }),
      on('clang', (d) => { if (d.q > 0.2) dust.puff({ x: d.x, y: d.y, z: d.z, n: 5 + Math.round(d.q * 9), color: '#fff0b8', size: 0.26, up: 3, spread: 9 * d.q + 3, life: 0.32, alpha: 1, drop: 10 }); }),
      on('smash', (d) => dust.puff({ x: d.x, y: d.y, z: d.z, n: 10, color: '#d8cfc0', size: 1.1, up: 3, spread: 5, life: 0.7, alpha: 0.5 })), on('screech', (d) => dust.puff({ x: d.x, y: 0.3, z: d.z, n: 10, color: '#b9b4aa', size: 2, up: 1.5, spread: 6, life: 0.9, alpha: 0.4 })),
      on('holeTrap', (d) => dust.puff({ x: d.x, y: gy(d.x, d.z) + 0.35, z: d.z, n: 14, color: d.wet ? '#4e5d4a' : '#7b5a3a', size: 0.9, up: 5.5, spread: 4.5, life: 0.85, alpha: 0.7, drop: 18 })),
      on('holePop', (d) => dust.puff({ x: d.x, y: gy(d.x, d.z) + 0.4, z: d.z, n: 12, color: '#8a6845', size: 1.0, up: 6, spread: 5, life: 0.8, alpha: 0.65, drop: 16 })),
      on('barrowTip', (d) => dust.puff({ x: d.x, y: gy(d.x, d.z) + 0.45, z: d.z, n: 18, color: '#82878a', size: 0.85, up: 5, spread: 6.5, life: 0.9, alpha: 0.8, drop: 18 })),
      on('carryTip', (d) => dust.puff({ x: d.x, y: gy(d.x, d.z) + 0.4, z: d.z, n: 12, color: '#9a7e5a', size: 1.2, up: 3.5, spread: 5.5, life: 0.8, alpha: 0.55 })));
  }

  // ── Machines on a hill: sit them on it, before anyone climbs in ──
  function machine(m) { const d = m.draw; m.obj.rotation.order = 'YXZ'; m.draw = (dt, a) => { d(dt, a); const o = m.obj, h = o.rotation.y, x = o.position.x, z = o.position.z; o.position.y = gy(x, z); o.rotation.x = Math.atan(slopeAt(x, z, -sin(h), -cos(h), 4)); o.rotation.z = -Math.atan(slopeAt(x, z, -cos(h), sin(h), 3)); }; }

  function hose(pts, r = 0.075, color = '#2f8f4e') { const c = new THREE.CatmullRomCurve3(pts.map(([x, z]) => new V3(x, gy(x, z) + r, z))), m = new THREE.Mesh(new THREE.TubeGeometry(c, pts.length * 8, r, 7), new THREE.MeshLambertMaterial({ color })); m.castShadow = m.receiveShadow = true; root.add(m); return m; }
  function draw(dt, a) { for (const p of F.list) drawPerson(p, dt, a); things(a); fists(); drawRibbons(dt); drawSplats(); drawPairs(); TV?.draw(dt); }
  return { root, person, machine, hose, draw, obj: (id) => shown.get(id) || null, troubleObj: (tr) => TV?.objOf(tr) || null, dispose() { for (const f of off) f(); TV?.dispose(); root.removeFromParent(); } };
}

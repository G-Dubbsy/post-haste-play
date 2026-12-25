// actors/person.js — people. One skinned mesh each (one draw), bones moved by code.
//
//   const p = makePerson({ seed, role, colours });
//   scene.add(p.obj);  p.obj.position.set(x, 0, z);  p.obj.rotation.y = heading;   // you move obj
//   p.update(dt, { speed, pose, carry, t });                                       // once per drawn frame
//   p.hand('r')      Object3D in the glove. Its own +Y runs along the bar being held, toward the thumb.
//   p.reach('l', v, bar)  hold that hand at a world point (Vector3), null to let go; bar: which way the thing in the fist points, fwd: which way the knuckles do.   p.twist(a, low) the trunk turned a radians left, feet where they are; low 0..1 bent down to something near the ground.   p.look(v) same for the eyes.
//   p.onStep = (side, x, z, speed) => {}   a boot just landed.     p.crank = pedal angle for 'bike'.
//   p.jump(x, z, heading)   put him somewhere with no stride in between.
//
// Feet are planted in the ground and stay there until the next step, worked out from how obj really moves,
// so they can't slide. speed is only needed for 'bike' (pedals). obj should hang off the scene or an unturned group.
//
// Roles: foreman, crew, customer, walker, jogger, kid.
// Poses: idle, walk, run, carry, dig, set, pour, rail, pull, tie, wave, drive, operate, bike, mow.
//   walk / run / idle pick themselves from how fast obj moves. dig..wave and mow work standing or walking.
//   drive: obj on the cab floor under the seat. operate: standing on a machine. Both take { steer, gas, shake }.
// carry: null, 'post', 'posts', 'rail', 'mesh', 'bag', 'bucket', 'shovel', 'pliers', 'sticks' (a bundle of rails), 'ties'. Tools come out by
//   themselves for dig (shovel), tie (pliers) and pour (bag); carry: 'none' keeps the hands empty.
//   The real tools (actors/handtools.js): 'twister', 'hogrings', 'pliers', 'ratchet', 'impact', 'nailer', 'saw', 'bandsaw', 'drill', 'shovel', 'bar', 'clamshell', 'paint', 'tape'.
import * as THREE from 'three';
import { makeRng } from '../shared/rng.js';
import { mats, blob } from './mats.js';
import { makeProp } from './props.js';
import { BONES, B, ARM, LEG, ANKLE, BALL, HEEL, dressUp, makeBody } from './body.js';
import { K, NCH, SIDES, POSES, PROP_FOR, PERSON_POSES, locomotion, stool, FENCE } from './poses.js';
export { PERSON_POSES };

const { PI, sin, cos, min, max, abs, hypot, exp } = Math;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const frac = (v) => v - Math.floor(v), angle = (a) => Math.atan2(sin(a), cos(a)), ease = (dt, k) => 1 - exp(-dt * k);
const AT = Object.fromEntries(BONES.map((b) => [b[0], b.slice(2)]));

// ── Small maths, no garbage ──
const V3 = THREE.Vector3, Qt = THREE.Quaternion;
const v1 = new V3(), v2 = new V3(), v3 = new V3(), v4 = new V3(), v5 = new V3(), vx = new V3(), vy = new V3(), vz = new V3(), q1 = new Qt(), q2 = new Qt(), q3 = new Qt(), eu = new THREE.Euler(0, 0, 0, 'YXZ'), mt = new THREE.Matrix4(), UP = new V3(0, 1, 0);
const euler = (q, p, y, r) => q.setFromEuler(eu.set(-p, y, r, 'YXZ'));        // p + bows forward, y + turns left, r + leans left
function basis(dir, pole, back, q) { vy.copy(dir).negate(); vz.copy(pole).multiplyScalar(back ? 1 : -1); vz.addScaledVector(vy, -vz.dot(vy)).normalize(); vx.crossVectors(vy, vz); q.setFromRotationMatrix(mt.makeBasis(vx, vy, vz)); }

/** Two bones from S to T. pole = which way the joint points; back = it folds like an elbow. Fills qa, qb; T ends where it could reach. */
function limb(S, T, a, b, pole, back, qa, qb) {
  v1.subVectors(T, S); const d = v1.length() || 1e-6, L = a + b, s = L * 0.035; v1.divideScalar(d);
  let r = d > L - s ? L - s * exp(-(d - (L - s)) / s) : d; r = max(r, abs(a - b) + 0.05);          // eases into straight, so knees don't pop
  v2.copy(pole).addScaledVector(v1, -pole.dot(v1)); if (v2.lengthSq() < 1e-6) v2.set(0.01, 0, back ? 1 : -1).addScaledVector(v1, -v2.dot(v1)); v2.normalize();
  const ca = clamp((a * a + r * r - b * b) / (2 * a * r), -1, 1), sa = Math.sqrt(1 - ca * ca);
  v3.copy(S).addScaledVector(v1, ca * a).addScaledVector(v2, sa * a); T.copy(S).addScaledVector(v1, r);
  v4.subVectors(v3, S).normalize(); v5.subVectors(T, v3).normalize(); basis(v4, v2, back, qa); basis(v5, v2, back, qb);
}

export function makePerson({ seed = 1, role = 'crew', colours = {}, shadow = true } = {}) {
  const R = makeRng((Math.imul(seed, 2654435761) ^ 0x5bd1e995) >>> 0), L = dressUp(R, role, colours), tall = L.tall;

  // ── Build ──
  const obj = new THREE.Group(), rig = new THREE.Group(); rig.scale.setScalar(tall); obj.add(rig); obj.name = role;
  const bones = BONES.map(([n]) => { const b = new THREE.Bone(); b.name = n; return b; });
  BONES.forEach(([, par, x, y, z], i) => { if (par) { const q = AT[par]; bones[B[par]].add(bones[i]); bones[i].position.set(x - q[0], y - q[1], z - q[2]); } else { rig.add(bones[i]); bones[i].position.set(x, y, z); } });
  const rest = bones.map((b) => b.position.clone()), mesh = new THREE.SkinnedMesh(makeBody(L).geometry(true), mats.cloth);
  rig.add(mesh); obj.updateMatrixWorld(true); mesh.bind(new THREE.Skeleton(bones)); mesh.castShadow = shadow; mesh.receiveShadow = true;
  mesh.boundingSphere = new THREE.Sphere(new V3(0, 3, 0), 4.6);
  const near = mesh.geometry, far = makeBody(L, true).geometry(true), seat = new V3();      // a lighter body from 45 ft out
  mesh.onBeforeRender = (r, s, c) => { const G = mesh.geometry; if (!c.isPerspectiveCamera || (G !== near && G !== far)) return; const d = seat.setFromMatrixPosition(obj.matrixWorld).distanceTo(c.position); mesh.geometry = d > (G === far ? 42 : 46) ? far : near; };
  const soft = blob(2.5 * tall, 2.5 * tall, 0.5); obj.add(soft);
  const grips = {}; for (const [s, k] of SIDES) { const g = new THREE.Object3D(); g.position.set(-k * 0.1, -0.31, 0); g.rotation.set(-PI / 2, 0, 0); bones[B['hand' + s]].add(g); grips[s] = g; }
  const shoulder = new THREE.Object3D(); shoulder.position.set(0.56, 0.96, 0); bones[B.chest].add(shoulder);
  const belly = new THREE.Object3D(); belly.position.set(0, -0.2, -0.72); bones[B.chest].add(belly);

  // ── Moving state (looks only, never read by the game) ──
  const P = new Float32Array(NCH), Q = new Float32Array(NCH), base = new Float32Array(NCH), playing = new Map();   // playing: pose -> { w, t }
  const feet = SIDES.map(([s, k], i) => ({ s, k, i, x: 0, z: 0, yaw: 0, air: false, settle: false, t: 0, fx: 0, fz: 0, fyaw: 0, fp: 0, fl: 0, pitch: 0, lift: 0, cx: 0, cz: 0, cyaw: 0, nx: 0, nz: 0, nyaw: 0 }));
  const W = bones.map(() => new Qt()), X = bones.map(() => new V3());         // each bone in rig space
  const m = { v: 0, gait: 0, run: 0, phase: 0, duty: 0.6, lean: 0, bank: 0, turn: 0, clock: R.range(0, 50), seed: R.range(0, 6), glance: 0 };
  let px = null, pz = 0, ph = 0, vxs = 0, vzs = 0, going = false, lean0 = 0, lastFwd = 0, hipY = 2.94, crank = R.range(0, 6), glanceTo = 0, glanceIn = 2;
  const DOWN = new V3(0, -1, 0), want = { l: null, r: null }, mine = { l: false, r: false }, onIt = { l: new V3(), r: new V3(), lb: new V3(), rb: new V3(), M: new THREE.Matrix4(), Q: new THREE.Matrix4(), on: false }, hold = { l: 0, r: 0 }, wantAt = { l: new V3(), r: new V3() }, eyeAt = new V3(); let eyes = null, eyeW = 0, prop = null, propKind = null; const props = {};

  // ── Feet ──
  function neutral(f, h, ox, oz) {
    const wide = P[K.wide], out = (0.27 + wide) * tall, c = cos(h), n = sin(h), ahead = wide > 0.05 ? f.k * -0.24 * tall * min(1, wide * 8) : 0;
    f.nx = ox + f.k * out * c - n * ahead; f.nz = oz - f.k * out * n - c * ahead; f.nyaw = h - f.k * (0.12 + wide * 0.8);
  }
  function plantAll() { const o = obj.position; for (const f of feet) { neutral(f, obj.rotation.y, o.x, o.z); f.x = f.cx = f.nx; f.z = f.cz = f.nz; f.yaw = f.cyaw = f.nyaw; f.air = f.settle = false; f.pitch = f.lift = 0; } }

  function walkFeet(dt) {
    const o = obj.position, h = obj.rotation.y;
    if (px === null || hypot(o.x - px, o.z - pz) > 4) { px = o.x; pz = o.z; ph = h; vxs = vzs = 0; going = false; plantAll(); }
    const k = ease(dt, 28); vxs += ((o.x - px) / dt - vxs) * k; vzs += ((o.z - pz) / dt - vzs) * k; m.turn += (angle(h - ph) / dt - m.turn) * ease(dt, 14); px = o.x; pz = o.z; ph = h;
    const v = m.v = hypot(vxs, vzs) / tall, was = going; going = v > (going ? 0.45 : 0.9);
    const run = m.run += (smooth(8.6, 12.6, v) - m.run) * ease(dt, 12); m.gait += ((going ? 1 : 0) - m.gait) * ease(dt, going ? 14 : 11);
    const stepLen = min(1.15 + 0.245 * v, 5.1), rate = v / (2 * stepLen), duty = m.duty = lerp(0.6, 0.34, smooth(5, 13, v)), c = cos(h), n = sin(h);
    if (going) {
      if (!was) { const [a, b] = feet, da = (a.x - o.x) * vxs + (a.z - o.z) * vzs, db = (b.x - o.x) * vxs + (b.z - o.z) * vzs; m.phase = da <= db ? duty : duty + 0.5; } // whichever foot is behind goes first
      m.phase = frac(m.phase + rate * dt);
    }
    const strike = lerp(0.36, 0.06, run), kick = lerp(0.75, 1.5, run) * min(1, v / 4);
    for (const f of feet) {
      neutral(f, h, o.x, o.z);
      if (going) {
        f.settle = false; const u = frac(m.phase + f.i * 0.5);
        if (u < duty) {                                                       // on the ground: heel, flat, roll up onto the ball
          if (f.air) { f.air = false; f.x = f.cx; f.z = f.cz; f.yaw = f.cyaw; api.onStep?.(f.s, f.x, f.z, v); }
          const a = u / duty; f.pitch = a < 0.18 ? -strike * (1 - a / 0.18) : smooth(lerp(0.52, 0.38, run), 1, a) * lerp(0.85, 1.05, run) * min(1, v / 5); f.cx = f.x; f.cz = f.z; f.cyaw = f.yaw; f.lift = 0;
        } else {                                                              // swinging to where the body will be, half a stance ahead
          if (!f.air) { f.air = true; f.fx = f.x; f.fz = f.z; f.fyaw = f.yaw; f.fp = f.pitch; }
          const s = clamp((u - duty) / (1 - duty), 0, 1), ahead = (1 - s) * (1 - duty) / rate + duty / rate * lerp(0.46, 0.5, run), narrow = f.k * lerp(0.2, 0.1, run) * tall, e = s * s * (3 - 2 * s);
          f.cx = lerp(f.fx, o.x + vxs * ahead + narrow * c, e); f.cz = lerp(f.fz, o.z + vzs * ahead - narrow * n, e); f.cyaw = f.fyaw + angle(h - f.k * 0.07 - f.fyaw) * e;
          f.pitch = s < 0.3 ? lerp(f.fp, kick, s / 0.3) : lerp(kick, -strike, smooth(0.3, 0.92, s)); f.lift = sin(PI * Math.pow(s, 0.8)) * lerp(0.1, 0.62, run) * min(1, v / 3) + sin(PI * s) ** 2 * 0.08;
        }
      } else if (f.air) {                                                     // stopping, or shuffling round on the spot
        if (!f.settle) { f.settle = true; f.fx = f.cx; f.fz = f.cz; f.fyaw = f.cyaw; f.fp = f.pitch; f.fl = f.lift; f.t = 0; }
        f.t = min(1, f.t + dt / 0.21); const e = f.t * f.t * (3 - 2 * f.t);
        f.cx = lerp(f.fx, f.nx, e); f.cz = lerp(f.fz, f.nz, e); f.cyaw = f.fyaw + angle(f.nyaw - f.fyaw) * e; f.pitch = lerp(f.fp, 0, e); f.lift = f.fl * (1 - e) + sin(PI * f.t) * 0.16;
        if (f.t >= 1) { f.air = f.settle = false; f.x = f.cx; f.z = f.cz; f.yaw = f.cyaw; api.onStep?.(f.s, f.x, f.z, 1); }
      } else {
        f.pitch += (0 - f.pitch) * ease(dt, 16); f.cx = f.x; f.cz = f.z; f.cyaw = f.yaw; f.lift = 0;
        const off = (q) => hypot(q.x - q.nx, q.z - q.nz) / tall + abs(angle(q.yaw - q.nyaw)) * 0.5, other = feet[1 - f.i];
        if (!other.air && off(f) > 0.21 && off(f) >= off(other) * 0.98) { f.air = true; f.settle = false; }
      }
    }
    // lean into speed changes and turns
    const fwd = -(vxs * n + vzs * c) / tall, acc = clamp((fwd - lastFwd) / dt, -60, 60); lastFwd = fwd;
    lean0 += (clamp(acc * 0.0075, -0.26, 0.24) + fwd * lerp(0.009, 0.019, run) - lean0) * ease(dt, 9); m.lean += (lean0 - m.lean) * ease(dt, 13);
    m.bank += (clamp(m.turn * v * 0.0115, -0.3, 0.3) - m.bank) * ease(dt, 8);
  }

  /** Once per drawn frame. steer, gas (-1..1) and shake (ft) only matter for drive, operate and bike. */
  let mounts = { f: 1, r: 0, d: 0, k: 1, low: 0, box: null }, step = null;      // the step stool, for a fence too tall to reach: made the first time it is wanted
  /** aloft: how high the floor he works from is, on the scissor lift. The rail is 5 ft over that floor at every stop: no step box, and his arms are not over his head. */
  function update(dt, o = {}) { if (!o.aloft) return move(dt, o); const top = FENCE.top; FENCE.top = 5; move(dt, o); FENCE.top = top; }
  function move(dt, { pose = 'idle', carry = null, speed = 0, steer = 0, gas = 0, shake = 0, mount = null, aloft = 0 } = {}) {
    if (mount) mounts = mount; const box = pose === 'mount' && mounts.box, up = box ? box[0] : stool(pose); api.aloft = aloft; if (up && !step) { step = new THREE.Mesh(new THREE.BoxGeometry(1.5, up, 1.1), new THREE.MeshStandardMaterial({ color: '#d9a62e', roughness: 0.7 })); step.position.set(0, -up / 2, -0.2); obj.add(step); } if (step) { step.visible = !!up; if (box) step.position.set(0, box[1], box[2]); else step.position.set(0, -up / 2, -0.2); }
    dt = clamp(dt || 0, 1e-4, 0.1); m.clock += dt; walkFeet(dt);
    glanceIn -= dt; if (glanceIn < 0) { glanceIn = 1.6 + (m.clock * 7.31 % 1) * 3.4; glanceTo = (m.clock * 3.77 % 1) < 0.45 ? 0 : (m.clock * 5.13 % 1 - 0.5) * 1.4; } m.glance += (glanceTo - m.glance) * ease(dt, 4);
    if (pose === 'bike') crank = (crank + (speed || m.v) * dt / 2.6) % (PI * 2);
    locomotion(base, m);

    // blend whatever poses are still fading in or out over it
    const load = carry && carry !== 'none' ? carry : null, now = POSES[pose] ? pose : load ? 'carry' : null; if (now && !playing.has(now)) playing.set(now, { w: 0, t: 0 });
    let sum = 0; for (const [n, p] of playing) { p.w += ((n === now ? 1 : 0) - p.w) * ease(dt, 9.5); p.t += dt; if (n !== now && p.w < 0.01) playing.delete(n); else sum += p.w; }
    const keep = max(0, 1 - sum), norm = sum > 1 ? 1 / sum : 1, ctx = { carry: load || propKind, pt: 0, speed: m.v, bob: m.gait * cos(4 * PI * m.phase), steer, gas, shake, crank, mount: mounts };
    for (let i = 0; i < NCH; i++) Q[i] = base[i] * keep;
    for (const [n, p] of playing) { P.set(base); ctx.pt = p.t; POSES[n](P, ctx); for (let i = 0; i < NCH; i++) Q[i] += P[i] * p.w * norm; }
    P.set(Q); const legW = P[K.legs]; turned += (twist - turned) * ease(dt, 8); if (abs(turned) > 0.005) { P[K.hy] += turned * 0.22; P[K.sy] += turned * 0.33; P[K.cy] += turned * 0.45; P[K.ny] += turned * 0.5; } bent += (bend - bent) * ease(dt, 7); if (bent > 0.005) { P[K.drop] += bent * 0.85; P[K.back] += bent * 0.36; P[K.hp] += bent * 0.42; P[K.sp] += bent * 0.32; P[K.cp] += bent * 0.18; P[K.np] -= bent * 0.12; P[K.wide] += bent * 0.18; }

    feetTargets(legW); solveTrunk(dt, legW); solveLegs(legW); solveArms(dt); solveHead(dt);
    step1 = dt; showProp(carry === 'none' ? null : carry || PROP_FOR[pose] || null, pose);
    soft.visible = legW < 0.5 || pose === 'bike';
  }

  // ── Bones ── W holds each bone's turn in rig space, X its place
  const local = (bone, w, par) => { bones[bone].quaternion.copy(w); if (par != null) bones[bone].quaternion.premultiply(q3.copy(W[par]).invert()); W[bone].copy(w); };
  const place = (bone, par) => X[bone].copy(bones[bone].position).applyQuaternion(W[par]).add(X[par]);
  const ank = [new V3(), new V3()], fq = [new Qt(), new Qt()], toeUp = [0, 0], T = new V3(), pole = new V3(), bar = new V3(), qa = new Qt(), qb = new Qt(), wq = new Qt(), inv = new THREE.Matrix4();

  function feetTargets(legW) {
    const o = obj.position, h = obj.rotation.y, c = cos(h), n = sin(h);
    feet.forEach((f, i) => {
      const dx = (f.cx - o.x) / tall, dz = (f.cz - o.z) / tall, yaw = angle(f.cyaw - h), p = f.pitch, up = p >= 0, py = up ? 0.08 : 0, pz2 = up ? -BALL : HEEL, ry = ANKLE - py, rz = -pz2;
      const y = py + ry * cos(p) + rz * sin(p), z = pz2 - ry * sin(p) + rz * cos(p);   // rolls over the ball (heel up) or the heel (toes up)
      ank[i].set(dx * c - dz * n + sin(yaw) * z, y + f.lift, dx * n + dz * c + cos(yaw) * z); euler(fq[i], p, yaw, 0); toeUp[i] = f.air ? p * 0.25 : max(0, p) * 0.92;
      if (legW > 0.001) { const s = f.s; v1.set(P[K[s + 'fx']], P[K[s + 'fy']], P[K[s + 'fz']]).multiplyScalar(1 / legW); ank[i].lerp(v1, legW); fq[i].slerp(euler(q1, P[K[s + 'fp']] / legW, 0, 0), legW); toeUp[i] *= 1 - legW; }
    });
  }
  function solveTrunk(dt, legW) {
    const reach = LEG[0] + LEG[1] - 0.035, bx = P[K.shift], bz = P[K.back], y = 3.02 - P[K.drop]; let cap = 9;
    if (legW < 0.5) for (const f of feet) { if (f.air && going) continue; const a = ank[f.i], dx = a.x - bx - f.k * 0.28, dz = a.z - bz; cap = min(cap, a.y + Math.sqrt(max(0.8, reach * reach - dx * dx - dz * dz)) + 0.04); } // sink to what the planted legs can reach
    hipY += (min(y, cap) - hipY) * (legW > 0.02 ? 1 : ease(dt, 26));
    bones[B.hips].position.set(bx, hipY, bz); X[B.hips].set(bx, hipY, bz);
    local(B.hips, euler(q1, P[K.hp], P[K.hy], P[K.hr]), null);
    local(B.spine, q1.copy(W[B.hips]).multiply(euler(q2, P[K.sp], P[K.sy], P[K.sr])), B.hips); place(B.spine, B.hips);
    local(B.chest, q1.copy(W[B.spine]).multiply(euler(q2, P[K.cp], P[K.cy], P[K.cr])), B.spine); place(B.chest, B.spine);
  }
  function solveLegs(legW) {
    for (const f of feet) {
      const i = f.i, th = B['thigh' + f.s], sh = B['shin' + f.s]; place(th, B.hips);
      pole.set(0, 0, -1).applyQuaternion(fq[i]); pole.y = max(pole.y, 0) + 0.15; pole.z -= 0.8; pole.x += f.k * 0.1 + P[K[f.s + 'kx']] + f.k * P[K.wide] * 1.2; pole.normalize();
      limb(X[th], T.copy(ank[i]), LEG[0], LEG[1], pole, false, qa, qb); local(th, qa, B.hips); local(sh, qb, th); local(B['foot' + f.s], fq[i], sh); euler(bones[B['toe' + f.s]].quaternion, -toeUp[i], 0, 0);
    }
  }
  let twist = 0, turned = 0, bend = 0, bent = 0; const barAt = { l: null, r: null }, fwdAt = { l: null, r: null }, barV = { l: new V3(), r: new V3() };      // the trunk turned toward the work, and which way the tool in the fist points
  function solveArms(dt) {
    const any = want.l || want.r || hold.l > 0.01 || hold.r > 0.01; if (any) { rig.updateWorldMatrix(true, false); inv.copy(rig.matrixWorld).invert(); if (mine.l || mine.r) onIt.M.copy(rig.matrix).invert(); }
    for (const [s, k] of SIDES) {
      const ar = B['arm' + s], fo = B['fore' + s], ty = P[K[s + 'y']], tz = P[K[s + 'z']], up = smooth(4.3, 5.6, ty);
      T.set(P[K[s + 'x']], ty - 3.95, tz).applyQuaternion(W[B.chest]).add(X[B.chest]);
      if (any) { hold[s] += ((want[s] ? 1 : 0) - hold[s]) * ease(dt, 13); if (want[s]) wantAt[s].copy(want[s]); if (hold[s] > 0.01) T.lerp(v1.copy(wantAt[s]).applyMatrix4(mine[s] ? onIt.M : inv), hold[s]); }
      const b = bones[ar].position.copy(rest[ar]); b.y += up * 0.13; b.x -= k * up * 0.05; b.z -= smooth(-0.5, -1.5, tz) * 0.1;      // the shoulder itself moves with a high or long reach
      place(ar, B.chest); pole.set(P[K[s + 'px']], P[K[s + 'py']], P[K[s + 'pz']]).applyQuaternion(W[B.chest]);
      limb(X[ar], T, ARM[0], ARM[1], pole, true, qa, qb); local(ar, qa, B.chest); local(fo, qb, ar);
      wq.copy(qb); let bw = min(1, P[K[s + 'bw']]); const own = barAt[s] && hold[s] > 0.01;                         // wrist follows the forearm, or lines the fist up with a bar
      if (own) barV[s].copy(barAt[s]).transformDirection(mine[s] ? onIt.M : inv); if (bw > 0.01 || own) { bar.set(P[K[s + 'bx']], P[K[s + 'by']], P[K[s + 'bz']]).applyQuaternion(W[B.chest]); if (own) { bar.normalize().lerp(barV[s], hold[s]); bw = max(bw, hold[s]); } vz.copy(bar).normalize().negate(); vy.copy(UP).applyQuaternion(qb); if (own && fwdAt[s]) vy.lerp(v1.copy(fwdAt[s]).transformDirection(mine[s] ? onIt.M : inv).negate(), hold[s]); vy.addScaledVector(vz, -vy.dot(vz)); if (vy.lengthSq() > 1e-4) { vy.normalize(); vx.crossVectors(vy, vz); wq.slerp(q1.setFromRotationMatrix(mt.makeBasis(vx, vy, vz)), bw); } }
      local(B['hand' + s], wq, fo); bones[B['fing' + s]].quaternion.setFromEuler(eu.set(0, 0, -k * P[K[s + 'curl']], 'YXZ'));
    }
  }
  const levelled = (q, keepUp) => q.copy(W[B.chest]).slerp(q3.identity(), keepUp);
  function solveHead(dt) {
    const np = P[K.np], ny = P[K.ny], nr = P[K.nr]; eyeW += ((eyes ? 1 : 0) - eyeW) * ease(dt, 7);
    local(B.neck, euler(q1, np * 0.4, ny * 0.4, nr * 0.4).premultiply(levelled(q2, 0.35)), B.chest); place(B.neck, B.chest); place(B.head, B.neck);
    euler(q1, np, ny, nr).premultiply(levelled(q2, 0.75));                    // the head stays level while the body rocks
    if (eyeW > 0.01) {
      if (eyes) eyeAt.copy(eyes); rig.updateWorldMatrix(true, false); v1.copy(eyeAt).applyMatrix4(inv.copy(rig.matrixWorld).invert()).sub(X[B.head]);
      q1.slerp(euler(q2, clamp(-Math.atan2(v1.y - 0.4, hypot(v1.x, v1.z)), -0.6, 0.8), clamp(Math.atan2(-v1.x, -v1.z), -1.25, 1.25), 0), eyeW);
    }
    local(B.head, q1, B.neck);
  }

const WORLD_PROP = new Set(['barrow', 'mixbarrow', 'comealong', 'gate', 'pair', 'pairPipe', 'pairGate']);
  // ── Things in the hands ──
  let step1 = 0;
  function showProp(kind, pose) {
    if (WORLD_PROP.has(kind)) kind = null; if (pose === 'scoopL' || pose === 'scoopR') kind = 'shovel';
    if (kind !== propKind) { if (prop) prop.visible = false; propKind = kind; prop = kind ? props[kind] ||= makeProp(kind) : null; if (prop) prop.visible = true; }
    if (!prop) return; const u = prop.userData, host = u.seat ? shoulder : u.lap || (kind === 'bag' && pose !== 'pour') ? belly : grips.r; if (prop.parent !== host) host.add(prop);
    prop.position.set(0, 0, 0); prop.rotation.set(0, 0, 0);
    if (u.seat) { prop.position.set(...u.seat); prop.rotation.set(...u.tilt); } else if (kind === 'bag' && pose === 'pour') { prop.position.set(0.1, 0.15, -0.55); prop.rotation.set(0.2, 0.2, 1.1); } else if (kind === 'shovel') prop.position.y = pose === 'dig' || pose === 'scoopL' || pose === 'scoopR' ? u.dig : u.carry; u.tick?.(step1);
  }

  /** Both fists round the handles of a thing he pushes (o, drawn already), at [half the width between them, y, z] of o: they stay on it however it leans. null: let go. */
  function grab(o, at) {
    if (!o) { if (onIt.on) { onIt.on = false; for (const [s] of SIDES) if (mine[s]) want[s] = barAt[s] = null; } return; } obj.updateWorldMatrix(true, false); o.updateWorldMatrix(true, false); const Q = onIt.Q.copy(obj.matrixWorld).invert().multiply(o.matrixWorld); onIt.on = true;
    for (const [s, k] of SIDES) { const v = onIt[s].set(k * at[0], at[1], at[2]).applyMatrix4(Q), b = onIt[`${s}b`].set(0, 0, -1).transformDirection(Q); v.addScaledVector(b, 0.31 * -b.y); v.y += 0.31; v.x += k * 0.1; want[s] = v; barAt[s] = b; fwdAt[s] = DOWN; mine[s] = true; }      // the wrist is over the grip
  }
  const api = {
    grab, obj, rig, mesh, far, bones, feet, role, seed, tall, looks: L, onStep: null, update,
    hand: (side = 'r') => grips[side[0]], reach: (side, v, bar = null, fwd = null) => { mine[side[0]] = false; want[side[0]] = v; barAt[side[0]] = bar; fwdAt[side[0]] = fwd; }, twist: (a, low = 0) => { twist = clamp(a || 0, -1.35, 1.35); bend = clamp(low || 0, 0, 1); }, look: (v) => { eyes = v; },
    get crank() { return crank; }, get phase() { return m.phase; }, get prop() { return prop; }, get speed() { return m.v * tall; },
    jump(x, z, heading) { obj.position.x = x; obj.position.z = z; if (heading != null) obj.rotation.y = heading; px = null; },
    dispose() { mesh.geometry.dispose(); mesh.skeleton.dispose(); obj.removeFromParent(); },
  };
  return api;
}

// view/shots/rings.js: closing a hog ring on the bottom wire, close up. The wire runs across, the mesh stands on it, the pliers come in from the side with an open ring in their jaws: the wire in the mouth of the ring is the moment to press, the two points going past each other is the click.
//
//   shot (plans/NEXT-fun.md, 4.3): { next: seconds, shut: 0..1, ok, black }
//     ok: false: the last one did not go on (it only tells anything when the window opens on it; while it is open a ring that was never shut is seen here)
//     and, may be left out:  way: -1               he walks to the left in the picture
import * as THREE from 'three';
import { makeBelt } from './belt.js';

const { sin, cos, max, min, abs, asin, PI, exp, sign } = Math, clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v), mix = (a, b, k) => a + (b - a) * k, soft = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, DEG = PI / 180;
const GAP = 0.215, RATE = GAP / 0.725, WIRE = 0.0165, RING = 0.0115, OPEN = { r: 0.068, a: 235 * DEG }, SHUT = { r: 0.0405, a: 388 * DEG }, SIZE = 0.85, PIVOT = 3.4 / 12, HOLD = 6.05 / 12, PTS = 25;
const WPTS = 31, SPAN = 2.4, FAR = 0.45, SIT = 0.010, BEHIND = 0.03;      // the ring's middle stands this far in front of the mesh, so that wire and mesh both lie in it

/** The ring in its own plane, its open side up +y. u: 0 open, 1 shut: the points go past each other, one in front of the other. */
export function ringPoints(u, out = new Float32Array(PTS * 3)) {
  const a = mix(OPEN.a, SHUT.a, u), r = OPEN.r * OPEN.a / a * mix(1, SHUT.r * SHUT.a / (OPEN.r * OPEN.a), u); for (let i = 0; i < PTS; i++) { const t = (i / (PTS - 1) - 0.5) * a, far = soft(130 * DEG, 185 * DEG, abs(t)); out[i * 3] = sin(t) * r; out[i * 3 + 1] = -cos(t) * r; out[i * 3 + 2] = sign(t) * far * RING * 1.15; } return out;
}
const radius = (u) => { const a = mix(OPEN.a, SHUT.a, u); return OPEN.r * OPEN.a / a * mix(1, SHUT.r * SHUT.a / (OPEN.r * OPEN.a), u); };

/** A patch of short grass under the wire, gone toward its edge. go(x): feet it has gone by. */
function grass() {
  const n = 128, W = 2.4, H = 1.6, tex = (f, fmt) => { const d = new Uint8Array(n * n * 4); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) f(d, (j * n + i) * 4, i, j); const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat); if (fmt) t.colorSpace = fmt; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; t.needsUpdate = true; return t; };
  let r = 5; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647, blades = Float32Array.from({ length: n * n }, rnd);
  const map = tex((d, o, i, j) => { let v = 0; for (let k = 0; k < 5; k++) v += blades[((j + k) % n) * n + i]; v = 0.62 + 0.30 * (v / 5) + 0.08 * blades[j * n + i]; d[o] = 66 * v; d[o + 1] = 84 * v; d[o + 2] = 46 * v; d[o + 3] = 255; }, THREE.SRGBColorSpace), fade = tex((d, o, i, j) => { const k = 1 - Math.hypot((i + 0.5) / n * 2 - 1, (j + 0.5) / n * 2 - 1); d[o] = d[o + 1] = d[o + 2] = 235 * soft(0.05, 0.6, k); d[o + 3] = 255; });
  map.repeat.set(W * 0.9, H * 0.9); const g = new THREE.PlaneGeometry(W, H), m = new THREE.MeshBasicMaterial({ map, alphaMap: fade, transparent: true, depthWrite: false }), o = new THREE.Mesh(g, m); g.addEventListener('dispose', () => { map.dispose(); fade.dispose(); m.dispose(); }); o.rotation.x = -PI / 2; o.position.set(0.1, -0.20, 0); o.renderOrder = -1; o.go = (x) => { map.offset.x = (x * 0.9) % 1; }; return o;
}

export function make({ parts, mats }) {
  const iron = mats.kit.metal.clone(), jaw = parts.kit('hog-ring-pliers', { parts: ['jaw'] }, iron), body = parts.kit('hog-ring-pliers', { not: ['jaw', 'ring'], key: 'body' }, iron); if (!jaw || !body) { iron.dispose(); return null; } iron.color.set('#7d868d');
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(28, 1, 0.05, 20), own = [iron], mine = (m, o) => { const c = m.clone(); c.color.set(o.color); if (o.env) c.envMapIntensity = o.env; if (o.rough) c.roughness = o.rough; own.push(c); return c; };
  const net = mine(mats.wire, { color: '#5f686f', env: 0.7 }), line = mine(mats.steel, { color: '#7f888f' }), bright = mine(mats.wire, { color: '#ffffff', env: 1.9, rough: 0.35 }); bright.emissive?.set('#dfeaf0'); bright.emissiveIntensity = 0.26;      // the ring is the plainest thing in the window: brighter than any other steel in it, in the shade of the jaws too
  const mesh = parts.meshPatch({ cols: 9, rows: 3, sides: 4, mat: net }), wpts = new Float32Array(WPTS * 3), wire = parts.bentWire(wpts, WIRE, 8, { mat: line }), live = parts.bentWire(ringPoints(0), RING, 6, { mat: bright }), done = new THREE.InstancedMesh(parts.bentWire(ringPoints(1), RING, 6, { mat: bright }).obj.geometry, bright, 5);
  done.frustumCulled = false; done.instanceMatrix.setUsage(THREE.DynamicDrawUsage); const low = 3 * 0.215 - 0.0537; mesh.obj.position.set(0, low, 0);      // the wire crosses every strand half way up its last leg

  // ── the pliers: two halves about their pin, his glove round both handles ──
  const tool = new THREE.Group(), halves = [new THREE.Group(), new THREE.Group()], hand = parts.glove({ hold: 0.098, wrist: [0.1, 0.1] }); hand.obj.rotation.y = -1.25; body.position.y = -PIVOT; halves[0].add(body); halves[1].add(jaw); for (const h of halves) { h.position.y = PIVOT; tool.add(h); } tool.add(hand.obj); tool.scale.setScalar(SIZE);
  // up the pliers: at the fence, a little down. Their flat side is turned toward the camera, more than a real one would be, so the ring is seen as a ring
  const Y = new THREE.Vector3(), Z = new THREE.Vector3(), turned = new THREE.Quaternion(), aim = () => { Y.set(-0.16 * way, -0.70, -0.68).normalize(); Z.set(0.90, 0, -0.44 * way); Z.addScaledVector(Y, -Z.dot(Y)).normalize(); turned.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(Y, Z), Y, Z)); tool.quaternion.copy(turned); live.obj.quaternion.copy(turned); hand.obj.rotation.y = way < 0 ? -1.9 : -1.25; };
  const lawn = grass(); scene.add(parts.light(), lawn, mesh.obj, wire.obj, live.obj, done, tool);

  const belt = makeBelt({ gap: GAP, rate: RATE, from: 0.1 }), M = new THREE.Matrix4(), ONE = new THREE.Vector3(1, 1, 1), V = new THREE.Vector3(), C = new THREE.Vector3(), at = new THREE.Vector3(), glow = { arcs: [], hand: null, glow: 0 }, rp = new Float32Array(PTS * 3);
  let s = {}, way = 1, bentAt = NaN, back = 0, sq = 0, t = 0;
  /** How far the wire hangs at x: under a place where the ring was left off. */
  const droop = (x) => { let d = 0; for (const q of belt.slots) if (q.on && q.off) { const u = (x - q.x * way) / 0.12; d += 0.060 * soft(0, 0.3, q.since) * exp(-u * u); } return d; };
  return {
    scene, cam, fov: 28, w: 0.7, h: 0.7,
    set(shot) { s = shot; way = shot.way === -1 ? -1 : 1; aim(); const b = !!shot.black; net.color.set(b ? '#2c3033' : '#5f686f'); line.color.set(b ? '#33383b' : '#7f888f'); belt.open(shot.next, shot.next); if (shot.ok === false && !(shot.shut > 0)) { const q = belt.slots.find((o) => o.k === -1); q.on = q.off = true; } at.set(0, 0, 0); back = 1; sq = 0; bentAt = NaN; },
    step(dt, now) {
      s = now.shot || s; t += dt; const a = s.next, u = clamp(s.shut || 0); const on = belt.step(dt, a, a, u, now); if (on) for (const q of belt.slots) if (q.off && q.since > 8) q.since = 0; const hot = belt.hot, work = !!hot;

      // the wire, and the mesh that goes by with it
      for (let i = 0; i < WPTS; i++) { const x = ((i / (WPTS - 1) - 0.5) * SPAN + FAR) * way; wpts[i * 3] = x; wpts[i * 3 + 1] = -droop(x); wpts[i * 3 + 2] = WIRE + 0.007; } wire.bend(wpts);
      const g = belt.gone % (GAP * 2), shift = g < 0 ? g + GAP * 2 : g, odd = shift >= GAP ? 1 : 0; mesh.obj.position.x = (-(shift - odd * GAP) + GAP) * way; mesh.set(0, 0, odd); lawn.go(belt.gone * way);

      // the rings that are on
      let n = 0; for (const q of belt.slots) if (q.on && q.done && abs(q.x) < 0.42) { M.compose(V.set(q.x * way, 0, SIT), turned, ONE); done.setMatrixAt(n++, M); } done.count = n; done.visible = n > 0; done.instanceMatrix.needsUpdate = true;

      // the pliers: from the side with an open ring, in as its time comes, along with the one they are closing, off it, and back for the next
      const due = a == null ? 9 : a; let away; if (work) away = 0; else { const free = belt.slots.reduce((m, q) => (q.done ? min(m, q.since) : m), 9); away = max(0, min(0.17, due * 0.42)); if (free < 0.1) away = max(away, 0.05); } if (work) { back = 0; at.x += (hot.x * way - at.x) * (1 - exp(-dt * 60)); } else { back += (away - back) * (1 - exp(-dt * (away < back ? 60 : 22))); at.x += (0 - at.x) * (1 - exp(-dt * 16)); }
      const gone = a == null && !work; C.set(at.x, 0, SIT).addScaledVector(Y, -back); live.obj.position.copy(C); const free = !work && belt.slots.some((q) => q.done && q.since < 0.09); live.obj.visible = !free && !gone;
      sq = work ? u : free ? 1 - soft(0, 0.09, belt.slots.reduce((m, q) => (q.done ? min(m, q.since) : m), 9)) * 1.15 : 0; const shape = work ? u : 0; if (shape !== bentAt) { bentAt = shape; live.bend(ringPoints(shape, rp)); }
      const lean = asin(clamp(((radius(clamp(sq)) + RING) / SIZE - 0.27 / 12) / (2.65 / 12), -0.5, 0.5)) + max(0, -sq) * 0.3; halves[0].rotation.z = lean; halves[1].rotation.z = -lean; hand.grip(mix(0.86, 1, clamp(sq)));
      tool.position.copy(C).addScaledVector(Y, -HOLD * SIZE); tool.position.x += BEHIND * 0.70 * way; tool.position.y -= BEHIND * 0.35; tool.position.z -= BEHIND * 0.62;      // a little way from the camera, so that the jaws lie behind the ring and never over it
      const B = now.bands?.[0]?.[0] || 90, L = now.bands?.[1]?.[0] || 70; glow.glow = !work && a != null && a * 1000 <= B && -a * 1000 <= L && now.state !== 'done' ? 0.9 : 0;
      cam.position.set(-0.92 * way, 0.48, 0.78); cam.lookAt(0.02 * way, 0.095, 0.06);
    },
    rim: () => glow,
    dispose() { parts.drop(scene); for (const m of own) m.dispose(); },
  };
}

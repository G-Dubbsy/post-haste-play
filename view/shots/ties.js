// view/shots/ties.js: tying the mesh to the top rail, close up. The rail runs across, the mesh hangs under it, the ties he has still to do come in from the side, and the twister's hook waits in the middle: a tie in the hook is the moment to press.
//
//   shot (plans/NEXT-fun.md, 4.3): { next: [seconds, seconds], spin: 0..1, tail: 0 tight | 1 loose | 2 sprung, post, loose: 0..1, od, black }
//     and, may be left out:  posts: [bool, bool]   is the next one a post, and the one after: then a post comes in from the side like the ties. With `post` alone it is only there once it is the next one
//                            way: -1               he walks to the left in the picture
//   spin at a post: the whole run of five ties, 0.36 s. Handed over faster than that it is slowed down here.
import * as THREE from 'three';
import { makeBelt } from './belt.js';

const { sin, cos, max, min, abs, PI, exp } = Math, TAU = PI * 2, clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v), mix = (a, b, k) => a + (b - a) * k, soft = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const GAP = 0.215, RATE = 0.215 / 0.455, WIRE = 0.0092, SIZE = 0.8, ZIP = 0.34, RUNGS = 5, POST = 0.099, LADDER = 0.086;
const TAILN = 13, WRAPN = 11, PTS = TAILN * 2 + WRAPN;
/** The three ends a tie can come to, and how it hangs before it is done. turns of the twist; gap over the rail; how far the ends stand apart; how long the tails still are; how much it leans. */
const OPEN = { turns: 0, gap: 0.012, apart: 0.019, flare: 0.010, long: 0.150, lean: 0 }, ENDS = [{ turns: 2.4, gap: 0.0005, apart: 0.0098, flare: 0, long: 0.105, lean: 0.004 }, { turns: 1.0, gap: 0.022, apart: 0.0125, flare: 0.040, long: 0.125, lean: 0.014 }, { turns: 0.08, gap: 0.052, apart: 0.030, flare: 0.090, long: 0.085, lean: 0.02 }];

export function make({ parts, mats }) {
  const hookMesh = parts.kit('tie-twister', { parts: ['hook'] }, mats.kit.metal), grip = parts.kit('tie-twister', { not: ['hook'], key: 'grip' }, mats.kit.paint); if (!hookMesh || !grip) return null;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, 0.1, 20), own = [], mine = (m, o) => { const c = m.clone(); c.color.set(o.color); if (o.env) c.envMapIntensity = o.env; if (o.rough) c.roughness = o.rough; own.push(c); return c; };
  const net = mine(mats.wire, { color: '#747d84', env: 0.8 }), tieMat = mine(mats.wire, { color: '#f1f5f7', env: 1.7, rough: 0.34 }), hookMat = hookMesh.material = mats.kit.metal.clone(); own.push(hookMat); hookMat.color.set('#8b949b'); hookMat.emissive = new THREE.Color('#7dff6e'); hookMat.emissiveIntensity = 0;
  const whole = parts.pipe({ od: 0.1383, len: 1.7, sides: 36 }), rail = whole.getObjectByName('outer'), mesh = parts.meshPatch({ cols: 6, rows: 4, sides: 4, mat: net }); mesh.obj.position.set(0, 0.035, -0.112);
  const belt = makeBelt({ gap: GAP, rate: RATE }), ties = belt.slots.map(() => parts.bentWire(new Float32Array(PTS * 3), WIRE, 4, { mat: tieMat })), pts = new Float32Array(PTS * 3);

  // ── the post: its pipe with the loop cap the rail goes through, and five ties down it ──
  const post = new THREE.Group(), body = new THREE.LatheGeometry([[0.099, -1.3], [0.099, -0.185], [0.109, -0.184], [0.110, -0.12], [0.092, -0.09], [0.05, -0.074]].map(([x, y]) => new THREE.Vector2(x, y)), 18), loop = new THREE.CylinderGeometry(0.083, 0.083, 0.07, 20, 1, true).rotateZ(PI / 2);
  const pipe = new THREE.Mesh(body, mats.steel), eye = new THREE.Mesh(loop, mats.steel); post.add(pipe, eye);
  /** A tie round the post: only the half he sees. The back of it goes straight through the pipe. */
  const band = (open) => { const p = [], r = POST + WIRE * (open ? 1.9 : 1); if (open) p.push([-0.026, -0.058, r + 0.034], [-0.013, -0.010, r + 0.016]); else for (let i = 0; i < 6; i++) { const s = 1 - i / 5, a = s * 1.05 * TAU + PI; p.push([cos(a) * 0.0098, -0.006 - s * 0.062, r + 0.004 + s * 0.02 + sin(a) * 0.0098]); }
    for (let i = 0; i < 6; i++) { const a = i < 3 ? mix(PI / 2 + 0.12, PI + 0.1, i / 2) : mix(TAU - 0.1, TAU + PI / 2 - 0.12, (i - 3) / 2); p.push([cos(a) * r, 0, sin(a) * r]); } if (open) p.push([0.013, -0.010, r + 0.016], [0.026, -0.058, r + 0.034]); else for (let i = 0; i < 6; i++) { const s = i / 5, a = s * 1.05 * TAU; p.push([cos(a) * 0.0098, -0.006 - s * 0.062, r + 0.004 + s * 0.02 + sin(a) * 0.0098]); }
    const w = parts.bentWire(p, WIRE, open ? 4 : 3, { mat: tieMat }), o = new THREE.InstancedMesh(w.obj.geometry, tieMat, RUNGS); o.frustumCulled = false; o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); post.add(o); return o; };
  const openB = band(true), shutB = band(false), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3();
  const rung = (k) => -0.225 - k * LADDER;
  function ladder(done, tail) {      // how many of the five are twisted. A sprung one stays open, and crooked
    let a = 0, b = 0; for (let k = 0; k < RUNGS; k++) { const is = k < done, bad = is && tail === 2, o = is && !bad ? shutB : openB, r = is && tail ? sin(k * 2.4 + 1) : 0; E.set(bad ? 0.2 * r : 0, 0, tail ? r * (bad ? 0.22 : 0.10) : 0); S.setScalar(is && tail === 1 ? 1.07 : 1); M.compose(V.set(0, rung(k), 0), Q.setFromEuler(E), S); if (o === shutB) o.setMatrixAt(a++, M); else o.setMatrixAt(b++, M); }
    shutB.count = a; openB.count = b; shutB.visible = a > 0; openB.visible = b > 0; shutB.instanceMatrix.needsUpdate = openB.instanceMatrix.needsUpdate = true;
  }

  // ── the twister in his hand ──
  const tool = new THREE.Group(), turn = new THREE.Group(), hand = parts.glove({ hold: 0.052, wrist: [0.25, 0.1] }), CROOK = [0.008, 0.695, 0]; hand.grip(1); turn.add(hookMesh); tool.add(grip, turn, hand.obj); tool.scale.setScalar(SIZE);
  { const y = new THREE.Vector3(-0.30, 0.66, -0.69).normalize(), z = new THREE.Vector3(0.75, -0.35, 0.35).addScaledVector(y, -new THREE.Vector3(0.75, -0.35, 0.35).dot(y)).normalize(), x = new THREE.Vector3().crossVectors(y, z); tool.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); }
  const reach = new THREE.Vector3(...CROOK).multiplyScalar(SIZE).applyQuaternion(tool.quaternion), P = new THREE.Vector3(), W = new THREE.Vector3(), rest = [1, -1].map((d) => { const v = new THREE.Vector3(d, 0, 0).applyQuaternion(tool.quaternion.clone().invert()); return Math.atan2(v.z, -v.x); });      // rest: the hook's open side toward where the ties come from
  scene.add(parts.light(), rail, mesh.obj, post, tool, ...ties.map((t) => t.obj));

  let s = {}, R = 0.0692, way = 1, zip = 0, down = 0, sag = 0;
  /** One tie: down the front tail, over the rail, down the back one. k: 0 as it hangs before it is done, 1 done. e: the end it comes to. spring: 0..1 how far a sprung one has let go again. */
  function shape(e, k, spring) {
    const m = (n) => mix(OPEN[n], n === 'turns' && e === ENDS[2] ? mix(1.6, e.turns, spring) : e === ENDS[2] ? mix(ENDS[1][n], e[n], spring) : e[n], n === 'turns' ? k : soft(0, 0.7, k)), turns = m('turns'), gap = m('gap'), apart = m('apart'), flare = m('flare'), long = m('long'), lean = m('lean'), y0 = -R - WIRE * 1.6, z0 = R * 0.62; let o = 0;
    const tail = (i, side) => { const u = i / (TAILN - 1), a = (side > 0 ? 0 : PI) + turns * TAU * u, r = mix(apart * 0.75, apart, min(1, u * 5)) + flare * max(0, (u - 0.35) / 0.65) ** 1.4; pts[o++] = cos(a) * r + lean * u; pts[o++] = y0 - long * u; pts[o++] = z0 + 0.012 + sin(a) * r * 0.8 + 0.03 * u; };
    for (let i = TAILN - 1; i >= 0; i--) tail(i, -1);
    for (let i = 0; i < WRAPN; i++) { const u = i / (WRAPN - 1), a = u < 0.8 ? mix(-0.75, 2.3, u / 0.8) : mix(2.3, PI + 1.05, (u - 0.8) / 0.2), r = R + WIRE + gap * (0.35 + 0.65 * max(0, sin(a))); pts[o++] = mix(-apart * 0.7, apart * 0.7, u) + lean * 0.8 * sin(u * PI); pts[o++] = sin(a) * r; pts[o++] = cos(a) * r; }
    for (let i = 0; i < TAILN; i++) tail(i, 1); return pts;
  }
  const state = ties.map(() => ({ key: NaN }));
  return {
    scene, cam, fov: 30, w: 1.05, h: 1.05,
    set(shot) {
      s = shot; R = (shot.od || 0.1383) / 2; way = shot.way === -1 ? -1 : 1; const b = !!shot.black; rail.scale.set(1, R / 0.06915, R / 0.06915); rail.material = pipe.material = eye.material = b ? mats.black : mats.steel; net.color.set(b ? '#2c3033' : '#747d84'); tieMat.color.set(b ? '#aeb6bb' : '#f1f5f7');
      belt.open(shot.next?.[0], shot.next?.[1]); zip = 0; down = 0; for (const q of state) q.key = NaN; P.set(0, -0.05, 0.02);
    },
    step(dt, now) {
      s = now.shot || s; const a = s.next?.[0], b = s.next?.[1]; let spin = clamp(s.spin || 0); const was = belt.hot; belt.step(dt, a, b, zip > 0 && zip < 1 && spin >= zip ? zip : spin, now);
      const aim = belt.aim; if (aim.on && !aim.live && !aim.done) aim.post = !!(s.posts ? s.posts[0] : s.post); if (s.posts) { const n = belt.slots.find((q) => q.k === aim.k + 1); if (n) n.post = !!s.posts[1]; }
      let hot = belt.hot; if (hot && hot !== was) hot.tail = s.tail | 0; if (hot?.post) { zip = min(spin, zip + dt / ZIP); hot.w = zip; } else zip = 0;

      let pole = null; belt.slots.forEach((q, i) => {
        const o = ties[i].obj, x = q.x * way; o.visible = q.on && !q.post && abs(x) < 0.50; if (q.on && q.post && abs(x) < 0.72 && (!pole || q.live)) pole = q; if (!o.visible) return; o.position.x = x;
        if (q.live) q.tail = s.tail | 0; const k = q.done ? 1 : q.live ? q.w : 0, spring = q.done && q.tail === 2 ? soft(0, 0.12, q.since) * (1 + 0.25 * sin(q.since * 60) * exp(-q.since * 14)) : 0, key = k * 100 + q.tail * 1000 + spring; if (key !== state[i].key) { state[i].key = key; ties[i].bend(shape(ENDS[q.tail] || ENDS[0], k, spring)); }
      });
      post.visible = !!pole; if (pole) { post.position.x = pole.x * way; ladder(pole.done ? RUNGS : pole.live ? Math.floor(pole.w * RUNGS + 0.35) : 0, pole.tail); }

      // the mesh: goes by with the ties, hangs where one was left off or let go, and all over when it is slack
      const gone = (belt.gone + GAP / 2) % (GAP * 2), shift = gone < 0 ? gone + GAP * 2 : gone, odd = shift >= GAP ? 1 : 0, mx = (-(shift - odd * GAP) + GAP / 2) * way; mesh.obj.position.x = mx; const slack = (s.loose || 0) * 0.05; sag += dt;
      mesh.set(0, (x) => { let d = slack * (1 + 0.35 * sin(x * 9 + sag * 2.2)); for (const q of belt.slots) if (q.on && (q.off || (q.done && q.tail === 2))) { const u = (x + mx - q.x * way) / 0.13; d += 0.055 * soft(0, 0.25, q.since) * exp(-u * u); } return d; }, odd);

      // his hand: the hook waits in the middle, comes up round the tie as its time comes, goes along with the one it is twisting, and down the post
      const live = hot?.live ? hot : null, up = a == null ? 0 : soft(0.24, 0.05, a); if (live) W.set(live.x * way, live.post ? rung(clamp(live.w * RUNGS - 0.5, 0, RUNGS - 1)) + R + 0.10 : 0, live.post ? 0.075 : 0); else W.set(0, -0.055 * (1 - up), 0.025 * (1 - up));
      P.lerp(W, 1 - exp(-dt * (live ? 70 : 26))); down += ((pole && abs(pole.x) < 0.3 ? 1 : 0) - down) * (1 - exp(-dt * 7)); const twist = live ? (live.post ? live.w * RUNGS * 1.5 : live.w * 2.5) : 0; turn.rotation.y = rest[way < 0 ? 1 : 0] + twist * TAU * way;
      tool.position.set(P.x - reach.x, P.y - R - 0.105 - reach.y, P.z + R * 0.62 + 0.03 - reach.z);
      const B = now.bands?.[0]?.[0] || 65, C = now.bands?.[1]?.[0] || 65, open = a != null && a * 1000 <= B && -a * 1000 <= C && now.state !== 'done'; hookMat.emissiveIntensity = open ? 0.45 : 0; glow.glow = open ? 0.9 : 0;
      cam.position.set(0.17, 0.25 - 0.05 * down, 1.85); cam.lookAt(0.02, -0.215 - 0.05 * down, 0);
    },
    rim: () => glow,
    dispose() { parts.drop(scene); for (const m of own) m.dispose(); },
  };
}
const glow = { arcs: [], hand: null, glow: 0 };

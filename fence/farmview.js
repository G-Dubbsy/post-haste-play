// fence/farmview.js: draws a farm fence from its data (fence/farm.js). Reads, never changes the game.
//
//   const F = createFarmView({ root, fence, steel, zinc, std, dress, winch });   F.update(player, others, mine)   every frame, from fence/view.js
// Round wood posts lying, tipping up, tamped; driven T-posts and wood line posts; the braces with their twisted wire; the page wire flat
// on the grass, half stood up, slack, stretched and snapped tight; the stretcher bar and the come-along; staples, clips and the tube gate.
// All the page wire of a fence is one sheet and its shadow (two draws): the wires are drawn in the shader, so they never shimmer far away.
// winch: fence/view.js's own come-along, { puller, handle, come }. Kit models take over from the shapes made here when they are in.
import * as THREE from 'three';
import { bayAt, lyingAt } from './model.js';
import { postPoint, meshEnd } from './shape.js';
import { FARM, WIRE_SIDE, braceY, wireHeights, wireSag, rollR, rollOut, LAY_IN, WAYS, HOT, plugAt, PLUG_IN } from './farm.js';
import { lowOf, wireAt } from './passes/farm.js';      // a post that went in too low: the wire goes down to it
import { SUN, plainDress } from './steel.js';
import { whenKit, whole, bits } from '../shared/kit.js';
import { mats } from '../actors/mats.js';

const V3 = THREE.Vector3, UP = new V3(0, 1, 0), XA = new V3(1, 0, 0), { PI, sin, cos, atan2, hypot, min, max, abs, ceil } = Math, TAU = PI * 2;
const clamp = (v, a = 0, b = 1) => max(a, min(b, v)), mix = (a, b, t) => a + (b - a) * t, ease = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const hash = (n) => { const x = sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
/** The stretcher bar sits this far back from the loose end of the wire. */
export const BAR_BACK = 2.2;
const HS = wireHeights(), NW = HS.length, ROWS = NW, FAST_AT = [7, 4, 1];      // FAST_AT: the wire each fastener takes, the top one first

// ── shapes made here ──
/** Glue shapes that each have their own colour. list: [geometry, colour] */
function join(list) {
  const P = [], N = [], C = [], T = [], I = [], c = new THREE.Color(); let o = 0;
  for (const [g, hex] of list) { const p = g.attributes.position, n = g.attributes.normal, t = g.attributes.uv, k = p.count; c.set(hex); for (let i = 0; i < k; i++) { P.push(p.getX(i), p.getY(i), p.getZ(i)); N.push(n.getX(i), n.getY(i), n.getZ(i)); C.push(c.r, c.g, c.b); T.push(t ? t.getX(i) : 0, t ? t.getY(i) : 0); } const ix = g.index ? g.index.array : [...Array(k).keys()]; for (const q of ix) I.push(q + o); o += k; g.dispose(); }
  const g = new THREE.BufferGeometry(); for (const [n, a, s] of [['position', P, 3], ['normal', N, 3], ['color', C, 3], ['uv', T, 2]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, s)); g.setIndex(I); return g;
}
/** A round post, radius 1 and 1 long, its base at y = 0: a bit lumpy, the top sawn and knocked round. */
function roundPost() {
  const side = new THREE.CylinderGeometry(1, 1, 1, 14, 6, true).translate(0, 0.5, 0), p = side.attributes.position, Y = [0, 0.3, 0.55, 0.8, 0.975, 0.988, 1], R = [1, 1, 0.985, 0.97, 0.955, 0.93, 0.84];
  for (let i = 0; i < p.count; i++) { const row = 6 - Math.floor(i / 15), a = (i % 15) % 14, r = R[row] * (1 + (hash(a * 3 + 1) - 0.5) * 0.03 + (hash(a + row * 17) - 0.5) * 0.02), t = a / 14 * TAU; p.setXYZ(i, sin(t) * r, Y[row], cos(t) * r); side.attributes.uv.setY(i, Y[row]); }
  side.computeVertexNormals(); { const q = side.attributes.normal; for (let row = 0; row < 7; row++) for (const k of [0, 1, 2]) { const v = (q.getComponent(row * 15, k) + q.getComponent(row * 15 + 14, k)) / 2; q.setComponent(row * 15, k, v); q.setComponent(row * 15 + 14, k, v); } }      // no seam down the back
  return join([[side, '#ffffff'], [new THREE.CircleGeometry(0.85, 14).rotateX(-PI / 2).translate(0, 1, 0), '#fff1cf'], [new THREE.CircleGeometry(0.99, 14).rotateX(PI / 2), '#e6d8b4']]);
}
/** A steel T-post, real size, its top at y = 0: the flat face with the studs looks along +z, at the wire. */
function teePost(L) {
  const G = '#2f5139', W = '#f1f1ea', w = FARM.od.tee, t = 0.02, tip = 0.42, box = (x, y, z, a, b, c) => new THREE.BoxGeometry(x, y, z).translate(a, b, c), out = [];
  for (const [y0, y1, c] of [[-L, -tip, G], [-tip, 0, W]]) out.push([box(w, y1 - y0, t, 0, (y0 + y1) / 2, w / 2 - t / 2), c], [box(t, y1 - y0, w - t, 0, (y0 + y1) / 2, -t / 2), c]);
  for (let y = 0.12; y < FARM.top.tee; y += 0.18) out.push([box(0.045, 0.045, 0.025, 0, -y, w / 2 + 0.01), y < tip ? W : G]);
  out.push([box(0.32, 0.42, 0.02, 0, -FARM.top.tee - 0.55, -w / 2), G]); return join(out);
}
/** A pressure treated grain: pale, streaked, with long cracks. The post's own colour goes over it. */
function grain() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 512; const g = c.getContext('2d'); g.fillStyle = '#e9e6da'; g.fillRect(0, 0, 128, 512);
  for (let i = 0; i < 70; i++) { const x = hash(i) * 128, d = hash(i + 50) > 0.35; g.strokeStyle = d ? `rgba(58,44,22,${0.1 + hash(i + 9) * 0.2})` : `rgba(255,252,225,${0.15 + hash(i + 9) * 0.25})`; g.lineWidth = 0.8 + hash(i + 70) * 3; g.beginPath(); for (let y = 0; y <= 512; y += 16) g.lineTo(x + sin(y * 0.012 + i) * 4, y); g.stroke(); }
  for (let i = 0; i < 9; i++) { const x = hash(i + 200) * 128, y = hash(i + 210) * 400, l = 60 + hash(i + 220) * 150; g.strokeStyle = 'rgba(34,25,14,.75)'; g.lineWidth = 1 + hash(i + 230) * 1.4; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 3 * sin(i), y + l * 0.5); g.lineTo(x + 1, y + l); g.stroke(); }
  for (let i = 0; i < 7; i++) { g.fillStyle = 'rgba(60,40,20,.55)'; g.beginPath(); g.ellipse(hash(i + 300) * 128, hash(i + 310) * 512, 3.5, 6, 0, 0, TAU); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
/** The roll: 1 thick, 1 wide, its axle along x. One picture holds the outside (below) and the ends (above). */
function rollShape() {
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'); g.fillStyle = '#353b3c'; g.fillRect(0, 0, 512, 512);
  // the outside: every wire goes round it, layer over layer never quite on top of each other, and the stays go across
  for (let k = 5; k >= 0; k--) { const b = 235 - k * 27; g.strokeStyle = `rgb(${b - 8},${b},${b})`; g.lineWidth = k ? 1.6 : 2.6; for (const h of HS) { const y = 508 - (h - HS[0]) / (HS[NW - 1] - HS[0]) * 246 + (hash(k * 9 + h) - 0.5) * (k ? 13 : 0); g.beginPath(); g.moveTo(0, y); g.lineTo(512, y); g.stroke(); } for (let i = 0; i < 3; i++) { const x = (i + hash(k + 3)) * 170.66; g.beginPath(); g.moveTo(x, 256); g.lineTo(x, 512); g.stroke(); } }
  g.fillStyle = '#262b2b'; g.fillRect(0, 0, 512, 256);
  for (let r = 34; r < 126; r += 4.2) { g.strokeStyle = `rgba(205,214,214,${0.45 + hash(r) * 0.5})`; g.lineWidth = 1.7; g.beginPath(); for (let a = 0; a <= 64; a++) { const q = r + (hash(a % 64 + r) - 0.5) * 1.6; g.lineTo(256 + cos(a / 64 * TAU) * q * 2, 128 + sin(a / 64 * TAU) * q); } g.stroke(); }
  g.fillStyle = '#121514'; g.beginPath(); g.ellipse(256, 128, 60, 30, 0, 0, TAU); g.fill();
  const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const y = new THREE.CylinderGeometry(1, 1, 1, 30), u = y.attributes.uv, n = y.attributes.normal; for (let i = 0; i < u.count; i++) { if (abs(n.getY(i)) > 0.5) u.setXY(i, u.getX(i), 0.5 + u.getY(i) * 0.5); else u.setXY(i, u.getX(i) * 2, u.getY(i) * 0.5); } y.clearGroups(); y.rotateZ(-PI / 2); return [y, t];
}
const rod = (pts, r, seg = 8, n = null) => { const c = new THREE.CurvePath(); for (let i = 1; i < pts.length; i++) c.add(new THREE.LineCurve3(new V3(...pts[i - 1]), new V3(...pts[i]))); return new THREE.TubeGeometry(c, n || pts.length - 1, r, seg, false); };
/** The tube gate, hinge end at x = 0, its bottom at y = 0: a bent frame, five bars closer together low down, three uprights. */
function tubeGate(W, H) {
  const r = 0.075, q = 0.36, bend = (cx, cy, a0) => new THREE.TorusGeometry(q, r, 9, 7, PI / 2).rotateZ(a0).translate(cx, cy, 0);
  const G = '#c3cacb', D = '#a9b1b2', out = [[q, 0, W - q, 0], [q, H, W - q, H], [0, q, 0, H - q], [W, q, W, H - q]].map(([a, b, c, d]) => [rod([[a, b, 0], [c, d, 0]], r, 9), G]); out.push(...[bend(W - q, q, -PI / 2), bend(W - q, H - q, 0), bend(q, H - q, PI / 2), bend(q, q, PI)].map((g) => [g, G])); for (const h of [0.17, 0.35, 0.55, 0.77]) out.push([rod([[0.04, H * h, 0], [W - 0.04, H * h, 0]], r * 0.86, 8), G]);
  for (const x of [W * 0.27, W * 0.5, W * 0.73]) out.push([new THREE.BoxGeometry(0.12, H - 0.1, 0.05).translate(x, H / 2, r + 0.01), D]);
  for (const y of [H * 0.17, H * 0.8]) out.push([new THREE.CylinderGeometry(0.1, 0.1, 0.22, 10).translate(-0.02, y, 0), D], [new THREE.CylinderGeometry(0.05, 0.05, 0.3, 8).translate(-0.16, y, 0), D]);      // the eyes that drop over the pins
  return join(out);
}
/** The chain on the latch end: hanging, or done up round the gate's end bar and the post, whose middle is `gap` away. */
function chainShape(tight, gap = 0.3) {
  const out = [], n = tight ? 28 : 9; for (let i = 0; i < n; i++) { const g = new THREE.TorusGeometry(0.055, 0.016, 5, 8).scale(0.75, 1.25, 1), t = i / (n - 1); if (i % 2) g.rotateY(PI / 2); if (tight) { const a = i / n * TAU; g.rotateZ(PI / 2); g.rotateY(-atan2(cos(a) * 0.4, -sin(a) * 0.52)); g.translate(gap + cos(a) * 0.52, 0.05 * cos(a), sin(a) * 0.4); } else g.translate(0.02, -i * 0.105, 0.12); out.push([g, i % 3 ? '#8f979a' : '#7f8789']); } return join(out);
}

// ── page wire, in the shader: uv.x = feet along it, uv.y = which wire, 0 at the bottom ──
const G0 = HS[1] - HS[0], PAGE = /* glsl */`
  varying vec2 vF;
  float lineI(float x, float w){ return floor(x + .5)*2.*w + clamp(fract(x + .5) - .5, -w, w) + w; }
  float line(float x, float w, float f){ f = max(f, .0001); return clamp((lineI(x + f*.5, w) - lineI(x - f*.5, w))/f, 0., 1.); }`;
const CUT = (fat) => /* glsl */`
  float gap = ${G0.toFixed(4)}*(1. + .16*max(0., vF.y - .5)); vec2 fq = fwidth(vF)*1.05; vec2 q = vec2(vF.x/${FARM.stay.toFixed(3)}, vF.y);
  float edge = step(vF.y, .5) + step(${(NW - 1.5).toFixed(1)}, vF.y);
  float along = line(q.y, (.0125 + .004*edge + ${fat.toFixed(3)})/gap, fq.y), stay = line(q.x, (.0105 + ${fat.toFixed(3)})/${FARM.stay.toFixed(3)}, fq.x/${FARM.stay.toFixed(3)});
  vec2 kd = (q - floor(q + .5))*vec2(${FARM.stay.toFixed(3)}, gap); float kf = max(fq.x, fq.y*gap), knot = (1. - smoothstep(.03, .03 + kf + .004, length(kd*vec2(1., .72))))*clamp(1.5 - kf*18., 0., 1.);
  float cover = 1. - (1. - along)*(1. - stay)*(1. - knot);`;
function pageMaterial(dress) {
  return dress(new THREE.MeshLambertMaterial({ color: '#b0b2ab', side: THREE.DoubleSide, transparent: true, depthWrite: false }), {
    vertPars: 'varying vec2 vF;', vert: 'vF = uv;', pars: PAGE,
    color: `${CUT(0)}
      float near = clamp(1. - kf*22., 0., 1.); float bow = along > stay ? (fract(q.y + .5) - .5)*gap/.0125 : (fract(q.x + .5) - .5)/.0105;
      diffuseColor.rgb *= mix(1., .7 + .42*smoothstep(-.9, .7, bow), near); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*.72, knot*near*.8);
      diffuseColor.a = min(1., cover*mix(1.15, 1.9, clamp(kf*9. - .15, 0., 1.))); if (diffuseColor.a < .012) discard;`,
    light: /* glsl */`
      { vec3 p1 = dFdx(vRay), p2 = dFdy(vRay); vec2 u1 = dFdx(vF), u2 = dFdy(vF); float dt = u1.x*u2.y - u2.x*u1.y; dt = abs(dt) < 1e-9 ? 1e-9 : dt;
        vec3 ta = normalize((p1*u2.y - p2*u1.y)/dt + 1e-6), tb = normalize((p2*u1.x - p1*u2.x)/dt + 1e-6), Hv = normalize(normalize(uSunDir) - normalize(vRay)); float ha = dot(ta, Hv), hb = dot(tb, Hv);
        outgoingLight += uSunCol*(along*pow(max(1. - ha*ha, 0.), 60.) + stay*pow(max(1. - hb*hb, 0.), 60.))/max(along + stay, .001)*.7 + uSunCol*diffuseColor.rgb*.42 + vec3(.034, .034, .03); }`,
  });
}
function pageShadow() {
  const m = new THREE.MeshBasicMaterial({ color: '#10180a', transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 });
  m.customProgramCacheKey = () => 'farm page shadow';
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uSunDir = SUN.uSunDir;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vF; varying float vH; uniform vec3 uSunDir;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvF = uv; vH = position.y; vec3 sd = normalize(uSunDir); transformed -= sd*(position.y/max(sd.y, .12)); transformed.y = .035;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vH; ${PAGE}`).replace('#include <color_fragment>', `#include <color_fragment>\n${CUT(0.004)}\ndiffuseColor.a = cover*.5*(1. - vH*.07);`);
  }; return m;
}

export function createFarmView({ root: over, fence: f, steel, zinc, std = (o) => new THREE.MeshStandardMaterial(o), dress = plainDress, winch = null }) {
  const root = new THREE.Group(); root.name = 'farm'; over.add(root); const n = f.posts.length, S = f.spec, runs = f.runs.filter((r) => r.farm && !r.gate), M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), A = new V3(), B = new V3(), C = new V3(), D = new V3(), Sc = new V3(), col = new THREE.Color(), ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
  const inst = (geo, mat, count, shadow = true) => { const m = new THREE.InstancedMesh(geo, mat, max(1, count)); m.count = 0; m.castShadow = shadow; m.receiveShadow = true; m.frustumCulled = false; root.add(m); return m; };
  const one = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; m.visible = false; root.add(m); return m; };
  const map = grain(), wood = std({ color: '#ffffff', map, vertexColors: true, metalness: 0, roughness: 0.92, envMapIntensity: 0.25 }), green = std({ color: '#ffffff', vertexColors: true, metalness: 0.15, roughness: 0.6, envMapIntensity: 0.5 }), galv = std({ color: '#ffffff', vertexColors: true, metalness: 0.75, roughness: 0.42, envMapIntensity: 1 });
  const odOf = (p) => FARM.od[p.ft] || FARM.od.tee, topOf = (p) => FARM.top[p.ft] || FARM.top.tee, deepIn = (ft) => (ft === 'tee' ? FARM.deep.line : FARM.deep.term), deepOf = (p) => deepIn(p.ft), sdOf = (p) => f.sides[p.sd ?? (p.sd = f.sides.findIndex((q) => q.posts.includes(p.id)))];

  // ── posts: one mesh for each sort. r and L: the size the shape is made at ──
  const log = roundPost(), KIND = {}; for (const ft of ['big', 'brace', 'wood', 'tee']) { const L = FARM.top[ft] + deepIn(ft), tee = ft === 'tee', ids = f.posts.filter((p) => p.ft === ft); KIND[ft] = { ids, L, m: inst(tee ? teePost(L) : log, tee ? green : wood, ids.length), r: tee ? 1 : FARM.od[ft] / 2, len: tee ? 1 : L, base: tee ? L : 0 }; if (!tee) ids.forEach((p, i) => KIND[ft].m.setColorAt(i, col.setHSL(0.125 + hash(p.id) * 0.035, 0.27 + hash(p.id + 5) * 0.1, 0.33 + hash(p.id + 9) * 0.07))); }
  /** Put post i of a sort with its foot at `foot`, pointing along `dir`. */
  const stand = (K, i, foot, dir, yaw) => { Q.setFromUnitVectors(UP, dir).multiply(Q2.setFromAxisAngle(UP, yaw)); A.copy(foot).addScaledVector(dir, K.base); K.m.setMatrixAt(i, M4.compose(A, Q, Sc.set(K.r, K.len, K.r))); };
  function drawPosts() {
    for (const ft in KIND) { const K = KIND[ft], L = K.L; K.ids.forEach((p, i) => {
      const sd = sdOf(p), yaw = atan2(sd.nx * WIRE_SIDE, sd.nz * WIRE_SIDE), r = odOf(p) / 2;
      if (p.state === 'hole' || (p.state === 'post' && !p.driven && p.tip > 0)) {      // lying beside its hole, or coming up into it: the foot slides to the hole, the post goes up over its edge and drops in
        const t = p.state === 'hole' ? 0 : 1 - clamp(p.tip), [e, g] = lyingAt(f, p, L), hx = p.hole?.x ?? p.x, hz = p.hole?.z ?? p.z, near = hypot(e[0] - hx, e[1] - hz) <= hypot(g[0] - hx, g[1] - hz) + 0.01, a = near ? e : g, b = near ? g : e, ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L;
        const slide = ease(0, 0.28, t), an = ease(0.2, 1, t) * PI / 2, down = deepOf(p) * ease(0.45, 1, an / (PI / 2)), [px, , pz] = postPoint(f, p, 0); D.set(ux * cos(an), sin(an), uz * cos(an));
        B.set(mix(a[0], mix(hx, px, t), slide), mix(r + 0.04, 0.02, ease(0.2, 0.6, t)), mix(a[1], mix(hz, pz, t), slide)).addScaledVector(D, -down); stand(K, i, B, D.normalize(), yaw); return;
      }
      if (p.state !== 'post' && p.state !== 'set') { K.m.setMatrixAt(i, ZERO); return; }
      const h = topOf(p) + (p.high || 0) / 12, a = postPoint(f, p, 0), b = postPoint(f, p, h); D.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(); B.set(b[0], b[1], b[2]).addScaledVector(D, -L); stand(K, i, B, D, yaw);
    }); K.m.count = K.ids.length; K.m.instanceMatrix.needsUpdate = true; }
  }

  // ── braces: the rail, the twisted wire, the stick in the middle ──
  const BR = f.braces || [], SEG = 48, ST = 4, rails = inst(log.clone().translate(0, -0.5, 0).rotateZ(-PI / 2), wood, BR.length), strandG = new THREE.CylinderGeometry(1, 1, 1, 5, 1, true), strands = inst(strandG, zinc, BR.length * SEG * ST + 12, false), sticks = inst(new THREE.CylinderGeometry(0.036, 0.042, 1.5, 7).rotateZ(PI / 2), std({ color: '#8a6a42', metalness: 0, roughness: 0.9 }), BR.length);
  let railX = FARM.od.rail / 2; BR.forEach((_, i) => rails.setColorAt(i, col.setHSL(0.12 + hash(i + 40) * 0.03, 0.3, 0.37)));
  const strand = (i, a, b, r = 0.016) => { C.subVectors(b, a); const L = C.length() || 1e-4; Q.setFromUnitVectors(UP, C.multiplyScalar(1 / L)); strands.setMatrixAt(i, M4.compose(A.addVectors(a, b).multiplyScalar(0.5), Q, Sc.set(r, L * 1.06, r))); };
  const p0 = new V3(), p1 = new V3(), q0 = new V3(), q1 = new V3(), last = new V3(), dirV = new V3(), vert = new V3(); let braceSig = '', nStrand = 0;
  function drawBraces() {
    const sig = BR.map((b) => { const a = f.posts[b.a], c = f.posts[b.b]; return [b.state, b.lift, b.sp, b.tw, a.state, c.state, a.x, a.z, c.x, c.z, a.lean, c.lean, a.pull?.deg, c.pull?.deg].join(); }).join('|'); if (sig === braceSig) return; braceSig = sig; let ir = 0, is = 0, i = 0;
    for (const b of BR) {
      const a = f.posts[b.a], c = f.posts[b.b], sd = f.sides[b.side], up = b.state !== 'none', k = up ? 1 : ease(0, 1, b.lift || 0); if (b.state === 'skip' || (!up && a.state !== 'set' && c.state !== 'set')) continue;
      p0.set(...postPoint(f, a, braceY.rail)); p1.set(...postPoint(f, c, braceY.rail)); dirV.subVectors(p1, p0); const far = dirV.length() || 1; dirV.multiplyScalar(1 / far); p0.addScaledVector(dirV, odOf(a) / 2 - 0.04); p1.addScaledVector(dirV, -odOf(c) / 2 + 0.04);
      if (k < 1) { const o = (1 - k) * 2.3; for (const q of [p0, p1]) { q.x += sd.nx * o; q.z += sd.nz * o; q.y = mix(FARM.od.rail / 2 + 0.03, q.y, k); } if (!k) { p0.x += sd.nx * 0.2; p0.z += sd.nz * 0.2; } }
      C.subVectors(p1, p0); const L = C.length(); Q.setFromUnitVectors(XA, C.multiplyScalar(1 / L)); rails.setMatrixAt(ir, M4.compose(A.addVectors(p0, p1).multiplyScalar(0.5), Q, Sc.set(L / rails.userData.len, railX, railX))); ir++;
      if (!up || (b.state === 'rail' && b.sp < 2 && !(b.tw > 0))) continue;
      // the wire: from the top of the brace post to the foot of the big one, two strands down each side of the posts
      const tw = b.tw || 0, pop = b.state === 'pop', hc = odOf(c) / 2 + 0.02, ha = odOf(a) / 2 + 0.02; q0.set(...postPoint(f, c, braceY.wireHigh + 0.3)); q1.set(...postPoint(f, a, braceY.wireLow)); dirV.subVectors(q1, q0).normalize(); q0.addScaledVector(dirV, -hc); q1.addScaledVector(dirV, ha); vert.crossVectors(dirV, C.set(sd.nx, 0, sd.nz)).normalize(); if (vert.y < 0) vert.negate();
      const at = (t, j, out) => {
        const e = min(t, 1 - t), sg = j < 2 ? 1 : -1, w = pop ? 1 : mix(1, 1 - ease(0.03, 0.2, e), clamp(tw * 2.2)), fi = pop ? 0 : TAU * 4.5 * tw * e * 2 + j * PI / 2, rr = pop ? 0 : 0.012 + 0.03 * clamp(tw * 1.6) * (1 - w), wide = mix(hc, ha, t) * w, sag = pop ? 0 : 1.35 * max(0, 1 - tw) ** 1.4 * 4 * t * (1 - t);
        out.lerpVectors(q0, q1, t); const side = sg * wide + cos(fi) * rr + (pop ? sin(t * 9 + j * 2) * 0.22 * sin(PI * t) + sg * 0.25 * sin(PI * t) : 0); out.x += sd.nx * side; out.z += sd.nz * side; out.addScaledVector(vert, sin(fi) * rr + (j % 2 ? 0.05 : 0) * w); out.y -= sag + (pop ? (3 + 0.3 * j) * sin(PI * t) ** 0.7 : 0) + (1 - clamp(tw * 2)) * hash(j + 3) * 0.12 * sin(PI * t); out.y = max(0.07 + j * 0.012, out.y); return out;
      };
      for (let j = 0; j < ST; j++) { at(0, j, last); for (let s = 1; s <= SEG; s++) { at(s / SEG, j, B); if (!(pop && s > SEG * 0.44 && s < SEG * 0.6 - j)) strand(i++, last, B); last.copy(B); } }
      at(0.5, 0, D).add(at(0.5, 2, C)).multiplyScalar(0.5); const fi = TAU * 4.5 * tw + 0.5; if (pop) { D.set(D.x + sd.nx * 0.5, 0.09, D.z + sd.nz * 0.5); C.set(dirV.x, 0, dirV.z).normalize(); } else C.set(sd.nx, 0, sd.nz).multiplyScalar(cos(fi)).addScaledVector(vert, sin(fi)); if (D.y < 0.75 && !pop) C.y *= 0.3; Q.setFromUnitVectors(XA, C.normalize()); sticks.setMatrixAt(is++, M4.compose(D, Q, Sc.set(1, 1, 1)));
    }
    rails.count = ir; sticks.count = is; nStrand = i; for (const m of [rails, sticks]) m.instanceMatrix.needsUpdate = true;
  }
  rails.userData.len = 1;

  // ── the page wire: every run in one sheet ──
  let cols = 0; const parts = runs.map((run) => { const nu = max(4, ceil(run.len)), o = { run, nu, at: cols, sig: null }; cols += nu + 1; return o; });
  const sheet = new THREE.BufferGeometry(), pos = new Float32Array(cols * ROWS * 3), uv = new Float32Array(cols * ROWS * 2), idx = [], VI = HS.map((_, r) => (r === 0 ? -0.09 : r === NW - 1 ? NW - 1 + 0.06 : r));
  for (const o of parts) for (let i = 0; i < o.nu; i++) for (let r = 0; r < ROWS - 1; r++) { const k = (o.at + i) * ROWS + r; idx.push(k, k + ROWS, k + 1, k + 1, k + ROWS, k + ROWS + 1); }
  sheet.setAttribute('position', new THREE.BufferAttribute(pos, 3)); sheet.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); sheet.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(pos.length), 3)); sheet.setIndex(idx);
  const page = new THREE.Mesh(sheet, pageMaterial(dress)), shade = new THREE.Mesh(sheet, pageShadow()); page.frustumCulled = shade.frustumCulled = page.visible = shade.visible = false; page.renderOrder = 5; shade.renderOrder = 2; root.add(shade, page);
  /** The row heights with a hair past the first and the last wire, so those are drawn whole. */
  const RH = HS.map((h, r) => h + (r === 0 ? -0.03 : r === NW - 1 ? 0.03 : 0));
  /** Everything about a run's wire that does not change from foot to foot. */
  const setUp = (run) => { const M = run.mesh, roll = M.state === 'rolling', P = run.posts.map((id) => { const p = f.posts[id], a = postPoint(f, p, 0), b = postPoint(f, p, 1); return [a[0], a[2], b[0] - a[0], b[2] - a[2], odOf(p) / 2 + 0.035, lowOf(p)]; }), reach = roll ? max(rollOut(run.len), M.rolled + (M.off || 0)) : run.len; return { M, run, P, sd: f.sides[run.side], roll, reach, end: roll ? reach : meshEnd(run), up: roll ? 0 : M.state === 'limp' ? clamp(M.up ?? 1) : 1, T: roll ? 0 : clamp(M.T || 0) }; };
  /** One upright line of the wire, `m` feet from where it started: ROWS points into out from i. */
  function column(W, m, out, i) {
    const { M, run, P, sd, T } = W, s = M.from ? run.len - m : m, [j, k] = bayAt(run, clamp(s, 0, run.len)), a = P[j], b = P[j + 1], bl = run.at[j + 1] - run.at[j], belly = sin(PI * k), t = f.t || 0, past = s < 0 ? s : s > run.len ? s - run.len : 0;
    const start = 1 - ease(0, max(0.3, min(5, W.end)), m), e = W.end + 6 - W.up * (W.end + 12), u = W.roll ? start : max(start, W.up >= 1 ? 1 : ease(e - 6, e + 6, m)), loose = 1 - T, settled = M.state === 'tight' || M.state === 'snap'; let ring = 0, buzz = 0;
    if (settled) { const age = t - (M.snapT || 0) - (W.end - m) / run.len * 0.8; if (age > 0 && age < 2) ring = 0.16 * Math.exp(-3.4 * age) * sin(38 * age) * belly; } if (M.tremble) buzz = M.tremble * 0.03 * sin(t * 74 + s * 3.1);
    const low = u * mix(a[5], b[5], k); let into = mix(LAY_IN, mix(a[4], b[4], k), ease(0, 1, u)) * WIRE_SIDE, y = mix(0.07, RH[0], u), prev = RH[0]; const lump = u < 1 ? 0.05 * (0.5 + 0.5 * sin(m * 1.7 + run.id)) + 0.03 * sin(m * 0.6) : 0, wav = settled ? 0 : loose * u * 0.09 * sin(s * 0.9 + 1.4 * sin(s * 0.31 + run.id));
    for (let r = 0; r < ROWS; r++) {
      const h = RH[r], th = ease(0, 1, clamp(u * 1.7 - 0.7 * h / FARM.high)) * PI / 2; if (r) { into += cos(th) * (h - prev) * WIRE_SIDE; y += sin(th) * (h - prev); prev = h; }
      const v = h / FARM.high, dip = u * (wireSag(M, bl, v) * belly + (settled ? 0 : loose * 0.05 * sin(s * 2.1 + run.id) * v)), Y = max(0.05 + 0.01 * v, y - (low && low * clamp((y - RH[0]) / (FARM.high - RH[0]))) - dip + lump * (1 - u) * (0.4 + 0.6 * sin(v * 5 + m))), o = into + u * ((settled ? 0.02 : 0.26 * v) * loose * belly + wav * (0.3 + v) + ring * sin(PI * clamp(v * 0.8 + 0.1)) + buzz * sin(PI * clamp(v)));
      out[i++] = mix(a[0] + a[2] * Y, b[0] + b[2] * Y, k) + sd.nx * o + sd.ux * past; out[i++] = Y; out[i++] = mix(a[1] + a[3] * Y, b[1] + b[3] * Y, k) + sd.nz * o + sd.uz * past;
    }
  }
  let owed = false, beat = 0;
  function drawPage() {
    let now = false, any = false, dirty = false; for (const o of parts) {
      const M = o.run.mesh, on = M.state !== 'none'; any ||= on; const t = f.t || 0, busy = on && (M.tremble > 0 || ((M.state === 'snap' || M.state === 'tight') && t - (M.snapT || 0) < 3.2 && t >= (M.snapT || 0))), sig = !on ? '' : [M.state, M.from, M.T, M.rolled, M.up, M.off, M.slack, M.gap, ...o.run.posts.map((id) => { const p = f.posts[id]; return p.x + p.z + p.lean * 3 + (p.pull ? p.pull.deg * 7 : 0) + (p.off || 0) + lowOf(p) * 11; }), o.run.posts.some((id) => t - (f.posts[id].jolt ?? -99) < 1.5) ? t : 0].join();
      if (sig === o.sig && !busy) continue; o.sig = sig; if (M.state !== o.was) { o.was = M.state; now = true; } dirty = true; const at = o.at * ROWS; if (!on) { pos.fill(0, at * 3, (at + (o.nu + 1) * ROWS) * 3); continue; }
      const W = setUp(o.run); for (let i = 0; i <= o.nu; i++) { column(W, i / o.nu * W.end, pos, (at + i * ROWS) * 3); for (let r = 0; r < ROWS; r++) { const q = (at + i * ROWS + r) * 2; uv[q] = i / o.nu * W.reach; uv[q + 1] = VI[r]; } }
    }
    page.visible = shade.visible = any; if (dirty) { sheet.attributes.position.needsUpdate = sheet.attributes.uv.needsUpdate = true; owed = true; } if (owed && (now || ++beat % 5 === 0)) { sheet.computeVertexNormals(); sheet.attributes.normal.needsUpdate = true; owed = false; }      // which way it faces changes slowly: worked out every fifth frame while it moves
  }

  // ── the roll, the stretcher bar, the come-along ──
  const [rollG, rollT] = rollShape(), roll = one(rollG, std({ color: '#ffffff', map: rollT, metalness: 0.35, roughness: 0.55, envMapIntensity: 0.7 })), core = one(strandG, zinc), bar = one(join([[new THREE.BoxGeometry(0.16, 4.3, 0.05).translate(0, 2.15, 0.045), '#b9452c'], [new THREE.BoxGeometry(0.16, 4.3, 0.05).translate(0, 2.15, -0.045), '#b9452c'], ...[0.5, 2.15, 3.8].map((y) => [new THREE.CylinderGeometry(0.035, 0.035, 0.24, 6).rotateX(PI / 2).translate(0, y, 0), '#5a6266'])]), green);
  core.visible = false; let rollBy = 1, rollWide = FARM.high - FARM.wireLow + 0.06; const line = new Float32Array(ROWS * 3);
  function drawWork(all) {
    roll.visible = core.visible = bar.visible = false; let i = nStrand;
    for (const { run } of parts) {
      const M = run.mesh, sd = f.sides[run.side], dir = M.from ? -1 : 1;
      if (M.state === 'rolling') {
        const W = setUp(run), r = rollR(FARM.roll - W.reach), m = W.reach + r * 0.25, s = run.s0 + (M.from ? run.len - m : m), over = clamp(M.over || 0), o = (LAY_IN + FARM.high / 2 + over * 0.7) * WIRE_SIDE, spin = (sd.uz * sd.nx - sd.ux * sd.nz) * dir * W.reach / r;
        roll.visible = true; roll.position.set(sd.ax + sd.ux * s + sd.nx * o, r * (1 - 0.03 * over) + 0.02 + 0.12 * over, sd.az + sd.uz * s + sd.nz * o); roll.rotation.set(spin, atan2(-sd.nz, sd.nx) + over * 0.95 * dir, over * 0.1, 'YZX'); roll.scale.set(rollWide, r * rollBy, r * rollBy); if (core.userData.kit) { core.visible = true; core.position.copy(roll.position); core.rotation.copy(roll.rotation); core.scale.set(rollWide, 1, 1); } continue;
      }
      const P = all.find((q) => q.run === run && q.kind === 'fwire'), on = M.state === 'pull' || (M.state === 'limp' && P?.phase === 'rig') || (M.state === 'snap' && M.front < run.len); if (!on || bar.visible) continue;
      const W = setUp(run); column(W, max(0.5, W.end - BAR_BACK), line, 0); const t = (ROWS - 1) * 3; p0.set(line[0], line[1], line[2]); p1.set(line[t], line[t + 1], line[t + 2]); D.subVectors(p1, p0).normalize(); bar.visible = true; bar.position.copy(p0).addScaledVector(D, -0.12); bar.quaternion.setFromUnitVectors(UP, D).multiply(Q2.setFromAxisAngle(UP, atan2(-sd.uz * dir, sd.ux * dir)));      // its eye looks at the end post
      if (WAYS.some((w) => w.back && w.id === M.way)) { q0.copy(p0).addScaledVector(D, 0.9); q1.copy(p0).addScaledVector(D, 3.4); f.barAt = { run: run.id, lo: q0.toArray(), hi: q1.toArray() }; continue; }      // a machine pulls it: play/pullrig.js hooks on here
      if (!winch) continue; const end = f.posts[run.posts[M.from ? 0 : run.posts.length - 1]], H = 2.35, q = postPoint(f, end, H), o = odOf(end) / 2 + 0.12, { puller, handle, come } = winch; p1.copy(p0).addScaledVector(D, H - 0.1); q0.set(q[0] + sd.nx * o * WIRE_SIDE, H, q[2] + sd.nz * o * WIRE_SIDE); C.subVectors(p1, q0); const far = C.length(), yaw = atan2(-C.z, C.x); puller.visible = true;
      if (come?.on) { const L0 = max(1.5, far), cx = come.cable.userData.at[0]; puller.position.copy(q0); puller.rotation.set(0, yaw, 0); come.handle.rotation.z = 0.72 + 0.65 * abs(sin((M.T || 0) * 62)); come.spool.rotation.z = (M.T || 0) * 9; come.pull.position.x = L0 - 1.32; come.pull.scale.y = 0.7; come.cable.scale.x = max(0.1, (L0 - 1.32 - cx) / (2.28 - cx)); }
      else { puller.position.lerpVectors(q0, p1, 0.45); puller.rotation.set(0, yaw, 0); handle.rotation.set(0, 0, 0.5 + 0.55 * sin((M.T || 0) * 62)); q1.lerpVectors(q0, p1, 0.75); strand(i++, q0, puller.position, 0.018); strand(i++, puller.position, q1, 0.018); strand(i++, q1, B.copy(p0).addScaledVector(D, 0.7), 0.015); strand(i++, q1, B.copy(p0).addScaledVector(D, 3.6), 0.015); }
    }
    strands.count = i; if (i || nStrand) strands.instanceMatrix.needsUpdate = true;
  }

  // ── staples on wood, clips on steel ──
  const wire = std({ color: '#e6ebed', metalness: 0.7, roughness: 0.3, envMapIntensity: 1.2 }), staples = inst(new THREE.TorusGeometry(0.05, 0.0125, 5, 7, PI).rotateZ(PI / 2).rotateY(PI / 2).scale(1, 1, 1.1), wire, n * 3 + runs.length * 12, false), clips = inst(join([[new THREE.TorusGeometry(0.088, 0.011, 4, 12).rotateX(PI / 2 + 0.25), '#ffffff'], [new THREE.CylinderGeometry(0.011, 0.011, 0.24, 4).rotateZ(PI / 2).translate(0, 0.02, 0.088), '#ffffff']]), wire, n * 3, false);
  const fasten = (m, p, sd, h, q, slide, crook) => { const a = postPoint(f, p, h), o = q * WIRE_SIDE, yaw = atan2(sd.nx * WIRE_SIDE, sd.nz * WIRE_SIDE); m.setMatrixAt(m.count++, M4.compose(A.set(a[0] + sd.nx * o + sd.ux * slide, h, a[2] + sd.nz * o + sd.uz * slide), Q.setFromAxisAngle(UP, yaw).multiply(Q2.setFromAxisAngle(C.set(0, 0, 1), crook)), Sc.set(1, 1, 1))); };
  function drawFast() {
    staples.count = clips.count = 0;
    for (const p of f.posts) { if (!p.fast) continue; const sd = sdOf(p), tee = p.ft === 'tee', bad = 1 - clamp(p.fq ?? 1); for (let i = 0; i < min(3, p.fast); i++) { const h = wireAt(p, HS[FAST_AT[i]]); if (tee) fasten(clips, p, sd, h, 0, 0, bad * (i - 1) * 0.5); else fasten(staples, p, sd, h, odOf(p) / 2 + 0.015, 0.02, (hash(p.id * 3 + i) - 0.5) * (0.4 + bad * 2)); } }
    for (const { run } of parts) { const M = run.mesh, sd = f.sides[run.side]; if (M.state === 'none') continue; const far = M.state === 'tight' || (M.state === 'snap' && M.front >= run.len); for (const e of [0, 1]) { if (e !== (M.from ? 1 : 0) && !far) continue; const p = f.posts[run.posts[e ? run.posts.length - 1 : 0]]; for (let r = 0; r < NW; r += 2) fasten(staples, p, sd, wireAt(p, HS[r]), odOf(p) / 2 + 0.015, e ? -0.07 : 0.07, (hash(p.id * 7 + r) - 0.5) * 0.7); } }
    for (const m of [staples, clips]) m.instanceMatrix.needsUpdate = true;
  }

  // ── the hot wire: a yellow insulator on every post, one wire over the top, and the box that makes it live ──
  const ins = inst(join([[new THREE.BoxGeometry(0.09, 0.2, 0.16), '#f2c21a'], [new THREE.CylinderGeometry(0.055, 0.055, 0.1, 8).rotateZ(PI / 2).translate(0, 0.04, 0.1), '#f2c21a'], [new THREE.CylinderGeometry(0.075, 0.075, 0.025, 8).rotateZ(PI / 2).translate(0.05, 0.04, 0.1), '#d9a90f'], [new THREE.CylinderGeometry(0.075, 0.075, 0.025, 8).rotateZ(PI / 2).translate(-0.05, 0.04, 0.1), '#d9a90f']]), green, n), hot = inst(new THREE.CylinderGeometry(1, 1, 1, 5), std({ color: '#f4f1e6', metalness: 0.4, roughness: 0.35, envMapIntensity: 1.2 }), n * 2, false); let hotSig = '';
  function drawHot(all) {
    let sig = ''; for (const { run } of parts) { let k = 0; for (const i of run.posts) if (f.posts[i].ins) k += 1 + lowOf(f.posts[i]); sig += `${k},${run.hot || 0};`; } const w = all.find((q) => q.kind === 'fhot' && q.phase === 'wind'); if (w) sig += (w.lift || 0).toFixed(2); sig += `|${f.live || 0}`; if (sig === hotSig) return; hotSig = sig; ins.count = hot.count = 0; drawPlug();
    for (const { run } of parts) {
      const sd = f.sides[run.side], yaw = atan2(sd.nx * WIRE_SIDE, sd.nz * WIRE_SIDE), spot = (p, v) => { const o = (odOf(p) / 2 + 0.06 + HOT.off * 0.5) * WIRE_SIDE, y = wireAt(p, HOT.y), a = postPoint(f, p, y); return v.set(a[0] + sd.nx * o, y, a[2] + sd.nz * o); }; let last = null; const loose = run.hot ? 0 : all.some((q) => q === w && q.run === run) ? 0.5 * max(0, 1 - (w.lift || 0)) : 0.5;
      for (const i of run.posts) {
        const p = f.posts[i]; if (!p.ins) { last = null; continue; } spot(p, q0); ins.setMatrixAt(ins.count++, M4.compose(B.copy(q0).setY(q0.y - 0.04).addScaledVector(C.set(sd.nx, 0, sd.nz), -0.07 * WIRE_SIDE), Q.setFromAxisAngle(UP, yaw), Sc.set(1, 1, 1)));
        if (last) { q1.lerpVectors(last, q0, 0.5); q1.y -= loose; for (const [x, y] of [[last, q1], [q1, q0]]) { C.subVectors(y, x); const L = C.length(); hot.setMatrixAt(hot.count++, M4.compose(B.copy(x).addScaledVector(C, 0.5), Q.setFromUnitVectors(UP, C.divideScalar(L)), Sc.set(0.019, L, 0.019))); if (!loose) { hot.count--; C.subVectors(q0, last); const l = C.length(); hot.setMatrixAt(hot.count++, M4.compose(B.copy(last).addScaledVector(C, 0.5), Q.setFromUnitVectors(UP, C.divideScalar(l)), Sc.set(0.019, l, 0.019))); break; } } } last = (last || new THREE.Vector3()).copy(q0);
      }
    }
    for (const m of [ins, hot]) m.instanceMatrix.needsUpdate = true;
  }

  // The energizer: a short post with a yellow box, a light on it, a lead up to the hot wire, and a cord with a plug that hangs loose or sits in the socket. Built once, the first time there is something to draw
  let plugs = null;
  function drawPlug() {
    const at = S.hot && plugAt(f); if (!at) return;
    if (!plugs) {
      const g = new THREE.Group(), put = (m) => { root.remove(m); g.add(m); m.visible = true; return m; }, tube = (pts, r, c) => put(one(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((q) => new V3(...q))), 20, r, 7), std({ color: c, roughness: 0.6, metalness: 0.1 }))), solid = (geo, o) => put(one(geo, std(o)));
      g.position.set(at.x, 0, at.z); g.rotation.y = atan2(at.nx, at.nz); root.add(g);
      solid(new THREE.CylinderGeometry(0.16, 0.18, 4.3, 12).translate(0, 2.15, -0.2), { color: '#7a6242', roughness: 0.95 }); solid(new THREE.BoxGeometry(1.15, 1.35, 0.45).translate(0, 3.25, 0.15), { color: '#f0c419', roughness: 0.55 }); solid(new THREE.BoxGeometry(1.25, 0.1, 0.6).translate(0, 3.97, 0.17), { color: '#23272b', roughness: 0.7 });
      solid(new THREE.BoxGeometry(0.62, 0.42, 0.04).translate(0, 3.45, 0.39), { color: '#23272b', roughness: 0.6 }); solid(new THREE.BoxGeometry(0.34, 0.3, 0.06).translate(0, 2.86, 0.39), { color: '#d9d4c4', roughness: 0.6 });      // the panel, the socket
      const lamp = solid(new THREE.SphereGeometry(0.11, 14, 10).translate(0, 3.46, 0.43), { color: '#5a1812', roughness: 0.3, emissive: '#ff2a12', emissiveIntensity: 0 }), black = '#1b1d20', red = { color: '#e2572b', roughness: 0.6 };
      const loose = [tube([[-0.45, 2.62, 0.2], [-0.62, 1.5, 0.42], [-0.35, 0.35, 0.85], [0.12, 0.09, 1.15], [0.55, 0.09, 1.3]], 0.05, black), solid(new THREE.BoxGeometry(0.36, 0.18, 0.2).translate(0.72, 0.11, 1.33), red)], home = [tube([[-0.45, 2.62, 0.2], [-0.5, 1.9, 0.5], [-0.1, 1.75, 0.75], [0, 2.4, 0.78], [0, 2.86, 0.6]], 0.05, black), solid(new THREE.BoxGeometry(0.22, 0.2, 0.3).translate(0, 2.86, 0.55), red)];
      plugs = { lamp, loose, home, lead: tube([[0, 3.9, -0.1], [0, 4.5, -1.2], [0, HOT.y - 0.1, -PLUG_IN * 0.7], [0, HOT.y, -PLUG_IN]], 0.022, '#d8402a') };
    }
    const on = !!f.live; plugs.loose.forEach((m) => { m.visible = !on; }); plugs.home.forEach((m) => { m.visible = on; }); plugs.lamp.material.emissiveIntensity = on ? 2.4 : 0; plugs.lead.visible = f.runs[at.run].hot === 2;
  }

  // ── the tube gate ──
  const gates = f.runs.filter((r) => r.gate && r.leaf?.farm).map((run) => {
    const a = f.posts[run.posts[0]], b = f.posts[run.posts[1]], ra = odOf(a) / 2, W = run.len - ra - odOf(b) / 2 - 0.42, H = FARM.high - 0.15, g = new THREE.Group(), leaf = one(tubeGate(W, H), galv), hang = one(chainShape(false), galv), done = one(chainShape(true), galv); for (const m of [leaf, hang, done]) { root.remove(m); g.add(m); } leaf.visible = true; for (const m of [hang, done]) m.position.set(W, H * 0.62, 0);
    g.visible = false; root.add(g); return { run, g, W, H, ra, leaf, hang, done };
  }), pins = inst(join([[new THREE.CylinderGeometry(0.04, 0.04, 0.34, 8).translate(0, 0.09, 0), '#a4acae'], [new THREE.CylinderGeometry(0.035, 0.035, 0.3, 8).rotateZ(PI / 2).translate(-0.13, -0.06, 0), '#a4acae'], [new THREE.CylinderGeometry(0.075, 0.075, 0.03, 8).rotateZ(PI / 2).translate(-0.2, -0.06, 0), '#8c9496']]), galv, gates.length * 2);
  let pinAt = 0, eyes = [0.65, 3.08];      // how far out the pins stand, and how high up the leaf its two eyes are
  function drawGate({ run, g, W, H, ra, hang, done }, player) {
    const L = run.leaf, p = f.posts[run.posts[0]], sd = f.sides[run.side], yaw = atan2(-sd.uz, sd.ux), inS = sd.uz * sd.nx - sd.ux * sd.nz > 0 ? 1 : -1, on = L.state !== 'none', out = ra + 0.2;
    const hungNow = L.state === 'hung' || L.state === 'shut'; for (const k of [0, 1]) { if (!on || L[k ? 'py1' : 'py0'] == null) continue; const y = hungNow ? 0.36 + eyes[k] : L[k ? 'py1' : 'py0']; const q = postPoint(f, p, y); pins.setMatrixAt(pins.count++, M4.compose(A.set(q[0] + sd.ux * (out + pinAt), y, q[2] + sd.uz * (out + pinAt)), Q.setFromAxisAngle(UP, yaw), Sc.set(1, 1, 1))); }
    g.visible = on; if (!on) return; const hung = L.state === 'hung' || L.state === 'shut', a = postPoint(f, p, 0.3), age = (f.t || 0) - (L.hit ?? -99), shake = age > 0 && age < 0.8 ? sin(age * 50) * 0.02 * Math.exp(-age * 6) : 0;
    g.position.set(a[0] + sd.ux * (out + 0.16), hung ? 0.36 : 0.12 + (L.lift || 0) * 0.42, a[2] + sd.uz * (out + 0.16)); g.rotation.set(0, yaw + inS * ((hung ? L.swing || 0 : 1) * 1.35 + shake), -(hung ? (L.sag || 0) * 0.006 : 0), 'YXZ'); done.visible = L.state === 'shut' && (L.swing || 0) < 0.04; hang.visible = !done.visible;
    if (L.state === 'carried' && player) { const c = cos(g.rotation.y), s = sin(g.rotation.y), o = -0.9 * (L.from || 1); g.position.set(player.x - c * W * 0.5 + sd.nx * o, 0.9, player.z + s * W * 0.5 + sd.nz * o); }
  }

  // ── the kit takes over: same places, the model's own size measured and fitted ──
  const box = (g) => { g.computeBoundingBox(); return g.boundingBox; }, swap = (m, g) => { m.geometry = g; m.material = mats.cloth; if (m.instanceColor) { for (let i = 0; i < m.instanceMatrix.count; i++) m.setColorAt(i, col.set('#ffffff')); m.instanceColor.needsUpdate = true; } };
  let drawn = false;
  const offKit = whenKit(() => {
    for (const [ft, name] of [['big', 'farm-post-big'], ['brace', 'farm-post-brace'], ['wood', 'farm-post-line'], ['tee', 't-post']]) { const g = whole(name); if (!g) continue; const b = box(g), K = KIND[ft]; swap(K.m, ft === 'tee' ? g.clone().rotateY(PI) : g);      // the model's studs look the other way
      K.r = 1; K.len = K.L / (b.max.y - b.min.y); K.base = -b.min.y * K.len; }
    let g = whole('farm-rail'), b; if (g) { b = box(g); swap(rails, g); railX = 1; rails.userData.len = b.max.x - b.min.x; braceSig = ''; }
    if ((g = whole('twist-stick'))) { b = box(g); const d = [b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z], k = d.indexOf(max(...d)), h = g.clone().translate(-(b.max.x + b.min.x) / 2, -(b.max.y + b.min.y) / 2, -(b.max.z + b.min.z) / 2); swap(sticks, k ? h[k === 1 ? 'rotateZ' : 'rotateY'](PI / 2) : h); braceSig = ''; }
    if ((g = whole('farm-wire-roll', { not: ['core'], key: 'coil' }))) { b = box(g); swap(roll, g); rollBy = 2 / (b.max.y - b.min.y); rollWide = (FARM.high - FARM.wireLow + 0.06) / (b.max.x - b.min.x); if ((g = whole('farm-wire-roll', { not: ['coil'], key: 'core' }))) { swap(core, g); core.userData.kit = true; } }
    if ((g = whole('stretcher-bar'))) swap(bar, g);
    if ((g = bits('farm-gate-pins', ['pin0']))) { swap(pins, g); pinAt = 0.16; }
    if ((g = whole('farm-gate', { not: ['chain'], key: 'leaf' }))) { b = box(g); eyes = [0.62, 3.3]; for (const G of gates) { swap(G.leaf, g); G.leaf.scale.x = G.W / b.max.x; } }
    // a fence built earlier is drawn a few times and then left standing (play/standing.js): once more, at the models' own size
    if (drawn) update(null, null, null);
  });

  function update(player, others, mine) {
    drawn = true;
    const all = [mine, ...(others?.all || []).map((o) => o.pass)].filter(Boolean); drawPosts(); drawBraces(); drawPage(); drawWork(all); drawFast(); drawHot(all);
    pins.count = 0; for (const G of gates) drawGate(G, others?.all?.find((o) => o.pass.run === G.run)?.player || player); pins.instanceMatrix.needsUpdate = true; void steel;
  }
  return { update, dispose() { offKit(); map.dispose(); rollT.dispose(); } };
}

/** Things to carry that the hands do not know (actors/props.js): a mesh, long way up, held by its middle. kind: 'tpost' | 'farmpost' | 'farmrail'. Null for anything else. */
export function farmCarry(kind) {
  const mat = mats.cloth, wood = (d, L) => { const g = roundPost().translate(0, -0.5, 0).scale(d / 2, L, d / 2), c = g.attributes.color; for (let i = 0; i < c.count; i++) c.setXYZ(i, c.getX(i) * 0.27, c.getY(i) * 0.24, c.getZ(i) * 0.14); return g; };
  const g = kind === 'tpost' ? teePost(FARM.top.tee + 2).translate(0, (FARM.top.tee + 2) / 2, 0) : kind === 'farmpost' ? wood(FARM.od.wood, FARM.top.wood + 2) : kind === 'farmrail' ? wood(FARM.od.rail, FARM.brace - 0.5) : null; if (!g) return null; const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; return m;
}

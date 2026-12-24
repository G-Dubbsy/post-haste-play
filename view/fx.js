// view/fx.js — the small things in the air that make work look like work: dirt off the auger, sawdust, sparks, exhaust, dust.
//
//   const air = makeFx({ scene, renderer, place, fence, build, soil, machines, others });
//   air.update(dt)   every drawn frame.   air.low(true)  fewer of everything.   air.size(h, fov)  when the window changes.
//   air.puff({...}) is the old dust call (actors/groundfx.js); clods, cloud, sparks are what fence/fx.js throws.
// Four draws, one for each kind: lumps, chips, sparks, smoke. A kind with nothing in the air is not drawn at all.
// It listens to the bus and reads the machines, so the second player's screen makes its own from what already comes over.
import * as THREE from 'three';
import { on } from '../shared/bus.js';
import { U, dress } from './paint.js';
import { makeAir, hue } from './fxpool.js';

const { sin, cos, min, max, hypot, random } = Math, clamp = (v, a = 0, b = 1) => max(a, min(b, v)), PI2 = Math.PI * 2;
// where each machine's exhaust comes out (the truck: the end of the pipe in dev/blender/truck.py): feet right, up, back of its middle, and which way it blows (0 up, 1 out to the right and back)
const PIPE = { truck: [3.12, 1.38, 8.55, 1], auger: [0.62, 4.05, 0.5, 0], loader: [-1.4, 6.0, 3.2, 0], ex: [2.2, 5.7, 2.2, 0] };
const REV = { grow: 2.6, rise: 1.5, drag: 1.7, drop: 0 }, FINE = { grow: 1.5, rise: 0.1, drag: 3.2, drop: 0 }, HEAVY = { grow: 2.3, rise: 0, drag: 2.0, drop: 0 };
const TAN = ['#d9b27c', '#e6c898', '#c79a62'].map(hue), GREEN = ['#7fa03c', '#9ab64a', '#67892f'].map(hue), HOT = new Set(['pole', 'traffic', 'car', 'truck', 'trailer', 'auger', 'loader', 'ex', 'container', 'dumpster', 'shopfence']), ASH = hue('#8b8984'), SOOT = hue('#37342f'), GREY = hue('#c9c6bd');

const BALLISTIC = /* glsl */`
  float ft = uTime - iA.w, fg = iD.y, fk = ft / iB.w; vec3 fp = iA.xyz; float falive = step(0., ft) * step(fk, 1.);
  float fdrop = max(iA.y - iD.x, 0.), fland = (iB.y + sqrt(max(iB.y*iB.y + 2.*fg*fdrop, 0.))) / fg, fa = min(ft, fland), fb = clamp((fg*fland - iB.y) * .28 / fg * 2., 0., 1.2), fc = clamp(ft - fland, 0., fb);
  fp.xz += iB.xz * (fa + fc * .4); fp.y = max(iD.x, iA.y + iB.y*fa - .5*fg*fa*fa) + max(0., .5*fg*fc*(fb - fc));
  float fspin = iD.z*40. + (fa + fc*.5) * (3. + iD.z*9.), fc1 = cos(fspin), fs1 = sin(fspin), fyaw = iD.z*91., fc2 = cos(fyaw), fs2 = sin(fyaw), frest = smoothstep(0., .12, ft - fland - fb*.5);`;

/** Copy what is new in a ring to the card, and nothing else. */
export function feeder(ring, buf) {
  const a = { start: 0, count: 0 }, b = { start: 0, count: 0 };
  return () => { if (!ring.fresh) return; const { N, W, from, fresh } = ring, n = min(fresh, N - from); buf.updateRanges.length = 0; if (fresh < N) { a.start = from * W; a.count = n * W; buf.updateRanges.push(a); if (fresh > n) { b.start = 0; b.count = (fresh - n) * W; buf.updateRanges.push(b); } } buf.needsUpdate = true; ring.fresh = 0; };
}
/** A ring as per-copy attributes: names -> [size, offset]. */
export function wear(geo, ring, names, each = true) { const buf = each ? new THREE.InstancedInterleavedBuffer(ring.data, ring.W, 1) : new THREE.InterleavedBuffer(ring.data, ring.W); buf.setUsage(THREE.DynamicDrawUsage); for (const k in names) geo.setAttribute(k, new THREE.InterleavedBufferAttribute(buf, names[k][0], names[k][1])); return feeder(ring, buf); }

function lumpShape() {                                                          // eight flat faces, knocked about
  const g = new THREE.OctahedronGeometry(1, 0), p = g.attributes.position, K = new Map(); let n = 3; for (let i = 0; i < p.count; i++) { const k = `${p.getX(i).toFixed(1)},${p.getY(i).toFixed(1)},${p.getZ(i).toFixed(1)}`; if (!K.has(k)) K.set(k, 0.62 + (n = n * 37 % 101) / 101 * 0.6); const s = K.get(k); p.setXYZ(i, p.getX(i) * s, p.getY(i) * s, p.getZ(i) * s); } g.computeVertexNormals(); return g;
}

export function makeFx({ scene, place, fence = null, build = null, soil = null, machines = [], others = () => null }) {
  const air = makeAir({ clock: () => U.uTime.value, ground: place.y }), { rnd } = air, root = new THREE.Group(), off = []; root.name = 'fx'; scene.add(root);
  const kinds = [], ABCD = { iA: [4, 0], iB: [4, 4], iC: [4, 8], iD: [4, 12] };
  const make = (obj, ring, feed) => { obj.frustumCulled = false; obj.matrixAutoUpdate = false; obj.visible = false; root.add(obj); kinds.push({ obj, ring, feed }); };
  const lit = (src, ring, flat) => {
    const g = new THREE.InstancedBufferGeometry(); for (const k of ['position', 'normal']) g.setAttribute(k, src.attributes[k]); if (src.index) g.setIndex(src.index); g.instanceCount = ring.N; const feed = wear(g, ring, ABCD);
    const m = dress(new THREE.MeshLambertMaterial({ side: flat ? THREE.DoubleSide : THREE.FrontSide }), {
      vertPars: 'attribute vec4 iA, iB, iC, iD; varying vec3 vBit; uniform float uTime;',
      vertNormal: `${BALLISTIC}\nobjectNormal = vec3(objectNormal.x, objectNormal.y*fc1 - objectNormal.z*fs1, objectNormal.y*fs1 + objectNormal.z*fc1); objectNormal.xz = mat2(fc2, -fs2, fs2, fc2) * objectNormal.xz;${flat ? ' objectNormal = normalize(mix(objectNormal, vec3(0.,1.,0.), .7));' : ''}`,
      vert: `vBit = iC.rgb; vec3 fq = transformed * iC.w * falive * (1. - smoothstep(.86, 1., fk)); ${flat ? 'fq.x *= iD.w; float ff = mix(1., .12, frest);' : 'float ff = 1.;'} fq = vec3(fq.x, (fq.y*fc1 - fq.z*fs1)*ff, fq.y*fs1 + fq.z*fc1); fq.xz = mat2(fc2, -fs2, fs2, fc2) * fq.xz; transformed = fp + fq + vec3(0., iC.w*${flat ? '.15 + .03' : '.35'}, 0.);`,
      pars: 'varying vec3 vBit;', color: 'diffuseColor.rgb = vBit;',
    });
    const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; make(mesh, ring, feed);
  };
  lit(lumpShape(), air.lumps, false); { const q = new THREE.PlaneGeometry(1, 1, 1, 1).rotateX(-Math.PI / 2); lit(q, air.chips, true); }
  { // sparks: a streak from where it is back to where it was a moment ago. The first of each burst is the flash
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0]), 3)); g.setIndex([0, 1, 2, 2, 1, 3]); g.instanceCount = air.spark.N;
    const feed = wear(g, air.spark, { iA: [4, 0], iB: [4, 4], iD: [4, 8] }), m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTime: U.uTime },
      vertexShader: /* glsl */`attribute vec4 iA, iB, iD; uniform float uTime; varying vec2 vP; varying float vK, vF;
        vec3 at(float t){ float h = max(iA.y - iD.x, 0.), T = (iB.y + sqrt(max(iB.y*iB.y + 56.*h, 0.)))/28., a = min(t, T), b = max(t - T, 0.), v = max(28.*T - iB.y, 0.)*.42; return vec3(iA.x + iB.x*(a + b*.6), max(iD.x + .03, iA.y + iB.y*a - 14.*a*a) + max(0., v*b - 14.*b*b), iA.z + iB.z*(a + b*.6)); }
        void main(){ float t = uTime - iA.w; vK = t/iB.w; vF = iD.w; vP = position.xy; if (t < 0. || vK > 1.) { gl_Position = vec4(2., 2., 2., 1.); return; }
          vec4 p = viewMatrix*vec4(at(t), 1.), q = viewMatrix*vec4(at(max(0., t - .045)), 1.); if (iD.w > .5) { p.xy += (position.xy*vec2(1., 2.) - vec2(0., 1.))*iD.y; gl_Position = projectionMatrix*p; return; }
          vec2 s = p.xy - q.xy; float L = length(s); s = L > 1e-4 ? s/L : vec2(0., 1.); float w = max(iD.y*(1. - .5*vK), -p.z*.0011); vec4 r = mix(q, p, position.y); r.xy += vec2(-s.y, s.x)*w*position.x + s*w*(position.y*2. - 1.); gl_Position = projectionMatrix*r; }`,
      fragmentShader: /* glsl */`varying vec2 vP; varying float vK, vF; void main(){ vec3 c; float a;
        if (vF > .5) { vec2 q = vec2(vP.x, vP.y*2. - 1.); float r = length(q)*(1. + .35*sin(atan(q.y, q.x)*5.)); a = smoothstep(1., .1, r)*(1. - vK); c = vec3(3.2, 2.3, 1.1); }
        else { float e = 1. - abs(vP.x); a = smoothstep(0., .5, e)*(.35 + .65*vP.y)*(1. - vK*vK*vK); c = mix(vec3(3.2, 1.9, .5), vec3(1.9, .42, .05), smoothstep(.05, .7, vK)); }
        if (a < .01) discard; gl_FragColor = vec4(c, a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` });
    const mesh = new THREE.Mesh(g, m); mesh.renderOrder = 9; make(mesh, air.spark, feed);
  }
  const uScale = { value: 600 };
  { // smoke and dust: soft lumpy puffs, lit from above, that slow down in the air
    const g = new THREE.BufferGeometry(), feed = wear(g, air.smoke, { position: [3, 0], iA: [4, 0], iB: [4, 4], iC: [4, 8], iD: [4, 12], iE: [4, 16] }, false);
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: U.uTime, uScale, uNoise: U.uNoise },
      vertexShader: /* glsl */`attribute vec4 iA, iB, iC, iD, iE; uniform float uTime, uScale; varying vec3 vC; varying float vA, vS, vHard; void main(){ float t = uTime - iA.w, k = t/iB.w; if (t < 0. || k > 1.) { gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 0.; return; }
        float e = (1. - exp(-iD.y*t))/iD.y; vHard = step(.01, iE.z); float s = iC.w*(1. + iE.x*(1. - exp(-3.*k))); vec3 p = iA.xyz + iB.xyz*e + vec3(.55*t*(1. - vHard), iE.y*t - .5*iE.z*t*t, .3*t*(1. - vHard)); p.y = max(p.y, iD.x + mix(s*.3, .04, vHard));
        vC = iC.rgb; vS = iD.z; vA = iD.w*min(1., k*9.)*(vHard > .5 ? pow(1. - k, .4) : pow(1. - k, 1.35)); vec4 m = viewMatrix*vec4(p, 1.); vA *= smoothstep(.8, 3., -m.z); gl_Position = projectionMatrix*m; gl_PointSize = min(s*uScale/max(1., -m.z), 420.); }`,
      fragmentShader: /* glsl */`varying vec3 vC; varying float vA, vS, vHard; uniform sampler2D uNoise; void main(){ vec2 q = gl_PointCoord*2. - 1.; float r = dot(q, q); if (r > 1.) discard; float n = texture2D(uNoise, gl_PointCoord*.27 + vec2(vS*7.3, vS*3.1)).g; float a = mix(smoothstep(1., .18, r + (n - .5)*1.7)*(1. - smoothstep(.3, 1., r)), smoothstep(1., .6, r), vHard); gl_FragColor = vec4(vC*(1.04 - .26*q.y + (n - .5)*.22), vA*a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` });
    const pts = new THREE.Points(g, m); pts.renderOrder = 6; make(pts, air.smoke, feed);
  }

  // ── what has just happened ──
  const passes = (fn) => fn(build?.pass) || (others()?.all || []).some((o) => fn(o.pass)), taking = (p) => p?.kind === 'snip' || p?.kind === 'roll';
  let dirtAt = '#6b4a2c'; const gone = (d) => !Number.isFinite(d.x + d.z);
  const at = (d) => air.tip?.(d) || d;
  off.push(
    on('dirt', (d) => { if (d.color && d.soil !== 'dust') dirtAt = d.color; if (d.q > 0.7 && d.soil && d.soil !== 'dust' && !boring(d)) scoop(d); }),
    on('tie', (d) => { if (gone(d) || !passes(taking)) return; const e = at(d); air.sparks({ x: e.x, y: e.y - (e === d ? 0.1 : 0), z: e.z }, d.zip ? 9 : 14, 0.75); }),       // snips through old steel wire
    on('hammer', (d) => { if (gone(d) || d.y == null) return; const e = at(d); air.sparks(e, 34, 1.15); rust(e, 7); }),                        // the old rail knocked out of its caps. The far-off hammer in the street has no height
    on('railJoin', (d) => { if (d.wood || gone(d)) return; if (passes((p) => p?.kind === 'unrail' || p?.kind === 'pull')) { air.sparks(d, 22, 1); rust(d, 8); } }),
    on('saw', (d0) => { const d = at(d0); for (let i = air.some(46); i > 0; i--) shaving(d.x, d.y, d.z, 1.5); air.cloud(d, 7, 0.75, '#dcbf92', 1.1, 2.6, 0.42); }),
    on('handSaw', (d0) => { const d = at(d0); for (let i = air.some(18); i > 0; i--) shaving(d.x, d.y, d.z, 0.9); }),
    on('bandSaw', (d0) => { if (gone(d0)) return; const d = at(d0); air.sparks(d, 5, 0.25); air.cloud(d, 1, 0.2, '#b9bec1', 0.3, 0.7, 0.9); }),      // the band saw through the last rail: chips, hardly a spark
    on('hackSaw', (d) => { if (!gone(d)) air.sparks(d, 3, 0.4); }),
    on('nail', (d0) => { if (gone(d0)) return; const d = at(d0); for (let i = air.some(3); i > 0; i--) air.haze(d.x, d.y, d.z, rnd(-1.6, 1.6), rnd(0.2, 1.4), rnd(-1.6, 1.6), rnd(0.35, 0.6), 0.32, GREY, 0.5, FINE); for (let i = air.some(5); i > 0; i--) shaving(d.x, d.y, d.z, 0.8); }),
    on('pour', (d) => { if (d.who || gone(d)) return; const k = 1 - clamp(d.q || 0); air.cloud({ x: d.x, y: d.y + 0.5, z: d.z }, d.q < 0.12 ? 7 : 0.5 + k * 0.6, 0.95 + k * 0.5, '#bdbab2', 1.5, 2.3, 0.44); }),       // the bag goes in: grey dust, most of it at the start
    on('stack', (d) => { if (d.kind === 'concrete') air.cloud({ x: d.x, y: 1, z: d.z }, 5, 1.0, '#c4c1b8', 0.7, 2.6, 0.34); }),
    on('bump', (d) => { if (gone(d)) return; air.puff({ x: d.x, y: d.y ?? 1, z: d.z, n: Math.round(4 + d.q * 12), size: 1.3, up: 2, spread: 5, life: 0.7, alpha: 0.35, color: '#c4b69c' }); if (HOT.has(d.tag) && d.q > 0.2) air.sparks(d, 8 + d.q * 26, 0.8 + d.q * 0.6); }),
    on('clang', (d) => { if (!gone(d) && d.q > 0.55 && d.what !== 'person' && d.y != null) air.sparks(d, d.q * 9, 0.7); }),
  );
  const boring = (d) => machines.some((m) => m.bit && m.bit.depth > 0.05 && hypot(m.bit.x - d.x, m.bit.z - d.z) < 1.5);
  /** A shovelful: goes one way, lands beside the hole. */
  function scoop(d) { const a = random() * PI2, c = hue(d.color || dirtAt), gy = place.y(d.x, d.z); for (let i = air.some(9); i > 0; i--) { const b = a + rnd(-0.35, 0.35), v = rnd(3, 5.5); air.lump(d.x + rnd(-0.2, 0.2), gy + rnd(0.3, 0.9), d.z + rnd(-0.2, 0.2), cos(b) * v, rnd(5, 9), sin(b) * v, rnd(14, 40), rnd(0.07, 0.19), c, gy); } }
  function shaving(x, y, z, k) { const a = random() * PI2, v = rnd(0.6, 4) * k; air.chip(x, y, z, cos(a) * v, rnd(0, 4) * k, sin(a) * v, rnd(12, 45), rnd(0.035, 0.085), TAN[(random() * 3) | 0], rnd(1, 2.6)); }
  const RUSTY = hue('#6d3a1d'); function rust(d, n) { for (let i = air.some(n); i > 0; i--) air.chip(d.x, d.y, d.z, rnd(-2.5, 2.5), rnd(0, 3), rnd(-2.5, 2.5), rnd(6, 16), rnd(0.03, 0.07), RUSTY, 1.3); }
  air.blades = (x, z, vx, vz, n, color = null) => { const gy = place.y(x, z); for (let i = air.some(n); i > 0; i--) air.chip(x + rnd(-0.4, 0.4), gy + 0.15, z + rnd(-0.4, 0.4), vx * rnd(0.5, 1.1) + rnd(-1.6, 1.6), rnd(3, 9), vz * rnd(0.5, 1.1) + rnd(-1.6, 1.6), rnd(6, 20), rnd(0.026, 0.045), color || GREEN[(random() * 3) | 0], rnd(5, 10), gy); };

  // ── what is running ──
  const K = machines.map((m) => ({ m, pipe: PIPE[m.kind] || PIPE.auger, slow: 0, rev: 0, ex: 0, was: 0, sling: 0, n: 0, haze: 0, dirt: hue('#6b4a2c') })); let sawing = 0;
  function engine(k, dt) {
    const s = k.m.state, r = s.on ? s.rate : 0; k.slow += (r - k.slow) * min(1, dt * 1.1); k.rev = max(clamp((r - k.slow) * 4.2), k.rev - dt * 1.4); if (!s.on) return;
    k.ex += dt * (4 + 26 * k.rev + 7 * (s.load || 0)) * air.much; if (k.ex < 1) return; const [px, py, pz, out] = k.pipe, h = s.heading + (s.swing || 0), c = cos(h), n = sin(h), x = s.x + px * c + pz * n, z = s.z - px * n + pz * c, y = place.y(s.x, s.z) + py, mx = -sin(s.heading) * s.speed, mz = -cos(s.heading) * s.speed, d = k.rev;
    while (k.ex >= 1) { k.ex--; const o = out * rnd(3, 6), col = random() < d * 0.95 ? SOOT : ASH; air.haze(x, y, z, mx * 0.55 + (c * 0.6 + n) * o + rnd(-0.4, 0.4), out ? rnd(0, 0.6) : rnd(3, 6) + d * 6, mz * 0.55 + (-n * 0.6 + c) * o + rnd(-0.4, 0.4), rnd(0.8, 1.4) + d * 0.7, 0.42 + d * 0.62, col, 0.2 + d * 0.4, REV); }
  }
  /** Dirt comes up the flights and flies off sideways, the way the bit turns. When the bit comes out it throws off what is left on it. */
  function bit(k, dt) {
    const b = k.m.bit; if (!b) return; if (b.depth > 0.05 && !(k.was > 0.05)) { k.dirt = hue(soil?.(b.x, b.z) || dirtAt); air.blades(b.x, b.z, 0, 0, 12); }
    if (b.depth < k.was - 0.02 && k.was > 0.5) k.sling = 0.75; k.was = b.depth; k.sling = max(0, k.sling - dt); const up = k.sling > 0, run = b.depth > 0.05 ? clamp((b.spin - 0.36) * 1.6) : 0; if (!up && run <= 0) { k.n = 0; return; }
    k.n += dt * (up ? 80 : 58 * run) * air.much; k.haze += dt * (up ? 7 : 5 * run) * air.much; const gy = place.y(b.x, b.z);
    while (k.n >= 1) { k.n--; const a = random() * PI2, c = cos(a), n = sin(a), v = up ? rnd(4, 9) : rnd(2.5, 6.5), w = rnd(0.5, 3), r = 0.42; air.lump(b.x + c * r, gy + (up ? rnd(0.3, 3.2) : rnd(0.1, 0.8)), b.z + n * r, -n * v + c * w, up ? rnd(-1, 3) : rnd(4, 11), c * v + n * w, rnd(5, 20), rnd(0.055, 0.16) * (random() < 0.12 ? 1.8 : 1), k.dirt, gy); }
    while (k.haze >= 1) { k.haze--; air.haze(b.x + rnd(-0.5, 0.5), gy + 0.3, b.z + rnd(-0.5, 0.5), rnd(-1.8, 1.8), rnd(0.4, 1.6), rnd(-1.8, 1.8), rnd(0.8, 1.5), 0.9, k.dirt, 0.26, HEAVY); }
  }
  air.update = (dt) => {
    for (const k of K) { engine(k, dt); bit(k, dt); }
    if (fence?.spec.wood) { let p = null; for (const q of fence.posts) if (q.wsaw != null) { p = q; break; } if (p) { const c = at({ x: p.x, y: p.wsaw, z: p.z }); sawing += dt * 34 * air.much; while (sawing >= 1) { sawing--; shaving(c.x + rnd(-0.08, 0.08), c.y, c.z + rnd(-0.08, 0.08), 0.9); if (random() < 0.14) air.haze(c.x, c.y, c.z, rnd(-1, 1), rnd(-0.5, 0.6), rnd(-1, 1), rnd(0.6, 1), 0.45, TAN[1], 0.34, FINE); } } }
    const t = U.uTime.value; for (const q of kinds) { q.obj.visible = q.ring.until > t; if (q.obj.visible) q.feed(); }
  };
  /** Career: the next Project in the same page. */
  /** play/toolview.js hangs this on: the working end of the tool in somebody's hand. */
  air.tip = null; air.retarget = (q) => { fence = q.fence; build = q.build; };
  air.low = (on) => { air.much = on ? 0.4 : 1; }; air.size = (h, fov) => { uScale.value = h / (2 * Math.tan(fov * Math.PI / 360)); };
  air.drip = (p, over) => { const c = hue('#a9a69d'); for (let i = air.some(3); i > 0; i--) air.lump(p.x + rnd(-0.3, 0.3), 1.5, p.z + rnd(-0.3, 0.3), rnd(-0.4, 0.4), -3, rnd(-0.4, 0.4), 0.7, rnd(0.05, 0.1), c); if (over) air.clods(p, 2, 2, 3, '#a9a69d'); };
  air.draws = () => kinds.filter((q) => q.obj.visible).length; air.root = root; air.dispose = () => { off.forEach((f) => f()); scene.remove(root); for (const q of kinds) { q.obj.geometry.dispose(); q.obj.material.dispose(); } }; return air;
}

// actors/skin.js — the one material a Blender-made truck wears, and what wear.js's numbers do to it: dents, scraped paint, mud, dust.
//
//   const skin = makeSkin({ axles: [-6.3, 5.9], mud: [1.7, 3.9] });      then take('truck', { skin: skin.mat, dress: { glass: skin.glass } })
//   skin.wear(meshes, w)      bend and dirty it to match a makeWear(); does nothing while w.rev stands still
//   skin.glow[n], skin.broke[n]   how bright lamp n burns, and 1 when its lens is gone
//   skin.draw()               once a frame: the same sky and light as everything else (actors/mats.js)
// The points are bent here, once per hit; a frame only pays for one small noise lookup or two.
import * as THREE from 'three';
import { mats } from './mats.js';
import { smooth } from '../shared/models.js';

const { max, min, hypot, floor } = Math, clamp = (v, a = 0, b = 1) => max(a, min(b, v));
let noiseTex = null;
/** Small tiling noise: R in big soft patches, G finer, B grain. */
function noise() {
  if (noiseTex) return noiseTex; const N = 128, d = new Uint8Array(N * N * 4); let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const layer = (c) => { const g = Float32Array.from({ length: c * c }, rnd), at = (i, j) => g[(j % c) * c + (i % c)]; return (x, y) => { const fx = x / N * c, fy = y / N * c, i = floor(fx), j = floor(fy), a = fx - i, b = fy - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b); return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v; }; };
  const mix = (...c) => { const L = c.map(layer); return (x, y) => { let s = 0, t = 0, a = 1; for (const l of L) { s += l(x, y) * a; t += a; a *= 0.55; } return clamp((s / t - 0.5) * 1.7 + 0.5); }; }, A = mix(4, 8, 16), B = mix(12, 24, 48), C = mix(64);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = (y * N + x) * 4; d[i] = A(x, y) * 255; d[i + 1] = B(x, y) * 255; d[i + 2] = C(x, y) * 255; d[i + 3] = 255; }
  noiseTex = new THREE.DataTexture(d, N, N, THREE.RGBAFormat); noiseTex.wrapS = noiseTex.wrapT = THREE.RepeatWrapping; noiseTex.magFilter = THREE.LinearFilter; noiseTex.minFilter = THREE.LinearMipmapLinearFilter; noiseTex.generateMipmaps = true; noiseTex.needsUpdate = true; return noiseTex;
}

const VERT_PARS = /* glsl */`
  attribute vec4 aSkin; varying vec4 vSk; varying vec3 vSp; varying float vUp, vLit, vGone; uniform float uLamp[16], uBroke[16];`;
const VERT = /* glsl */`
  vSk = aSkin; vSp = position; vUp = normal.y; vLit = 0.; vGone = 0.;
  if (aSkin.z > 4.5) { int n = int(aSkin.z - 4.5); vLit = uLamp[n]; vGone = uBroke[n]; vSk.z = 5.; }`;
const FRAG_PARS = /* glsl */`
  varying vec4 vSk; varying vec3 vSp; varying float vUp, vLit, vGone; uniform sampler2D uGrime; uniform vec4 uDirt, uLine; float skRough, skMetal, skDull;`;
// uDirt: mud, wheels, dust. uLine: mud's height at a little and at a lot, and where the axles are along it
const FRAG = /* glsl */`
  { float kind = floor(vSk.z + .5), h = vSk.x, z = vSk.y; vec3 c = diffuseColor.rgb;
    bool tyre = kind == 3. || kind == 4.;
    skRough = kind == 1. || kind == 4. ? .42 : kind == 0. ? .34 : kind == 5. ? .3 : .92; skMetal = kind == 1. || kind == 4. ? .55 : kind == 0. ? .05 : 0.; skDull = kind == 2. || kind == 3. ? 1. : 0.;
    vec2 q = tyre ? vSp.yz * .23 + vSp.x * .31 : vec2(z * .115 + vSp.x * .08, h * .16 + vSp.x * .05); vec3 n = texture2D(uGrime, q).rgb, f = texture2D(uGrime, q * 4.7 + .31).rgb;
    if (kind == 5.) { c = mix(c, vec3(.018) + .35 * step(.72, f.g) * c, vGone); totalEmissiveRadiance += c * vLit * (1. - vGone); skRough = mix(skRough, .8, vGone); }
    if (kind == 0. && vSk.w > .004) {                     // scraped: long streaks down to grey primer, bright steel where it went deepest
      float s = texture2D(uGrime, vec2(z * .07 + vSp.x * .05, h * 2.1 + vSp.x * .3)).g * .7 + f.r * .3, w = vSk.w * vSk.w * .16 + vSk.w * .37, a = smoothstep(.97 - w, 1.05 - w, s) * .85, b = smoothstep(1.07 - w, 1.14 - w, s);
      c = mix(mix(c, vec3(.27, .262, .25), a), vec3(.40, .41, .42), b); skRough = mix(skRough, .55, a); skMetal = mix(skMetal, .6, b);
    }
    float dust = uDirt.z * clamp(.07 + .46 * max(vUp, 0.) + .20 * smoothstep(4.6, 1.5, h), 0., .7) * (.4 + .9 * n.r), mud;
    if (tyre) { float r = length(vSp.yz); mud = smoothstep(1. - uDirt.y * 1.15, 1.25 - uDirt.y * 1.15, n.g * .55 + f.r * .45) * (kind == 3. ? .92 : .8); dust = uDirt.z * .32 * (.5 + .7 * n.r); }
    else {
      float back = max(exp(-pow((z - uLine.z - 2.1) / 1.7, 2.)), exp(-pow((z - uLine.w - 2.1) / 1.7, 2.)));       // thrown up behind each wheel
      float top = mix(uLine.x, uLine.y, uDirt.x) + back * 1.25 * uDirt.x + (n.r - .5) * 1.9 * (.35 + uDirt.x) + (f.g - .5) * .5;
      mud = smoothstep(top + .12, top - .5, h) * smoothstep(0., .1, uDirt.x) * (.62 + .38 * f.r); mud = max(mud, smoothstep(.84, .93, f.g * .7 + f.b * .3 + .10 * uDirt.x) * smoothstep(top + 1.5, top, h) * smoothstep(.05, .3, uDirt.x) * .85);      // and the splatter above it
    }
    vec3 wet = mix(vec3(.052, .031, .016), vec3(.125, .079, .043), f.r);
    c = mix(c, vec3(.33, .262, .175), dust); c = mix(c, wet, mud); float over = max(dust, mud); skRough = mix(skRough, .95, over); skMetal *= 1. - over; skDull = max(skDull, over);
    diffuseColor.rgb = c; }`;

export function makeSkin({ axles = [0, 0], mud = [1.7, 3.9] } = {}) {
  const uni = { uGrime: { value: noise() }, uDirt: { value: new THREE.Vector4() }, uLine: { value: new THREE.Vector4(mud[0], mud[1], axles[0], axles[1]) }, uLamp: { value: new Float32Array(16) }, uBroke: { value: new Float32Array(16) } };
  const mat = mats.paint.clone(); mat.roughness = 1; mat.metalness = 1; mat.customProgramCacheKey = () => `skin ${mats.paint.customProgramCacheKey()}`;
  mat.onBeforeCompile = (sh, r) => {
    mats.paint.onBeforeCompile(sh, r); Object.assign(sh.uniforms, uni);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${VERT_PARS}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERT}`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${FRAG_PARS}`).replace('#include <color_fragment>', `#include <color_fragment>\n${FRAG}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = skRough;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = skMetal;').replace('#include <opaque_fragment>', 'outgoingLight += diffuseColor.rgb * .12 * skDull;\n#include <opaque_fragment>');
  };
  const glass = mats.glass.clone(); glass.onBeforeCompile = (s, r) => mats.glass.onBeforeCompile(s, r); glass.customProgramCacheKey = () => mats.glass.customProgramCacheKey(); glass.side = THREE.DoubleSide;
  const clear = new THREE.Color(), dusty = new THREE.Color('#a3937a'); let seen = -1;
  const same = (m, from) => { if (m.envMap !== from.envMap) { m.envMap = from.envMap; m.needsUpdate = true; } m.envMapIntensity = from.envMapIntensity; };
  return {
    mat, glass, glow: uni.uLamp.value, broke: uni.uBroke.value,
    draw() { same(mat, mats.paint); same(glass, mats.glass); },
    /** meshes: the ones with a skin. True when something changed. */
    wear(meshes, w) {
      if (w.rev === seen) return false; const s = w.raw, first = seen < 0; seen = w.rev; uni.uDirt.value.set(s.mud, s.wheels, s.dust, 0); glass.color.copy(clear.copy(mats.glass.color)).lerp(dusty, s.dust * 0.14); glass.opacity = mats.glass.opacity + s.dust * 0.05;
      const now = w.keys.map((k) => s.dents[k]).join(); if (first ? !w.keys.some((k) => s.dents[k]) : now === this.bent) { this.bent = now; if (first) for (const m of meshes) bend(m, w); return true; } this.bent = now; for (const m of meshes) bend(m, w); return true;
    },
    bent: '',
  };
}
/** Worked out once, while the game loads: which points each zone can scrape and how far off they are, and which points and triangles can be
 *  shaded differently by a dent. A hit then works on a few hundred points, not on all ten thousand. */
function ready(m, w) {
  const g = m.geometry, { rest, dents } = g.userData, I = g.index.array, K = g.attributes.aSkin.array, x0 = m.userData.x || 0, n = K.length / 4, MOST = 3.1 * 3.1, zone = {}, moved = new Uint8Array(n), lit = new Uint8Array(n), tris = [], points = [];
  for (const k of w.keys) {
    const [zx, zz] = w.zones[k], at = [], off = [], d = dents[k] || null; for (let i = 0; i < n; i++) { const x = rest[i * 3] + x0 - zx, z = K[i * 4 + 1] - zz, y = (K[i * 4] - 3) * (K[i * 4] > 4.9 ? 2 : 0.75), q = x * x + z * z + y * y; if (q < MOST) { at.push(i * 4 + 3); off.push(q); } }
    if (d) for (const i of d.at) moved[i] = 1; if (d || at.length) zone[k] = { at: Uint32Array.from(at), off: Float64Array.from(off), d };
  }
  for (let t = 0; t < I.length; t += 3) if (moved[I[t]] || moved[I[t + 1]] || moved[I[t + 2]]) lit[I[t]] = lit[I[t + 1]] = lit[I[t + 2]] = 1;
  for (let t = 0; t < I.length; t += 3) if (lit[I[t]] || lit[I[t + 1]] || lit[I[t + 2]]) tris.push(I[t], I[t + 1], I[t + 2]); for (let i = 0; i < n; i++) if (lit[i]) points.push(i);
  return { zone, keys: Object.keys(zone), tris: Uint32Array.from(tris), points: Uint32Array.from(points), sum: new Float32Array(rest.length), was: '' };
}
/** Put every point where its dents push it, off the straight shape each time, so a repair is only a zero. */
function bend(m, w) {
  const g = m.geometry, { rest } = g.userData, P = g.attributes.position.array, K = g.attributes.aSkin.array, L = w.raw.dents, B = g.userData.ready ||= ready(m, w), now = B.keys.map((k) => L[k]).join(); if (now === B.was) return; B.was = now;
  P.set(rest); for (let i = 3; i < K.length; i += 4) K[i] = 0;
  for (const k of B.keys) {
    const v = L[k], { at, off, d } = B.zone[k]; if (!(v > 0)) continue; const near = 1.4 + v * 1.7, R = near * near;
    for (let i = 0; i < at.length; i++) if (off[i] < R) K[at[i]] = max(K[at[i]], v * (1 - off[i] / R));      // paint goes first: a light touch only scrapes
    if (d) for (let j = 0; j < d.at.length; j++) { const i = d.at[j], a = d.by[j * 3], b = d.by[j * 3 + 1], c = d.by[j * 3 + 2]; P[i * 3] += a * v; P[i * 3 + 1] += b * v; P[i * 3 + 2] += c * v; K[i * 4 + 3] = max(K[i * 4 + 3], min(1, hypot(a, b, c) * v * 0.95)); }
  }
  if (B.points.length) { smooth(P, B.tris, B.sum, B.points, g.attributes.normal.array); g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true; g.computeBoundingSphere(); } g.attributes.aSkin.needsUpdate = true;
}

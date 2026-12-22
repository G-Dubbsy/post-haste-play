// actors/groundfx.js — dust behind the tyres and the marks they leave. Two draws in all.
//
//   const dust = makeDust();  scene.add(dust.obj);  dust.puff({ x, y, z, n, color, size, up, vx, vz, spread, life });
//   const marks = makeMarks(); scene.add(marks.obj);
//   const trail = makeTrail({ dust, marks, machines: [truck, auger], surface });   each drawn frame: trail.update(dt)
import * as THREE from 'three';
import { on } from '../shared/bus.js';

const tc = new THREE.Color(), { sin, cos, abs, min, max, hypot, random, PI } = Math;
export const DUST = { grass: '#a8a076', dirt: '#b79a72', gravel: '#c4b69c', road: '#b9b4aa', concrete: '#c8c4ba' };

export function makeDust(N = 420) {
  const pos = new Float32Array(N * 3), colr = new Float32Array(N * 3), look = new Float32Array(N * 2), p = Array.from({ length: N }, () => ({ t: 9, life: 1 })); let next = 0;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('tint', new THREE.BufferAttribute(colr, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('look', new THREE.BufferAttribute(look, 2).setUsage(THREE.DynamicDrawUsage));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uScale: { value: 600 }, uLight: { value: new THREE.Color('#ffffff') } },
    vertexShader: 'attribute vec3 tint; attribute vec2 look; varying vec3 vC; varying float vA; uniform float uScale; void main(){ vC = tint; vA = look.y; vec4 m = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * m; gl_PointSize = min(look.x * uScale / max(1., -m.z), 420.); }',
    fragmentShader: 'varying vec3 vC; varying float vA; uniform vec3 uLight; void main(){ vec2 q = gl_PointCoord * 2. - 1.; float r = dot(q, q); if (r > 1.) discard; float a = (1. - r) * (1. - r); gl_FragColor = vec4(vC * uLight * (1.06 - .22 * q.y), vA * a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
  });
  const obj = new THREE.Points(g, mat); obj.frustumCulled = false; obj.renderOrder = 5;
  function puff({ x, y = 0.2, z, n = 1, color = DUST.dirt, size = 1.4, up = 1.5, vx = 0, vz = 0, spread = 1, life = 1.1, alpha = 0.4, drop = 0 }) {
    for (let i = 0; i < n; i++) { const q = p[next], a = random() * PI * 2, s = random() * spread; tc.set(color); const k = 0.88 + random() * 0.24; Object.assign(q, { t: 0, life: life * (0.7 + random() * 0.6), x: x + cos(a) * s * 0.4, y: y + random() * 0.3, z: z + sin(a) * s * 0.4, vx: vx + cos(a) * s, vy: up * (0.5 + random() * 0.8), vz: vz + sin(a) * s, size: size * (0.6 + random() * 0.7), alpha, drop }); colr[next * 3] = tc.r * k; colr[next * 3 + 1] = tc.g * k; colr[next * 3 + 2] = tc.b * k; next = (next + 1) % N; }
  }
  function update(dt) {
    for (let i = 0; i < N; i++) { const q = p[i]; q.t += dt; const u = q.t / q.life; if (u >= 1) { look[i * 2 + 1] = 0; look[i * 2] = 0; continue; } const d = Math.exp(-dt * (q.drop ? 0.4 : 2.4)); q.vx *= d; q.vz *= d; q.vy = q.vy * d - q.drop * dt; q.x += q.vx * dt; q.y = max(0.05, q.y + q.vy * dt); q.z += q.vz * dt; pos[i * 3] = q.x; pos[i * 3 + 1] = q.y; pos[i * 3 + 2] = q.z; look[i * 2] = q.size * (q.drop ? 1 : 0.55 + u * 1.7); look[i * 2 + 1] = q.alpha * min(1, u * 8) * (1 - u) ** (q.drop ? 0.4 : 1.4); }
    for (const a of ['position', 'tint', 'look']) g.attributes[a].needsUpdate = true;
  }
  return { obj, puff, update, mat };
}

/** Flat dark strips on the ground that fade over a minute or so. */
export function makeMarks(N = 1600, fade = 75) {
  const pos = new Float32Array(N * 12), info = new Float32Array(N * 12), idx = []; for (let i = 0; i < N; i++) { const b = i * 4; idx.push(b, b + 1, b + 2, b + 2, b + 1, b + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('info', new THREE.BufferAttribute(info, 3).setUsage(THREE.DynamicDrawUsage)); g.setIndex(idx);
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, uniforms: { uT: { value: 0 }, uFade: { value: fade } }, vertexShader: 'attribute vec3 info; varying vec3 vI; void main(){ vI = info; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec3 vI; uniform float uT, uFade; void main(){ float a = vI.y * clamp(1. - (uT - vI.x) / uFade, 0., 1.) * smoothstep(1., .55, abs(vI.z)); gl_FragColor = vec4(.07, .055, .03, a); }', side: THREE.DoubleSide });
  const obj = new THREE.Mesh(g, mat); obj.frustumCulled = false; obj.renderOrder = 0; let next = 0, t = 0; const ends = new Map();
  /** key = one tyre. Call it as the tyre moves; alpha 0 lifts the pen. */
  function lay(key, x, z, w, alpha) {
    const e = ends.get(key); if (alpha < 0.01) { ends.delete(key); return; } if (!e) { ends.set(key, { x, z, l: null, a: 0 }); return; }
    const dx = x - e.x, dz = z - e.z, L = hypot(dx, dz); if (L < 0.55) return; if (L > 6) { ends.set(key, { x, z, l: null, a: 0 }); return; }
    const nx = -dz / L * w / 2, nz = dx / L * w / 2, A = e.l || [e.x + nx, e.z + nz, e.x - nx, e.z - nz], Bp = [x + nx, z + nz, x - nx, z - nz], b = next * 12; pos.set([A[0], 0.03, A[1], A[2], 0.03, A[3], Bp[0], 0.03, Bp[1], Bp[2], 0.03, Bp[3]], b); info.set([t, e.a, 1, t, e.a, -1, t, alpha, 1, t, alpha, -1], b);
    next = (next + 1) % N; ends.set(key, { x, z, l: Bp, a: alpha }); g.attributes.position.needsUpdate = g.attributes.info.needsUpdate = true;
  }
  return { obj, lay, update(dt) { t += dt; mat.uniforms.uT.value = t; } };
}

export function makeTrail({ dust, marks, machines = [], surface }) {
  const acc = new Map();
  const off = [on('step', (d) => { if (d.q > 0.62 && (d.surface === 'grass' || d.surface === 'dirt' || d.surface === 'gravel')) dust.puff({ x: d.x, z: d.z, n: 2, size: 0.5, up: 0.9, spread: 1.1, life: 0.5, alpha: 0.28, color: DUST[d.surface] }); }),
    on('bump', (d) => dust.puff({ x: d.x, y: 1, z: d.z, n: Math.round(4 + d.q * 14), size: 1.3, up: 2, spread: 5, life: 0.7, alpha: 0.35, color: DUST.gravel }))];
  function each(m, i, x, z, w, v, slip, dt) {
    const s = surface(x, z), soft = s === 'grass' || s === 'dirt' || s === 'gravel', k = m.kind + i; marks?.lay(k, x, z, w, soft ? (s === 'grass' ? 0.26 : 0.2) * min(1, 0.4 + slip) : slip > 0.25 ? slip * 0.5 : 0);
    const rate = soft ? max(0, v - 5) * 0.5 + slip * 26 : slip > 0.3 ? slip * 22 : s === 'road' ? 0 : max(0, v - 20) * 0.1; let a = (acc.get(k) || 0) + rate * dt; const st = m.state, fx = -sin(st.heading) * st.speed, fz = -cos(st.heading) * st.speed;
    while (a > 1) { a--; dust.puff({ x, z, color: soft ? DUST[s] : '#dedbd5', size: soft ? 1.5 + v * 0.03 : 1.7, up: 1.2 + v * 0.03, vx: fx * 0.16, vz: fz * 0.16, spread: 1.6, life: soft ? 1.25 : 0.9, alpha: soft ? 0.3 : 0.26 }); } acc.set(k, a);
  }
  function update(dt) {
    for (const m of machines) { const st = m.state, v = abs(st.speed); if (m.kind === 'truck') { if (v > 0.5) m.wheels().forEach((w, i) => { if (w.rear) each(m, i, w.x, w.z, 0.8, v, st.slip, dt); }); } else { const tw = abs(st.turn), vv = v + tw * 1.6; if (vv > 0.4) for (const [i, k] of [-1, 1].entries()) { const p = m.at(k * (m.gauge || 1.34), 0.9); each(m, i, p.x, p.z, m.gauge ? 1.0 : 0.72, vv * 0.9, min(0.35, tw * 0.15), dt); } } }
    dust.update(dt); marks?.update(dt);
  }
  return { update, dispose: () => off.forEach((f) => f()) };
}

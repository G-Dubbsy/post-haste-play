// fence/fx.js — the instant answer to everything you do: dirt, dust, sparks, money in the air, and the marks
// that show where your hands should be. Listens to the bus, reads the pass, changes nothing.
import * as THREE from 'three';
import { on } from '../shared/bus.js';
import { GRADES, zone, PERFECT } from './grade.js';
import { TONE, WORD_TONE, GLOW, LOOK, leanTone } from './look.js';
import { lift, riseAt } from '../shared/rise.js'; import { makeVaryFx } from './varyfx.js'; import { makeNowSign } from './nowsign.js';

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), rnd = (a, b) => a + (b - a) * Math.random();

/** air: what throws the bits (view/fx.js). Without it (dev pages) this throws its own. */
export function createFx({ scene, air = null, stepAt = null, me = null }) {      // stepAt(x, z): how much higher the wood stands there, where its panels step down a hill. me(): his own figure (fence/nowsign.js)
  const root = new THREE.Group(); scene.add(root); const off = [];
  // ── bits in the air ──
  const N = 900, P = [], pos = new Float32Array(N * 3), look = new Float32Array(N * 4), size = new Float32Array(N * 2); let head = 0;
  for (let i = 0; i < N; i++) P.push({ life: 0 });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('look', new THREE.BufferAttribute(look, 4)); g.setAttribute('size', new THREE.BufferAttribute(size, 2));
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uH: { value: 900 } },
    vertexShader: 'attribute vec4 look; attribute vec2 size; varying vec4 vL; varying float vS; uniform float uH; void main(){ vL = look; vS = size.y; vec4 m = modelViewMatrix*vec4(position, 1.); gl_Position = projectionMatrix*m; gl_PointSize = min(size.x*uH/max(.5, -m.z), 220.); }',
    fragmentShader: 'varying vec4 vL; varying float vS; void main(){ vec2 p = gl_PointCoord*2. - 1.; float r = length(p); float a = vS > .5 ? smoothstep(1., .0, r)*.55 : step(max(abs(p.x)*.9 + abs(p.y)*.45, abs(p.y)), .78); if (a < .01) discard; vec3 c = vL.rgb*(vS > .5 ? 1. : .72 + .4*(p.x*-.5 - p.y*.5 + .5)); gl_FragColor = vec4(c, a*vL.a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' });
  const pts = new THREE.Points(g, mat); pts.frustumCulled = false; pts.renderOrder = 8; if (!air) root.add(pts);
  const col = new THREE.Color();
  const add = (x, y, z, vx, vy, vz, life, s, color, soft, grav = 32, grow = 0) => { const p = P[head]; head = (head + 1) % N; col.set(color); const k = rnd(0.82, 1.15); Object.assign(p, { x, y, z, vx, vy, vz, life, max: life, s, r: col.r * k, g: col.g * k, b: col.b * k, soft, grav, grow }); };
  const clods = air ? air.clods : (d, n, up, out, color) => { for (let i = 0; i < n; i++) { const a = rnd(0, 6.28), r = rnd(0.2, 1) * out; add(d.x + Math.cos(a) * 0.3, d.y + 0.1, d.z + Math.sin(a) * 0.3, Math.cos(a) * r, rnd(0.5, 1) * up, Math.sin(a) * r, rnd(0.6, 1.1), rnd(0.05, 0.14), color, 0); } };
  const puff = air ? air.cloud : (d, n, s, color, rise = 1.2, spread = 2.4) => { for (let i = 0; i < n; i++) { const a = rnd(0, 6.28), r = rnd(0.3, 1) * spread; add(d.x, d.y + 0.15, d.z, Math.cos(a) * r, rnd(0.3, 1) * rise, Math.sin(a) * r, rnd(0.5, 1.2), s * rnd(0.6, 1.2), color, 1, 0.6, 1.6); } };
  const sparks = air ? (d, n) => air.sparks(d, n, 0.7) : (d, n, color = '#ffd88a') => { for (let i = 0; i < n; i++) add(d.x, d.y, d.z, rnd(-5, 5), rnd(0, 6), rnd(-5, 5), rnd(0.15, 0.4), rnd(0.03, 0.06), color, 0, 22); };
  let lastDirt = '#6b4a2c';
  off.push(
    on('dirt', (d) => { const c = d.color || lastDirt; if (d.soil === 'dust') return puff(d, 5, 1.1, c, 1.6, 3); lastDirt = c; clods(d, 5, 7, 3.2, c); if (Math.random() < 0.5) puff(d, 1, 0.8, c, 1, 1.5); }),
    on('hole', (d) => { if (d.splash) { clods(d, 14, 8, 3, '#8fa0a6'); return; } clods(d, d.terminal ? 34 : 24, 12, 6, lastDirt); puff(d, 5, 1.3, lastDirt, 1.5, 3); }),
    on('rock', (d) => { clods(d, 8, 9, 5, '#9a948a'); sparks(d, 5); }), on('root', (d) => clods(d, 8, 6, 4, '#7a5a3a')),
    on('bite', (d) => { if (!d.post) puff(d, 5, 1.4, '#4d4d4d', 3, 1.5); clods(d, 16, 8, 6, d.post ? '#7a6a58' : lastDirt); }),
    on('postDrop', (d) => { puff(d, d.gate || d.driven ? 3 : 8, 1.2, '#b7a488', 0.8, 4.5); if (d.gate) sparks(d, 10); }),
    on('pour', (d) => { if (air) return air.drip(d, d.over); for (let i = 0; i < 3; i++) add(d.x + rnd(-0.3, 0.3), 1.5, d.z + rnd(-0.3, 0.3), rnd(-0.4, 0.4), -3, rnd(-0.4, 0.4), 0.28, rnd(0.07, 0.13), '#a9a69d', 0, 20); if (d.over) clods(d, 2, 2, 3, '#a9a69d'); }),
    on('postSet', (d) => puff(d, 4, 0.9, '#c9c4b8', 0.6, 3)),
    on('railStep', (d) => { if (d.q > 0.5) sparks(d, 3, '#fff2cf'); }), on('railJoin', (d) => !d.wood && sparks(d, d.q > 0.6 ? 12 : 4)),
    on('tie', (d) => { if (d.q > 0.5) sparks(d, 2, '#fff6dd'); }), on('meshSnap', (d) => { puff(d, 10, 1.6, '#cdbf9f', 2, 5); sparks(d, 20); }),
    on('meshStep', (d) => puff(d, d.bump ? 4 : 1, 0.8, '#b3a680', 0.8, 1.6)),
  );
  // ── money ──
  const bills = [], cache = new Map();
  const tag = (text, color) => { const key = text + color; if (cache.has(key)) return cache.get(key); if (cache.size > 160) { const k = cache.keys().next().value; cache.get(k).dispose(); cache.delete(k); } const c = document.createElement('canvas'); c.width = 256; c.height = 96; const x = c.getContext('2d'); x.font = '800 66px "Segoe UI", system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = 11; x.lineJoin = 'round'; x.strokeStyle = 'rgba(20,24,16,.72)'; x.strokeText(text, 128, 50); x.fillStyle = color; x.fillText(text, 128, 50); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; cache.set(key, t); return t; };
  off.push(on('money', (d) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tag(`${d.amount < 0 ? '-' : ''}$${Math.max(1, Math.round(Math.abs(d.amount)))}`, d.amount < 0 ? '#ff5a4c' : d.q >= 0.93 ? WORD_TONE[PERFECT] : '#ffffff'), depthTest: false, transparent: true, toneMapped: false }));
    s.position.set(d.x, d.y, d.z); s.renderOrder = 20; root.add(s); bills.push({ s, t: 0, k: clamp(0.5 + Math.abs(d.amount) / 45, 0.5, 1.35) * (d.q >= 0.93 ? 1.15 : 1), y: d.y, dx: rnd(-0.25, 0.25) });
  }));
  // ── the word: how that one went, in one of five ways ──
  // Small, straight and still, over the work. It is there, and then it fades. Sizes and colours: fence/look.js.
  const words = [], wordTex = new Map(), W3 = new THREE.Vector3(), WD = LOOK.word, CW = 512, CH = 192, EM = 64, WORD_Y = 72, WHEN_Y = 130;
  const paper = (key, draw) => {
    if (wordTex.has(key)) return wordTex.get(key); const c = document.createElement('canvas'); c.width = CW; c.height = CH; const x = c.getContext('2d'); x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round'; const wide = draw(x);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.userData.wide = wide; if (wordTex.size > 60) { const k = wordTex.keys().next().value; wordTex.get(k).dispose(); wordTex.delete(k); } wordTex.set(key, t); return t;
  };
  const font = (px) => `${WD.weight} ${px}px "Segoe UI", system-ui, sans-serif`, bigOf = (step) => EM * (step === PERFECT ? WD.best : 1);
  const wordOf = (step, when) => paper(step + when, (x) => {
    const put = (s, y, px, color, edge) => { x.font = font(px); x.fillStyle = color; x.shadowColor = 'rgba(8,12,16,.9)'; x.shadowBlur = 9; if (edge) { x.lineWidth = edge * 2; x.strokeStyle = WD.edgeColor; x.strokeText(s, CW / 2, y); } else for (let i = 0; i < 3; i++) x.fillText(s, CW / 2, y); x.shadowBlur = 0; x.fillText(s, CW / 2, y); return x.measureText(s).width; };
    return Math.max(put(GRADES[step].word, WORD_Y, bigOf(step), WORD_TONE[step], step === PERFECT ? WD.edge : 0), when ? put(when, WHEN_Y, EM * WD.whenSize, '#ffffff') : 0);
  });
  /** The light behind PERFECT: a little shade first, so it shows on a pale wall too, then the same green light as the perfect spot. */
  const glowOf = () => paper('glow', (x) => { const s = GRADES[PERFECT].word; x.font = font(bigOf(PERFECT)); for (const [color, blur, n] of [['rgba(6,24,12,.8)', 44, 2], [GLOW, 30, 3], [GLOW, 12, 2]]) { x.shadowColor = x.fillStyle = color; x.shadowBlur = blur; for (let i = 0; i < n; i++) x.fillText(s, CW / 2, WORD_Y); } return 0; });
  const bin = (o) => { for (const s of [o.s, o.glow]) if (s) { root.remove(s); s.material.dispose(); } };
  const card = (map, order) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false, transparent: true, toneMapped: false })); s.renderOrder = order; root.add(s); return s; };
  off.push(on('grade', (d) => {
    while (words.length) bin(words.pop());      // one at a time: the last one is the one that counts
    const map = wordOf(d.step, d.when || ''); words.push({ s: card(map, 22), glow: d.step === PERFECT ? card(glowOf(), 21) : null, wide: map.userData.wide, two: !!d.when, step: d.step, when: d.when || '', t: 0, x: d.x, y: d.y, z: d.z });
    if (d.step >= 3) sparks({ x: d.x, y: d.y, z: d.z }, d.step === PERFECT ? 8 : 3, WORD_TONE[d.step]);
  }));
  // The rings and the plumb line fade out where the word stands, whatever size the ring is just then: no line ever runs through a word.
  const cutU = { uCut: { value: new THREE.Vector4(0, 0, 0, 0) }, uCutA: { value: 0 }, uAsp: { value: 1 } };
  const CUT = 'varying vec4 vC; uniform vec4 uCut; uniform float uCutA, uAsp; float clearOf(){ vec2 d = max(abs(vC.xy/vC.w - uCut.xy) - uCut.zw, 0.); d.x *= uAsp; return 1. - uCutA*(1. - smoothstep(.02, .09, length(d))); }\n';
  /** Where the what-is-left board (play/left.js) ends, in the picture's own -1..1: its right edge and its bottom. Looked up twice a second. */
  const BD = { right: -9, low: 9, t: 0 }, boardAt = (dt) => { if ((BD.t -= dt) <= 0) { BD.t = 0.5; const r = document.getElementById('left')?.getBoundingClientRect(); BD.right = r?.width ? r.right / innerWidth * 2 - 1 + 0.02 : -9; BD.low = r?.width ? 1 - r.bottom / innerHeight * 2 : 9; } return BD; };
  /** The bottom of the message at the top (#say) while there is one: the word stays under it. */
  const sayLow = () => { const e = document.getElementById('say'); if (!e || e.classList.contains('off')) return 9; const r = e.getBoundingClientRect(); return r.height ? 1 - (r.bottom + 6) / innerHeight * 2 : 9; };
  /** Each word keeps its size on screen and stays inside the picture, wherever the work is: just over the rings, or over the work where there are none. */
  function drawWords(dt, camera) {
    cutU.uCutA.value = 0; cutU.uAsp.value = camera.aspect;
    for (let i = words.length - 1; i >= 0; i--) {
      const o = words[i]; o.t += dt; if (o.t >= WD.hold + WD.fade) { bin(o); words.splice(i, 1); continue; }
      const up = Math.tan(camera.fov * Math.PI / 360), d = lift(W3.set(o.x, o.y, o.z)).distanceTo(camera.position), over = REACH * LOOK.ring.size * clamp(d / 10, 0.8, 2.6) / (Math.max(1, d) * up), em = WD.size * 2, h = em * CH / EM; W3.project(camera); if (W3.z > 1 || !Number.isFinite(W3.x)) W3.set(0, 0.1, 0.98);
      let x = W3.x, y = clamp(W3.y + over + WD.gap * 2 + em * 0.9, -0.35, 0.86) + WD.rise * 2 * Math.min(1, o.t / (WD.hold + WD.fade)); const half = h * CW / CH / camera.aspect * 0.36, side = Math.max(0, 0.97 - half); x = clamp(x, -side, side); o.under = Math.min(o.under ?? 9, sayLow()); y = Math.min(y, o.under - em * ((CH / 2 - WORD_Y + bigOf(o.step) * 0.42) / EM + 0.45));      // clear of the message, and it stays there while that fades
       const B = boardAt(dt); if (y + em * 0.75 > B.low) x = clamp(Math.max(x, B.right + half), -side, side);      // the whole word, on a phone held upright too, and beside the what-is-left board, never behind it
      W3.set(x, y, 0.5).unproject(camera).sub(camera.position).normalize(); const near = 9 / Math.max(0.2, W3.dot(camera.getWorldDirection(VIEW))), H = h * 9 * up; const seen = clamp(o.t / 0.06) * clamp((WD.hold + WD.fade - o.t) / WD.fade);
      for (const s of [o.s, o.glow]) if (s) { s.position.copy(camera.position).addScaledVector(W3, near); s.position.y -= riseAt(s.position.x, s.position.z); s.scale.set(H * CW / CH, H, 1); s.material.opacity = seen; }
      if (o.glow) o.glow.material.opacity = seen * (WD.glow + (1 - WD.glow) * Math.exp(-((o.t / WD.shine) ** 2)));      // a short shine, then it settles
      const top = (CH / 2 - WORD_Y + EM * 0.42) / EM, low = (CH / 2 - (o.two ? WHEN_Y + EM * 0.26 : WORD_Y + EM * 0.42)) / EM; cutU.uCut.value.set(x, y + (top + low) / 2 * em, o.wide / 2 / EM * em / camera.aspect, (top - low) / 2 * em); cutU.uCutA.value = seen;
    }
  }
  const VIEW = new THREE.Vector3();
  // ── the target: thin rings round the spot, one for each step, the bright one where it is PERFECT, and a white ring that travels ──
  // Taps and lifts: the white ring closes from outside. On the bright ring it is PERFECT, further in is late. Slides and levels (guide().bull): the white ring is how far off
  // you are, and inside the bright one is PERFECT. The rings stand where the steps really are (guide().bands). Sizes and colours: fence/look.js.
  const RING = 0.5, SPAN = 0.4, REACH = 1, RL = LOOK.ring, f2 = (v) => v.toFixed(4), flatMat = (uniforms, fragmentShader) => new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, toneMapped: false, uniforms: { ...uniforms, ...cutU }, vertexShader: 'varying vec2 vP; varying vec4 vC; void main(){ vP = position.xy; vC = gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.); }', fragmentShader: CUT + fragmentShader });
  const tgtU = { uE: { value: new THREE.Vector4(0.27, 0.5, 0.77, 1) }, uC: { value: TONE.map((c) => new THREE.Color(c)) }, uG: { value: new THREE.Color(GLOW) }, uBull: { value: 0 }, uA: { value: 0 }, uHot: { value: 0 } };
  const tgt = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), flatMat(tgtU, `varying vec2 vP; uniform vec4 uE; uniform vec3 uC[5], uG; uniform float uBull, uA, uHot; float r, px;
      float at(float e){ return uBull > .5 ? e*${f2(RING + SPAN)} : ${f2(RING)} + e*${f2(SPAN)}; }
      float line(float r0, float w){ w = max(w, px*1.5)*.5; return 1. - smoothstep(w - px*.6, w + px*.6, abs(r - r0)); }
      vec4 over(vec4 a, vec3 c, float k){ float o = k + a.a*(1. - k); return vec4((c*k + a.rgb*a.a*(1. - k))/max(o, 1e-4), o); }
      void main(){ r = length(vP); px = fwidth(r); float good = (uE.x + uE.y)*.5, w = ${f2(RL.line)}, best = uBull > .5 ? at(uE.x) : ${f2(RING)}, soft = uBull > .5 ? at(uE.x)*.8 : uE.x*${f2(SPAN)};
        vec4 c = vec4(.03, .05, .07, ${f2(RL.back)}*(1. - smoothstep(at(1.), at(1.28), r)));
        c = over(c, uC[0], line(at(1.08), w)*.85); c = over(c, uC[1], line(at((uE.z + 1.)*.5), w)*.9); c = over(c, uC[2], line(at((uE.y + uE.z)*.5), w)*.95); c = over(c, uC[3], line(at(good), w*1.3)); if (uBull < .5) c = over(c, uC[3], line(${f2(RING)} - good*${f2(SPAN)}, w*1.3)*.8);
        float g = (r - best)/max(soft, .02); c = over(c, uG, exp(-g*g*1.4)*(.34 + .4*uHot)); c = over(c, uC[4], line(best, ${f2(RL.target)}*(1. + .5*uHot))); c = over(c, uC[4], 1. - smoothstep(${f2(RL.dot)} - px, ${f2(RL.dot)} + px, r));
        c.a *= uA*clearOf(); if (c.a < .01) discard; gl_FragColor = c;\n#include <colorspace_fragment>\n}`));
  const movU = { uW: { value: 0.05 }, uA: { value: 1 } }, needle = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 2.8), flatMat(movU, 'varying vec2 vP; uniform float uW, uA; void main(){ float r = length(vP), px = fwidth(r), d = abs(r - 1.), w = max(uW, px*2.)*.5, k = 1. - smoothstep(w - px*.6, w + px*.6, d), s = (1. - smoothstep(w, w*3. + px, d))*.45, a = k + s*(1. - k), o = a*uA*clearOf(); if (o < .01) discard; gl_FragColor = vec4(vec3(k/max(a, 1e-4)), o);\n#include <colorspace_fragment>\n}'));
  for (const m of [tgt, needle]) { m.visible = false; m.renderOrder = m === tgt ? 17 : 19; m.frustumCulled = false; root.add(m); }
  function drawTarget(G, camera) {
    const on = !!(G?.ring && G.bands && (G.err != null || G.bull != null)); tgt.visible = needle.visible = on; if (!on) return false;
    const bull = G.bull != null, v = bull ? G.bull : G.err, B = Array.isArray(G.bands[0]) ? G.bands[v < 0 ? 0 : 1] : G.bands, E = B[3], u = v / E, far = Math.max(0, bull ? Math.abs(u) - 1.6 : -u - 1.13); tgtU.uE.value.set(B[0] / E, B[1] / E, B[2] / E, 1); tgtU.uBull.value = bull ? 1 : 0;
    tgt.position.set(G.x, G.y + 0.02 + (stepAt?.(G.x, G.z) || 0), G.z); const d = camera.position.distanceTo(lift(W3.copy(tgt.position))), k = RL.size * clamp(d / 10, 0.8, 2.6), inIt = zone(v, G.bands) === PERFECT; tgt.quaternion.copy(camera.quaternion); tgt.scale.setScalar(k); tgtU.uHot.value = inIt ? 1 : 0; tgtU.uA.value = bull ? 1 : clamp(1 - far / 9, 0.7, 1);
    let r = bull ? Math.min(1.6, Math.abs(u)) * (RING + SPAN) : u < 0 ? RING - u * SPAN : Math.max(0.05, RING - Math.min(1.13, u) * SPAN); if (bull) r = Math.max(0.09, r);
    needle.position.copy(tgt.position); needle.quaternion.copy(camera.quaternion); needle.scale.setScalar(k * r); needle.visible = far < 7; movU.uW.value = RL.mover / r; movU.uA.value = clamp(1.1 - far / 7) * (inIt ? 1 : 0.9); return true;
  }
  // ── where your hands should be: one ring that closes on the spot, and a plumb line at the hole ──
  const ringMat = (o) => { const m = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: o, depthTest: false, side: THREE.DoubleSide, toneMapped: false }); m.onBeforeCompile = (s) => { Object.assign(s.uniforms, cutU); s.vertexShader = 'varying vec4 vC;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n  vC = gl_Position;'); s.fragmentShader = CUT + s.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\n  gl_FragColor.a *= clearOf();'); }; return m; };
  const spot = new THREE.Mesh(new THREE.RingGeometry(0.235, 0.265, 48), ringMat(0.9)), close = new THREE.Mesh(new THREE.RingGeometry(0.955, 1, 64), ringMat(0.7)), plumb = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 8), ringMat(0.55));
  for (const m of [spot, close, plumb]) { m.visible = false; m.renderOrder = 18; root.add(m); }
  // the light round the plumb line while it is where it should be: a strip that turns to face you, bright in the middle, soft at the edges and the ends
  const PLB = LOOK.plumb, haloU = { uA: { value: 0 }, uG: { value: new THREE.Color(GLOW) } }, halo = new THREE.Mesh(new THREE.PlaneGeometry(2, 1), flatMat(haloU, 'varying vec2 vP; uniform float uA; uniform vec3 uG; void main(){ float x = abs(vP.x), e = smoothstep(.5, .36, abs(vP.y)), k = (exp(-x*x*9.)*.75 + exp(-x*x*90.)*.5)*(1. - smoothstep(.7, 1., x)), o = min(k, 1.)*e*uA*clearOf(); if (o < .01) discard; gl_FragColor = vec4(mix(uG, vec3(1.), exp(-x*x*60.)), o);\n#include <colorspace_fragment>\n}')); halo.visible = false; halo.renderOrder = 17; halo.frustumCulled = false; root.add(halo); let lit = 0;
  // lining up the auger: a ring on the grass where the bit will land, a ring round the mark, and the line between them
  const land = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.5, 48).rotateX(-Math.PI / 2), ringMat(0.95)), dot = new THREE.Mesh(new THREE.CircleGeometry(0.06, 20).rotateX(-Math.PI / 2), ringMat(0.95)), goal = new THREE.Mesh(new THREE.RingGeometry(0.6, 0.64, 48).rotateX(-Math.PI / 2), ringMat(0.8)), link = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 1).rotateX(-Math.PI / 2), ringMat(0.7)), drop = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 1, 6), ringMat(0.5)), lining = [land, dot, goal, link, drop];
  for (const m of lining) { m.visible = false; m.renderOrder = 17; root.add(m); }
  // what the ground is at the next mark (fence/vary.js): a word over it and a ring round it, in its colour. It keeps its size on screen
  let gCard = null; const gRing = new THREE.Mesh(new THREE.RingGeometry(0.74, 0.9, 48).rotateX(-Math.PI / 2), ringMat(0.9)); gRing.visible = false; gRing.renderOrder = 17; root.add(gRing);
  const groundWord = (o) => paper(`ground${o.word}`, (x) => { x.font = font(EM * 1.15); x.lineWidth = 12; x.strokeStyle = 'rgba(14,18,22,.85)'; x.strokeText(o.word, CW / 2, WORD_Y); x.fillStyle = o.color; x.fillText(o.word, CW / 2, WORD_Y); return x.measureText(o.word).width; });
  function drawGround(o, camera) {
    gRing.visible = !!o; if (gCard) gCard.visible = !!o; if (!o) return; const map = groundWord(o); if (!gCard) gCard = card(map, 18); gCard.material.map = map; gCard.visible = true; gRing.position.set(o.x, 0.08, o.z); gRing.material.color.set(o.color);
    const h = LOOK.ground.size * 2 * CH / EM * Math.tan(camera.fov * Math.PI / 360) * lift(W3.set(o.x, 2, o.z)).distanceTo(camera.position); gCard.position.set(o.x, LOOK.ground.high, o.z); gCard.scale.set(h * CW / CH, h, 1);
  }
  const best = new THREE.Color(GLOW), white = new THREE.Color('#ffffff'), tint = WORD_TONE.map((c) => new THREE.Color(c)); let flash = 0; const flashAt = new THREE.Vector3();
  off.push(on('perfect', (d) => { if (d.quiet !== true) { flash = 1; flashAt.set(d.x, d.y - 1, d.z); } }));

  const varied = makeVaryFx(root, stepAt);      // the varieties: fence/varyfx.js
  // ── the jobs he walks (guide().now): the ring that closes, the arc, how the press was. fence/nowsign.js ──
  const sign = makeNowSign(root, { flatMat, stepAt, me }), TIMING = /^(early|late|too (soon|late|long))$/;
  function drawNow(now, camera, G = null, dt = 0, over = false, lane = null) {
    const O = sign.draw(now, camera, G, dt, over, lane); if (O?.word.on) for (const o of words) if (o.two && TIMING.test(o.when)) { const map = wordOf(o.step, ''); o.s.material.map = map; o.wide = map.userData.wide; o.two = false; }      // too soon and too late stand beside the ring, so the word over it does not say it again
    return O;
  }
  /** held: what stands in for a pass while he keeps a post plumb for somebody else (makeHeld in fence/now/postsigns.js), or null. */
  function update(dt, camera, pass, held = null) {
    mat.uniforms.uH.value = (camera.userData.h || 900) * 1.05;
    if (!air) for (let i = 0; i < N; i++) {
      const p = P[i]; if (p.life <= 0) { size[i * 2] = 0; continue; } p.life -= dt; p.vy -= p.grav * dt; const drag = p.soft ? 1 - 2.2 * dt : 1 - 0.3 * dt; p.vx *= drag; p.vz *= drag; if (p.soft) p.vy *= drag; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.y < 0.05 && !p.soft) { p.y = 0.05; p.vy *= -0.25; p.vx *= 0.5; p.vz *= 0.5; } const k = clamp(p.life / p.max); pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z; look[i * 4] = p.r; look[i * 4 + 1] = p.g; look[i * 4 + 2] = p.b; look[i * 4 + 3] = p.soft ? k * 0.6 : Math.min(1, k * 3); size[i * 2] = p.s * (1 + p.grow * (1 - k)); size[i * 2 + 1] = p.soft;
    }
    if (!air) g.attributes.position.needsUpdate = g.attributes.look.needsUpdate = g.attributes.size.needsUpdate = true;
    for (let i = bills.length - 1; i >= 0; i--) { const b = bills[i]; b.t += dt; const t = b.t / 1.05; if (t >= 1) { root.remove(b.s); b.s.material.dispose(); bills.splice(i, 1); continue; } const pop = b.t < 0.12 ? b.t / 0.12 * 1.25 : 1 + 0.25 * Math.max(0, 1 - (b.t - 0.12) / 0.1); b.s.position.y = b.y + 1.7 * (1 - (1 - t) ** 2.2); b.s.position.x += b.dx * dt; const d = b.s.position.distanceTo(camera.position), w = b.k * pop * Math.max(0.085 * d, 0.5); b.s.scale.set(w, w * 0.375, 1); b.s.material.opacity = clamp((1 - t) * 2.6); }
    const G = (pass || held)?.guide?.(), walked = G?.now || null, old = walked || !pass ? null : G; flash = Math.max(0, flash - dt * 3.2); drawNow(walked, camera, G, dt, !pass && !walked, pass?.lane); drawWords(dt, camera); drawGround(G?.ground, camera); const banded = drawTarget(old, camera); varied.update(old, camera);
    const ring = !banded && old?.ring && G.err != null && G.err < 1.2; spot.visible = close.visible = !!ring;
    if (ring) { const e = Math.max(0, -G.err), k = 0.27 + e * (G.hold ? 0.36 : 0.36), hotNow = e < 0.3; spot.position.set(G.x, G.y + 0.02, G.z); close.position.copy(spot.position); spot.quaternion.copy(camera.quaternion); close.quaternion.copy(camera.quaternion); close.scale.setScalar(k * RL.size); close.material.opacity = clamp(1.15 - e / 5) * 0.8; close.material.color.copy(hotNow ? best : white); spot.material.color.copy(G.hold ? best : white); const s = (G.hold ? 1.35 : 1) * RL.size; spot.scale.setScalar(s); if (e > 5.5) close.visible = false; }
    if (flash > 0 && !ring && !banded && !walked) { close.visible = true; close.position.copy(flashAt); close.quaternion.copy(camera.quaternion); close.scale.setScalar((0.4 + (1 - flash)) * RL.size); close.material.opacity = flash * 0.7; close.material.color.copy(best); }
    const Z = G?.landing, T = G?.aim; land.visible = dot.visible = drop.visible = !!Z; goal.visible = link.visible = !!(Z && T && !Z.plain && Z.d < 12);
    if (Z) {
      const c = Z.plain ? white : tint[Z.step ?? (Z.d < 0.3 ? 4 : Z.d < 1 ? 2 : 0)]; land.position.set(Z.x, 0.07, Z.z); dot.position.copy(land.position); drop.position.set(Z.x, 0.35, Z.z); drop.scale.set(1, 0.6, 1); for (const m of [land, dot, drop]) m.material.color.copy(c);
      if (goal.visible) { goal.position.set(T.x, 0.07, T.z); goal.material.color.copy(c);  link.visible = Z.d > 0.15; link.position.set((T.x + Z.x) / 2, 0.07, (T.z + Z.z) / 2); link.rotation.y = Math.atan2(T.x - Z.x, T.z - Z.z); link.scale.set(1, 1, Z.d); link.material.color.copy(c); }
    }
    const pl = pass && ((pass.kind === 'dig' && pass.phase === 'drill') || (pass.kind === 'set' && pass.phase === 'plumb') || ((pass.kind === 'drive' || pass.kind === 'drivem') && (pass.phase === 'hold' || pass.phase === 'pound' || pass.phase === 'climb'))); plumb.visible = !!pl; if (!pl) { lit = 0; halo.visible = false; }
    if (pl) { const L = Math.abs(pass.lean), S = G.plumb ?? G.live?.find((r) => r.name === 'Plumb')?.step ?? (L < 0.9 ? 4 : L < 3 ? 2 : 0); plumb.position.set(G.x, 3.4, G.z); const dig = G.plumb != null, [, m] = dig ? leanTone(pass.lean) : [S, 0]; lit += ((S === 4 ? 1 : 0) - lit) * (1 - Math.exp(-dt * PLB.ease)); const w = PLB.thick + (PLB.lit - PLB.thick) * lit; plumb.scale.set(w, 6.8, w);
      plumb.material.color.copy(tint[S]); if (m > 0 && S) plumb.material.color.lerp(tint[S - 1], m); plumb.material.opacity = S === 4 ? 1 : 0.8; halo.visible = lit > 0.02; haloU.uA.value = lit * PLB.glow; halo.position.copy(plumb.position); halo.scale.set(PLB.wide, 7.2, 1); halo.rotation.y = Math.atan2(camera.position.x - G.x, camera.position.z - G.z);
    }
  }
  return { update, drawNow, sign, puff, clods, dispose() { off.forEach((f) => f()); varied.dispose(); sign.dispose(); scene.remove(root); } };
}

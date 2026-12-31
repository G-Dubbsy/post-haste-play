// view/marks.js — what stays on the ground for the Project: tire ruts, cleat marks, boot prints, drag marks, concrete round a post.
//
//   const marks = makeMarks({ scene, S, place, surface, yard, fence, machines, trailer, me, pal, air, mine });      mine: your number, 0 you or the host. pal(n): the player with that number
//   marks.update(dt)  every drawn frame.   marks.feet  { all, customer, neighbour, verge }: feet of lawn rutted so far.
// One draw for all of it. The oldest go first (view/ruts.js holds the count). Dust and torn grass behind the wheels start here too,
// because the wheels are already being looked at. The second player's screen lays its own from the machines it sees move.
import * as THREE from 'three';
import { on } from '../shared/bus.js';
import { U, dress } from './paint.js';
import { hue } from './fxpool.js';
import { makeRuts, RUT, DRAG, SKID, WET, SPILL, CLEAT } from './ruts.js';
import { wear } from './fx.js';
import { SOILS } from '../fence/ground.js';
import { softOf } from '../play/bog.js';

const { sin, cos, abs, min, max, hypot, random, sign } = Math, clamp = (v, a = 0, b = 1) => max(a, min(b, v)), wrap = (a) => Math.atan2(sin(a), cos(a));
const DUST = { grass: '#a8a076', dirt: '#b79a72', gravel: '#c4b69c', road: '#dedbd5', concrete: '#c8c4ba' }, EARTH = '#6b4a2c', SOFT = new Set(['grass', 'dirt']);      // what gives under a tire or a boot. Gravel is packed hard: dust, no ruts

export function makeMarks({ scene, S, place, surface, yard = null, fence = null, machines = [], trailer = null, me = null, pal = () => null, air = null, mine = 0, N = 3600 }) {
  let C = S.customer; const lots = S.lots.filter((l) => l.inner), inLot = (l, x, z) => abs(x - l.u) < l.w / 2 && (z - l.v) * l.side > 0 && (z - l.v) * l.side < l.depth;
  const lawn = (x, z) => { if (surface(x, z) !== 'grass') return ''; if (inLot(C, x, z)) return C.field ? '' : 'customer'; for (const l of lots) if (inLot(l, x, z)) return l.field ? '' : 'neighbour'; return 'verge'; };
  const R = makeRuts({ N, clock: () => U.uTime.value, lawn }), { ring, pen, lay, stamp, boot } = R, off = [];
  const softAt = (x, z) => softOf(yard?.ground?.soilAt(x, z), R.damp || 0);      // R.damp: how rained on it is, 0 to 1
  const soilAt = (x, z) => SOILS[yard?.ground?.soilAt(x, z)] || SOILS.loam, LIFT = { grass: 0.035, dirt: 0.035, gravel: 0.1, concrete: 0.095, road: 0.05 }, high = (s, x, z) => place.y(x, z) + (LIFT[s] ?? 0.05);

  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, -1, 0.5, 0, -1, 1, 0, -1, 0, 0, 1, 0.5, 0, 1, 1, 0, 1]), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(18).map((v, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setIndex([0, 3, 1, 1, 3, 4, 1, 4, 2, 2, 4, 5]); g.instanceCount = 0;
  const feed = wear(g, ring, { mA: [4, 0], mB: [4, 4], mC: [4, 8], mD: [4, 12], mE: [4, 16] }), uHead = { value: 0 };
  const mat = dress(new THREE.MeshLambertMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), {
    vertPars: 'attribute vec4 mA, mB, mC, mD, mE; varying vec4 vM; varying vec4 vE; varying vec2 vN; varying vec2 vU; uniform float uTime, uHead;',
    vert: /* glsl */`{ float u = position.x, v = position.z; vec2 n = mix(mB.xy, mB.zw, u), p = mix(mA.xy, mA.zw, u) + n*v; float old = uTime - mC.x, f = (mC.y > 0. ? 1. - smoothstep(.55, 1., old/mC.y) : 1.) * (1. - smoothstep(.86, .99, (uHead - mD.y)/${N.toFixed(1)}));
      vM = vec4(mD.w + u*mE.w, v, mix(mC.z, mC.w, u), mD.x); vE = vec4(mE.rgb, f); vN = normalize(n + vec2(1e-5, 0.)); vU = vec2(u, old); transformed = f > .004 ? vec3(p.x, mD.z, p.y) : vec3(0., -60., 0.); }`,
    pars: 'varying vec4 vM; varying vec4 vE; varying vec2 vN; varying vec2 vU;',
    color: /* glsl */`
      float s = vM.x, v = vM.y, d = vM.z, av = abs(v), a = 0., tx = 0., tz = 0.; int k = int(vM.w + .5); vec2 w = (vRay + cameraPosition).xz; vec3 c = vE.rgb;
      float n = texture2D(uNoise, w/5.3).g, f = texture2D(uNoise, w/1.15).b, far = clamp(fwidth(s)*3. - .2, 0., 1.);
      if (k == 0 || k == 6) {
        float e = av + (n - .5)*.42 + (f - .5)*.3, body = 1. - smoothstep(.74, 1.02, e), soil = smoothstep(.26, .66, d + (f - .5)*.42 + (n - .5)*.42 - .10*av);
        float bar = k == 0 ? smoothstep(.12, .3, abs(fract(s*1.45 + av*.7 + step(0., v)*.5) - .5)) : smoothstep(.1, .24, abs(fract(s*2.1) - .5)); bar = mix(bar, .6, far);
        vec3 bent = vec3(.052, .074, .020)*(.7 + .6*f), mud = c*(.50 + .62*f)*mix(.72, 1.08, bar); c = mix(bent*mix(.82, 1.1, bar), mud, soil);
        c *= mix(1., mix(.60, 1.22, smoothstep(.45, .92, av)), clamp(d*1.2, 0., 1.)); a = body*mix(.52, .97, soil)*smoothstep(.02, .16, d);
        tx = sign(v)*d*(smoothstep(.72, .98, av)*.9 - smoothstep(.30, .62, av)*(1. - smoothstep(.70, .86, av))*1.5); tz = (bar - .5)*.5*d*(1. - far)*(1. - smoothstep(.5, .8, av));
      } else if (k == 1) {
        float str = texture2D(uNoise, vec2(v*.21 + .3, s*.011)).b, e = av + (n - .5)*.5; c = mix(vec3(.085, .088, .030), c*(.6 + .6*f), smoothstep(.35, .7, d + (str - .5)*.9)); a = (1. - smoothstep(.62, 1., e))*(.28 + .72*smoothstep(.3, .7, str + d*.35 - .1))*smoothstep(0., .25, d)*.9; tx = (str - .5)*.8*d;
      } else if (k == 2) {
        vec2 q = vec2((vU.x - .64)/.36, v/.92), h = vec2((vU.x - .17)/.16, v/.68); float sole = 1. - smoothstep(.72, 1., dot(q, q) + (f - .5)*.4), heel = 1. - smoothstep(.72, 1., dot(h, h) + (f - .5)*.4), t = max(sole, heel); t *= mix(.62, 1., smoothstep(.1, .3, abs(fract(vU.x*7.) - .5)));
        c *= .62 + .5*f; a = t*smoothstep(0., .55, d + (f - .5)*.5)*.92;
      } else if (k == 3) { float str = texture2D(uNoise, vec2(v*.3, s*.004)).b; c = vec3(.022, .021, .020); a = (1. - smoothstep(.7, 1., av))*d*(.45 + .7*str); }
      else if (k == 4) {
        float r = length(vec2(vU.x*2. - 1., v)), e = r + (n - .5)*.5 + (f - .5)*.16, dry = smoothstep(12., 110., vU.y + 20.*(f - .5)); c = mix(vec3(.125, .120, .108), vec3(.46, .44, .40), dry)*(.8 + .4*f); a = (1. - smoothstep(.72, .86, e))*.96; float lip = smoothstep(.4, .82, e); tx = v*lip*.7*(1. - .4*dry);
      } else {
        float r = length(vec2(vU.x*2. - 1., v)), g1 = texture2D(uNoise, w/.62).b; a = smoothstep(.40, .62, (1. - r)*1.25 + (g1 - .5)*1.15 + (n - .5)*.35)*d; c *= .66 + .55*f; tx = (g1 - .5)*.5;
      }
      a *= vE.a; if (a < .012) discard; diffuseColor = vec4(c, a);`,
    normal: 'float faceDirection = 1.; vec2 al = vec2(-vN.y, vN.x); vec3 normal = normalize(mat3(viewMatrix) * normalize(vec3(vN.x*tx + al.x*tz, 1., vN.y*tx + al.y*tz))); vec3 nonPerturbedNormal = normal;',
  });
  { const old = mat.onBeforeCompile; mat.onBeforeCompile = (sh) => { old(sh); sh.uniforms.uHead = uHead; }; }
  const mesh = new THREE.Mesh(g, mat); mesh.name = 'marks'; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.receiveShadow = true; mesh.renderOrder = 0; mesh.visible = false; scene.add(mesh);

  // ── wheels ── each one's place on its machine, worked out once
  const local = (m) => { const s = m.state, n = sin(s.heading), c = cos(s.heading); return m.wheels().map((w) => { const dx = w.x - s.x, dz = w.z - s.z; return { x: dx * c - dz * n, z: dx * n + dz * c, rear: w.rear }; }); };
  const rigOf = (m) => ({ m, truck: m.kind === 'truck', wide: m.kind === 'truck' ? 1.0 : m.gauge ? 1.1 : 0.8, v: 0, spin: 0, last: m.state.heading, wheels: (m.kind === 'truck' ? local(m) : [-1, 1].map((k) => ({ x: k * (m.gauge || 1.34), z: 0.9, rear: true }))).map((w) => ({ ...w, pen: pen(), dust: 0, bits: 0 })) }), rigs = machines.map(rigOf);
  if (trailer) rigs.push({ m: trailer, tow: true, wide: 0.85, v: 0, spin: 0, last: trailer.state.heading, wheels: [-1, 1].map((k) => ({ x: k * 3.62, z: 0, rear: true, pen: pen(), dust: 0, bits: 0 })) });
  function roll(r, dt) {
    if (r.truck && r.id !== r.m.id) { r.id = r.m.id; local(r.m).forEach((w, i) => Object.assign(r.wheels[i], w)); }      // another truck: its wheels stand somewhere else
    if (r.tow && r.id !== r.m.id) { r.id = r.m.id; const P = r.m.spec; if (P) { const x = P.twin ? (P.wx + P.twin) / 2 : P.wx; r.wide = P.twin ? 1.9 : 0.85; r.wheels.forEach((w, i) => { w.x = (i ? 1 : -1) * x; }); } }      // another trailer: its wheels too
    const m = r.m, s = m.state, v = s.speed || 0, sp = abs(v), rate = dt > 0 ? wrap(s.heading - r.last) / dt : 0; r.last = s.heading; const tw = min(4, abs(rate)), acc = dt > 0 ? (sp - r.v) / dt : 0; r.v = sp;
    const parked = (!r.truck && !r.tow && m.ride?.()) || (!r.truck && !r.tow && trailer?.lift(s.x, s.z) != null); if (parked || sp + tw * 1.5 < 0.35) { if (parked) for (const w of r.wheels) w.pen.on = false; return; }
    const n = sin(s.heading), c = cos(s.heading), spinning = r.truck ? max(s.slip || 0, sp > 0.6 && sp < 9 && acc > 8 ? 0.55 : 0) : r.tow ? 0 : clamp((tw - 0.25) * 0.55); r.spin += (spinning - r.spin) * min(1, dt * 8);      // the friend's screen isn't told about slipping, so pulling away hard counts
    const lean = clamp(sp * tw / 22), base = r.truck ? 0.40 : r.tow ? 0.36 : m.kind === 'auger' ? 0.27 : 0.44;
    for (const w of r.wheels) {
      const x = s.x + w.x * c + w.z * n, z = s.z - w.x * n + w.z * c, on = surface(x, z), soft = SOFT.has(on), loose = soft || on === 'gravel';
      if (!soft) { const k = on !== 'gravel' && r.truck && w.rear && r.spin > 0.25 ? r.spin * 0.75 : 0; lay(w.pen, x, z, 0.8, k, SKID, EARTH, high(on, x, z), 90); }
      else if (r.truck && !w.rear && lean < 0.06) w.pen.on = false;                       // running straight, the back wheels go over the front ones' marks
      else { const so = soilAt(x, z), sf = softAt(x, z), deep = clamp(base + lean * 0.42 + r.spin * 0.55 + sf * 0.45) * (R.soft ?? 1); lay(w.pen, x, z, r.wide * (1 + 0.25 * r.spin + 0.25 * min(1, sf)), deep, r.truck || r.tow ? RUT : CLEAT, so.dirt, high(on, x, z)); }
      if (!air || !w.rear) continue; const vv = r.truck || r.tow ? sp : (sp + tw * 1.6) * 0.9, fx = -n * v, fz = -c * v;
      w.dust += dt * (loose ? (on === 'grass' ? 0.55 : 1) * max(0, vv - 4) * (r.tow ? 0.25 : 0.55) + r.spin * 20 : r.spin > 0.3 ? r.spin * 22 : 0);
      if (w.dust >= 1) { w.dust = min(w.dust, 4); for (; w.dust >= 1; w.dust--) { PUFF.x = x; PUFF.y = place.y(x, z) + 0.2; PUFF.z = z; PUFF.color = loose ? DUST[on] : DUST.road; PUFF.size = 1.5 + vv * 0.035; PUFF.up = 1.2 + vv * 0.03; PUFF.vx = fx * 0.18; PUFF.vz = fz * 0.18; PUFF.alpha = loose ? 0.32 : 0.26; air.puff(PUFF); } }
      if (soft && r.spin > 0.22) { w.bits += dt * r.spin * 34; const back = -sign(v || 1) * (3 + r.spin * 7), bx = -n * back, bz = -c * back; for (w.bits = min(w.bits, 5); w.bits >= 1; w.bits--) { if (on === 'grass') air.blades(x, z, bx, bz, 1); if (random() < 0.7 * air.much) air.lump(x + (random() - 0.5) * 0.7, place.y(x, z) + 0.2, z + (random() - 0.5) * 0.7, bx * (0.6 + random() * 0.7) + (random() - 0.5) * 3, 3 + random() * 6, bz * (0.6 + random() * 0.7) + (random() - 0.5) * 3, 9 + random() * 25, 0.05 + random() * 0.09, hue(soilAt(x, z).dirt)); } }
    }
  }
  const PUFF = { x: 0, y: 0, z: 0, n: 1, color: '', size: 1, up: 1, vx: 0, vz: 0, spread: 1.6, life: 1.25, alpha: 0.3, drop: 0 };

  // ── boots ── the first step beside a fresh hole picks the mud up
  const fresh = (h) => h && h.depth > 0.25;
  function mudAt(x, z) {
    if (fence) { for (const p of fence.posts) if (fresh(p.hole) && !(p.rake > 0.6) && abs(p.hole.x - x) < 3 && abs(p.hole.z - z) < 3 && hypot(p.hole.x - x, p.hole.z - z) < 3) return p.ground.dirt; for (const h of fence.strays) if (fresh(h) && hypot(h.x - x, h.z - z) < 3) return SOILS[h.soil]?.dirt || EARTH; if (fence.old) for (const p of fence.old.posts) if (p.state === 'out' && fresh(p.hole) && hypot(p.hole.x - x, p.hole.z - z) < 2.6) return p.ground.dirt; }
    return '';
  }
  const walk = (who, x, z) => { const on = surface(x, z); boot(who, x, z, high(on, x, z) + 0.01, mudAt(x, z), SOFT.has(on)); };      // no muddy prints up the driveway
  off.push(on('step', (d) => { if (d.side == null) return; walk(d.far ? d.by || 'pal' : 'you', d.x, d.z); if (air && d.q > 0.62 && (SOFT.has(d.surface) || d.surface === 'gravel')) { PUFF.x = d.x; PUFF.y = 0.1; PUFF.z = d.z; PUFF.color = DUST[d.surface]; PUFF.size = 0.5; PUFF.up = 0.9; PUFF.vx = PUFF.vz = 0; PUFF.alpha = 0.28; air.puff(PUFF); } }));
  /** The crew's boots too: people whose steps nobody else listens to. */
  const crew = (list) => { for (const [i, q] of list.entries()) if (q.person && !q.person.onStep) q.person.onStep = (side, x, z) => walk(`c${i}`, x, z); };

  // ── what the work leaves ──
  const spot = (x, z, r, kind, deep, color, life = 0) => { const a = random() * 6.28; stamp(x, z, cos(a), sin(a), r * 2, r * 2, kind, deep, color, high(surface(x, z), x, z), life); };
  const near = (d) => { let b = null, bd = 1.6; for (const p of fence?.posts || []) { const e = hypot(p.x - d.x, p.z - d.z); if (e < bd) { bd = e; b = p; } } return b; }, ringed = new Set();
  off.push(
    on('hole', (d) => { if (d.splash || !Number.isFinite(d.x)) return; spot(d.x, d.z, d.terminal ? 3.3 : 2.8, SPILL, 0.95, SOILS[d.soil]?.dirt || soilAt(d.x, d.z).dirt); }),
    on('postSet', (d) => { const p = near(d); if (!p || !p.hole || ringed.has(p.id)) return; ringed.add(p.id); spot(p.x, p.z, (p.terminal ? 1.15 : 0.95) * (1 + 0.5 * (p.hole.wide || 0)), WET, 1, EARTH); }),
    on('saw', (d) => spot(d.x, d.z, 1.7, SPILL, 0.8, '#d3b07c')),
    on('bite', (d) => { if (d.post) spot(d.x, d.z, 1.4, SPILL, 0.7, soilAt(d.x, d.z).dirt); }),
  );
  // ── what gets pulled along ── a roll of mesh walked down the line, and an old post dragged by its top with the concrete on the grass
  const rolls = new Map(), hauled = [pen(), pen()];
  function drags(F) {
    for (const r of F.runs) { const M = r.mesh; if (!M || M.state !== 'rolling') continue; let p = rolls.get(r); if (!p) rolls.set(r, p = pen()); const sd = F.sides[r.side], k = r.s0 + (M.from === 1 ? r.len - M.rolled : M.rolled), out = F.old ? 0.6 : -0.6, x = sd.ax + sd.ux * k + sd.nx * out, z = sd.az + sd.uz * k + sd.nz * out; const on = surface(x, z); lay(p, x, z, 1.5, SOFT.has(on) ? 0.46 : 0, DRAG, soilAt(x, z).dirt, high(on, x, z) + 0.004); }
  }
  function heavy(old) {
    let a = 0; for (const p of old.scrap) { if (p.st !== 'held' || !p.ball || p.helped || a > 1) continue; const who = p.by === mine ? me?.state : pal(p.by)?.state; if (!who) continue; const n = -sin(who.heading), c = -cos(who.heading), L = 0.6 + p.len * 0.95, x = p.ex ? p.ex[0] : who.x + n * L, z = p.ex ? p.ex[1] : who.z + c * L, on = surface(x, z); lay(hauled[a++], x, z, 0.95, SOFT.has(on) ? 0.8 : 0, DRAG, soilAt(x, z).dirt, high(on, x, z) + 0.004); }
    while (a < 2) hauled[a++].on = false;
  }
  /** The wheelbarrows of the hired crew: one narrow wheel, 5 ft in front of the man. */
  const trails = new Map(); let carts = null;
  function trail(q) { let p = trails.get(q.key); if (!p) trails.set(q.key, p = pen()); if (!q.push) { p.on = false; return; } const s = q.state, x = s.x - sin(s.heading) * 5, z = s.z - cos(s.heading) * 5, on = surface(x, z), so = soilAt(x, z); lay(p, x, z, 0.5, SOFT.has(on) ? clamp(q.deep + (so === SOILS.wet ? 0.15 : 0)) * (R.soft ?? 1) : 0, RUT, so.dirt, high(on, x, z) + 0.002); }
  function update(dt) {
    for (const q of carts?.() || []) trail(q);
    for (const r of rigs) roll(r, dt); if (fence) { drags(fence); if (fence.old) { drags(fence.old); heavy(fence.old); } }
    uHead.value = ring.total; g.instanceCount = min(N, ring.total); mesh.visible = ring.total > 0; feed();
  }
  /** Career: the next Project in the same page. What is on the ground stays there; the feet of lawn start again. */
  function retarget(q) { yard = q.yard; fence = q.fence; C = S.customer; ringed.clear(); rolls.clear(); for (const p of hauled) p.on = false; for (const k in R.feet) R.feet[k] = 0; }
  return { update, crew, retarget, set carts(f) { carts = f; }, ruts: R, feet: R.feet, ring, mesh, dispose() { off.forEach((f) => f()); scene.remove(mesh); g.dispose(); mat.dispose(); } };
}

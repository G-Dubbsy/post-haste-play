// fence/view.js — draws the fence from its data. Reads, never changes the game.
//
//   const V = createFenceView({ scene, renderer, fence, ground, dress });
//   V.update(dt, camera)   every frame       V.dispose()
// `dress` is optional: the street's own dress() from view/paint.js, so the fence gets the same haze.
import { hasRise } from '../shared/rise.js';
import * as THREE from 'three';
import { makeSlideView } from './slideview.js';
import { makeRng } from '../shared/rng.js';
import { topH, railH, runPoint, lying, lyingAt, odOf, holeOf, depthOf, lowOf, highOf, faceOf } from './model.js';
import { postPoint, railAt, meshPoint, meshEnd, sideOf } from './shape.js';
import { ringsIn } from './passes/rings.js';
import { BEND } from './bend.js';
import { sideClear } from './old.js';
import * as K from './steel.js';
import { kitHere, whenKit, whole, bits, spot } from '../shared/kit.js';
import { RUST, lookOf, onRust } from '../shared/rust.js';
import { SKINS } from '../shared/skins.js';
import { mats } from '../actors/mats.js';
import { createPanelView } from './panelview.js';
import { makeBadView } from './badview.js';
import { createWoodView } from './woodview.js';
import { createTempView } from './tempview.js';
import { createFarmView } from './farmview.js';
import { makeDrivenLook } from './drivenlook.js';
import { makeOffcuts } from './offcut.js'; import { vary } from '../play/groove.js'; import { beatOn } from './now/grammar.js';

const V3 = THREE.Vector3, UP = new V3(0, 1, 0), clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const SEG = 1.25, GU = 0.5, GV = 8;                        // feet per rail piece, feet per mesh column, mesh rows

/** kept: it is finished and stands in town (play/standing.js): no ribbons on what could be done over. */
export function createFenceView({ scene, renderer, fence: f, ground = null, dress = K.plainDress, env = null, seed = 3, kept = false }) {
  const root = new THREE.Group(); root.name = 'fence'; scene.add(root);
  const R = makeRng(seed), S = f.spec, n = f.posts.length, total = f.sides.reduce((a, s) => a + s.len, 0) + f.runs.reduce((a, r) => a + (r.up ? r.len : 0), 0);
  const envMap = env || K.steelSky(renderer, { sunDir: K.SUN.uSunDir.value });
  const std = (o) => dress(new THREE.MeshStandardMaterial({ envMap, ...o }));
  const worn = typeof f.old === 'string';      // tear out and replace: the old fence itself (fence/old.js sets old = 'chain'). The new one has fence.old = that fence, and is drawn new
  const steel = std({ color: '#aab1b7', metalness: 0.85, roughness: 0.34, envMapIntensity: 0.95 });
  const zinc = std({ color: '#bcc2c6', metalness: 0.8, roughness: 0.46, envMapIntensity: 0.9 });
  if (S.colour === 'black') for (const m of [steel, zinc]) { m.color.set('#202325'); m.metalness = 0.3; m.roughness = 0.42; }      // black: powder coat over the pipe, fittings and ties
  if (worn) { steel.color.set('#8d7b69'); zinc.color.set('#948d80'); for (const m of [steel, zinc]) { m.metalness = 0.45; m.roughness = 0.78; m.envMapIntensity = 0.5; } }      // tear out and replace: the old fence is rusty and dull (fence/old.js)
  const wood = std({ color: '#c79a63', metalness: 0, roughness: 0.9 });
  const concrete = std({ metalness: 0, roughness: 0.95, color: '#ffffff' });
  const dirt = std({ metalness: 0, roughness: 1, color: '#ffffff' });
  const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), A = new V3(), B = new V3(), C = new V3(), Sc = new V3(), col = new THREE.Color();
  const inst = (geo, mat, count, shadow = true) => { const m = new THREE.InstancedMesh(geo, mat, Math.max(1, count)); m.count = 0; m.castShadow = shadow; m.receiveShadow = true; m.frustumCulled = false; root.add(m); return m; };
  const cyl = new THREE.CylinderGeometry(1, 1, 1, 14, 1, true), cyl8 = new THREE.CylinderGeometry(1, 1, 1, 8, 1, true);
  /** Lay a pipe of radius r from a to b into slot i. */
  const pipe = (m, i, a, b, r) => { C.subVectors(b, a); const L = C.length() || 1e-4; Q.setFromUnitVectors(UP, C.multiplyScalar(1 / L)); A.addVectors(a, b).multiplyScalar(0.5); m.setMatrixAt(i, M4.compose(A, Q, Sc.set(r, L, r))); };
  const V = (a) => new V3(a[0], a[1], a[2]);

  const rl = S.od.line / 2, rt = S.od.term / 2, rr = S.od.rail / 2;
  const posts = inst(cyl, steel, n), ring = new THREE.TorusGeometry(1, 0.16, 6, 18); ring.rotateX(Math.PI / 2);
  const loops = inst(K.loopCap(rr / rl), zinc, n), domes = inst(K.domeCap(), zinc, n), bands = inst(new THREE.CylinderGeometry(1, 1, 1, 14, 1, false), zinc, n * 14 + f.runs.length * 22);
  const rails = inst(cyl, steel, Math.ceil(total / SEG) + f.runs.length * 12 + (f.tall || f.slide !== undefined ? n * 2 : 0)), sleeves = inst(cyl, zinc, Math.ceil(total / S.stick) + f.runs.length * 4);
  const wires = inst(cyl8, zinc, f.bays.length * 3 + 8, false), ties = inst(new THREE.TorusGeometry(1, 0.2, 5, 12), zinc, Math.ceil(total / S.tie) * 2 + n * 8 * (f.tall || 1) + Math.ceil(total / 3), false);
  const collars = inst(new THREE.SphereGeometry(1, 18, 6, 0, Math.PI * 2, 0, Math.PI / 2), concrete, n), heaps = inst(K.heap(R), dirt, n + 40);
  const ears = inst(new THREE.BoxGeometry(1, 1, 1), zinc, f.posts.filter((p) => p.bend && !p.slight).length * 2 * (Math.ceil(S.height) + 2) * (f.tall || 1));      // the ears of the bent bands
  const held = inst(cyl, steel, 8), stakes = inst(new THREE.BoxGeometry(0.12, 1, 0.06), wood, f.sides.length * 2 + 2);
  const offcuts = vary.on && beatOn && !kept && !worn && f.runs.some((r) => !r.gate && r.rail) ? makeOffcuts({ root, std, look: steel, r: rr }) : null;      // the end that is sawn off the top rail. With ?vary=0 or ?beat=0 the picture is the old one: it is just gone
  // barbed wire: the arm on every post, three strands, and the barbs
  const nb = S.barb ? Math.ceil(total * 3) + 60 : 0, arms = S.barb && inst(new THREE.CylinderGeometry(0.6, 1, 1, 6), zinc, n), strands = S.barb && inst(cyl8, zinc, f.bays.length * 12 + 12, false);
  const spikes = S.barb && inst(K.glue([0, 1, 2].map((k) => new THREE.BoxGeometry(0.012, 0.16, 0.012).rotateZ(k * Math.PI / 3).rotateY(k * 0.9))), zinc, nb, false);
  /** Where strand k sits on a post's arm: out and up at 45 degrees, away from the yard. hung: it was never clipped. */
  const armAt = (p, k, hung = false) => { const sd = f.sides[sideOf(f, p)], d = 0.26 + 0.29 * k, a = postPoint(f, p, S.height + p.high / 12 - 0.1); return new V3(a[0] - sd.nx * (d + (hung ? 0.25 : 0)), a[1] + (hung ? -0.5 - 0.35 * k : d), a[2] - sd.nz * (d + (hung ? 0.25 : 0))); };
  function drawBarb(pass) {
    let ia = 0, i = 0, j = 0; for (const p of f.posts) { if (!p.cap || p.state !== 'set') continue; const a = armAt(p, 0), b = armAt(p, 2).add(new V3().subVectors(armAt(p, 2), a).multiplyScalar(0.12)); a.sub(new V3().subVectors(b, a).multiplyScalar(0.35)); pipe(arms, ia++, a, b, 0.055); }
    const span = (a, b, sag) => { let q = a; for (let k = 1; k <= 4; k++) { const t = k / 4, w = new V3().lerpVectors(a, b, t); w.y -= sag * 4 * t * (1 - t); pipe(strands, i++, q, w, 0.014); const L = q.distanceTo(w), m = Math.max(1, Math.round(L / 1.1)); for (let h = 0; h < m && j < nb; h++) { A.lerpVectors(q, w, (h + 0.5) / m); Q.setFromAxisAngle(UP, Math.atan2(b.x - a.x, b.z - a.z) + h); spikes.setMatrixAt(j++, M4.compose(A, Q, Sc.set(1, 1, 1))); } q = w; } };
    for (const run of f.runs) { const B = run.barb; if (!B?.q.length) continue; const P = run.posts.map((id) => f.posts[id]); if (B.rev) P.reverse();
      for (let e = 0; e < P.length - 1; e++) for (let k = 0; k < 3; k++) { const a = B.q[e * 3 + k], b = B.q[e * 3 + 3 + k]; if (a === undefined) continue;
        if (b !== undefined) span(armAt(P[e], k, !(a > 0)), armAt(P[e + 1], k, !(b > 0)), 0.05 + 0.5 * (1 - Math.min(a, b)));
        else if (pass?.kind === 'barb' && pass.run === run) { const [x, z] = pass.lane.at(Math.max(pass.hand, 0.3), pass.lane.st * 0.9); span(armAt(P[e], k, !(a > 0)), new V3(x, 4.2 + k * 0.12, z), 0.5); } } }
    arms.count = ia; strands.count = i; spikes.count = j; flush(arms, strands, spikes);
  }
  // Holes
  const disc = new THREE.CircleGeometry(1.64, 36); disc.rotateX(-Math.PI / 2);
  const hA = new THREE.InstancedBufferAttribute(new Float32Array((n + 40) * 4), 4), hD = new THREE.InstancedBufferAttribute(new Float32Array((n + 40) * 3), 3);
  disc.setAttribute('aHole', hA); disc.setAttribute('aDirt', hD);
  const STRAY = 40;                                          // holes nobody asked for, and the scars of the ones filled in
  const holes = inst(disc, K.holeMaterial(), n + STRAY, false); holes.receiveShadow = false; holes.renderOrder = 1;
  f.posts.forEach((p, i) => { col.set(p.ground.dirt || '#6b4a2c'); heaps.setColorAt(i, col); hD.setXYZ(i, col.r, col.g, col.b); }); for (let i = n; i < n + STRAY; i++) heaps.setColorAt(i, col);

  // ── paint on the grass, the string, the stakes ──
  const flat = new THREE.PlaneGeometry(1, 1); flat.rotateX(-Math.PI / 2);
  // Each layer flat on the grass has its own place in the order. Without one they are sorted by how far off the middle of the whole layer is, and that changes as the camera turns:
  // a sand patch was drawn over the paint one moment and under it the next. Bottom to top: patches, paint, tire marks (0, view/marks.js), shade (1), holes, mud (2 and up).
  const ORDER = { patch: -9, paint: -5, hole: 1.5 }; holes.renderOrder = ORDER.hole;
  const decal = (map, color, opacity, count, lift, order) => { const m = new THREE.InstancedMesh(flat, dress(new THREE.MeshLambertMaterial({ map, color, transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: lift })), Math.max(1, count)); m.count = 0; m.renderOrder = order; m.receiveShadow = true; m.frustumCulled = false; root.add(m); return m; };
  const lay = (m, x, z, sx, sz, rot, y = 0.02) => m.setMatrixAt(m.count++, M4.compose(A.set(x, y, z), Q.setFromAxisAngle(UP, rot), Sc.set(sx, 1, sz)));
  const paint = decal(K.splat(R, { spots: 46, hard: 0.9 }), '#ff5a1c', 0.95, n * 2, -2, ORDER.paint);
  for (const p of f.posts) { if (p.terminal && !p.slight) { lay(paint, p.x, p.z, 1.9, 0.42, 0.78, 0.025); lay(paint, p.x, p.z, 1.9, 0.42, -0.78, 0.026); } else lay(paint, p.x, p.z, S.farm ? 0.45 : 0.75, S.farm ? 0.45 : 0.75, R.range(0, 6), 0.025); }
  const pink = new THREE.MeshBasicMaterial({ color: '#ff3d8b', side: THREE.DoubleSide }), strings = [], string = { visible: true };
    for (const sd of f.sides) { const P = [], I = []; let k = 0;
      const o = rt + 0.07, e = 2.2, a = [sd.ax - sd.nx * o - sd.ux * e, sd.az - sd.nz * o - sd.uz * e], b = [sd.bx - sd.nx * o + sd.ux * e, sd.bz - sd.nz * o + sd.uz * e];
      for (const q of [a, b]) { stakes.setMatrixAt(stakes.count++, M4.compose(A.set(q[0], 0.5, q[1]), Q.setFromAxisAngle(UP, Math.atan2(sd.ux, sd.uz)), Sc.set(1, 1.15, 1))); }
      for (const [dx, dy] of [[0, 0.011], [0.011, 0]]) { const x = sd.nx * dx, z = sd.nz * dx; P.push(a[0] - x, 0.8 - dy, a[1] - z, a[0] + x, 0.8 + dy, a[1] + z, b[0] - x, 0.8 - dy, b[1] - z, b[0] + x, 0.8 + dy, b[1] + z); I.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); k += 4; }
      if (hasRise()) { const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 5), Q0 = P.splice(0); I.length = k = 0; for (let h = 0; h < Q0.length; h += 12) for (let i = 0; i < n; i++) { for (const t of [i / n, (i + 1) / n]) for (const c of [0, 3]) for (let j = 0; j < 3; j++) P.push(Q0[h + c + j] + (Q0[h + c + 6 + j] - Q0[h + c + j]) * t); I.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); k += 4; } }      // on a hill the string is pulled over the ground, in short pieces
      const g = new THREE.BufferGeometry(), m = new THREE.Mesh(g, pink); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); m.frustumCulled = false; root.add(m); strings.push(m);
    }
  // ── what the ground is telling you ──
  const said = []; let spots = null; function soilView() {
    for (const m of said.splice(0)) { m.removeFromParent(); m.dispose?.(); } if (!ground) return;
    const by = (k) => ground.clues.filter((c) => c.kind === k), map = spots ||= K.splat(R, { spots: 90, hard: 0.35, size: 256 }), was = new Set(root.children);
    for (const [k, color, op, off] of [['lush', '#2f6a1c', 0.85, 0.012], ['bare', '#7d6142', 0.9, 0.013], ['pale', '#dcc391', 0.8, 0.014], ['clay', '#b0683a', 0.8, 0.0135], ['puddle', '#55666c', 0.9, 0.016]]) { const L = by(k), m = decal(map, color, op, L.length, -1, ORDER.patch + off); for (const c of L) lay(m, c.x, c.z, c.r * 2.4, c.r * 1.9, c.rot, off); }
    const st = by('stones'), g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = 0.86 + 0.28 * Math.abs(Math.sin(p.getX(i) * 7 + p.getY(i) * 11 + p.getZ(i) * 5)); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k); } g.computeVertexNormals();
    const m = inst(g, std({ color: '#ffffff', metalness: 0, roughness: 0.95, flatShading: true }), st.length); st.forEach((c, i) => { m.setMatrixAt(i, M4.compose(A.set(c.x, c.r * 0.12, c.z), Q.setFromAxisAngle(UP, c.rot), Sc.set(c.r, c.r * 0.55, c.r * 0.8))); m.setColorAt(i, col.setHSL(0.09, 0.06, 0.2 + 0.14 * ((i * 37) % 10) / 10)); }); m.count = st.length;
    const rt2 = by('roots'), tor = new THREE.TorusGeometry(1, 0.055, 6, 18, 2.4); tor.rotateZ((Math.PI - 2.4) / 2); tor.scale(1, 0.16, 1);
    const w = inst(tor, std({ color: '#6f573d', metalness: 0, roughness: 1 }), rt2.length); rt2.forEach((c, i) => w.setMatrixAt(i, M4.compose(A.set(c.x, -0.06, c.z), Q.setFromAxisAngle(UP, c.rot), Sc.set(c.r, c.r * 0.75, c.r * 1.2)))); w.count = rt2.length;
    // bare clay dries and cracks, and at every paint mark the grass is scuffed off: there he sees what he is going to dig in
    const cl = by('clay'), cr = decal(K.cracks(R), '#4e2816', 0.85, cl.length, -1, ORDER.patch + 0.0145); for (const c of cl) lay(cr, c.x, c.z, c.r * 1.5, c.r * 1.3, c.rot, 0.0145);
    const L = f.posts.filter((p) => !p.plate && p.ground && p.ground.word), sc = decal(map, '#ffffff', 0.95, L.length, -1, ORDER.patch + 0.02); L.forEach((p, i) => { lay(sc, p.mx ?? p.x, p.mz ?? p.z, 2.6, 2.6, p.id * 2.4, 0.018); sc.setColorAt(i, col.set(p.ground.dirt)); });
    for (const m of root.children) if (!was.has(m)) said.push(m);
  }
  soilView();

  // ── mesh, one sheet per run ──
  const meshMat = K.meshMaterial(dress, { black: S.colour === 'black', wire: S.wire }), shadeMat = K.meshShadowMaterial(S.wire); if (worn) meshMat.color.set('#8a8172');
  const sheets = f.runs.filter((r) => !r.gate && r.mesh && !r.farm).map((run) => {
    const nu = Math.max(2, Math.ceil(run.len / GU)), g = new THREE.BufferGeometry(), N = (nu + 1) * (GV + 1), uv = new Float32Array(N * 2), I = [];
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= GV; j++) { const k = i * (GV + 1) + j; uv[k * 2] = i / nu * run.len; uv[k * 2 + 1] = (1 - j / GV) * S.height; if (i < nu && j < GV) I.push(k, k + 1, k + GV + 1, k + 1, k + GV + 2, k + GV + 1); }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(N * 3), 3)); g.setIndex(I);
    const sh = new THREE.Mesh(g, shadeMat), m = new THREE.Mesh(g, meshMat); m.frustumCulled = sh.frustumCulled = false; m.renderOrder = 5; sh.renderOrder = 2; m.visible = sh.visible = false; root.add(sh, m);
    return { run, nu, g, m, sh, sig: '' };
  });
  const drawSheet = (o) => {
    const M = o.run.mesh, on = M.state !== 'none' && (M.state !== 'rolling' || M.rolled > 0.3); o.m.visible = o.sh.visible = on; if (!on) return;
    const still = M.state === 'tight' && f.t - M.snapT > 3 && !o.run.bays.some((i) => f.bays[i].out), sig = still ? o.run.bays.map((i) => f.bays[i].ties.join()).join() + M.T : ''; if (still && sig === o.sig && M.T > 0.93) return; o.sig = sig;
    const p = o.g.attributes.position.array, uv = o.g.attributes.uv, reach = M.state === 'rolling' ? M.rolled : o.run.len;
    for (let i = 0; i <= o.nu; i++) for (let j = 0; j <= GV; j++) { const k = i * (GV + 1) + j; meshPoint(f, o.run, i / o.nu, j / GV, p, k * 3); uv.array[k * 2] = i / o.nu * reach; }
    o.g.attributes.position.needsUpdate = true; uv.needsUpdate = true; o.g.computeVertexNormals();
  };
  // The roll you push, the two flat bars, and the come-along.
  const rollMat = std(S.colour === 'black' ? { color: '#26292b', metalness: 0.2, roughness: 0.6 } : worn ? { color: '#8e8273', metalness: 0.35, roughness: 0.8 } : { color: '#9aa3aa', metalness: 0.55, roughness: 0.6 });
  { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const dark = S.colour === 'black'; x.fillStyle = dark ? '#0d0f10' : '#4c5358'; x.fillRect(0, 0, 64, 64); x.strokeStyle = dark ? '#34393d' : '#dfe5e9';      /* the wire on the roll has the fence's colour */ x.lineWidth = 7; for (let i = -1; i < 3; i++) { x.beginPath(); x.moveTo(i * 32 - 32, 64); x.lineTo(i * 32 + 32, 0); x.moveTo(i * 32 - 32, 0); x.lineTo(i * 32 + 32, 64); x.stroke(); } const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(14, 14); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; rollMat.map = t; rollMat.color.set('#ffffff'); }
  const roll = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 28), rollMat); roll.castShadow = true; roll.visible = false; root.add(roll);
  const barGeo = new THREE.BoxGeometry(0.07, 1, 0.025), bars = inst(barGeo, zinc, f.runs.length * 2);
  const red = std({ color: '#c8321f', metalness: 0.3, roughness: 0.5 }), puller = new THREE.Group(), body = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.22, 0.2), red), handle = new THREE.Group(), hb = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.7, 8), zinc), gripM = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.45, 8), red);
  hb.position.y = 0.85; gripM.position.y = 1.55; handle.add(hb, gripM); puller.add(body, handle); body.castShadow = hb.castShadow = true; puller.visible = false; root.add(puller);
  // out of the kit: hooked to the end post, its handle ratchets with the pull, the cable runs to the stretcher bar
  const come = { on: false, handle: null, spool: null, cable: null, pull: null }, rigUp = () => { const N = RUST.has('winch') && bits('come-along-rusty', ['pull']) ? 'come-along-rusty' : 'come-along', lv = lookOf('winch') || 0, skin = lv || null, put = (g) => { const m = new THREE.Mesh(g, mats[SKINS[lv].mat || 'cloth']); m.castShadow = true; return m; }, b = whole(N, { not: ['handle', 'spool', 'cable', 'pull'], key: 'body', skin }); if (!b) return; puller.clear(); puller.add(put(b)); for (const n of ['handle', 'spool', 'cable', 'pull']) { const m = come[n] = put(bits(N, [n], { skin })); m.position.set(...spot(N, n)); m.userData.at = m.position.toArray(); puller.add(m); } come.on = true; come.grip = new V3(...(spot(N, 'grip') || [0.77, 1.4, 0])).sub(come.handle.position); }, offKit = whenKit(rigUp), offRust = onRust(() => { if (kitHere()) rigUp(); });
  const cable = inst(cyl8, zinc, 6, false);

  // ── gate leaves ──
  // A drive gate is two leaves, one on each gate post. At the shop they are welded frames (an upright in the middle, a brace corner to corner) with the barbed wire carried across the top.
  const wireMat = S.barb ? std({ color: '#8d959b', metalness: 0.6, roughness: 0.5 }) : null;
  const slider = f.slide === undefined ? null : makeSlideView({ root, fence: f, run: f.runs[f.slide], steel, zinc, meshMat, wire: wireMat });
  const leaves = f.runs.filter((r) => r.gate && !r.leaf.slide && !r.leaf.pool && !r.leaf.wood && !r.leaf.temp && !r.leaf.farm).map((run) => {
    const two = !!run.leaf.double, full = run.len - rt * 2 - 0.22, W = two ? full / 2 - 0.07 : full, H = S.height - 0.35, g = new THREE.Group(), r = 0.066, welded = !!S.barb || S.height > 6.5;
    const leaf = (latched) => {
      const q = new THREE.Group(), bar = (x0, y0, x1, y1, rad = r, mat = steel) => { const m = new THREE.Mesh(cyl, mat); const a = new V3(x0, y0, 0), b = new V3(x1, y1, 0); C.subVectors(b, a); const L = C.length(); m.position.copy(a).add(b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(UP, C.normalize()); m.scale.set(rad, L, rad); m.castShadow = true; q.add(m); return m; };
      bar(0, 0, 0, H); bar(W, 0, W, H); bar(-r, 0, W + r, 0); bar(-r, H, W + r, H); bar(0, H * 0.5, W, H * 0.5, r * 0.8);
      if (welded && W > 6.5) { bar(W / 2, 0, W / 2, H, r * 0.8); bar(0.1, 0.1, W - 0.1, H - 0.1, r * 0.32); }
      if (S.barb) { bar(0, H, 0, H + 1.05, r * 0.8); bar(W, H, W, H + 1.05, r * 0.8); for (let k = 1; k <= S.barb; k++) bar(0, H + k * 0.33, W, H + k * 0.33, 0.014, wireMat).castShadow = false; }
      const pl = new THREE.PlaneGeometry(W, H), u = pl.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * W, u.getY(i) * H); pl.translate(W / 2, H / 2, 0.05); const m = new THREE.Mesh(pl, meshMat); m.renderOrder = 5; q.add(m);
      for (const y of [H * 0.16, H * 0.84]) { const h = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.2, 0.2), zinc); h.position.set(-0.12, y, 0); h.castShadow = true; q.add(h); }
      if (latched) { const latch = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.1, 0.22), zinc); latch.position.set(W + 0.12, H * 0.58, 0); q.add(latch); } else bar(W - 0.22, -0.2, W - 0.22, H * 0.46, 0.03, zinc);      // the second leaf gets the drop rod
      g.add(q); return q;
    };
    const A = leaf(true), B = two ? leaf(false) : null, pins = [0, 1, 2, 3].slice(0, two ? 4 : 2).map(() => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.17, 0.3), zinc); m.castShadow = true; m.visible = false; root.add(m); return m; });      // the hinges on the gate posts: on before the leaf is
    g.visible = false; root.add(g); return { run, g, W, H, A, B, full, pins };
  });
  const drawLeaf = ({ run, g, W, A, B, full, pins }, player) => {
    const L = run.leaf, p = f.posts[run.posts[0]], sd = f.sides[run.side], on = L.state !== 'none'; g.visible = on;
    pins.forEach((m, i) => { const y = on ? L[i % 2 ? 'py1' : 'py0'] : null; m.visible = y != null; if (!m.visible) return; const far = i > 1, q = postPoint(f, far ? f.posts[run.posts[1]] : p, y), d = (rt + 0.06) * (far ? -1 : 1); m.position.set(q[0] + sd.ux * d, y, q[2] + sd.uz * d); m.rotation.y = Math.atan2(-sd.uz, sd.ux); });
    if (!on) return;
    const swing = L.state === 'shut' || L.state === 'hung' ? L.swing : 1, rot = Math.atan2(-sd.uz, sd.ux), inS = sd.uz * sd.nx - sd.ux * sd.nz > 0 ? 1 : -1;
    const a = postPoint(f, p, 0.3), hung = L.state === 'hung' || L.state === 'shut', age = (f.t || 0) - (L.hit ?? -99), shake = age > 0 && age < 0.8 ? Math.sin(age * 50) * 0.03 * Math.exp(-age * 6) : 0;
    const y = hung ? 0.22 : 0.15 + 0.0 + L.lift * 0.32 - (L.state === 'carried' ? 0 : 0.0), th = inS * (swing * 1.35 + shake), split = B && (hung || L.state === 'lift');
    g.position.set(a[0] + sd.ux * (rt + 0.2), y, a[2] + sd.uz * (rt + 0.2)); g.rotation.set(0, rot + (split ? 0 : th), -(hung ? (L.sag || 0) * 0.006 : 0), 'YXZ');
    if (B) { A.rotation.y = split ? th : 0; B.position.set(full, 0, 0); B.rotation.y = Math.PI - (split ? th : 0); }
    if (L.state === 'carried' && player) { const c = Math.cos(g.rotation.y), s = Math.sin(g.rotation.y), w = B ? full : W; const o = -0.9 * (L.from || 1); g.position.set(player.x - c * w * 0.5 + sd.nx * o, 0.9, player.z + s * w * 0.5 + sd.nz * o); }
  };

  const panels = S.panel ? createPanelView({ root, fence: f, steel, zinc }) : S.wood ? createWoodView({ root, fence: f, std }) : S.temp ? createTempView({ root, fence: f, steel, zinc }) : S.farm ? createFarmView({ root, fence: f, steel, zinc, std, dress, winch: { puller, handle, come } }) : null;      // V5: ornamental posts, plates, panels, the pool gate. Wood: fence/woodview.js. Temp: fence/tempview.js. Farm: fence/farmview.js
  const badOnes = S.temp || kept ? null : makeBadView({ root, fence: f });
  const tmp = [0, 0, 0], va = new V3(), vb = new V3(); let time = 0;
  const driven = makeDrivenLook(root, f);                    // T-posts and wood posts that are driven (fence/driven.js)
  const steelUp = (p, i) => {                                // one post and its cap
    const other = !S.farm && driven.put(p);
    const r = odOf(f, p) / 2, up = p.state === 'post' || p.state === 'set', drop = p.driven ? 0 : (p.drop || 0) * 3.2;
    if (!up || other || S.panel || S.wood || S.temp || S.farm) {
      if (lying(p) && !S.panel && !S.wood && !S.temp && !S.farm) { const [e, g] = lyingAt(f, p, topH(f, p) + depthOf(f, p)); pipe(posts, i, va.set(e[0], r + 0.04, e[1]), vb.set(g[0], r + 0.04, g[1]), r); } else { M4.makeScale(0, 0, 0); posts.setMatrixAt(i, M4); }
      M4.makeScale(0, 0, 0); loops.setMatrixAt(i, M4); domes.setMatrixAt(i, M4); return; }
    const h = topH(f, p), a = postPoint(f, p, -0.4), b = postPoint(f, p, h); va.set(a[0], a[1] + drop, a[2]); vb.set(b[0], b[1] + drop, b[2]); pipe(posts, i, va, vb, r);
    const q = Q.clone(), sd = f.sides[p.sd], yaw = new THREE.Quaternion().setFromAxisAngle(UP, p.half ?? Math.atan2(sd.ux, sd.uz));      // at a bend: half way between the two sides
    if (p.cap && (!p.terminal || p.slight) && !(p.tall > 1)) { loops.setMatrixAt(i, M4.compose(A.set(b[0], railH(f, p) - rr * 1.05 - rl * 0.35, b[2]), q.multiply(yaw), Sc.set(r, rl, r))); domes.setMatrixAt(i, M4.makeScale(0, 0, 0)); }
    else if (p.cap) { domes.setMatrixAt(i, M4.compose(A.copy(vb), q, Sc.set(r, r, r))); loops.setMatrixAt(i, M4.makeScale(0, 0, 0)); }
    else { M4.makeScale(0, 0, 0); loops.setMatrixAt(i, M4); domes.setMatrixAt(i, M4); }
  };
  /** How far off the middle of the posts the bottom wire runs. */
  const wireOff = (run) => (run.tiers > 1 ? odOf(f, f.posts[run.posts[0]]) / 2 : rl) * 1.1;
  const flush = (...ms) => { for (const m of ms) { m.instanceMatrix.needsUpdate = true; } };

  const DIRT = {}; for (const p of f.posts) DIRT[p.ground.soil] = p.ground.dirt; let strayN = -1;
  /** others: what the one you work with is doing, { pass, player }, and all: everybody else who is at work, like it. */
  function update(dt, { player = null, pass: mine = null, others = null } = {}) {
    time += dt; badOnes?.update(dt); for (const P of [mine, ...(others?.all || []).map((o) => o.pass)]) if (P?.kind === 'set' && P.side) for (const id of P.side.posts) f.posts[id].laid = true;      // the posts are laid out along the line
    f.posts.forEach((p, i) => {
      steelUp(p, i); const h = p.hole, sd = f.sides[p.sd ?? 0], rad = holeOf(f, p);
      if (h && h.depth > 0.02) {
        const r = rad * (1 + 0.5 * h.wide), full = clamp(p.fill), x = h.x, z = h.z;
        holes.setMatrixAt(i, M4.compose(A.set(x, 0.045, z), Q.identity(), Sc.set(r, 1, r))); if (full > 0.02 && p.state !== 'set') p.wet = 1; hA.setXYZW(i, 1 * r, Math.max(0.03, h.depth * (1 - full)), i, full > 0.02 && !S.farm ? 2 + (p.wet ?? 1) : p.ground.soil === 'wet' ? 1 : 0);      // 2..3: concrete in it, dark wet to pale dry
        p.rake = clamp((p.rake || 0) + (p.tied != null ? dt * 0.5 : 0)); const used = (p.state === 'set' ? 0.62 : 1) * (1 - 0.9 * p.rake), pile = clamp(h.pile / 3.2, 0, 1.5) * used * (p.tall > 1 ? p.tall : 1), sx = 0.35 + 1.0 * Math.sqrt(pile);     // heap on the string side, off the working lane
        heaps.setMatrixAt(i, M4.compose(A.set(x - sd.nx * (r + sx * 0.82) + sd.ux * 0.35, 0.0, z - sd.nz * (r + sx * 0.82) + sd.uz * 0.35), Q.setFromAxisAngle(UP, i * 2.1), Sc.set(sx, 0.25 + 0.85 * pile, sx * 0.9)));
        if (full > 0.02) {
          const over = Math.max(0, p.fill - 1.05), cr = r * (0.98 + over * 1.6), y = p.fill < 1 ? -h.depth * (1 - full) * 0.35 : 0.02; p.wet = p.state === 'set' ? Math.max(0, (p.wet ?? 1) - dt / 25) : 1;
          collars.setMatrixAt(i, M4.compose(A.set(x, y, z), Q.identity(), Sc.set(cr, 0.05 + 0.13 * clamp((p.fill - 0.85) / 0.2) + over * 0.3, cr))); collars.setColorAt(i, S.farm ? col.set(p.ground.dirt || '#6b4a2c').multiplyScalar(p.state === 'set' ? 0.6 : 0.85) : col.set('#b9b6ad').lerp(new THREE.Color('#77756e'), p.wet));
        } else collars.setMatrixAt(i, M4.makeScale(0, 0, 0));
      } else { M4.makeScale(0, 0, 0); holes.setMatrixAt(i, M4); heaps.setMatrixAt(i, M4); collars.setMatrixAt(i, M4); }
    });
    for (let j = 0; j < STRAY; j++) {
      const h = f.strays[j], i = n + j; if (!h || (h.depth < 0.05 && !h.filled)) { M4.makeScale(0, 0, 0); holes.setMatrixAt(i, M4); heaps.setMatrixAt(i, M4); continue; }
      const c = DIRT[h.soil] || '#6b4a2c', r = S.hole.line * (1 + 0.5 * (h.wide || 0)), open = h.depth > 0.05, pile = clamp((h.pile || 0) / 3.2, 0, 1.5), sx = 0.35 + Math.sqrt(pile); col.set(c); heaps.setColorAt(i, col); hD.setXYZ(i, col.r, col.g, col.b);
      holes.setMatrixAt(i, open ? M4.compose(A.set(h.x, 0.045, h.z), Q.identity(), Sc.set(r, 1, r)) : M4.makeScale(0, 0, 0)); hA.setXYZW(i, r, Math.max(0.03, h.depth), i, h.soil === 'wet' ? 1 : 0);
      heaps.setMatrixAt(i, open ? M4.compose(A.set(h.x + r + sx * 0.82, 0, h.z), Q.setFromAxisAngle(UP, j * 2.1), Sc.set(sx, 0.25 + 0.85 * pile, sx * 0.9)) : M4.compose(A.set(h.x, -0.02, h.z), Q.setFromAxisAngle(UP, j * 2.1), Sc.set(0.8, 0.3, 0.75)));
    }
    if (f.strays.length !== strayN) { strayN = f.strays.length; heaps.instanceColor.needsUpdate = hD.needsUpdate = true; }
    for (const m of [posts, loops, domes, collars]) m.count = n; holes.count = heaps.count = n + Math.min(STRAY, f.strays.length); hA.needsUpdate = true; if (collars.instanceColor) collars.instanceColor.needsUpdate = true;

    let ir = 0, is = 0, iw = 0, it = 0, ib = 0, iu = 0, ie = 0;
    if (f.tall || f.slide !== undefined) for (const p of f.posts) if (p.brace === 1 && p.state === 'set') { const sd = f.sides[p.sd], a = postPoint(f, p, 7), s = faceOf(f); for (const [x, z] of [[-sd.nx * s, -sd.nz * s], [sd.ux, sd.uz]]) pipe(rails, ir++, va.set(...a), vb.set(p.x + x * 5.5, 0.05, p.z + z * 5.5), 0.07); }      // braced till the concrete has set (fence/tall.js)
    held.count = cable.count = 0; roll.visible = false; puller.visible = false;
    for (const run of f.runs) {
      if (run.gate || !run.rail) continue;
      const pass = mine?.run === run ? mine : others?.all?.find((o) => o.pass.run === run)?.pass || null;
      const sd0 = f.sides[run.side], flip = -faceOf(f), sd = flip > 0 ? sd0 : { ...sd0, nx: -sd0.nx, nz: -sd0.nz }, Y0 = lowOf(f, run), Y1 = highOf(f, run), T = run.rail, P0 = f.posts[run.posts[0]], P1 = f.posts[run.posts[run.posts.length - 1]], M = run.mesh;
      // top rail
      const rv = T.rev, sA = (s) => (rv ? run.len - s : s), sU = rv ? -1 : 1;       // it may have gone in from the far end
      for (const st of T.sticks) {
        if (offcuts && st === T.sticks[T.sticks.length - 1] && !(st.home && st.over > 0)) offcuts[st.home ? 'fell' : 'forget'](run);
        if (!st.home) continue; const age = f.t - st.hit, shove = age < 0.12 ? (1 - age / 0.12) * 0.7 : 0, ring = age < 0.6 ? Math.sin(age * 60) * 0.05 * Math.exp(-age * 7) : 0, s0 = st.s0 + (st.s0 < 0.1 && !(rv ? P1 : P0).slight ? rt : 0), s1 = st.s1 - (st.over > 0 ? 0.9 : st.s1 > run.len - 0.1 && !(rv ? P0 : P1).slight ? rt : 0), k = Math.max(1, Math.round((s1 - s0) / SEG));
        for (let i = 0; i < k; i++) { const a = V(railAt(f, run, sA(s0 + (s1 - s0) * i / k))), b = V(railAt(f, run, sA(s0 + (s1 - s0) * (i + 1) / k))); for (const q of [a, b]) { q.x += sd.ux * shove * sU; q.z += sd.uz * shove * sU; } a.y += ring * Math.sin(Math.PI * i / k); b.y += ring * Math.sin(Math.PI * (i + 1) / k); C.subVectors(b, a).normalize().multiplyScalar(0.02); pipe(rails, ir++, a.sub(C.clone()), b.add(C), rr); }
        if (st.over > 0) { const e = V(railAt(f, run, sA(run.len))), o = rt + rr * 1.2, u = [sd.ux * sU, sd.uz * sU]; const p = new V3(e.x - u[0] * 0.9 + sd.nx * o * 0.55, e.y, e.z - u[1] * 0.9 + sd.nz * o * 0.55), q = new V3(e.x + u[0] * st.over + sd.nx * o * 1.1, e.y - 0.02, e.z + u[1] * st.over + sd.nz * o * 1.1); pipe(rails, ir++, p, q, rr); offcuts?.see(run, p.clone().lerp(q, 0.9 / (0.9 + st.over)), q); }      // too long: it lies beside the post until the saw has been through it
        if (st.s0 > 0.1) { const a = V(railAt(f, run, sA(st.s0 - 0.06))), b = V(railAt(f, run, sA(st.s0 + 0.06))); pipe(sleeves, is++, a, b, rr * 1.1); }
      }
      // rail ends and bands on the terminals
      [P0, P1].forEach((p, e) => {
        if (!p.cap) return; const sg = e ? -1 : 1, has = (rv ? !e : e) ? T.to >= run.len - 0.1 : T.to > 0; if (!has) return;
        if (p.slight) { if (p.sd === sd0.i) { const h = S.height * 0.55, u = postPoint(f, p, h - 0.05), w = postPoint(f, p, h + 0.05); pipe(bands, ib++, va.set(...u), vb.set(...w), rl * 1.14); } return; }      // a slight bend: the rail runs through the loop cap, and one band holds the mesh there
        const rp = odOf(f, p) / 2, a = run.tiers > 1 ? railAt(f, run, e ? run.len : 0) : postPoint(f, p, railH(f, p)), b = railAt(f, run, e ? run.len - 0.42 : 0.42); pipe(bands, ib++, va.set(a[0] + sd.ux * sg * rp * 0.9, a[1], a[2] + sd.uz * sg * rp * 0.9), vb.set(...b), rr * 1.28);
        const bent = !!p.bend, up = bent ? (e ? -0.5 : 0.5) * BEND.band * 2 : 0; if (bent) { const o = rp + BEND.cup, x = a[0] + sd.ux * sg * o, z = a[2] + sd.uz * sg * o; pipe(bands, ib++, va.set(x, a[1] - 0.15, z), vb.set(x, a[1] + 0.15, z), rr * 0.75); }      // not square: the cup swivels on a pin, and the bands of the two sides sit one over the other, their ears bent to the angle
        const band = (h, tall) => { h += up; if (bent) { const m = postPoint(f, p, h), o = rp * 1.1 + 0.1; ears.setMatrixAt(ie++, M4.compose(A.set(m[0] + sd.ux * sg * o - sd.nx * rp * 0.75, m[1], m[2] + sd.uz * sg * o - sd.nz * rp * 0.75), Q.setFromAxisAngle(UP, Math.atan2(-sd.uz, sd.ux)), Sc.set(0.26, tall * 1.1, 0.035))); } const u = postPoint(f, p, h - tall / 2), w = postPoint(f, p, h + tall / 2); pipe(bands, ib++, va.set(...u), vb.set(...w), rp * 1.1); };
        band(railH(f, p, run.up), 0.1); if (M.state !== 'none' && (e === (M.from ? 1 : 0) || M.state === 'snap' || M.state === 'tight')) for (let h = 1; h < S.height - 0.4; h += 1) band(Y0 + h, 0.075);
      });
      // bottom tension wire
      if (run.up) { /* no bottom wire: it goes on the rail under it */ } else if (T.wire > 0.2 && rv) run.posts.slice(1).forEach((id, j) => {
        const lo = Math.max(run.at[j], run.len - T.wire), hi = run.at[j + 1]; if (lo >= hi) return; const a = postPoint(f, f.posts[run.posts[j]], 0.2), b = postPoint(f, f.posts[id], 0.2), k = (lo - run.at[j]) / (hi - run.at[j]), o = wireOff(run);
        pipe(wires, iw++, va.set(a[0] + (b[0] - a[0]) * k - sd.nx * o, 0.2, a[2] + (b[2] - a[2]) * k - sd.nz * o), vb.set(b[0] - sd.nx * o, 0.2, b[2] - sd.nz * o), 0.0135);
      });
      else if (T.wire > 0.2) run.posts.slice(1).forEach((id, j) => {
        const s0 = run.at[j], s1 = Math.min(run.at[j + 1], T.wire); if (s1 <= s0) return; const a = postPoint(f, f.posts[run.posts[j]], 0.2), b = postPoint(f, f.posts[id], 0.2), k = (s1 - s0) / (run.at[j + 1] - s0);
        const o = wireOff(run); pipe(wires, iw++, va.set(a[0] - sd.nx * o, 0.2, a[2] - sd.nz * o), vb.set(a[0] + (b[0] - a[0]) * k - sd.nx * o, k < 1 ? 0.2 + 0.5 * (1 - k) * 0 : 0.2, a[2] + (b[2] - a[2]) * k - sd.nz * o), 0.0135);
      });
      // the stick in your hands
      if (T.held > 0 && pass?.run === run && pass.kind === 'rail') {
        const st = T.sticks[T.held], far = clamp((st.s0 - pass.hand) / 10), s0 = st.s0 + st.gap + 0.1; if (pass.beat && st.s0 - pass.hand < 11) { const y = Y1 - 0.25 - far * 1.6, off = 0.15 + far * 1.0, at = (s, yy) => { const [x, z] = runPoint(f, run, sA(s)); return new V3(x + sd.nx * off, yy, z + sd.nz * off); }; pipe(held, held.count++, at(s0, y + Math.sin(time * 9) * 0.03), at(s0 + (st.s1 - st.s0) + (st.over || 0), y - 0.1 + Math.sin(time * 9 + 1) * 0.09), rr); }
      }
      // ties
      run.bays.forEach((id, j) => {
        const b = f.bays[id], k = b.ties.length + 1, yaw = Math.atan2(sd.ux, sd.uz);
        b.ties.forEach((q, i) => {
          if (!(q > 0)) return; const s = run.at[j] + b.len * (i + 1) / k, a = railAt(f, run, s), r = rr * 1.32;
          ties.setMatrixAt(it++, M4.compose(A.set(a[0] - sd.nx * 0.03, a[1] - 0.015, a[2] - sd.nz * 0.03), Q.setFromAxisAngle(UP, yaw + (1 - q) * 0.9), Sc.set(r * 1.15, r, 1 * 0.1)));
        });
      });
      for (const id of run.posts) { const p = f.posts[id]; const nt = run.up ? p.tu?.[run.up - 1] : p.ties, big = p.tall > 1 ? odOf(f, p) / 2 : rl; if ((p.terminal && !p.slight) || !nt) continue; for (let i = 1; i <= nt; i++) { const a = postPoint(f, p, Y0 + S.height * (1 - i / 5.4)); ties.setMatrixAt(it++, M4.compose(A.set(a[0] - sd.nx * 0.02, a[1], a[2] - sd.nz * 0.02), Q.setFromAxisAngle(C.set(1, 0, 0), Math.PI / 2), Sc.set(big * 1.25, big * 1.25, 0.1))); } }
      // hog rings round the bottom wire (fence/passes/rings.js), in the order they went on
      if (run.ringQ?.length) {
        let i = 0; const J = run.bays.map((_, j) => j), yaw = Math.atan2(sd.ux, sd.uz); if (run.ringRev) J.reverse();
        for (const j of J) { const m = ringsIn(run.at[j + 1] - run.at[j]), a = postPoint(f, f.posts[run.posts[j]], Y0 + 0.2), c = postPoint(f, f.posts[run.posts[j + 1]], Y0 + 0.2); for (let k = 0; k < m; k++) { const q = run.ringQ[i++]; if (!(q > 0)) continue; const e = (run.ringRev ? m - 1 - k + 0.5 : k + 0.5) / m, o = wireOff(run); ties.setMatrixAt(it++, M4.compose(A.set(a[0] + (c[0] - a[0]) * e - sd.nx * o, run.up ? Y0 - 0.07 : 0.215, a[2] + (c[2] - a[2]) * e - sd.nz * o), Q.setFromAxisAngle(UP, yaw + (1 - q) * 0.8), run.up ? Sc.set(rr * 1.5, rr * 1.3, 0.1) : Sc.set(0.036, 0.045, 0.045))); } }
      }
      // tension bars at the ends of the mesh, the roll, the come-along
      if (M.state !== 'none') {
        const end = meshEnd(run), edge = (g) => { const a = meshPoint(f, run, g, 0.01, [0, 0, 0]), b = meshPoint(f, run, g, 0.99, [0, 0, 0]); pipe(bars, iu, va.set(...a), vb.set(...b), 1); Q.setFromUnitVectors(UP, C.subVectors(vb, va).normalize()).multiply(new THREE.Quaternion().setFromAxisAngle(UP, Math.atan2(-sd.uz, sd.ux))); bars.setMatrixAt(iu++, M4.compose(A.addVectors(va, vb).multiplyScalar(0.5), Q, Sc.set(1, va.distanceTo(vb), 1))); };
        const done = M.state === 'tight'; if (!(done && (M.from ? P1 : P0).slight)) edge(0.12 / Math.max(1, end)); if (M.state !== 'rolling' && !(done && (M.from ? P0 : P1).slight)) edge(1 - 0.08 / end);      // at a slight bend no bar stays in: tied round the post like at any line post
        if (M.state === 'rolling') {
          const r = Math.sqrt(0.16 ** 2 + (run.len - M.rolled) * 0.0085), m = Math.max(0, M.rolled), s = M.from ? run.len - m : m, [x, z] = runPoint(f, run, s), o = r + 0.18 + (run.tiers > 1 ? odOf(f, P0) / 2 : 0) + Math.max(0, -(M.rollD || 0)) - Math.max(0, M.rollD || 0) * 0.0, sg = M.from ? -1 : 1;
          roll.visible = true; roll.position.set(x - sd.nx * o + sd.ux * sg * r * 0.4, Y0 + S.height / 2 + 0.06, z - sd.nz * o + sd.uz * sg * r * 0.4); roll.scale.set(r, S.height, r); roll.rotation.set((M.rollD || 0) * 0.05 * sd.ux, -M.rolled / Math.max(0.25, r) * 0.9, (M.rollD || 0) * 0.05);
        }
        if (pass?.kind === 'mesh' && pass.run === run && (pass.phase === 'pull' || pass.phase === 'rig' || (pass.phase === 'snap' && M.front < run.len))) {
          const g0 = 1 - 2.6 / end, pEnd = M.from ? P0 : P1, a = meshPoint(f, run, g0, 0.5, tmp.slice()), top = meshPoint(f, run, g0, 0.08, [0, 0, 0]), bot = meshPoint(f, run, g0, 0.92, [0, 0, 0]);
          const dirK = M.from ? -1 : 1, qK = postPoint(f, pEnd, Y0 + 2.5); if (come.on) {
            // it hooks on the end post and pulls the bar in the mesh toward it: x of the model runs from the post into the mesh
            const L0 = Math.max(1.5, Math.hypot(a[0] - qK[0], a[2] - qK[2])), k = 0.72 + 0.65 * Math.abs(Math.sin(pass.T * 62)); puller.visible = true; puller.position.set(qK[0] - sd.nx * (0.12 + odOf(f, pEnd) / 2), Y0 + 2.5, qK[2] - sd.nz * (0.12 + odOf(f, pEnd) / 2)); puller.rotation.set(0, Math.atan2(sd.uz * dirK, -sd.ux * dirK), 0);
            come.handle.rotation.z = k; come.spool.rotation.z = pass.T * 9; come.pull.position.x = L0 - 1.32; come.cable.scale.x = Math.max(0.1, (L0 - 1.32 - come.cable.userData.at[0]) / (2.28 - come.cable.userData.at[0])); continue;
          }
          va.set(...top); vb.set(...bot); va.x -= sd.nx * 0.08; va.z -= sd.nz * 0.08; vb.x -= sd.nx * 0.08; vb.z -= sd.nz * 0.08; pipe(held, held.count++, va, vb, 0.05);      // stretcher bar
          const dir = M.from ? -1 : 1, q = postPoint(f, pEnd, Y0 + 2.5), o = odOf(f, pEnd) / 2 + 0.12, bx = q[0] - sd.nx * o + sd.ux * dir * 0.1, bz = q[2] - sd.nz * o + sd.uz * dir * 0.1;
          const mid = new V3(a[0] - sd.nx * 0.1, Y0 + 2.5, a[2] - sd.nz * 0.1), bodyAt = new V3(bx, Y0 + 2.5, bz).lerp(mid, 0.45);
          puller.visible = true; puller.position.copy(bodyAt); puller.rotation.set(0, Math.atan2(-sd.uz, sd.ux), 0); handle.rotation.set(0, 0, (dir < 0 ? 1 : -1) * (0.5 + 0.55 * Math.sin(pass.T * 62)) * -1);
          const hook = new V3().lerpVectors(bodyAt, mid, 0.7); pipe(cable, cable.count++, new V3(bx, Y0 + 2.5, bz), bodyAt, 0.018); pipe(cable, cable.count++, bodyAt, hook, 0.018); pipe(cable, cable.count++, hook, va.clone().lerp(vb, 0.18), 0.015); pipe(cable, cable.count++, hook, va.clone().lerp(vb, 0.82), 0.015);
        }
      }
    }
    offcuts?.update(dt);
    if (S.barb) drawBarb(mine?.kind === 'barb' ? mine : others?.all?.find((o) => o.pass.lane)?.pass || null); rails.count = ir; sleeves.count = is; wires.count = iw; ties.count = it; bands.count = ib; bars.count = iu; ears.count = ie;
    flush(ears, posts, loops, domes, holes, heaps, collars, rails, sleeves, wires, ties, bands, bars, held, cable);
    const hold = !worn && !!f.old && f.old.posts.some((p) => p.state !== 'out'); string.visible = !worn && (f.posts.some((p) => p.state !== 'set') || (!S.farm && f.bays.some((b) => !b.gate && !b.rail))); strings.forEach((m, i) => { m.visible = string.visible && !(f.sides[i].down > 0) && (!hold || sideClear(f.old, i)); }); stakes.visible = string.visible && !hold; paint.visible = !worn;      // the paint is there from the start: you dig wherever the old fence is out of the way. hold: a side's string waits until its old posts are out
    for (const o of sheets) drawSheet(o); for (const o of leaves) drawLeaf(o, others?.all?.find((o) => o.pass.run === o.run)?.player || player);
    panels?.update(player, others, mine); slider?.update({ pass: [mine, ...(others?.all || []).map((o) => o.pass)].find((P) => P?.kind === 'sroll' || P?.kind === 'scatch') });
  }
  /** The light changed: let the steel reflect the new sky. day 0..1 */
  function relight(r, day = 0) { const w = day ** 1.4, m = (a, b) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), w).getHexString(), old = steel.envMap, e = K.steelSky(r, { top: m('#7fa6cf', '#5f6f9a'), hor: m('#f3ead6', '#ffb878'), low: m('#5c6645', '#4f4a35'), sunDir: K.SUN.uSunDir.value, sun: 1 }); root.traverse((o) => { if (o.material?.envMap) o.material.envMap = e; }); old?.dispose(); }
  return { root, update, relight, /** The ground was dealt again: draw it again. */ soilView, steel, zinc, envMap, /** Where the come-along's handle is, for a hand. null when nobody pulls. */ grip: (v) => (come.on && puller.visible ? (puller.updateMatrixWorld(), v.copy(come.grip).applyMatrix4(come.handle.matrixWorld)) : null), strung: (i) => !!strings[i]?.visible, dispose() { offKit(); offRust(); panels?.dispose?.(); slider?.dispose(); scene.remove(root); root.traverse((o) => { o.geometry?.dispose?.(); }); } };
}

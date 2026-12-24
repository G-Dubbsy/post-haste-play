// play/tear.js — TEAR OUT AND REPLACE on the page: the old fence drawn worn (fence/view.js does the fence itself), the scrap
// lying about, in somebody's arms and on the trailer, the stub of a snapped post, the chain to the machine, the old mesh as a
// wall while it stands, and a falling post or dropped rail knocking people down. Reads the data, changes only where scrap sits.
//   const T = makeTear({ scene, gl, fence, dress, env, seed, me, trailer, world, mh: () => mh, you: () => you, duo, build })
//   T.update(dt)   every frame
import * as THREE from 'three';
import { createFenceView } from '../fence/view.js';
import { slotOn, slotKind, TEAR_KINDS } from '../fence/old.js';
import { DECK_Y } from '../actors/trailer.js';
import { postPoint } from '../fence/shape.js';
import { on } from '../shared/bus.js';
import { E } from '../shared/press.js';

const V3 = THREE.Vector3, UP = new V3(0, 1, 0), { sin, cos, hypot, max, min, atan2 } = Math;

export function makeTear({ scene, gl, fence, dress, env = null, seed = 1, me, trailer, world, mh = () => null, you = () => null, duo = null, build = null }) {
  const O = fence.old; if (!O) return null;
  const view = createFenceView({ scene, renderer: gl, fence: O, dress, env, seed: seed + 11 }), root = new THREE.Group(); root.name = 'tearout'; scene.add(root);
  const n = O.posts.length, sticks = O.runs.reduce((a, r) => a + (r.rail?.sticks.length || 0), 0);
  const std = (o) => dress(new THREE.MeshStandardMaterial({ envMap: view.envMap, ...o }));
  const rust = view.steel, concrete = std({ color: '#aaa59b', metalness: 0, roughness: 0.96, flatShading: true }), chainMat = std({ color: '#4a4440', metalness: 0.6, roughness: 0.55 });
  const rollMat = std({ color: '#ffffff', metalness: 0.4, roughness: 0.7 });
  { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#4a4038'; x.fillRect(0, 0, 64, 64); x.strokeStyle = '#a39482'; x.lineWidth = 7; for (let i = -1; i < 3; i++) { x.beginPath(); x.moveTo(i * 32 - 32, 64); x.lineTo(i * 32 + 32, 0); x.moveTo(i * 32 - 32, 0); x.lineTo(i * 32 + 32, 64); x.stroke(); } const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(12, 6); t.colorSpace = THREE.SRGBColorSpace; rollMat.map = t; }
  const inst = (geo, mat, count) => { const m = new THREE.InstancedMesh(geo, mat, max(1, count)); m.count = 0; m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; root.add(m); return m; };
  const cyl = new THREE.CylinderGeometry(1, 1, 1, 12, 1, false), lump = new THREE.IcosahedronGeometry(1, 1); { const p = lump.attributes.position; for (let i = 0; i < p.count; i++) { const k = 0.82 + 0.3 * Math.abs(sin(p.getX(i) * 9 + p.getY(i) * 5 + p.getZ(i) * 7)); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k); } lump.computeVertexNormals(); }
  const pipes = inst(cyl, rust, n * 3 + sticks + 24), balls = inst(lump, concrete, n * 2 + 4), rolls = inst(new THREE.CylinderGeometry(1, 1, 1, 20, 1, false), rollMat, O.runs.length + 2), chain = inst(new THREE.CylinderGeometry(1, 1, 1, 6, 1, false), chainMat, 4);
  const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), A = new V3(), B = new V3(), C = new V3(), Sc = new V3();
  const pipe = (m, a, b, r) => { C.subVectors(b, a); const L = C.length() || 1e-4; Q.setFromUnitVectors(UP, C.multiplyScalar(1 / L)); A.addVectors(a, b).multiplyScalar(0.5); m.setMatrixAt(m.count++, M4.compose(A, Q, Sc.set(r, L, r))); };
  const lumpAt = (c, axis, r) => { Q.setFromUnitVectors(UP, axis); balls.setMatrixAt(balls.count++, M4.compose(c, Q, Sc.set(r, r * 1.35, r))); };
  // ── the old mesh stands in the way until it is rolled up ──
  const walls = new Map();
  function solid() { for (const r of O.runs) { if (r.gate) continue; const up = r.mesh.state !== 'none', w = walls.get(r); if (up && !w) { const sd = O.sides[r.side], m = r.s0 + r.len / 2, o = { x: sd.ax + sd.ux * m, z: sd.az + sd.uz * m, hx: r.len / 2, hz: 0.12, rot: -atan2(sd.uz, sd.ux), top: 5, tall: O.spec?.height || 5, tag: 'yardold' }; world.add(o); walls.set(r, o); } else if (!up && w) { world.remove(w); walls.delete(r); } } }
  // ── the trailer, for fence/passes/scrap.js ──
  O.bed = () => ({ at: (lx, lz) => { const w = trailer.at(lx, lz); return [w.x, w.z]; }, h: trailer.state.heading, y: trailer.obj.position.y + DECK_Y });
  const mine = duo ? (duo.guest ? 1 : 0) : 0;
  O.down = (who) => { const y = you(); return who === mine && !!y && !!y.mode && y.mode !== 'free'; };
  // ── a post landing on somebody, a rail dropped on whoever is under it: the host (or one player) knocks them down ──
  const off = on('tearHit', (d) => {
    if (duo?.guest) return; const m = mh(), M = m?.M; if (!m?.knock || !M?.folk || !(M.level > 0)) return; const list = M.folk.list;
    for (const p of list) { const s = p.st; if (!s || p.mode !== 'free' || s.mode !== 'walk') continue; const ux = d.x1 - d.x0, uz = d.z1 - d.z0, L = hypot(ux, uz) || 1, k = max(0, min(1, ((s.x - d.x0) * ux + (s.z - d.z0) * uz) / (L * L))), dx = s.x - (d.x0 + ux * k), dz = s.z - (d.z0 + uz * k), e = hypot(dx, dz); if (e > d.r) continue;
      const nx = e > 0.01 ? dx / e : -uz / L, nz = e > 0.01 ? dz / e : ux / L; m.knock(p, { v: [nx * 7, 6, nz * 7], spin: [nz * 4, 0, -nx * 4], by: d.by === 'post' ? 'post' : 'rail', how: 'body', speed: 10 }); }
  });
  // ── Pointing: what lies near him has a body of its own, so it can light up (play/scrapup.js, play/glow.js). The rest stays in one mesh a kind ──
  const own = new Map(), spare = []; let seen = 0;
  function bodyOf(p) { let o = own.get(p); if (!o) { const k = p.k === 'roll' ? 'roll' : p.ball ? 'ball' : 'pipe', i = spare.findIndex((q) => q.k === k); o = i >= 0 ? spare.splice(i, 1)[0] : (() => { const g = new THREE.Group(), m = new THREE.Mesh(k === 'roll' ? rolls.geometry : cyl, k === 'roll' ? rollMat : rust), l = k === 'ball' ? new THREE.Mesh(lump, concrete) : null; for (const q of [m, l]) if (q) { q.castShadow = q.receiveShadow = true; g.add(q); } root.add(g); return { k, g, m, l }; })(); o.g.visible = true; own.set(p, o); } o.seen = seen; return o; }
  function place(m, a, b, r) { C.subVectors(b, a); const L = C.length() || 1e-4; m.quaternion.setFromUnitVectors(UP, C.multiplyScalar(1 / L)); m.position.addVectors(a, b).multiplyScalar(0.5); m.scale.set(r, L, r); }
  function alone(p, a, b, r) { const o = bodyOf(p); place(o.m, a, b, r); if (o.l) { const x = new V3().subVectors(b, a).normalize(), br = p.br || 0.4; o.l.quaternion.setFromUnitVectors(UP, x); o.l.position.copy(a).addScaledVector(x, br * 1.2); o.l.scale.set(br, br * 1.35, br); } }
  /** Where the hands are of whoever holds it. */
  const holder = (by) => (by === mine ? me.state : duo?.body?.state || null);
  function drawPiece(p) {
    const len = p.len, r = p.r || 0.08; let a, b;
    if (p.st === 'on') {
      const T = O.bed(), [lx, ly, lz, yaw] = slotOn(slotKind(p.k), p.slot), jx = p.messy ? sin(p.id * 3.7) * 0.5 : 0, jy = p.messy ? 0.25 + 0.2 * sin(p.id) : 0, y = T.y + ly + jy + (p.k === 'roll' ? 0 : r);
      if (yaw) { const e = T.at(lx - len / 2 + jx, lz + jx * 0.6), f = T.at(lx + len / 2 + jx, lz - jx * 0.6); a = new V3(e[0], y + (p.k === 'roll' ? 0 : 0), e[1]); b = new V3(f[0], y, f[1]); }
      else { const e = T.at(lx + jx, lz + len / 2), f = T.at(lx - jx * 0.6, lz - len / 2); a = new V3(e[0], y, e[1]); b = new V3(f[0], y + jy, f[1]); }
      if (p.k === 'roll') { a.y = b.y = y + p.r; }
    } else if (p.st === 'held') {
      const s = holder(p.by); if (!s) return; const h = s.heading || 0, fx = -sin(h), fz = -cos(h), rx = -fz, rz = fx, k = (p.hi || 0), hx = s.x + fx * 0.8, hz = s.z + fz * 0.8, heavy = p.ball && !p.helped;
      if (p.k === 'roll') { a = new V3(hx - rx * len / 2, 2.3 + k * 0.9, hz - rz * len / 2); b = new V3(hx + rx * len / 2, 2.3 + k * 0.9, hz + rz * len / 2); }
      else if (p.k === 'rail') { const row = E.point ? 4 : 99, o = E.point ? 0.6 + (k % row - 1.5) * 0.17 : (k - 1.5) * 0.12, up = E.point ? Math.floor(k / row) * 0.15 : k * 0.03; a = new V3(s.x - fx * len * 0.45 + rx * o, 5.15 + up, s.z - fz * len * 0.45 + rz * o); b = new V3(s.x + fx * len * 0.55 + rx * o, 5.3 + (E.point ? up : 0), s.z + fz * len * 0.55 + rz * o); }
      else if (heavy && E.point) { const o = (k % 3 - 0.5) * 0.4, y1 = 4.95, y0 = 0.4, far = Math.sqrt(max(1, len * len - (y1 - y0) ** 2)) + Math.floor(k / 3) * 0.9, sx = s.x + rx * (0.6 + o), sz = s.z + rz * (0.6 + o); b = new V3(sx + fx * 1.1, y1, sz + fz * 1.1); a = new V3(sx + fx * (1.1 - far), y0, sz + fz * (1.1 - far)); p.ex = [a.x, a.z]; }      // pointing: over his shoulder, he walks forward and the concrete drags behind him
      else if (heavy) { const o = (k - 0.5) * 0.45; a = new V3(s.x + fx * (0.6 + len * 0.95) + rx * o, 0.35, s.z + fz * (0.6 + len * 0.95) + rz * o); b = new V3(s.x + fx * 0.6 + rx * o * 0.3, 2.5, s.z + fz * 0.6 + rz * o * 0.3); }      // dragged by the top, the concrete on the grass behind
      else { const o = (k - 1) * 0.3; a = new V3(s.x - fx * len * 0.5 + rx * o, 2.6 + k * 0.15, s.z - fz * len * 0.5 + rz * o); b = new V3(s.x + fx * len * 0.5 + rx * o, 2.7 + k * 0.15, s.z + fz * len * 0.5 + rz * o); }
    } else {
      const dx = -sin(p.h), dz = -cos(p.h);
      if (p.k === 'roll' || p.k === 'rail') { const y = p.k === 'roll' ? p.r : r; a = new V3(p.x - dx * len / 2, y, p.z - dz * len / 2); b = new V3(p.x + dx * len / 2, y, p.z + dz * len / 2); }
      else { const th = p.st === 'fall' ? p.th : Math.PI / 2 - 0.04, s = sin(th), c = cos(th), y0 = p.ball ? (p.br || 0.4) * 0.8 : r; a = new V3(p.x, y0 * s, p.z); b = new V3(p.x + dx * s * len, y0 * s + c * len + r, p.z + dz * s * len); }
    }
    if (E.point && p.st === 'lie' && hypot((a.x + b.x) / 2 - me.state.x, (a.z + b.z) / 2 - me.state.z) < 14 + len / 2) return alone(p, a, b, p.k === 'roll' ? p.r : r);
    if (p.k === 'roll') { C.subVectors(b, a); const L = C.length() || 1e-4; Q.setFromUnitVectors(UP, C.multiplyScalar(1 / L)); A.addVectors(a, b).multiplyScalar(0.5); rolls.setMatrixAt(rolls.count++, M4.compose(A, Q, Sc.set(p.r, L, p.r))); return; }
    pipe(pipes, a, b, r); if (p.ball) { const ax = new V3().subVectors(b, a).normalize(); lumpAt(new V3().copy(a).addScaledVector(ax, (p.br || 0.4) * 1.2), ax, p.br || 0.4); }
  }
  /** The chain from the machine to the post, while somebody pulls with it. */
  function drawChain(P) { if (P?.kind !== 'pull' || P.phase !== 'chain' || !P.chain || !P.post) return; const m = P.chain.m?.state || P.chain, p = P.post, top = postPoint(O, p, 1.1); const a = new V3(m.x, 1.3, m.z), b = new V3(top[0], 1.1 + (p.drop || 0) * 3.2, top[2]), mid = a.clone().lerp(b, 0.5); mid.y -= 0.6 * (1 - (P.strain || 0)); pipe(chain, a, mid, 0.035); pipe(chain, mid, b, 0.035); }
  function update(dt) {
    O.t = fence.t || O.t; solid();
    const mineP = build?.pass && TEAR_KINDS.has(build.pass.kind) ? build.pass : null, other = duo?.others?.pass && TEAR_KINDS.has(duo.others.pass.kind) ? duo.others : null;
    view.update(dt, { player: me.state, pass: mineP, others: other });
    pipes.count = balls.count = rolls.count = chain.count = 0; seen++; const order = new Map();
    for (const p of O.scrap) { if (p.st === 'held') { const k = `${p.by}`; p.hi = order.get(k) || 0; order.set(k, p.hi + 1); p.helped = !!(p.by === mine ? build?.pass?.helped || O.helped : 0); } drawPiece(p); }
    for (const [p, o] of own) if (o.seen !== seen) { o.g.visible = false; own.delete(p); spare.push(o); }
    for (const p of O.posts) {
      if (p.state === 'stub') { const a = postPoint(O, p, -0.3), b = postPoint(O, p, 0.5); pipe(pipes, new V3(...a), new V3(...b), (p.terminal ? O.spec.od.term : O.spec.od.line) / 2); }
      else if (p.state === 'set' && (p.drop || 0) > 0.01) { const up = p.drop * 3.2, a = postPoint(O, p, -p.depth), b = postPoint(O, p, -0.4), ra = (p.terminal ? O.spec.od.term : O.spec.od.line) / 2; pipe(pipes, new V3(a[0], a[1] + up, a[2]), new V3(b[0], b[1] + up, b[2]), ra); const br = p.terminal ? 0.5 : 0.4; lumpAt(new V3(a[0], a[1] + up + br * 1.2, a[2]), UP, br); }
    }
    for (const r of O.runs) { const sd = O.sides[r.side]; for (const s of r.rail?.sticks || []) if (!s.home && s.y != null) pipe(pipes, new V3(sd.ax + sd.ux * s.s0, s.y, sd.az + sd.uz * s.s0), new V3(sd.ax + sd.ux * s.s1, s.y - 0.08, sd.az + sd.uz * s.s1), O.spec.od.rail / 2); }      // being lowered
    drawChain(mineP); drawChain(other?.pass);
    for (const m of [pipes, balls, rolls, chain]) m.instanceMatrix.needsUpdate = true;
  }
  return { update, view, root, /** What to light for a piece that lies near him. */ objOf: (p) => own.get(p)?.g || null, dispose() { off(); view.dispose(); scene.remove(root); for (const w of walls.values()) world.remove(w); } };
}

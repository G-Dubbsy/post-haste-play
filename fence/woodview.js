// fence/woodview.js — draws a wood fence from its data. Reads, never changes the game.
//
//   const W = createWoodView({ root, fence, std });   W.update(player, others, mine)   every frame, from fence/view.js
// 4x4 posts, rough until they are cut to the line and capped; 2x4 stringers on the outside face, crooked where they were nailed
// crooked; the boards on them (privacy tight, pickets with a gap and a point, board-on-board in two layers), each one as it was
// nailed: gapped, crowded, leaning, high or low. A post that went in too low takes the 2x4s, the boards, the string and the pencil line down with it. The wood gate: boards on a frame with a Z brace, strap hinges and a latch.
import * as THREE from 'three';
import { postPoint } from './shape.js';
import { lying, lyingAt } from './model.js';
import { ALIAS } from '../actors/props.js';
import { kitHere } from '../shared/kit.js';
import { riseAt, hasRise } from '../shared/rise.js';
import { STYLES, STAINS, IN, POST, STRINGER, BOARD_T, FOOT, rowsAt, boardsIn, cutAt, rawTop, lineTop } from './wood.js';

const V3 = THREE.Vector3, UP = new V3(0, 1, 0), ZA = new V3(0, 0, 1), D2R = Math.PI / 180, EMPTY = 99, LOWEST = 2.5, FLAT = STRINGER.h / 2 + 0.04;      // LOWEST: feet, no more than this is shown. FLAT: a 2x4 as low as it goes, lying on the grass
const hash = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

/** One board, standing on its bottom edge: x across its face, y up, z through it. */
function boardGeo(w, h, top) {
  const s = new THREE.Shape(), c = 0.75 * IN; s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0);
  if (top === 'point') { s.lineTo(w / 2, h - w * 0.55); s.lineTo(0, h); s.lineTo(-w / 2, h - w * 0.55); } else { s.lineTo(w / 2, h - c); s.lineTo(w / 2 - c, h); s.lineTo(-w / 2 + c, h); s.lineTo(-w / 2, h - c); }
  s.closePath(); const g = new THREE.ExtrudeGeometry(s, { depth: BOARD_T, bevelEnabled: false }); g.translate(0, 0, -BOARD_T / 2); return g;
}
/** Cedar grain, drawn here: pale with darker streaks, tinted by the stain. */
function grain() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#f2ede6'; g.fillRect(0, 0, 64, 256);
  for (let i = 0; i < 26; i++) { const x = hash(i) * 64, w = 0.6 + hash(i + 50) * 2.2; g.strokeStyle = `rgba(90,55,30,${0.08 + hash(i + 9) * 0.18})`; g.lineWidth = w; g.beginPath(); g.moveTo(x, 0); for (let y = 0; y <= 256; y += 16) g.lineTo(x + Math.sin(y * 0.03 + i) * 2.5, y); g.stroke(); }
  for (let i = 0; i < 3; i++) { const x = 8 + hash(i + 80) * 48, y = 30 + hash(i + 90) * 200; g.fillStyle = 'rgba(80,45,25,0.35)'; g.beginPath(); g.ellipse(x, y, 2.5, 4, 0, 0, Math.PI * 2); g.fill(); }      // a knot or two
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1.6, 0.18); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

export function createWoodView({ root, fence: f, std }) {
  ALIAS.post = 'post4';                                      // the post the set pass hands you is a 4x4
  const S = f.spec, ST = STYLES[S.style] || STYLES.privacy, C = STAINS[S.colour] || STAINS.cedar, n = f.posts.length, rows = rowsAt(S), BH = lineTop(S) - FOOT, map = grain();
  const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), A = new V3(), Sc = new V3(), Z = new THREE.Matrix4().makeScale(0, 0, 0), col = new THREE.Color();
  const box = new THREE.BoxGeometry(1, 1, 1), cone = new THREE.ConeGeometry(0.7071, 1, 4, 1); cone.rotateY(Math.PI / 4);
  const inst = (geo, mat, count, colours = false) => { const m = new THREE.InstancedMesh(geo, mat, Math.max(1, count)); m.count = 0; m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; if (colours) m.setColorAt(0, col.set('#ffffff')); root.add(m); return m; };
  const wood = std({ color: '#ffffff', map, metalness: 0, roughness: 0.86, envMapIntensity: 0.25 }), postM = std({ color: C.post, map, metalness: 0, roughness: 0.9, envMapIntensity: 0.25 }), rough = std({ color: '#cfae86', map, metalness: 0, roughness: 0.92, envMapIntensity: 0.2 });
  const black = std({ color: '#1d1f21', metalness: 0.4, roughness: 0.5 }), pencil = new THREE.MeshBasicMaterial({ color: '#2a2a2a' }), blade = std({ color: '#d8dde0', metalness: 0.8, roughness: 0.3 });
  let cap = 0; for (const r of f.runs) if (!r.gate) for (const id of r.bays) cap += boardsIn(S, f.bays[id].len).length; cap = Math.ceil(cap * 1.25) + 40;
  const bGeo = boardGeo(ST.face * IN, BH, ST.top), boards = inst(bGeo, wood, cap, true), posts = inst(box, postM, n), caps = inst(box, postM, n), tips = inst(cone, postM, n), lines = inst(box, pencil, n), saws = inst(box, blade, 4);
  const strs = inst(box, rough, f.bays.length * rows.length + 8), cord = inst(box, new THREE.MeshBasicMaterial({ color: '#ff3d8b' }), f.sides.length + f.bays.length);
  const sideOf = (p) => f.sides[p.sd ?? f.sides.findIndex((q) => q.posts.includes(p.id))];
  /** +1 when the side's inside is along the local +z of a thing turned to face along the side. */
  const zin = (sd) => ((-sd.uz) * sd.nx + sd.ux * sd.nz > 0 ? 1 : -1);
  const out = (sd) => [-sd.nx, -sd.nz], stOff = POST / 2 + STRINGER.t / 2, bdOff = POST / 2 + STRINGER.t + BOARD_T / 2;
  /** A box from a to b (feet, world), `h` tall and `t` thick, its length along a to b. */
  const beam = (m, i, ax, ay, az, bx, by, bz, h, t) => { const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz) || 1e-4, l = Math.hypot(L, by - ay); Q.setFromAxisAngle(UP, Math.atan2(-dz, dx)).multiply(Q2.setFromAxisAngle(ZA, Math.atan2(by - ay, L))); m.setMatrixAt(i, M4.compose(A.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2), Q, Sc.set(l, h, t))); };
  const up = (p) => p.state === 'post' || p.state === 'set';
  // Down a hill the panels step (STEP true): each one is level from post to post, at the height of its high end, and the post between two reaches up to the higher one. false: the boards follow the ground
  const STEP = true, hill = STEP && hasRise(), bayTop = (ax, az, bx, bz) => (hill ? Math.max(riseAt(ax, az), riseAt(bx, bz)) : 0), ground = (x, z) => (hill ? riseAt(x, z) : 0), more = new Map();
  if (hill) for (const run of f.runs) if (!run.gate) for (let j = 0; j + 1 < run.posts.length; j++) { const p = f.posts[run.posts[j]], q = f.posts[run.posts[j + 1]], t = bayTop(p.x, p.z, q.x, q.z); for (const o of [p, q]) more.set(o, Math.max(more.get(o) || 0, t - ground(o.x, o.z))); }
  const ext = (p) => more.get(p) || 0;
  /** Feet a post stands lower than it should. What is nailed to it goes down as much, from post to post in a straight line; a high one only sticks up, as before. */
  const lowOf = (p) => Math.min(LOWEST, Math.max(0, -(p.high || 0) / 12)), down = (y, d, least) => (d ? Math.max(Math.min(y, least), y - d) : y);      // down: d lower, but not into the ground
  /** The same for a ring on the fence there. On a gate post whose gate is still to be hung, or one that is cut and capped, the ring is a hinge, and that stays. */
  const hangs = (p) => f.runs.some((r) => r.gate && r.leaf && r.leaf.state !== 'shut' && r.posts.includes(p.id)), lowAt = (x, z) => {
    let best = 0, near = 4; for (const run of f.runs) if (!run.gate && run.wood) for (let j = 0; j + 1 < run.posts.length; j++) {
      const p = f.posts[run.posts[j]], q = f.posts[run.posts[j + 1]], a = lowOf(p), b = lowOf(q); if (!(a || b) || p.state !== 'set' || q.state !== 'set') continue;
      const dx = q.x - p.x, dz = q.z - p.z, L = Math.hypot(dx, dz) || 1, k = Math.max(0, Math.min(1, ((x - p.x) * dx + (z - p.z) * dz) / (L * L))), d = Math.hypot(x - p.x - dx * k, z - p.z - dz * k); if (d < near) { near = d; const end = k * L < 0.1 ? p : (1 - k) * L < 0.1 ? q : null; best = end && (end.wcut || hangs(end)) ? 0 : a + (b - a) * k; }
    } return best;
  };
  /** How much higher than on level ground a board stands there. */
  const upAt = hill ? (x, z) => { let best = 0, near = 4; for (const run of f.runs) if (!run.gate) for (let j = 0; j + 1 < run.posts.length; j++) { const p = f.posts[run.posts[j]], q = f.posts[run.posts[j + 1]], dx = q.x - p.x, dz = q.z - p.z, k = Math.max(0, Math.min(1, ((x - p.x) * dx + (z - p.z) * dz) / (dx * dx + dz * dz || 1))), d = Math.hypot(x - p.x - dx * k, z - p.z - dz * k); if (d < near) { near = d; best = bayTop(p.x, p.z, q.x, q.z) - ground(x, z); } } return best; } : () => 0;
  f.stepAt = (x, z) => upAt(x, z) - lowAt(x, z);
  const topOf = (p) => (p.wcut ? cutAt(S) + (p.wch || 0) * IN : rawTop(S)) + (p.high || 0) / 12 + ext(p);

  // ── the wood gate: built once, swung every frame ──
  const gates = f.runs.filter((r) => r.gate && r.leaf?.wood).map((run) => {
    const two = !!run.leaf.double, full = run.len - POST - 0.1, W = two ? full / 2 - 0.04 : full, g = new THREE.Group(), sd = f.sides[run.side], k = zin(sd);
    const leaf = (latched) => {
      const q = new THREE.Group(), add = (geo, mat, x, y, z, sx, sy, sz, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.rotation.z = rz; m.castShadow = true; m.receiveShadow = true; q.add(m); return m; };
      const list = boardsIn(S, W), fz = -k * (STRINGER.t + BOARD_T / 2), bz = k * STRINGER.t / 2;      // boards on the outside face, the frame on the inside
      list.forEach((o, i) => { const m = add(bGeo, wood, o.s, FOOT - 0.18, fz - k * o.layer * BOARD_T, 1, 1, 1); m.material = wood.clone(); m.material.color.set(C.board).offsetHSL(0, 0, (hash(i + run.id * 13) - 0.5) * 0.06); });
      for (const y of [0.7, BH - 0.55]) add(box, rough, W / 2, y, bz, W - 0.1, STRINGER.h, STRINGER.t);
      const lo = latched ? 0 : W, hi = latched ? W : 0, dy = BH - 0.55 - 0.7, dx = hi - lo, L = Math.hypot(dx, dy); add(box, rough, W / 2, 0.7 + dy / 2, bz, L - 0.3, STRINGER.h, STRINGER.t, Math.atan2(dy, dx));      // the Z brace: low on the hinge side, up to the latch side
      for (const y of [0.7, BH - 0.55]) { add(box, black, 0.55, y, k * (STRINGER.t + 0.02), 1.1, 0.12, 0.03); add(box, black, -0.02, y, 0, 0.08, 0.3, 0.12); }      // strap hinges
      if (latched) { add(box, black, W - 0.12, BH * 0.62, k * (STRINGER.t + 0.04), 0.3, 0.07, 0.05); add(box, black, W - 0.2, BH * 0.62 - 0.12, k * (STRINGER.t + 0.05), 0.07, 0.24, 0.04); }      // the latch bar and its handle
      else add(box, black, W - 0.25, 0.4, k * (STRINGER.t + 0.04), 0.06, 1.2, 0.06);      // the drop rod on the second leaf
      g.add(q); return q;
    };
    const A1 = leaf(true), B1 = two ? leaf(false) : null; g.visible = false; root.add(g); return { run, g, W, A: A1, B: B1, full };
  });
  function drawGate(o, player) {
    const { run, g, W, A: A1, B: B1, full } = o, L = run.leaf, p = f.posts[run.posts[0]], sd = f.sides[run.side], on = L.state && L.state !== 'none'; g.visible = !!on; if (!on) return;
    const hung = L.state === 'hung' || L.state === 'shut', swing = hung ? L.swing || 0 : 1, rot = Math.atan2(-sd.uz, sd.ux), inS = sd.uz * sd.nx - sd.ux * sd.nz > 0 ? 1 : -1;
    const age = (f.t || 0) - (L.hit ?? -99), shake = age > 0 && age < 0.8 ? Math.sin(age * 50) * 0.03 * Math.exp(-age * 6) : 0, th = inS * (swing * 1.35 + shake), split = !!B1 && (hung || L.state === 'lift');
    const a = postPoint(f, p, 0.3); g.position.set(a[0] + sd.ux * (POST / 2 + 0.05), hung ? 0.18 : 0.1 + (L.lift || 0) * 0.32, a[2] + sd.uz * (POST / 2 + 0.05)); g.rotation.set(0, rot + (split ? 0 : th), -(hung ? (L.sag || 0) * 0.006 : 0), 'YXZ');
    if (B1) { A1.rotation.y = split ? th : 0; B1.position.set(full, 0, 0); B1.rotation.y = Math.PI - (split ? th : 0); }
    if (L.state === 'carried' && player) { const c = Math.cos(g.rotation.y), s = Math.sin(g.rotation.y), w = B1 ? full : W, k = -0.9 * (L.from || 1); g.position.set(player.x - c * w * 0.5 + sd.nx * k, 0.7, player.z + s * w * 0.5 + sd.nz * k); }
  }

  function update(player = null, others = null, mine = null) {
    let ib = 0, is = 0, il = 0, iw = 0;
    // posts, their tops, caps, the pencil line and the saw
    f.posts.forEach((p, i) => {
      if (!up(p)) { if (lying(p)) { const l = rawTop(S) + S.depth[p.terminal ? 'term' : 'line'], [e, g] = lyingAt(f, p, l); beam(posts, i, e[0], POST / 2 + 0.05, e[1], g[0], POST / 2 + 0.05, g[1], POST, POST); } else posts.setMatrixAt(i, Z); caps.setMatrixAt(i, Z); tips.setMatrixAt(i, Z); return; }
      const sd = sideOf(p), drop = p.driven ? 0 : (p.drop || 0) * 3.2, top = topOf(p), a = postPoint(f, p, -0.4), b = postPoint(f, p, top), yaw = Math.atan2(-sd.uz, sd.ux), dx = b[0] - a[0], dz = b[2] - a[2], L = Math.hypot(dx, b[1] - a[1], dz);
      Q.setFromUnitVectors(UP, A.set(dx / L, (b[1] - a[1]) / L, dz / L)).multiply(Q2.setFromAxisAngle(UP, yaw)); posts.setMatrixAt(i, M4.compose(A.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + drop, (a[2] + b[2]) / 2), Q, Sc.set(POST, L, POST)));
      if (p.wcut) { caps.setMatrixAt(i, M4.compose(A.set(b[0], b[1] + 0.04 + drop, b[2]), Q, Sc.set(POST + 0.09, 0.08, POST + 0.09))); tips.setMatrixAt(i, M4.compose(A.set(b[0], b[1] + 0.13 + drop, b[2]), Q, Sc.set(POST + 0.05, 0.1, POST + 0.05))); }
      else { caps.setMatrixAt(i, Z); tips.setMatrixAt(i, Z); if (p.state === 'set') { const c = postPoint(f, p, cutAt(S) + ext(p) - lowOf(p)); lines.setMatrixAt(il++, M4.compose(A.set(c[0], c[1], c[2]), Q, Sc.set(POST + 0.012, 0.012, POST + 0.012))); } }
      if (p.wsaw != null && iw < 4 && !kitHere()) { const c = postPoint(f, p, p.wsaw + ext(p) - lowOf(p)), [ox, oz] = out(sd); saws.setMatrixAt(iw++, M4.compose(A.set(c[0] + ox * 0.05, c[1], c[2] + oz * 0.05), Q, Sc.set(0.62, 0.015, 0.62))); }
    });
    // stringers and boards, bay by bay, in the line between the two posts as they really stand
    for (const run of f.runs) {
      if (run.gate || !run.wood) continue; const sd = f.sides[run.side], [ox, oz] = out(sd);
      run.bays.forEach((id, j) => {
        const b = f.bays[id], pa = f.posts[run.posts[j]], pb = f.posts[run.posts[j + 1]]; if (!up(pa) || !up(pb)) return;
        const ax = pa.x, az = pa.z, bx = pb.x, bz = pb.z, d = Math.hypot(bx - ax, bz - az) || 1, ux = (bx - ax) / d, uz = (bz - az) / d, T = bayTop(ax, az, bx, bz), la = lowOf(pa), lb = lowOf(pb), list = (b.ws || []).concat(b.wt != null ? [b.wt] : []);
        list.forEach((tilt, r) => { if (r >= rows.length || is >= strs.instanceMatrix.count) return; const y = rows[r], drop = Math.sin(tilt * D2R) * d, near = b.wf ? 1 : 0, ya = near ? y - drop : y, yb = near ? y : y - drop; beam(strs, is++, ax + ox * stOff, down(ya + T - ground(ax, az), la, FLAT), az + oz * stOff, bx + ox * stOff, down(yb + T - ground(bx, bz), lb, FLAT), bz + oz * stOff, STRINGER.h, STRINGER.t); });
        const wb = b.wb; if (!wb?.length) return; const lay = boardsIn(S, b.len), k = d / Math.max(0.1, b.len), yaw = Math.atan2(-uz, ux);
        lay.forEach((o, q) => {
          const dx = wb[q * 3]; if (dx === EMPTY || dx === undefined || ib >= cap) return; const lean = wb[q * 3 + 1] || 0, dy = wb[q * 3 + 2] || 0, s = o.s * k + dx * IN * 0.5, off = bdOff + o.layer * BOARD_T, y = FOOT + dy * IN + T - ground(ax + ux * s, az + uz * s), dn = la || lb ? la + (lb - la) * Math.max(0, Math.min(1, s / d)) : 0, y0 = down(y, dn, 0.03);      // too low for its whole length: cut to fit, its foot just off the grass
          Q.setFromAxisAngle(UP, yaw).multiply(Q2.setFromAxisAngle(ZA, -lean * D2R)); boards.setMatrixAt(ib, M4.compose(A.set(ax + ux * s + ox * off, y0, az + uz * s + oz * off), Q, Sc.set(1, dn ? (y + BH - dn - y0) / BH : 1, 1)));
          boards.setColorAt(ib++, col.set(C.board).offsetHSL(0, 0, (hash(id * 61 + q) - 0.5) * 0.07));
        });
      });
    }
    // the string line the board tops go to, while a side is being boarded
    let ic = 0; f.sides.forEach((sd) => { const rs = sd.runs.map((i) => f.runs[i]).filter((r) => !r.gate), on = rs.some((r) => r.wood?.st) && rs.some((r) => !r.wood?.bd); if (!on) return; const [ox, oz] = out(sd), o = bdOff + 0.12, y = lineTop(S) + 0.02; if (hill || sd.posts.some((i) => lowOf(f.posts[i]))) { for (const r of sd.runs.map((i) => f.runs[i])) if (!r.gate) for (let j = 0; j + 1 < r.posts.length; j++) { const p = f.posts[r.posts[j]], q = f.posts[r.posts[j + 1]], T = bayTop(p.x, p.z, q.x, q.z); beam(cord, ic++, p.x + ox * o, y + T - ground(p.x, p.z) - lowOf(p), p.z + oz * o, q.x + ox * o, y + T - ground(q.x, q.z) - lowOf(q), q.z + oz * o, 0.02, 0.02); } return; } beam(cord, ic++, sd.ax + ox * o, y, sd.az + oz * o, sd.bx + ox * o, y, sd.bz + oz * o, 0.02, 0.02); });
    for (const G of gates) drawGate(G, others?.all?.find((o) => o.pass.run === G.run)?.player || player);
    boards.count = ib; strs.count = is; lines.count = il; saws.count = iw; cord.count = ic; for (const m of [posts, caps, tips]) m.count = n;
    for (const m of [posts, caps, tips, lines, saws, boards, strs, cord]) m.instanceMatrix.needsUpdate = true; if (boards.instanceColor) boards.instanceColor.needsUpdate = true;
    void mine;
  }
  return { update, dispose() { ALIAS.post = undefined; } };
}

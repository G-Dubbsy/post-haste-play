// fence/panelview.js — V5: draws a black ornamental fence from its data. Reads, never changes the game.
//
//   const P = createPanelView({ root, fence, steel, zinc });   P.update(player, others)   every frame, from fence/view.js
// Square 2 in. posts with flat caps; on the pool deck a 4 in. base plate with four anchors; 8 ft panels of pickets on three rails;
// two brackets at each end of a panel; the self-closing pool gate with its spring hinges and the latch up top.
import * as THREE from 'three';
import { postPoint } from './shape.js';
import { lying, lyingAt } from './model.js';
import { lowOf } from './passes/farm.js';

const V3 = THREE.Vector3, UP = new V3(0, 1, 0), PICK = 0.396, BRK = [[0, 0.15], [0, 0.85], [1, 0.85], [1, 0.15]];      // a picket every 4.75 in. (under 4 in. clear, pool code); where the brackets go
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));

export function createPanelView({ root, fence: f, steel, zinc }) {
  const S = f.spec, n = f.posts.length, W = 1 / 12, H = S.height - 0.25, Y0 = 0.2;      // post half-width; panel height; panel bottom off the ground
  const M4 = new THREE.Matrix4(), M5 = new THREE.Matrix4(), Q = new THREE.Quaternion(), A = new V3(), B = new V3(), C = new V3(), Sc = new V3(), Z = new THREE.Matrix4().makeScale(0, 0, 0);
  const box = new THREE.BoxGeometry(1, 1, 1), cyl = new THREE.CylinderGeometry(1, 1, 1, 10);
  const inst = (geo, mat, count) => { const m = new THREE.InstancedMesh(geo, mat, Math.max(1, count)); m.count = 0; m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; root.add(m); return m; };
  const deck = new THREE.MeshStandardMaterial({ color: '#2a2a2a', roughness: 0.8 }), paint = new THREE.MeshBasicMaterial({ color: '#ff6a1a' });
  let pickN = 0; for (const r of f.runs) if (!r.gate) for (const id of r.bays) pickN += Math.ceil(f.bays[id].len / PICK) + 1;
  const posts = inst(box, steel, n), caps = inst(box, steel, n), plates = inst(box, steel, n), bolts = inst(cyl, zinc, n * 4), holes = inst(cyl, deck, n * 4), marks = inst(box, paint, n * 2);
  const picks = inst(box, steel, pickN + 48), rails = inst(box, steel, f.bays.length * 3 + 3), brk = inst(box, steel, f.bays.length * 4 + 4);
  const tip = (p, h) => { const a = postPoint(f, p, h); return A.set(a[0], a[1], a[2]); };
  /** A post that went in too low takes its panels down with it, in a straight line from post to post. The pickets stay off the grass: they are drawn shorter there. A ring on that panel goes down as much, not one on a gate that is still to be hung. */
  const hangs = (p) => f.runs.some((r) => r.gate && r.leaf && r.leaf.state !== 'shut' && r.posts.includes(p.id)), OFF = 0.04; if (S.panel) f.stepAt = (x, z) => {
    let best = 0, near = 4; for (const run of f.runs) if (!run.gate && run.panel) for (let j = 0; j + 1 < run.posts.length; j++) {
      const p = f.posts[run.posts[j]], q = f.posts[run.posts[j + 1]], a = lowOf(p), b = lowOf(q); if (!(a || b) || p.state !== 'set' || q.state !== 'set') continue;
      const dx = q.x - p.x, dz = q.z - p.z, L = Math.hypot(dx, dz) || 1, k = clamp(((x - p.x) * dx + (z - p.z) * dz) / (L * L)), d = Math.hypot(x - p.x - dx * k, z - p.z - dz * k); if (d < near) { near = d; const end = k * L < 0.1 ? p : (1 - k) * L < 0.1 ? q : null; best = end && hangs(end) ? 0 : -(a + (b - a) * k); }
    } return best;
  };
  const up = (p) => p.state === 'post' || p.state === 'set' || (p.plate && (p.pl || 0) >= 3);

  // ── the pool gate: built once, swung every frame ──
  const gates = f.runs.filter((r) => r.gate && r.leaf?.pool).map((run) => {
    const g = new THREE.Group(), w = run.len - W * 2 - 0.12, add = (geo, x, y, z, sx, sy, sz, mat = steel) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.castShadow = true; g.add(m); return m; };
    for (const y of [0.15, H - 0.65, H - 0.1]) add(box, w / 2, y, 0, w, 0.125, 0.125);
    add(box, 0.04, H / 2, 0, 0.125, H, 0.125); add(box, w - 0.04, H / 2, 0, 0.125, H, 0.125);
    for (let x = PICK; x < w - 0.1; x += PICK) add(box, x, H / 2, 0, 0.083, H, 0.083);
    for (const y of [0.55, H - 0.6]) add(cyl, -0.06, y, 0, 0.07, 0.42, 0.07);                    // the spring hinges: fat black barrels
    add(box, w + 0.03, H - 0.05, 0, 0.16, 0.34, 0.2, steel); add(cyl, w + 0.03, H + 0.18, 0, 0.05, 0.16, 0.05, zinc);      // the latch, up top, out of a child's reach
    g.visible = false; root.add(g); return { run, g, w };
  });

  function update(player = null, others = null, mine = null) {
    let ib = 0, ih = 0, im = 0, ip = 0, ir = 0, ik = 0;
    f.posts.forEach((p, i) => {
      const pl = p.pl || 0, on = up(p), drop = p.driven ? 0 : (p.drop || 0) * 3.2, foot = p.plate ? 0.09 : -0.4, sd = f.sides[p.sd ?? 0], yaw = Math.atan2(-sd.uz, sd.ux);
      Q.setFromAxisAngle(UP, yaw);
      if (on) {
        const a = postPoint(f, p, foot), b = postPoint(f, p, S.height + 0.1 + (p.driven ? p.high / 12 : -lowOf(p))); C.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const L = C.length();
        const q = new THREE.Quaternion().setFromUnitVectors(UP, C.normalize()).multiply(Q); posts.setMatrixAt(i, M4.compose(A.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + drop, (a[2] + b[2]) / 2), q, Sc.set(W * 2, L, W * 2)));
        caps.setMatrixAt(i, M4.compose(A.set(b[0], b[1] + 0.03 + drop, b[2]), q, Sc.set(W * 2 + 0.05, 0.06, W * 2 + 0.05)));
      } else { if (lying(p)) { const l = S.height + 0.1 + S.depth[p.terminal ? 'term' : 'line'], [e, g] = lyingAt(f, p, l); posts.setMatrixAt(i, M4.compose(A.set((e[0] + g[0]) / 2, W + 0.05, (e[1] + g[1]) / 2), new THREE.Quaternion().setFromUnitVectors(UP, C.set(g[0] - e[0], 0, g[1] - e[1]).normalize()), Sc.set(W * 2, l, W * 2))); } else posts.setMatrixAt(i, Z); caps.setMatrixAt(i, Z); }
      if (!p.plate) { plates.setMatrixAt(i, Z); return; }
      const sl = p.slide || 0, cx = pl ? p.x : p.mx + sd.ux * sl * 0.7, cz = pl ? p.z : p.mz + sd.uz * sl * 0.7;
      plates.setMatrixAt(i, pl >= 3 || (pl === 0 && sl) ? M4.compose(A.set(cx, 0.1, cz), Q, Sc.set(0.333, 0.03, 0.333)) : Z);       // 4 x 4 x 1/4 in. base plate: rides the paint while you mark, back on at 'stand'
      if (pl < 3) for (const k of [-1, 1]) marks.setMatrixAt(im++, M4.compose(A.set(p.mx, 0.095, p.mz), new THREE.Quaternion().setFromAxisAngle(UP, yaw + k * Math.PI / 4), Sc.set(0.45, 0.005, 0.04)));      // the paint cross
      const holesNow = pl >= 2 ? 4 : pl === 1 ? (p.ph || 0) : 0, nuts = pl >= 4 ? 4 : pl === 3 ? (p.ph || 0) : 0;
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([u, v], k) => {
        const x = p.x + (sd.ux * u + sd.nx * v) * 0.11, z = p.z + (sd.uz * u + sd.nz * v) * 0.11;
        if (pl < 3 && k < holesNow) holes.setMatrixAt(ih++, M4.compose(A.set(x, 0.092, z), Q.identity(), Sc.set(0.025, 0.006, 0.025)));
        if (pl >= 3) bolts.setMatrixAt(ib++, M4.compose(A.set(x, 0.14 + (k < nuts ? 0 : 0.05), z), Q.identity(), Sc.set(k < nuts ? 0.032 : 0.022, k < nuts ? 0.05 : 0.14, k < nuts ? 0.032 : 0.022)));      // a loose stud sticks up; a tight one is a nut down on the plate
      });
    });
    // panels, a picket at a time, in the bay's own frame: along u, up, tilted by ptilt (degrees) till someone levels it
    for (const run of f.runs) {
      if (run.gate || !run.panel) continue;
      run.bays.forEach((id, j) => {
        const b = f.bays[id], pa = f.posts[run.posts[j]], pb = f.posts[run.posts[j + 1]], pan = b.pan || 0, lift = b.lift || 0; if (!pan && !(lift > 0.02)) return;
        const dx = pb.x - pa.x, dz = pb.z - pa.z, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d, len = d - W * 2 - 0.06, base = (pa.plate && pb.plate ? 0.09 : 0) + Y0 - (pan ? 0 : (1 - lift) * 0.9);
        const la = pan ? lowOf(pa) : 0, lb = pan ? lowOf(pb) : 0, low = la || lb, tilt = (pan >= 3 ? b.droop || 0 : b.ptilt || 0) * Math.PI / 180 - (low ? Math.atan2(lb - la, d) : 0);      // droop: a finished one that let go (fence/aged.js)
        M5.compose(B.set((pa.x + pb.x) / 2, base + H / 2 - (la + lb) / 2, (pa.z + pb.z) / 2), Q.setFromAxisAngle(UP, Math.atan2(-uz, ux)).multiply(new THREE.Quaternion().setFromAxisAngle(new V3(0, 0, 1), tilt)), Sc.set(1, 1, 1));
        const put = (m, i, x, y, sx, sy, sz) => m.setMatrixAt(i, M4.multiplyMatrices(M5, new THREE.Matrix4().compose(A.set(x, y, 0), Q.identity(), Sc.set(sx, sy, sz))));
        const cut = (x) => (low ? clamp(OFF - (base - (la + lb) / 2 + x * Math.sin(tilt)), 0, H - 1) : 0), foot = low ? Math.max(cut(-len / 2), cut(len / 2)) : 0;      // how much of it would be in the ground there
        for (const y of [Math.max(0.15, foot + 0.07), H - 0.65, H - 0.1]) put(rails, ir++, 0, y - H / 2, len, 0.125, 0.125);
        for (let x = -len / 2 + PICK / 2; x < len / 2; x += PICK) { const c = cut(x); put(picks, ip++, x, c / 2, 0.083, H - c, 0.083); }
        const nb = pan >= 3 ? 4 : pan === 2 ? (b.pbr || 0) : 0;
        BRK.slice(0, nb).forEach(([e, h]) => put(brk, ik++, (e ? 1 : -1) * (len / 2 + 0.02), Math.max((h - 0.5) * H, foot + 0.1 - H / 2), 0.12, 0.16, 0.2));
      });
    }
    // the panel in your hands on the way to its bay (the pass only says 'carry'; one man or two)
    for (const [P, who] of [[mine, player], ...(others?.all || []).map((o) => [o.pass, o.player])]) {
      if (P?.kind !== 'panel' || P.phase !== 'walk' || !P.bay || !who) continue; const sd = f.sides[P.run.side], len = 7.8;
      M5.compose(B.set(who.x - sd.nx * 0.9, 0.45 + H / 2, who.z - sd.nz * 0.9), Q.setFromAxisAngle(UP, Math.atan2(-sd.uz, sd.ux)), Sc.set(1, 1, 1));
      const put = (m, i, x, y, sx, sy, sz) => m.setMatrixAt(i, M4.multiplyMatrices(M5, new THREE.Matrix4().compose(A.set(x, y, 0), Q.identity(), Sc.set(sx, sy, sz))));
      for (const y of [0.15, H - 0.65, H - 0.1]) if (ir < rails.instanceMatrix.count) put(rails, ir++, 0, y - H / 2, len, 0.125, 0.125);
      for (let x = -len / 2 + PICK / 2; x < len / 2 && ip < picks.instanceMatrix.count; x += PICK) put(picks, ip++, x, 0, 0.083, H, 0.083);
    }
    for (const G of gates) {
      const L = G.run.leaf, sd = f.sides[G.run.side], p = f.posts[G.run.posts[0]], on = L.state && L.state !== 'none'; G.g.visible = !!on; if (!on) continue;
      const hung = L.state === 'hung' || L.state === 'shut', swing = hung ? (L.swing || 0) : 1, inS = sd.uz * sd.nx - sd.ux * sd.nz > 0 ? 1 : -1, rot = Math.atan2(-sd.uz, sd.ux);
      const age = (f.t || 0) - (L.hit ?? -99), shake = age > 0 && age < 0.8 ? Math.sin(age * 50) * 0.04 * Math.exp(-age * 6) : 0;
      if (L.state === 'carried' && player) { G.g.position.set(player.x - Math.cos(rot) * G.w * 0.5 - sd.nx * 0.9, 0.9, player.z + Math.sin(rot) * G.w * 0.5 - sd.nz * 0.9); G.g.rotation.set(0, rot, 0); continue; }
      const a = tip(p, 0); G.g.position.set(a.x + sd.ux * (W + 0.06), (hung ? Y0 : 0.15 + (L.lift || 0) * 0.3) + (p.plate ? 0.09 : 0), a.z + sd.uz * (W + 0.06));
      G.g.rotation.set(0, rot - inS * (swing * 1.35 + shake), -(hung ? (L.sag || 0) * 0.006 : 0), 'YXZ');      // swings OUT of the pool yard, the way pool code wants it
    }
    marks.count = im; holes.count = ih; bolts.count = ib; picks.count = ip; rails.count = ir; brk.count = ik; for (const m of [posts, caps, plates]) m.count = n;
    for (const m of [posts, caps, plates, marks, holes, bolts, picks, rails, brk]) m.instanceMatrix.needsUpdate = true;
  }
  return { update };
}

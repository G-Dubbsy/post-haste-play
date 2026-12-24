// fence/tempview.js — draws temp fence panels from the fence data (fence/temp.js). Reads, never changes the game.
//
//   const T = createTempView({ root, fence, steel, zinc });   T.update(player, others, mine)   every frame, from fence/view.js
// 12 ft panels of 1 3/8 in. galvanized tube with a mid rail and 2 x 4 in. welded mesh, standing with both legs in a galvanized foot
// at every joint, a clamp at head height where two meet, a sandbag on each foot, a brace at each corner, and the gate: a panel on a
// wheel, two hinge clamps on the next panel's upright, a chain and lock at the other end. A panel the wind blew over lies flat.
import * as THREE from 'three';
import { glue } from './steel.js';
import { sandbagGeo } from '../actors/props.js';
import { TEMP } from './temp.js';

const V3 = THREE.Vector3, { PI, sin, cos, atan2, hypot, min, max, abs } = Math;

/** The mesh: 2 x 4 in. welded wire, one tile of 4 x 16 openings. */
function meshTex() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 128; const g = c.getContext('2d'); g.strokeStyle = 'rgba(214,221,224,1)'; g.lineWidth = 2.5;
  for (let x = 1; x < 64; x += 16) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 128); g.stroke(); } for (let y = 1; y < 128; y += 8) { g.beginPath(); g.moveTo(0, y); g.lineTo(64, y); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

export function createTempView({ root, fence: f, steel, zinc }) {
  const S = f.spec, H = S.height, R = TEMP.tube / 2, LEG = 0.35, top = H + LEG - 0.25;
  const tube = (x0, y0, x1, y1, r = R) => { const L = hypot(x1 - x0, y1 - y0), g = new THREE.CylinderGeometry(r, r, L, 8); g.rotateZ(-atan2(x1 - x0, y1 - y0)); g.translate((x0 + x1) / 2, (y0 + y1) / 2, 0); return g; };
  // one panel, 12 ft along local x, standing on local y, its legs an inch in from each end going down into the feet
  const frame = glue([tube(0.09, 0, 0.09, top), tube(11.91, 0, 11.91, top), tube(0.09, LEG, 11.91, LEG), tube(0.09, top, 11.91, top), tube(0.09, (LEG + top) / 2, 11.91, (LEG + top) / 2, R * 0.8)]);
  const wire = new THREE.PlaneGeometry(11.8, top - LEG).translate(6, (LEG + top) / 2, 0), tex = meshTex(); tex.repeat.set(11.8 * 6 / 4, (top - LEG) * 3 / 16);
  const meshM = new THREE.MeshStandardMaterial({ color: '#cfd6d9', map: tex, alphaMap: tex, transparent: true, alphaTest: 0.3, metalness: 0.6, roughness: 0.5, side: THREE.DoubleSide, envMap: steel.envMap });
  const sand = new THREE.MeshStandardMaterial({ color: '#b89c62', roughness: 0.95 }), rubber = new THREE.MeshStandardMaterial({ color: '#1c1d1f', roughness: 0.8 }), lock = new THREE.MeshStandardMaterial({ color: '#c48a22', metalness: 0.7, roughness: 0.35 });
  const one = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true; return m; };
  const panel = () => { const g = new THREE.Group(); g.add(one(frame, steel), one(wire, meshM)); g.visible = false; root.add(g); return g; };
  const bays = f.bays.map((b) => (b.gate ? null : panel())), carried = new Map();      // carried: in everybody's arms, two for one who is piled high
  // feet, sandbags, clamps, braces: one mesh each per joint, few enough
  const footG = glue([new THREE.BoxGeometry(TEMP.foot, 0.1, 0.34).translate(0, 0.05, 0), new THREE.CylinderGeometry(0.05, 0.05, 0.5, 6).translate(0, 0.3, -0.09), new THREE.CylinderGeometry(0.05, 0.05, 0.5, 6).translate(0, 0.3, 0.09)]);      // the two pins, 2 in. apart: one leg of each panel
  const bagG = sandbagGeo(), clampG = glue([new THREE.BoxGeometry(0.22, 0.42, 0.34), new THREE.CylinderGeometry(0.035, 0.035, 0.5, 6).rotateZ(PI / 2)]);
  const per = f.posts.map((p) => { const g = new THREE.Group(), foot = one(footG, zinc), bag = one(bagG, sand), cl = one(clampG, zinc), low = one(clampG, zinc), br = one(tube(0, 0, 0, 1, 0.07), steel), bf = one(footG, zinc), bb = one(bagG, sand); for (const m of [foot, bag, cl, low, br, bf, bb]) { m.visible = false; g.add(m); } root.add(g); return { p, g, foot, bag, cl, low, br, bf, bb }; });
  // which way each joint faces: along its own side, and into the yard (a corner: halfway between its two sides)
  for (const o of per) { const sds = f.sides.filter((s) => s.posts.includes(o.p.id)); o.ux = sds[0].ux; o.uz = sds[0].uz; let nx = 0, nz = 0; for (const s of sds) { nx += s.nx; nz += s.nz; } const l = hypot(nx, nz) || 1; o.nx = nx / l; o.nz = nz / l; }
  // the gate: a panel on a wheel
  const gates = f.runs.filter((r) => r.gate && r.leaf?.temp).map((run) => {
    const g = new THREE.Group(), w = run.len - 0.5, k = w / 12, inner = new THREE.Group(); g.add(inner);
    const fr = one(frame, steel), wi = one(wire, meshM); fr.scale.x = wi.scale.x = k; inner.add(fr, wi);
    const wheel = one(new THREE.CylinderGeometry(0.4, 0.4, 0.22, 16).rotateX(PI / 2), rubber); wheel.position.set(w - 0.6, 0.0, 0); const fork = one(tube(w - 0.6, 0, w - 0.4, 0.9, 0.05), zinc); inner.add(wheel, fork);
    const hinges = [0.9, top - 0.6].map((y) => { const m = one(clampG, zinc); m.position.set(0.1, y, 0); inner.add(m); return m; });
    const chain = new THREE.Group(); for (let i = 0; i < 7; i++) { const l = one(new THREE.TorusGeometry(0.07, 0.018, 5, 8), zinc); l.position.set(0, -i * 0.12, 0); l.rotation.y = i % 2 ? PI / 2 : 0; chain.add(l); } const pad = one(new THREE.BoxGeometry(0.16, 0.2, 0.08), lock); pad.position.set(0, -0.9, 0); chain.add(pad); chain.position.set(w + 0.25, top - 1.1, 0); inner.add(chain);
    root.add(g); return { run, g, inner, w, wheel, hinges, chain };
  });
  const passOf = (P, kind) => (P?.kind === kind ? P : null);
  let time = 0;
  /** Stand a panel group from post a to post c; tilt: 0 up, + toward the yard. */
  function place(g, ax, az, cx, cz, tilt = 0, lift = 0, s = 0) {
    const L = hypot(cx - ax, cz - az) || 12, ux = (cx - ax) / L, uz = (cz - az) / L; g.visible = true; g.position.set(ax + ux * s, lift, az + uz * s); g.scale.x = L / 12;
    g.rotation.set(0, 0, 0); g.rotation.order = 'YXZ'; g.rotation.y = atan2(-uz, ux); g.rotation.x = tilt;
  }
  /** Which way local +z points at this side: +1 toward the yard. */
  const zIn = (sd) => (sd.uz * sd.nx - sd.ux * sd.nz > 0 ? -1 : 1);
  function update(player, others, mine) {
    time += 1 / 60; const all = [mine, ...(others?.all || []).map((o) => o.pass)].filter(Boolean);
    const tp = all.find((P) => P.kind === 'tpanel'), base = all.find((P) => P.kind === 'base'), cp = all.find((P) => P.kind === 'clamp'), bp = all.find((P) => P.kind === 'bag'), gp = all.find((P) => P.kind === 'tgate');
    // the panels
    f.bays.forEach((b, i) => {
      const g = bays[i]; if (!g) return; const a = f.posts[b.a], c = f.posts[b.b], sd = f.sides[f.runs[b.run].side], zi = zIn(sd);
      if (b.pan === 1) place(g, a.x, a.z, c.x, c.z, (b.wob || 0) * 0.07 * zi);
      else if (b.fell) place(g, a.x, a.z, c.x, c.z, zi * (b.fdir || 1) * PI / 2 * 0.985, 0.1);
      else g.visible = false;
      if (tp && tp.bay?.b === b && (tp.phase === 'lift' || tp.phase === 'sit')) { const up = tp.phase === 'sit' ? 1 : min(1.1, tp.lift || 0); place(g, a.x, a.z, c.x, c.z, zi * (b.fell ? (b.fdir || 1) : 1) * (1 - up) * PI / 2 * 0.985, tp.phase === 'sit' ? 0.3 : 0.1, tp.phase === 'sit' ? (tp.slide || 0) : 0); }
    });
    // the one in his arms
    for (const g of carried.values()) g.visible = false;
    const arms = (key, pl, n, two, top = false) => { if (!pl || pl.carry !== 'gate' || !(n > 0)) return; let g = carried.get(key); if (!g) carried.set(key, g = panel()); g.visible = true; const h = pl.heading, k = top ? 0.55 : 0, rx = cos(h), rz = -sin(h), step = min(1, (pl.speed || 0) / 8), sw = sin(time * (2.4 + step * 3)) * (two ? 0.02 : 0.05 + 0.05 * step), off = 1.2 + k, ry = h + PI / 2 + 0.16; g.position.set(pl.x + rx * off - 5.4 * cos(ry), 0.75 + abs(sin(time * 7)) * 0.08 * step, pl.z + rz * off + 5.4 * sin(ry)); g.scale.x = 1; g.rotation.order = 'YXZ'; g.rotation.set(sw, ry, sw * 0.25);      // his hand near the middle of it, the front a little across him so it shows from behind
    };
    arms('me', player, 1, player?.slow > 1.6); arms('me2', player, (player?.armful || 0) - 1, false, true); for (const { n, player: q } of others?.all || []) { arms(`p${n}`, q, 1, false); arms(`p${n}2`, q, (q?.armful || 0) - 1, false, true); } (f.gang?.() || []).forEach((s, i) => arms(`g${i}`, s, 1, false));      // the hired crew: one each
    // feet, bags, clamps, braces
    for (const o of per) {
      const p = o.p, set = p.state === 'set', sliding = base?.post === p && base.phase === 'place';
      o.g.position.set(set ? p.x : p.mx + o.nx * (p.slide || 0), 0, set ? p.z : p.mz + o.nz * (p.slide || 0)); o.g.rotation.y = atan2(-o.nz, o.nx);
      o.foot.visible = set || sliding; o.foot.position.y = sliding ? 0.5 : 0;
      o.bag.visible = p.bag === 1 || (bp?.post === p && bp.phase === 'drop'); o.bag.position.set(0.75, bp?.post === p && bp.phase === 'drop' && p.bag !== 1 ? 0.16 + 2.4 * max(0, 1 - (bp.lift || 0)) : 0.16, 0);
      const turning = cp?.post === p && cp.phase === 'turn', clamped = p.cl === 1 || (turning && cp.k > 0) || (p.clT > 0 && turning), rattle = p.cl === 1 && (p.clq ?? 1) < TEMP.LOOSE ? sin(time * 34 + p.id) * 0.12 * min(1, f.bays.reduce((a, b) => (b.a === p.id || b.b === p.id ? a + Math.abs(b.wob || 0) : a), 0) * 3) : 0;
      o.cl.visible = clamped; o.cl.position.set(0, top - 0.9, 0); o.cl.rotation.set(rattle, 0, turning ? (cp.k || 0) * 0.6 : 0); o.low.visible = false;
      // a brace: from out in the yard up to the corner, 4.6 ft up, with its own foot and bag
      const brace = p.br === 1 || (bp?.post === p && bp.phase === 'brace'); o.br.visible = o.bf.visible = o.bb.visible = brace;
      if (brace) { const d = p.br === 1 ? 4.2 : 4.2 + (bp.err || 0); o.br.scale.set(1, hypot(d, 4.6), 1); o.br.position.set(d, 0.1, 0); o.br.rotation.set(0, 0, atan2(d, 4.6)); o.bf.position.set(d, 0, 0); o.bf.rotation.y = PI / 2; o.bb.position.set(d + 0.1, 0.16, 0.5); }
      void o.ux;
    }
    // the gate on its wheel
    for (const G of gates) {
      const L = G.run.leaf, sd = f.sides[G.run.side], hp = f.posts[G.run.posts[0]], inS = sd.uz * sd.nx - sd.ux * sd.nz > 0 ? 1 : -1, hung = L.state === 'hung' || L.state === 'shut';
      G.g.visible = hung; if (!hung) continue;
      const rot = atan2(-sd.uz, sd.ux), swing = L.swing || 0; G.g.position.set(hp.x + sd.ux * 0.25, 0, hp.z + sd.uz * 0.25); G.g.rotation.order = 'YXZ'; G.g.rotation.set(0, rot - inS * swing * 1.35, 0);
      const lifting = gp?.run === G.run && gp.phase === 'wheel'; G.inner.rotation.z = lifting ? (gp.lift || 0) * 0.05 : -(L.sag || 0) * 0.004; G.inner.position.y = 0.4;
      G.wheel.rotation.z = -swing * 6; const pins = L.tg >= 1 ? 2 : L.pins || 0; G.hinges.forEach((m, k) => { m.visible = pins > k; });
      G.chain.visible = L.state === 'shut' || (gp?.run === G.run && gp.phase === 'chain'); G.chain.rotation.x = gp?.run === G.run && gp.phase === 'chain' ? (L.chain || 0) : 0;
    }
    void V3;
  }
  return { update };
}

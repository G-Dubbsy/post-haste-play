// play/hoselay.js: the hoses of one yard when you point at things (?point=1): fast to the house, taken hold of with E, dragged, let go. The rule is in
// play/hose.js, what one does round the bit is in play/wrap.js, and what can be pointed at is play/grabs.js.
//
//   const lay = makeHoses({ scene, world, y, tap, me, you, duo });
//   lay.add(h, pts)     h: one of wrap's hoses. h.pts from now on is where it lies      lay.wall([x, z]) -> the place on the house it runs from
//   lay.lines()         for play/grabs.js        lay.holding   { say, drop() } or null
//   lay.water(x, z)     does water come out near there: is the free end of one of them within WATER ft?        posts(): what it catches on. wet(): for the words while he drags it
//   lay.step()          before he walks           lay.after()   once he has      lay.draw()   every picture        lay.gone(h)   it is round the bit
//
// Players: each has a number, the host is 0. The host says who has which hose and where the ones on the grass lie (pack). Somebody else asks for one,
// drags it in his own picture without waiting, and says where he left it. A hose has one hand on it at most: who the host says first has it.
import * as THREE from 'three';
import { makeHose, drag } from './hose.js';
import { AIM } from '../fence/look.js';
import { emit } from '../shared/bus.js';

const { sin, cos, hypot, min, max, abs, PI } = Math, R = 0.11, SIDES = 6, FINE = 2, SPAN = 3.2, HAND = [0.95, 0.35, 2.55], GRACE = 1.5, H = 1 / 60;
/** How near the free end has to lie to the wheelbarrow for the mix, ft. */
export const WATER = 25;      // HAND: right, ahead and up of him, feet. SPAN: how far either side of his hand it hangs off the grass

export function makeHoses({ scene, world = null, y = () => 0, tap, me, you = () => null, duo = null, posts = null, wet = () => false }) {
  const st = me.state, host = !duo || duo.boss, ME = host ? 0 : duo.no ?? 1, root = new THREE.Group(), list = [], thin = (s) => !!s.lies || (s.r != null ? s.r < 1 : min(s.hx, s.hz) < 0.6); root.name = 'hoses'; scene.add(root);
  const slide = world ? (x, z) => { const o = world.slide(x, z, 0.2, thin); return [o.x, o.z]; } : undefined, red = new THREE.MeshLambertMaterial({ color: '#c9482e' }), brass = new THREE.MeshLambertMaterial({ color: '#b08d3c' }), tipG = new THREE.CylinderGeometry(0.1, 0.17, 0.7, 8).rotateX(PI / 2).translate(0, 0.05, 0.25); let was = [st.x, st.z], mine = null, reach = [0, 0], tight = 0, v3 = new THREE.Vector3(), spot = null;
  const mates = () => (duo ? duo.mates : []), handAt = (s) => { const c = cos(s.heading), n = sin(s.heading); return [HAND[0] * c - HAND[1] * n, -HAND[0] * n - HAND[1] * c]; };

  // ── The tap: on the wall of the house nearest to where the hose starts ──
  function wall(p) {
    if (spot) return spot; let b = null, bd = 1; const far = 14; if (world) for (let i = 0; i < 32; i++) { const a = i / 32 * PI * 2, k = world.ray(p[0], 3, p[1], p[0] + sin(a) * far, 3, p[1] + cos(a) * far, 0.05, (s) => s.r != null || min(s.hx, s.hz) < 5 || (s.top ?? 9) < 8); if (k < bd - 0.004) { bd = k; b = a; } }
    const g = new THREE.Group(), pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.5, 8).rotateX(PI / 2), brass), wheel = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.045, 6, 12), red), nose = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.3, 8), brass);
    spot = b === null ? [...p] : [p[0] + sin(b) * (bd * far - 0.3), p[1] + cos(b) * (bd * far - 0.3)]; pipe.position.set(0, 2.3, -0.1); nose.position.set(0, 2.12, 0.12); wheel.position.set(0, 2.52, 0.02); wheel.rotation.x = PI / 2; g.add(pipe, wheel, nose);
    if (b === null) { const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 2.4, 8), brass); post.position.set(0, 1.2, -0.2); g.add(post); } g.position.set(spot[0], y(...spot), spot[1]); g.rotation.y = b === null ? 0 : b + PI; for (const m of g.children) m.castShadow = true; root.add(g); return spot;
  }

  // ── What it looks like: the hose, and a hair of a line along the top of it ──
  function view(q) {
    const n = (q.rope.pts.length - 1) * FINE + 1, pos = new Float32Array(n * SIDES * 3), nor = new Float32Array(n * SIDES * 3), top = new Float32Array(n * 2 * 3), ix = [], tx = [];
    for (let i = 0; i < n - 1; i++) { for (let j = 0; j < SIDES; j++) { const a = i * SIDES + j, b = i * SIDES + (j + 1) % SIDES; ix.push(a, a + SIDES, b, b, a + SIDES, b + SIDES); } tx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); }
    const g = new THREE.BufferGeometry(), l = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setIndex(ix); l.setAttribute('position', new THREE.BufferAttribute(top, 3)); l.setIndex(tx);
    q.mesh = new THREE.Mesh(g, red); q.line = new THREE.Mesh(l, new THREE.MeshBasicMaterial({ color: AIM.color.other, transparent: true, opacity: 0, depthWrite: false, toneMapped: false, fog: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4 })); q.line.renderOrder = 5; q.line.visible = false; q.mesh.frustumCulled = q.line.frustumCulled = false; q.mesh.castShadow = q.mesh.receiveShadow = true; q.nose = new THREE.Mesh(tipG, brass); q.nose.castShadow = true; root.add(q.mesh, q.line, q.nose); q.n = n; q.C = new Float32Array(n * 3); q.stale = true;
  }
  /** hand: [x, y, z] of the hand it is in, or null. */
  function shape(q, hand) {
    const P = q.rope.pts, m = P.length, s = q.rope.s, C = q.C, up = P.map(([x, z], i) => { let u = x, v = z, h = y(x, z) + R; const d = i * s; if (d < 2.6) h += 2 * (1 - d / 2.6) ** 2; if (hand) { const w = max(0, 1 - abs(i - q.k) * s / SPAN) ** 2; u += (hand[0] - P[q.k][0]) * w; v += (hand[2] - P[q.k][1]) * w; h += (hand[1] - h) * w; } return [u, h, v]; }), at = (i) => up[max(0, min(m - 1, i))];
    for (let i = 0; i < q.n; i++) { const j = Math.floor(i / FINE), t = i / FINE - j, a = at(j - 1), b = at(j), c = at(j + 1), d = at(j + 2); for (let k = 0; k < 3; k++) C[i * 3 + k] = t ? 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t) : b[k]; }
    const pos = q.mesh.geometry.attributes.position, nor = q.mesh.geometry.attributes.normal, top = q.line.geometry.attributes.position, W = AIM.hose / 2;
    for (let i = 0; i < q.n; i++) {
      const a = max(0, i - 1) * 3, b = min(q.n - 1, i + 1) * 3, o = i * 3; let dx = C[b] - C[a], dy = C[b + 1] - C[a + 1], dz = C[b + 2] - C[a + 2]; const l = hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l; let sx = -dz, sz = dx; const e = hypot(sx, sz); if (e < 1e-3) { sx = 1; sz = 0; } else { sx /= e; sz /= e; } const ux = -sz * dy, uy = sz * dx - sx * dz, uz = sx * dy, f = uy < 0 ? -1 : 1;
      for (let j = 0; j < SIDES; j++) { const w = j / SIDES * PI * 2, c = cos(w), n = sin(w) * f, x = sx * c + ux * n, v = uy * n, z = sz * c + uz * n; pos.setXYZ(i * SIDES + j, C[o] + x * R, C[o + 1] + v * R, C[o + 2] + z * R); nor.setXYZ(i * SIDES + j, x, v, z); }
      for (const k of [0, 1]) top.setXYZ(i * 2 + k, C[o] + sx * W * (k ? 1 : -1), C[o + 1] + R + 0.015, C[o + 2] + sz * W * (k ? 1 : -1));
    }
    pos.needsUpdate = nor.needsUpdate = top.needsUpdate = true; { const e = (q.n - 1) * 3, b = e - 3; q.nose.position.set(C[e], C[e + 1], C[e + 2]); q.nose.rotation.y = Math.atan2(C[e] - C[b], C[e + 2] - C[b + 2]); }
  }

  const free = () => !me.on && !me.hopping && !st.carry && !st.busy && !st.path && st.mode === 'walk' && st.tool !== 'mixbarrow' && (you()?.mode ?? 'free') === 'free', round = (p) => p.map(([x, z]) => [Math.round(x * 100) / 100, Math.round(z * 100) / 100]);
  const put = (q, pts) => { q.rope.pts = pts; q.h.pts = q.rope.pts; q.stale = true; }, lie = (q) => { q.by = null; q.ver++; q.stale = true; q.h.warned = false; };
  /** Let go, wherever it is. tell: say so to the host. */
  function drop(tell = true) { const q = mine; if (!q) return; mine = null; q.t = GRACE; if (host) { put(q, round(q.rope.pts)); lie(q); } else { q.by = null; q.stale = true; if (tell) duo.ask('hose', { i: q.h.i, p: round(q.rope.pts) }); else q.ver = -1; } emit('step', { surface: 'grass', x: st.x, y: 0, z: st.z, q: 0.5, side: 'r' }); }
  function take(i, x, z) {
    const q = list[i]; if (!q || !q.h.live || q.by !== null || mine || !free()) return 'other'; const near = q.rope.near(x, z); q.k = max(2, near.k); q.by = ME; q.t = GRACE; mine = q; tight = 0; const p = q.rope.pts[q.k]; reach = [p[0] - st.x, p[1] - st.z]; was = [st.x, st.z]; if (!host) duo.ask('hose', { i, k: q.k }); emit('step', { surface: 'grass', x: p[0], y: 0, z: p[1], q: 0.6, side: 'l' }); return true;
  }

  return {
    list, wall, take, drop, tapped: () => spot,
    add(h, pts) { const q = { h, rope: makeHose(pts, { slide, posts }), by: null, k: 0, ver: 0, t: 0 }; h.pts = q.rope.pts; view(q); list.push(q); },
    gone(h) { const q = list[h.i]; if (!q) return; if (mine === q) mine = null; q.by = null; q.mesh.visible = q.line.visible = q.nose.visible = false; },
    water: (x, z) => list.some((q) => { const e = q.rope.pts.at(-1); return q.h.live && hypot(e[0] - x, e[1] - z) < WATER; }),
    get holding() { return mine && { say: tight > 0.25 ? `Let go of the hose. ${mine.rope.caught ? 'It is caught on a post: walk it back round' : 'That is as far as it goes'}` : wet() ? 'Let go of the hose. The wheelbarrow has water from here' : 'Let go of the hose', drop, i: mine.h.i }; },
    lines() { return mine ? [] : list.filter((q) => q.h.live && q.by === null).map((q) => { const a = q.rope.near(st.x, st.z); return { i: q.h.i, obj: q.mesh, x: a.x, z: a.z, near: q.rope.near, show: (k) => { q.line.visible = k > 0.01; q.line.material.opacity = min(1, k * 2.4); } }; }); },
    dim() { for (const q of list) q.line.visible = false; },
    step() {
      was = [st.x, st.z]; if (mine && !free()) drop(); for (const q of list) q.t = max(0, q.t - H);
      const S = !host && duo.now.hs; if (S) list.forEach((q, i) => {
        const s = S[i]; if (!s) return; const [by, k, ver] = s, o = by < 0 ? null : by;
        if (mine === q) { if ((o !== null && o !== ME) || (o === null && !q.t)) { drop(false); q.t = 0; if (o !== null) emit('digNote', { text: 'Somebody got to that hose first', who: 'you' }); } return; }
        if (o === ME) return; q.by = o; q.k = k; const P = duo.now[`h${i}`]; if (o === null && ver !== q.ver && P && P[0] === ver && !q.t) { q.ver = ver; const L = []; for (let j = 1; j < P.length; j += 2) L.push([P[j], P[j + 1]]); if (L.length === q.rope.pts.length) put(q, L); }
      });
    },
    after() {
      if (mine) { const to = handAt(st), dx = to[0] - reach[0], dz = to[1] - reach[1], d = hypot(dx, dz), e = min(1, 9 * H / (d || 1)); reach = [reach[0] + dx * e, reach[1] + dz * e]; const x = st.x, z = st.z, r = drag(mine.rope, mine.k, st, was, reach); tight = r ? min(1, tight + H * 2) : max(0, tight - H); if (r) { const vx = (st.x - was[0]) / H, vz = (st.z - was[1]) / H; if (hypot(st.x - x, st.z - z) > 1e-4) { st.vx = vx; st.vz = vz; st.speed = hypot(vx, vz); } } mine.h.pts = mine.rope.pts; mine.stale = true; }
      for (const q of list) if (q.by !== null && q !== mine) { const m = mates().find((w) => (host ? w.n + 1 : w.n) === q.by); if (!m || m.state.mode === 'away') { if (host) lie(q); continue; } const [hx, hz] = handAt(m.state); if (q.rope.move(q.k, m.state.x + hx, m.state.z + hz)) { q.h.pts = q.rope.pts; q.stale = true; } }
    },
    draw() { for (const q of list) if (q.h.live && q.stale) { let hand = null; const p = q.by === null ? null : q === mine ? { person: me.person } : mates().find((w) => (host ? w.n + 1 : w.n) === q.by); if (p?.person?.hand) { p.person.obj.updateMatrixWorld(true); p.person.hand('r').getWorldPosition(v3); hand = [v3.x, v3.y, v3.z]; const g = q.rope.pts[q.k], d = hypot(hand[0] - g[0], hand[2] - g[1]), f = max(0, min(1, (4 - d) / 2)); hand = [g[0] + (hand[0] - g[0]) * f, y(...g) + R + (hand[1] - y(...g) - R) * f, g[1] + (hand[2] - g[1]) * f]; } shape(q, hand); q.stale = q.by !== null; } },
    // ── Over the wire ──
    pack() { const o = { hs: list.map((q) => [q.by ?? -1, q.k, q.ver]) }; list.forEach((q, i) => { if (q.by === null) { if (q.said !== q.ver) { q.said = q.ver; q.out = [q.ver, ...round(q.rope.pts).flat()]; } } if (q.out) o[`h${i}`] = q.out; }); return o; },
    /** Host: number `who` takes hold of one, or lets go of it and says how it lies. */
    apply(v, who = 1) { const q = list[v?.i]; if (!host || !q || !q.h.live) return; if (v.p) { if (q.by !== who) return; if (Array.isArray(v.p) && v.p.length === q.rope.pts.length) { const [a, b] = q.rope.pts[0]; put(q, v.p); q.rope.pts[0][0] = a; q.rope.pts[0][1] = b; } lie(q); } else if (q.by === null) { q.by = who; q.k = max(2, min(q.rope.pts.length - 1, v.k | 0)); q.stale = true; } },
    dispose() { root.traverse((m) => { m.geometry?.dispose(); }); for (const q of list) q.line.material.dispose(); red.dispose(); brass.dispose(); tipG.dispose(); root.removeFromParent(); },
  };
}

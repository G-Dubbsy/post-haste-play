// play/wrap.js: auger wrap. A garden hose runs from the house tap across the lawn and over a paint mark. Bore down on it
// and it winds round the bit: the machine stops dead, whoever is standing on the hose goes over, and the hose is on the
// bill. Tap Space to tear it off. A roll of chain link in reach of the bit does the same: one lying by the hole, or the
// stack in an orange box. The roll is scrap and its replacement is back on the truck.
// On foot, E drags the hose off the fence line before anybody bores on it. With ?point=1 he takes hold of it and drags it himself (play/hoselay.js).
//
//   const wrap = makeWrap({ scene, fence, mh, world, tap, load: () => haul.load, me, you: () => you, fine, seed, full });
//   wrap.step(input)      every frame, before the mayhem's own step
//   wrap.hint(K)          the E prompt, '' when there is none
//
// Two players lay the same hoses from the same seed. 'wrap' and 'hoseClear' go over the wire (duo/game.js): the host takes
// the roll off the count and knocks people over, the one who bored on it pays.
import * as THREE from 'three';
import { on, emit } from '../shared/bus.js';
import { E, mine as myE } from '../shared/press.js';
import { makeHoses } from './hoselay.js';

const { sin, cos, hypot, min, max, PI } = Math, HOSE = 25, ROLL = 40;
const rngOf = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
/** How far (x, z) is from a hose, a list of [x, z]. */
const off = (pts, x, z) => { let d = 1e9; for (let i = 0; i < pts.length - 1; i++) { const [ax, az] = pts[i], ex = pts[i + 1][0] - ax, ez = pts[i + 1][1] - az, k = min(1, max(0, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1))); d = min(d, hypot(ax + ex * k - x, az + ez * k - z)); } return d; };
const curve = (ctl, n) => new THREE.CatmullRomCurve3(ctl.map(([x, z]) => new THREE.Vector3(x, 0, z))).getPoints(n).map((p) => [p.x, p.z]);

export function makeWrap({ scene, fence, mh, world = null, tap, load = () => null, me, you = () => null, fine = () => {}, seed = 1, full = false, duo = null, wet = () => false }) {
  const R = rngOf((seed * 2654435761) >>> 0), hoses = [], wound = {}, offs = [], host = !mh.M?.remote, st = me.state, gy = (x, z) => mh.ground(x, z);
  const clear = (ax, az, bx, bz) => !world || world.ray(ax, 1, az, bx, 1, bz, 0.3) >= 1;
  const own = E.point && tap ? makeHoses({ scene, world, y: gy, tap, me, you, duo, wet, posts: () => { const L = []; for (const f of [fence, fence.old]) for (const p of f?.posts || []) if (p.state === 'post' || p.state === 'set' || p.state === 'loose') L.push([p.x, p.z]); return L; } }) : null, lift = (h) => (own ? own.gone(h) : mh.unhose(h.pts));
  /** A garden hose is LONG ft, whatever it lies across: what is left over lies in rings by the tap, clear of the marks. In a big yard it is a longer one. */
  const LONG = fence.posts.some((p) => hypot(p.mx - tap?.[0], p.mz - tap?.[1]) > 70) ? 100 : 75, ringed = (pts, i) => {
    let n = 0; for (let k = 1; k < pts.length; k++) n += hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]); const more = LONG - n; if (more < 6) return pts; const turns = Math.round(more / 9.4), r = more / (PI * 2 * max(1, turns));
    for (const [dx, dz] of [[0, 0], [3.4, 0], [-3.4, 0], [0, 3.4], [0, -3.4], [5, 0], [-5, 0], [3.4, 3.4], [-3.4, 3.4], [3.4, -3.4], [-3.4, -3.4]].slice(i * 2)) {
      const cx = tap[0] + dx, cz = tap[1] + dz; if ((world && (!world.free(cx, cz, r + 0.3) || !clear(...tap, cx, cz))) || fence.posts.some((p) => hypot(p.mx - cx, p.mz - cz) < r + 2)) continue; const a0 = Math.atan2(pts[0][1] - cz, pts[0][0] - cx), out = [], m = max(1, turns) * 12; for (let k = 0; k <= m; k++) { const a = a0 + k / m * PI * 2 * max(1, turns), q = r * (1 - 0.12 * sin(k / m * PI)); out.push([cx + cos(a) * q, cz + sin(a) * q]); } return [pts[0], ...out, ...pts.slice(1)];
    } return pts;
  };
  const lay = (h, pts) => { if (own) { const w = own.wall(tap); pts = ringed(pts, h.i); return own.add(h, hypot(w[0] - pts[0][0], w[1] - pts[0][1]) > 0.5 ? [w, ...pts] : pts); } if (h.pts) mh.unhose(h.pts); h.pts = mh.hose(pts, 0.11, '#c9482e') || pts; };
  const coil = ([x, z]) => { const out = []; for (let i = 0; i <= 14; i++) { const a = i / 14 * PI * 3.4, r = 1.5 - i * 0.045; out.push([x + cos(a) * r, z + sin(a) * r]); } return out; };

  // ── Lay them: tap, a lazy S across the grass, over a mark, and a few feet past it ──
  if (tap) {
    const [tx, tz] = tap, got = fence.posts.filter((p) => p.state === 'mark').map((p) => ({ p, d: hypot(p.mx - tx, p.mz - tz) })).filter((q) => q.d > 14 && q.d < 75 && clear(tx, tz, q.p.mx, q.p.mz)).sort((a, b) => a.d - b.d), n = min(got.length, full && fence.posts.length > 14 ? 2 : 1), used = [];
    for (let i = 0; i < n; i++) {
      const pool = got.filter((q) => !used.some((u) => hypot(u.mx - q.p.mx, u.mz - q.p.mz) < 18)).slice(0, 5); if (!pool.length) break; const { p, d } = pool[Math.floor(R() * pool.length)]; used.push(p);
      const ux = (p.mx - tx) / d, uz = (p.mz - tz) / d, w1 = (2 + R() * 3) * (R() < 0.5 ? -1 : 1), w2 = -w1 * (0.5 + R() * 0.6), a = (R() - 0.5) * 1.1, ex = ux * cos(a) - uz * sin(a), ez = ux * sin(a) + uz * cos(a); let past = 5 + R() * 4; if (!clear(p.mx, p.mz, p.mx + ex * past, p.mz + ez * past)) past = 2;
      const h = { i: hoses.length, post: p.id, live: true, moved: false, warned: false, pts: null }; lay(h, curve([[tx, tz], [tx + ux * d * 0.33 - uz * w1, tz + uz * d * 0.33 + ux * w1], [tx + ux * d * 0.68 - uz * w2, tz + uz * d * 0.68 + ux * w2], [p.mx, p.mz], [p.mx + ex * past, p.mz + ez * past]], 20)); hoses.push(h);
    }
  }

  // ── What is wound round the bit: drawn at the hole till it is torn off ──
  const hoseLook = new THREE.MeshLambertMaterial({ color: '#c9482e' }), wire = new THREE.MeshLambertMaterial({ color: '#aab3b8', wireframe: true }), core = new THREE.MeshLambertMaterial({ color: '#7d868b' });
  function ball(what, x, z) {
    const g = new THREE.Group(); g.position.set(x, gy(x, z), z);
    if (what === 'hose') { for (let i = 0; i < 5; i++) { const m = new THREE.Mesh(new THREE.TorusGeometry(0.5 + (i % 2) * 0.12, 0.11, 6, 18), hoseLook); m.rotation.set(PI / 2 + (i % 2 ? 0.16 : -0.12), 0, i * 0.7); m.position.y = 0.35 + i * 0.26; m.castShadow = true; g.add(m); } const tail = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0.5, 0.4, 0), new THREE.Vector3(1.6, 0.12, 0.7), new THREE.Vector3(3.2, 0.1, 0.2), new THREE.Vector3(4.6, 0.1, 1.1)]), 16, 0.11, 6), hoseLook); g.add(tail); }
    else { const a = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 0.8, 2.6, 14, 6, true), wire), b = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.55, 2.2, 10), core), c = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 2.2, 10, 5), wire); a.position.y = 1.5; a.rotation.z = 0.12; b.position.y = 1.4; c.rotation.x = -PI / 2 + 0.1; c.position.set(2.6, 0.25, 0.4); a.castShadow = b.castShadow = true; g.add(a, b, c); }
    g.rotation.y = R() * 6; scene.add(g); return g;
  }
  const toss = (g) => { if (!g) return; g.traverse((m) => { if (m.geometry) m.geometry.dispose(); }); g.removeFromParent(); };

  // ── The dig asks, every frame the bit is in the top of a hole (fence/passes/dig.js) ──
  fence.wraps = (bit, auger) => {
    const x = bit.x, z = bit.z, m = auger.kind || 'auger';
    const h = hoses.find((q) => q.live && off(q.pts, x, z) < 0.8); if (h) { emit('wrap', { what: 'hose', i: h.i, x, z, m }); return { what: 'garden hose', taps: 5 }; }
    let roll = false; for (const t of mh.things.values()) if (t.kind === 'roll' && !t.gone && hypot(t.cur[0] - x, t.cur[2] - z) < 2.7) { roll = true; break; }
    if (roll || load()?.meshAt(x, z)) { emit('wrap', { what: 'mesh', i: -1, x, z, m }); return { what: 'chain link', taps: 8 }; }
    return null;
  };

  offs.push(on('wrap', (d) => {
    toss(wound[d.m]); wound[d.m] = ball(d.what, d.x, d.z);
    if (d.what === 'hose') {
      const h = hoses[d.i]; if (h?.live) {
        if (host) for (const p of mh.people) { if (mh.folk.driving(p) || !mh.folk.standing(p) || off(h.pts, p.st.x, p.st.z) > 1.4) continue; const dx = d.x - p.st.x, dz = d.z - p.st.z, l = hypot(dx, dz) || 1; mh.knock(p, { v: [dx / l * 9, 7, dz / l * 9], spin: [dz / l * 4, 0, -dx / l * 4], by: 'hose', how: 'trip', speed: 10 }); }
        h.live = false; lift(h);
      }
    } else if (host) {                                                         // the roll is scrap: it comes off the ground or out of the box, and another is back on the truck
      let t = null, bd = 3.4; for (const q of mh.things.values()) { const dd = hypot(q.cur[0] - d.x, q.cur[2] - d.z); if (q.kind === 'roll' && !q.gone && dd < bd) { bd = dd; t = q; } }
      if (t) { mh.M.W.remove(t); load()?.back('mesh'); } else load()?.meshAt(d.x, d.z, true);
    }
    if (host) mh.M.count.add('wraps');
    if (!d.far) { const n = d.what === 'hose' ? HOSE : ROLL; fine(n); emit('digNote', { text: d.what === 'hose' ? `The garden hose is round the bit! Tap Space to tear it off. $${n} on the bill` : `A roll of chain link is round the bit! Tap Space to tear it off. $${n} on the bill`, who: 'you' }); }
  }));
  offs.push(on('wrapOff', (d) => { toss(wound[d.m]); wound[d.m] = null; }));
  offs.push(on('hoseClear', (d) => { const h = hoses[d.i]; if (!h?.live || h.moved) return; h.moved = true; lay(h, coil([tap[0] + (d.sx || 0), tap[1] + (d.sz || 0)])); }));

  // ── On foot: drag it clear. On the machine: one warning, the first time the bit comes up to it ──
  const inWay = (h) => h.live && !h.moved, over = (h, p) => p.state === 'mark' && off(h.pts, p.mx, p.mz) < 0.9, reach = () => (own || me.on || st.carry || st.busy || st.path || (you() && you().mode !== 'free') ? null : hoses.find((h) => inWay(h) && off(h.pts, st.x, st.z) < 2.6)) || null;
  return {
    hoses, own, /** Is there water for the mix there? Without a hose in the yard nobody asks. */ water: (x, z) => !own || !hoses.length || own.water(x, z), /** The marks one lies across now. */ across: (h) => fence.posts.filter((p) => over(h, p)),
    /** For play/pick.js. */
    choices() { const h = reach(); if (!h) return []; let b = null, bd = 99; for (const p of h.pts) { const d = hypot(p[0] - st.x, p[1] - st.z); if (d < bd) { bd = d; b = p; } } return [{ key: 'hose', x: b[0], z: b[1], y: 2, r: 1, w: -1, say: 'Drag the hose off the fence line' }]; },
    hint(K) { return reach() ? K('E', 'Drag the hose off the fence line') : ''; },
    /** Point at it (play/grabs.js): one spot on each hose, on the grass just short of the fence, 4 ft from every mark. */
    spots() { return hoses.filter(inWay).map((h) => { const far = (p) => Math.min(...fence.posts.map((q) => hypot(q.mx - p[0], q.mz - p[1]))), m = fence.posts[h.post]; let b = h.pts[0], bd = 1e9; for (const p of h.pts) { const d = hypot(p[0] - m.mx, p[1] - m.mz); if (d < bd && far(p) >= 4.2 && (!world || world.free(p[0], p[1], 0.8))) { bd = d; b = p; } } return { i: h.i, x: b[0], z: b[1] }; }); },
    pull(i) { const h = hoses[i], p = h && fence.posts[h.post]; if (!h || !inWay(h)) return false; const l = hypot(p.mx - tap[0], p.mz - tap[1]) || 1; emit('hoseClear', { i: h.i, sx: (p.mx - tap[0]) / l * 3, sz: (p.mz - tap[1]) / l * 3 }); emit('digNote', { text: 'Hose coiled up by the tap. Nothing to wind round the bit now', who: 'you' }); return true; },
    after() { own?.after(); }, draw() { own?.draw(); }, pack: () => own?.pack() || {}, apply(v, who) { own?.apply(v, who); },
    step(input) {
      if (own) {
        own.step(); const b = me.on?.digs ? me.on.bit : null; if (b && !fence.snag) for (const q of hoses) if (q.live && !q.warned && off(q.pts, b.x, b.z) < 6 && fence.posts.some((p) => hypot(p.mx - b.x, p.mz - b.z) < 9 && over(q, p))) { q.warned = true; emit('digNote', { text: 'A garden hose lies across that mark. Hop off and drag it clear, or it winds round the bit', who: 'you' }); } return;
      }
      const h = reach(); if (h && input.use?.pressed && myE('hose')) { input.use.pressed = false; const p = fence.posts[h.post], l = hypot(p.mx - tap[0], p.mz - tap[1]) || 1; emit('hoseClear', { i: h.i, sx: (p.mx - tap[0]) / l * 3, sz: (p.mz - tap[1]) / l * 3 }); emit('digNote', { text: 'Hose coiled up by the tap. Nothing to wind round the bit now', who: 'you' }); }
      const b = me.on?.digs ? me.on.bit : null; if (b && !fence.snag) for (const q of hoses) if (inWay(q) && !q.warned && off(q.pts, b.x, b.z) < 6 && hypot(fence.posts[q.post].mx - b.x, fence.posts[q.post].mz - b.z) < 9) { q.warned = true; emit('digNote', { text: 'A garden hose lies across that mark. Hop off and drag it clear with E, or it winds round the bit', who: 'you' }); }
    },
    dispose() { for (const f of offs) f?.(); if (own) own.dispose(); else for (const h of hoses) if (h.live && h.pts) mh.unhose(h.pts); for (const k in wound) toss(wound[k]); delete fence.wraps; hoseLook.dispose(); wire.dispose(); core.dispose(); },
  };
}

// play/toolview.js: the tools at work. Hands go where the work is, the saw is level at the cut, the wheelbarrow comes along to every hole,
// the level sits on the post while it is plumbed. It only looks: nothing here changes the work. For you, the friend and the crew.
//
//   const tv = makeToolView({ scene, me, duo, crew });
//   tv.aim({ fence, pass, others })      before the people are drawn: where everybody's hands go
//   tv.update(dt, { fence, pass, others, strung, resting })    after: moving parts, and the tools that stand in the world
//   tv.tip(d)                            the working end of the tool nearest to d { x, z }, so sparks and dust come off it (view/fx.js). null: use d
import * as THREE from 'three';
import '../mayhem/poses.js';
import { on, emit } from '../shared/bus.js';
import { mats } from '../actors/mats.js';
import { makeProp } from '../actors/props.js';
import { tipOf, frontOf } from '../actors/handtools.js';
import { kitHere, whenKit, whole, bits, spot } from '../shared/kit.js';
import { BARROW } from '../fence/passes/set.js';
import { aimOf } from '../fence/tools.js';
import { postPoint } from '../fence/shape.js';
import { makeOf } from '../fence/driven.js';
import { RUST, lookOf } from '../shared/rust.js';
import { SKINS } from '../shared/skins.js';
import { rowsAt, POST, STRINGER } from '../fence/wood.js'; import { lowOf } from '../fence/passes/farm.js';
import { stool } from '../actors/reach.js';
import { barOf, lean, WHEEL } from '../actors/handles.js';

const V3 = THREE.Vector3, { sin, cos, atan2, hypot, min, max, abs, PI } = Math, UP = new V3(0, 1, 0), wrap = (a) => atan2(sin(a), cos(a)), clamp = (v, a, b) => (v < a ? a : v > b ? b : v), smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const STICK = new Set(['twister', 'hogrings', 'pliers', 'hammer', 'twiststick']), WORK = new Set(['tie', 'stoop']), AXLE = [0.63, -1.79], AHEAD = WHEEL.mixbarrow, TILT = 0.31, REACH = 1.95, FIST = [0.942, 1.253, 4.415], HACK = [0, -0.06, -0.55];      // HACK: the middle of the hacksaw's blade from the fist (actors/props.js; it is not in the kit)
/** How long a tool runs after its hit, seconds, and which hits make it jump. */
const RUNS = { knockNail: 0.12, tie: 0.3, screw: 0.4, ratchet: 0.45, nail: 0.12, saw: 0.35, railJoin: 0.2, bandSaw: 0.4 };

const mesh = (g, m = 'cloth') => { const o = new THREE.Mesh(g, mats[m]); o.castShadow = o.receiveShadow = true; return o; };
/** Which wheelbarrow this company has: the rusty one, or the good one in the finish of its level. */
const cartLook = () => `${cartName()} ${lookOf('mixbarrow') ?? ''}`, cartName = () => (RUST.has('mixbarrow') && whole('wheelbarrow-rusty', { not: ['wheel'], key: 'cart' }) ? 'wheelbarrow-rusty' : 'wheelbarrow');
/** The wheelbarrow with the mix and the shovel in it, in parent. null until the kit is in. */
export function makeCart(parent) {
  if (!kitHere() || !whole('wheelbarrow', { not: ['wheel'], key: 'cart' })) return null; const N = cartName(), lv = lookOf('mixbarrow') || 0, skin = lv || null, fin = SKINS[lv].mat || 'cloth', sg = whole('shovel', { skin });      // a model that did not come: nothing stands there
  const g = new THREE.Group(), tip = new THREE.Group(), c = { g, tip, N, look: cartLook(), rough: N === 'wheelbarrow' && !lv ? 0 : SKINS[lv].rough, x: 0, z: 0, h: 0, tilt: 0, roll: 0, left: 1, was: 0, wheel: null }; g.add(tip); parent.add(g);
  const body = mesh(whole(N, { not: ['wheel'], key: 'cart', skin }), fin), wp = spot(N, 'wheel'), tray = spot(N, 'tray') || [0, 1.92, -0.17]; c.wheel = mesh(bits(N, ['wheel'], { skin }), fin); tip.position.set(0, AXLE[0], 0); body.position.set(0, -AXLE[0], -AXLE[1]); c.wheel.position.set(wp[0], wp[1] - AXLE[0], wp[2] - AXLE[1]);
  const mg = new THREE.SphereGeometry(1, 12, 6, 0, PI * 2, 0, PI / 2), n = mg.attributes.position, col = new Float32Array(n.count * 3); for (let i = 0; i < n.count; i++) { const w = 1 + 0.12 * sin(i * 5.3) * (n.getY(i) > 0.05 ? 1 : 0); n.setXYZ(i, n.getX(i) * w, n.getY(i) * w, n.getZ(i) * w); const k = 0.36 + 0.05 * sin(i * 2.7); col.set([k, k * 0.985, k * 0.95], i * 3); } mg.computeVertexNormals(); mg.setAttribute('color', new THREE.BufferAttribute(col, 3));
  c.mix = mesh(mg); c.mix.position.set(tray[0], tray[1] - AXLE[0] - 0.12, tray[2] - AXLE[1]); c.shovel = sg ? mesh(sg, fin) : new THREE.Group(); c.shovel.position.set(0.25, tray[1] - AXLE[0] + 0.3, tray[2] - AXLE[1] - 2.3); c.shovel.rotation.set(PI / 2 - 0.02, 0, 0.22, 'YXZ');
  tip.add(body, c.wheel, c.mix, c.shovel); return c;
}
const SETS = { kind: 'set', phase: '', fill: 0 };
export function makeToolView({ scene, me, duo = null, crew = () => [], carts = () => [], place = null, world = null }) {
  const root = new THREE.Group(); root.name = 'tools'; scene.add(root); const off = [], hands = new Map(), v1 = new V3(), v2 = new V3(), tgt = new V3(), dir = new V3(), sh = new V3(), cross = new V3();
  const rec = (key, person) => { let h = hands.get(key); if (!h || h.person !== person) hands.set(key, h = { person, r: new V3(), l: new V3(), bar: new V3(0, 1, 0), fwd: new V3(0, 0, -1), lbar: new V3(1, 0, 0), run: 0, held: false, cart: null, level: null, T: -1 }); return h; };
  const fold = (d) => { let best = null, bd = 6; for (const h of hands.values()) { const u = h.person.prop?.userData; if (!u?.tick || !h.person.prop.visible) continue; const p = h.person.obj.position, q = hypot(p.x - d.x, p.z - d.z); if (q < bd) { bd = q; best = h; } } return best; };
  for (const k in RUNS) off.push(on(k, (d) => { if (d.x == null || d.far) return; const h = fold(d); if (!h) return; h.run = max(h.run, RUNS[k]); if (k === 'knockNail') h.hitAt = (h.clock || 0) + 0.05; if (k === 'nail' || k === 'tie') h.person.prop.userData.fire = 1; }));
  BARROW.here = false; off.push(whenKit(() => { BARROW.here = !!whole('wheelbarrow', { not: ['wheel'], key: 'cart' }); }));      // until then, and without it, the post rides on his shoulder

  /** The hands of one person, for this frame. */
  function aimOne(h, st, pass, fence) {
    const person = h.person, prop = person.prop, kind = st.carry, u = prop?.userData, hack = kind === 'hacksaw' && !!pass?.now, T = hack ? HACK : u?.tipAt, t = WORK.has(st.pose) && T && (hack || u.kind === kind) ? aimOf(fence, pass, st) : null;      // hack: the cut on his own feet (fence/passes/now/cut.js). In the old one it stays by his chest
    let far = 0;
    if (t) { far = hypot(t.x - st.x, t.z - st.z); }
    if (!t || far > 5.5) { if (h.held) { person.reach('r', null); person.reach('l', null); person.twist(0, 0); h.held = false; } return; }
    h.held = true; const o = person.obj, hd = o.rotation.y, up = person.aloft || stool(st.pose) * smooth(0, 1, 1), a = clamp(wrap(atan2(-(t.x - st.x), -(t.z - st.z)) - hd), -1.3, 1.3), low = smooth(3.5, 1.2, t.y - up) * (st.pose === 'stoop' ? 0 : 1); person.twist(a * 0.8, low);
    const f = hd + a * 0.75, fx = -sin(f), fz = -cos(f), rx = cos(f), rz = -sin(f), duck = low * 1.5 + (st.pose === 'stoop' ? 1.75 : 0), fw = low * 0.9 + (st.pose === 'stoop' ? 0.8 : 0.1);
    sh.set(o.position.x + rx * 0.6 + fx * fw, o.position.y + 4.55 - duck, o.position.z + rz * 0.6 + fz * fw); tgt.set(t.x, t.y + o.position.y - up, t.z);
    if (STICK.has(kind)) { dir.set(tgt.x - sh.x, 0, tgt.z - sh.z).normalize(); const k = smooth(2.4, 3.8, t.y - up); h.bar.copy(dir).multiplyScalar(1 - 0.45 * k).addScaledVector(UP, 0.05 + 0.85 * k).normalize(); h.r.copy(tgt).addScaledVector(h.bar, -T[1]); if (kind === 'hammer') { const back = smooth(0, 0.16, h.run > 0 ? 0 : (h.clock || 0) - (h.hitAt ?? -1)) * 0.42; h.r.addScaledVector(dir, -back).addScaledVector(UP, back * 0.8); } }
    else if (kind === 'saw') { dir.set(tgt.x - sh.x, 0, tgt.z - sh.z).normalize(); h.bar.crossVectors(dir, UP).normalize(); h.r.copy(tgt).addScaledVector(dir, T[2] - (pass.phase === 'cut' ? 0.42 : 0.1)).addScaledVector(h.bar, -T[1]).addScaledVector(UP, T[0]); }
    else if (kind === 'bandsaw' || hack) {      // level, one hand behind and one on top: it lies across the pipe and its own weight takes it down through
      dir.set(tgt.x - sh.x, 0, tgt.z - sh.z).normalize(); h.bar.copy(UP); h.r.copy(tgt).addScaledVector(dir, T[2] + (pass?.cut?.shot.rock || 0) * (hack ? 0.32 : 0.14)).addScaledVector(UP, -T[1]);      // and on his own feet he rocks it
    } else {
      { dir.subVectors(tgt, sh); if (kind === 'drill' || (st.pose === 'stoop' && t.y - up < 1)) dir.set(dir.x * 0.12, -1, dir.z * 0.12); dir.normalize(); }
      h.bar.copy(UP); if (abs(dir.y) > 0.8) h.bar.set(fx, 0, fz); h.bar.addScaledVector(dir, -h.bar.dot(dir)).normalize(); if (kind === 'ratchet') { const w = (h.run > 0 ? 0.62 : 0.3) * sin((h.clock || 0) * 13); cross.crossVectors(dir, h.bar); h.bar.multiplyScalar(cos(w)).addScaledVector(cross, sin(w)); }      // back and forth on the nut
      h.r.copy(tgt).addScaledVector(dir, T[2]).addScaledVector(h.bar, -T[1]);
    }
    // no longer than his arm, and never inside his own chest
    v1.subVectors(h.r, sh); const L = v1.length(); if (L > REACH) h.r.copy(sh).addScaledVector(v1, REACH / L); v1.subVectors(h.r, sh); const ahead = v1.x * fx + v1.z * fz; if (ahead < 0.55) { h.r.x += fx * (0.55 - ahead); h.r.z += fz * (0.55 - ahead); }
    h.fwd.copy(dir); person.reach('r', h.r, h.bar, STICK.has(kind) ? null : h.fwd);
    if (frontOf(prop, h.l)) { cross.crossVectors(dir, h.bar).normalize(); h.lbar.copy(cross); person.reach('l', h.l, h.lbar); } else person.reach('l', null);
  }
  /** The 4 ft level lying on the stringer while the far end is brought level, both hands on it. */
  function flatOne(h, st, pass, fence) {
    h.flat = null; if (pass?.kind !== 'stringer' || pass.phase !== 'level' || !pass.run) return false; const run = pass.run, i = run.bays.findIndex((k) => fence.bays[k].wt != null); if (i < 0) return false;
    const b = fence.bays[run.bays[i]], sd = fence.sides[run.side], p = fence.posts[run.posts[i]], q = fence.posts[run.posts[i + 1]], y = rowsAt(fence.spec)[b.ws?.length || 0]; if (y == null) return false;
    const d = hypot(q.x - p.x, q.z - p.z) || 1, la = lowOf(p), lb = lowOf(q), /* beside a post that is too low the 2x4 lies lower (fence/woodview.js), and the level on it */ a = b.wt * PI / 180 * (b.wf ? 1 : -1) - (la || lb ? atan2(lb - la, d) : 0), k = POST / 2 + STRINGER.t / 2, F = h.flat = { x: (p.x + q.x) / 2 - sd.nx * k, z: (p.z + q.z) / 2 - sd.nz * k, y: max(y - sin(b.wt * PI / 180) * d / 2 - (la + lb) / 2, la || lb ? STRINGER.h / 2 + 0.04 : -9) + STRINGER.h / 2 + 0.01, ux: (q.x - p.x) / d, uz: (q.z - p.z) / d, a }, o = h.person.obj, gy = o.position.y;
    h.held = true; const hd = o.rotation.y, t = clamp(wrap(atan2(-(F.x - o.position.x), -(F.z - o.position.z)) - hd), -1.2, 1.2), side = cos(hd) * F.ux - sin(hd) * F.uz > 0 ? 1 : -1; h.person.twist(t * 0.8, st.pose === 'stoop' ? 0 : smooth(3.4, 1.6, y));
    for (const [k2, v] of [['r', h.r], ['l', h.l]]) { const s = (k2 === 'r' ? 1 : -1) * side * 0.8; v.set(F.x + F.ux * s, gy + F.y + sin(a) * s + 0.17, F.z + F.uz * s); h.bar.set(F.ux * side, sin(a) * side, F.uz * side); h.person.reach(k2, v, h.bar); }
    return true;
  }
  function flatOf(h) {
    const F = h.flat; if (!F || !kitHere()) { if (h.long) h.long.visible = false; return; } if (!h.long) { const g = whole('level'); if (!g) return; h.long = mesh(g); root.add(h.long); }
    h.long.visible = true; h.long.position.set(F.x, h.person.obj.position.y + F.y, F.z); h.long.rotation.set(0, atan2(-F.uz, F.ux), F.a, 'YXZ');
  }
  /** Both hands on the come-along's handle while he pulls (fence/view.js draws it). */
  /** Both hands on the post while it goes in and is brought plumb: one low, one high, whichever way it leans. */
  function postOne(h, st, pass, fence) {
    const p = pass?.kind === 'set' && (pass.phase === 'plumb' || pass.phase === 'drop') ? (typeof pass.post === 'number' ? fence.posts[pass.post] : pass.post) : null; if (!p || st.carry) return false;
    const o = h.person.obj, r = p.driven ? makeOf(fence, p).r : fence.spec.wood ? 0.18 : 0.1, up = p.driven ? 0 : (p.drop || 0) * 3.2, low = postPoint(fence, p, min(3.3, fence.spec.height - 0.9)), hi = postPoint(fence, p, min(4.3, fence.spec.height - 0.2)); if (hypot(o.position.x - low[0], o.position.z - low[2]) > 2.6) return false;
    h.held = true; const a = clamp(wrap(atan2(-(low[0] - o.position.x), -(low[2] - o.position.z)) - o.rotation.y), -1.2, 1.2), hd = o.rotation.y + a, side = a > 0 ? 1 : -1, bx = sin(hd) * r, bz = cos(hd) * r; h.person.twist(a * 0.8, 0.05);
    h.r.set(hi[0] + bx, hi[1] + min(up, 0.9), hi[2] + bz); h.l.set(low[0] + bx, low[1] + min(up, 0.9), low[2] + bz); if (side < 0) { v2.copy(h.r); h.r.copy(h.l); h.l.copy(v2); } h.bar.copy(UP); h.person.reach('r', h.r, h.bar); h.person.reach('l', h.l, h.bar); return true;
  }
  function haulOne(h, st, pass, grip) {
    if ((pass?.kind !== 'mesh' && pass?.kind !== 'fwire') || (pass.phase !== 'pull' && pass.phase !== 'snap') || !grip?.(v2)) return false; const o = h.person.obj, d = hypot(v2.x - o.position.x, v2.z - o.position.z); if (d > 4.6) return false;
    h.held = true; const a = clamp(wrap(atan2(-(v2.x - o.position.x), -(v2.z - o.position.z)) - o.rotation.y), -1.2, 1.2); h.person.twist(a * 0.8, smooth(2.2, 3.6, d) * 0.4 + 0.1); h.r.copy(v2); h.l.copy(v2); h.l.y -= 0.32; cross.set(cos(o.rotation.y + a), 0, -sin(o.rotation.y + a)); h.bar.copy(UP); h.person.reach('r', h.r, h.bar); h.person.reach('l', h.l, h.bar); return true;
  }
  function aim({ fence, pass, others, grip = null }) {
    { const h = rec('me', me.person); if (!haulOne(h, me.state, pass, grip) && !flatOne(h, me.state, pass, fence) && !postOne(h, me.state, pass, fence)) aimOne(h, me.state, pass, fence); }
    duo?.each((key, person, s, q) => { const h = rec(key, person); if (!haulOne(h, s, q, grip) && !flatOne(h, s, q, fence) && !postOne(h, s, q, fence)) aimOne(h, s, q, fence); }); void others;
  }

  // ── What stands in the world ──
  function cartOf(h, st, pass, dt) {
    const held = st.prop === 'mixbarrow' && !st.carry, working = held || pass?.kind === 'set' && (st.carry === 'mixbarrow' || h.cart?.near), c0 = h.cart; if (!working || !kitHere()) { if (c0) { c0.g.visible = c0.push = false; if (c0.fists) h.person.grab(null); c0.fists = false; if (pass?.kind !== 'set') c0.near = false; c0.held = false; } return; }
    if (h.cart && h.cart.look !== cartLook()) { h.cart.g.removeFromParent(); h.cart = null; } const c = h.cart ||= makeCart(root), push = held || st.carry === 'mixbarrow'; if (!c) return; c.g.visible = true;
    if (push && !c.push) { const a = st.bar?.from || (c.near ? { x: c.x, z: c.z, h: c.h } : null), o = h.person.obj.position; c.from = a && hypot(a.x - o.x, a.z - o.z) < 10 ? a : null; c.k = c.from ? 0 : 1; if (st.bar) st.bar.from = null; } c.push = push;      // from where it stood into his hands, not in one jump
    if (push || !c.near) {
      const o = h.person.obj.position; let hd = h.person.obj.rotation.y, x = o.x - sin(hd) * AHEAD, z = o.z - cos(hd) * AHEAD; if (c.k < 1) { c.k = min(1, c.k + dt / 0.32); const k = c.k * c.k * (3 - 2 * c.k), a = c.from; x = a.x + (x - a.x) * k; z = a.z + (z - a.z) * k; hd = a.h + wrap(hd - a.h) * k; }
      // nobody holds it to the ground here (work walks him up to the hole), so it is this that keeps it on his side of a fence: it swings round him along the fence, and where that is no good it stays where it was
      if (!st.bar?.on && world?.cross && c.k >= 1) {
        const bad = (a, far = 1.2) => { const fx = -sin(a), fz = -cos(a), l = AHEAD + far; return [-1, 0, 1].some((s) => world.cross(o.x, o.z, o.x + fx * l - fz * s, o.z + fz * l + fx * s)); }, w = c.off < 0 ? -1 : 1, to = bad(hd, 2.2) ? [0.4, -0.4, 0.8, -0.8, 1.2, -1.2, 1.6, -1.6, 2, -2, 2.6, -2.6].map((a) => a * w).find((a) => !bad(hd + a, 2.2)) ?? 0 : 0;
        c.off = (c.off || 0) + clamp(to - (c.off || 0), -9 * dt, 9 * dt); if (c.off) { hd = wrap(hd + c.off); x = o.x - sin(hd) * AHEAD; z = o.z - cos(hd) * AHEAD; } if (c.near && bad(hd)) { x = c.x; z = c.z; hd = c.h; }
      } else c.off = 0;
      const m = (x - c.x) * -sin(hd) + (z - c.z) * -cos(hd), y = place?.y?.(x, z) ?? o.y; if (abs(m) < 6) c.roll -= m / 0.63; const b = st.bar?.on ? st.bar : null, L = c.lean ||= { tilt: 0, tiltV: 0, t: 0 }; L.t += dt; if (b) L.tilt = b.tilt; else if (push && c.k >= 1 && abs(m) < 2) { lean(L, { sp: max(0, m / dt), turn: clamp(wrap(hd - c.h) / dt, -2, 2), wet: 0.6, level: 0.6, time: L.t }, min(dt, 0.04)); L.tilt = clamp(L.tilt, -0.42, 0.42); } else L.tilt *= Math.exp(-dt * 8);
      Object.assign(c, { x, z, h: hd, y, up: atan2(o.y - y, 3.8) });
    } else { if (c.lean) c.lean.tilt *= Math.exp(-dt * 8); c.up = 0; if (st === me.state) barOf(st).at = { x: c.x, z: c.z, h: c.h, soft: 1 }; }      // standing by the hole: that is where he takes the handles again
    c.near = true;
    c.tilt += ((push ? TILT : 0) - c.tilt) * min(1, dt * 9); const fill = pass?.fill ?? 0, pouring = pass?.phase === 'pour'; if (pouring && fill > c.was) c.left = max(0.12, c.left - (fill - c.was) * 0.3); else if (push && c.left < 1) c.left = min(1, c.left + dt * 0.25); c.was = pouring ? fill : 0;
    c.g.position.set(c.x, c.y || 0, c.z); c.g.rotation.y = c.h; c.tip.rotation.x = -c.tilt - (push ? c.up || 0 : 0); c.wheel.rotation.x = c.roll; { const old = c.N !== 'wheelbarrow', go = c.rough ? min(1, abs(c.roll - (c.r0 ?? c.roll)) / max(0.001, dt) / 6) : 0; c.r0 = c.roll; c.wob = (c.wob || 0) + ((old ? go : 0) - (c.wob || 0)) * min(1, dt * 6); const tl = c.lean?.tilt || 0; c.tip.rotation.z = sin(c.roll) * 0.085 * c.wob + tl; c.tip.position.x = -sin(tl) * AXLE[0]; c.wheel.rotation.z = old ? 0.13 * sin(c.roll) : 0; c.tip.position.y = AXLE[0] + (old ? 0.045 * abs(sin(c.roll)) * c.wob : 0); if (c.rough && go > 0.2 && abs(c.roll - (c.sq ?? 0)) > PI / c.rough) { c.sq = c.roll; emit('squeak', { x: c.x, y: 1, z: c.z, q: 0.5 + go * 0.4, gain: c.rough }); } }      // the rusty one: its wheel is bent, so it hops, sways and squeals once every half turn. The first two levels only squeak a little, less often
    if (push || c.fists) h.person.grab(push ? c.tip : null, FIST); c.fists = push;
    c.mix.visible = BARROW.fill > 0.05; c.mix.scale.set(0.82, (0.16 + 0.42 * c.left) * max(0.05, BARROW.fill), 1.02); c.mix.position.y = 1.02 + 0.1 * c.left; const act = st.pose === 'scoopL' || st.pose === 'scoopR'; c.shovel.visible = !act && st.carry !== 'shovel';
  }
  /** The level on the post while it is brought plumb. */
  const LQ = new THREE.Quaternion(), YQ = new THREE.Quaternion();
  function levelOf(h, st, pass, fence) {
    const p = pass?.post != null ? (typeof pass.post === 'number' ? fence.posts[pass.post] : pass.post) : null, want = !!p && ((pass.kind === 'set' && pass.phase === 'plumb') || (pass.kind === 'plate' && pass.phase === 'plumb') || ((pass.kind === 'drive' || pass.kind === 'drivem') && (pass.phase === 'hold' || pass.phase === 'pound' || pass.phase === 'climb'))) && kitHere(); if (h.level) h.level.visible = want; if (!want) return;
    if (!h.level) { const g = whole('post-level'); if (!g) return; h.level = mesh(g); root.add(h.level); }
    const y = pass.kind === 'set' || pass.phase === 'plumb' ? min(2.3, fence.spec.height * 0.45) : min(3.5, fence.spec.height * 0.6), a = postPoint(fence, p, y), b = postPoint(fence, p, y + 1), r = p.driven ? makeOf(fence, p).r : fence.spec.wood ? 0.15 : p.terminal ? 0.12 : 0.1, sd = pass.side, y0 = sd ? atan2(-sd.uz, sd.ux) : 0, yaw = y0 + Math.round((atan2(st.x - p.x, st.z - p.z) - PI * 0.75 - y0) / (PI / 2)) * PI / 2;      // its inside corner toward the post, square to the fence
    v1.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(); LQ.setFromUnitVectors(UP, v1); YQ.setFromAxisAngle(UP, yaw);
    h.level.quaternion.copy(LQ).multiply(YQ); v2.set(r, 0, -r).applyQuaternion(h.level.quaternion); h.level.position.set(a[0], a[1], a[2]).add(v2);
  }
  /** The string line's reel, by the stake where each string starts. */
  const reels = []; function reelsOf(fence, strung) {
    if (!strung || !kitHere()) { for (const r of reels) r.visible = false; return; }
    fence.sides.forEach((sd, i) => { const on1 = strung(i); if (!reels[i]) { const g = on1 && bits('line-reel', ['reel', 'spool']); if (!g) return; reels[i] = mesh(g); root.add(reels[i]); } reels[i].visible = on1; if (on1) { const x = sd.ax + sd.ux * -0.5 - sd.nx * 0.3, z = sd.az + sd.uz * -0.5 - sd.nz * 0.3; reels[i].position.set(x, (place?.y?.(x, z) ?? 0) + 0.2, z); reels[i].rotation.y = atan2(-sd.uz, sd.ux); } });
  }
  function tickOne(h, st, pass, dt, own) {
    const u = h.person.prop?.userData; h.run = max(0, h.run - dt); h.clock = (h.clock || 0) + dt; if (!u?.tick) return; const k = u.kind; let go = h.run > 0;
    if (k === 'bandsaw' || k === 'saw') go = go || pass?.phase === 'cut'; else if (k === 'drill') { const d = pass?.depth; go = own ? d !== h.T && d > 0 : pass?.phase === 'drill'; h.T = d; } else if (k === 'impact') go = go || (pass?.err > -0.18 && pass?.err < 0.3); else if (k === 'paint') go = st.pose === 'spray'; else if (k === 'nailer') go = false; else if (k === 'clamshell') { v1.setFromMatrixPosition(h.person.hand('r').matrixWorld); v2.setFromMatrixPosition(h.person.hand('l').matrixWorld); u.open = st.pose === 'clam' ? clamp((v1.distanceTo(v2) - 0.3) / 1.2, 0, 1) : 0; }
    u.on = go; if (k === 'tape') u.reach += ((st.pose === 'stoop' ? 2.6 : 0.45) - u.reach) * min(1, dt * 3);
  }
  function update(dt, { fence, pass, others, strung = null }) {
    const h = rec('me', me.person); cartOf(h, me.state, pass, dt); levelOf(h, me.state, pass, fence); flatOf(h); tickOne(h, me.state, pass, dt, true);
    duo?.each((key, person, s, q) => { const g = rec(key, person); cartOf(g, s, q, dt); levelOf(g, s, q, fence); flatOf(g); tickOne(g, s, q, dt, false); }); void others;
    crew().forEach((c, i) => tickOne(rec(`crew${i}`, c.person), c.state, null, dt, false)); for (const q of carts()) { const h = rec(q.key, q.person); if (q.on || h.cart?.g.visible) cartOf(h, q.state, q.on ? SETS : null, dt); } reelsOf(fence, strung);
  }
  const tv = {
    aim, update, root, hands, tip(d) { const h = fold(d); return h ? tipOf(h.person.prop) : null; },
    /** The next Project: what stood in the last yard goes. */
    /** For the checks: the wheelbarrow he pushes, as drawn. */ cart: () => hands.get('me')?.cart?.tip || null,
    clear() { for (const h of hands.values()) { h.cart?.g.removeFromParent(); h.level?.removeFromParent(); h.long?.removeFromParent(); h.cart = h.level = h.long = null; } for (const r of reels) r?.removeFromParent(); reels.length = 0; },
    dispose() { for (const f of off) f?.(); root.removeFromParent(); },
  };
  return tv;
}

// play/aim.js: point at it (?point=1). A small circle 3.5 ft in front of you. What it touches lights up, and that is what the two keys are for: E picks
// up and puts down, Space does everything else. Nothing under it: nothing lights and nothing happens. There is no list to go through and no key to switch.
// Every size and colour is AIM in fence/look.js; what can be pointed at is play/grabs.js. Without ?point=1 the page uses play/pick.js instead.
//
//   const aim = makeAim({ scene, cam, me, y, world, free, grabs, load, kit });     the same outside as makePick: now, others, list, job, why, note, step, draw, dispose
//   aim.put      what E would put down, in words, or ''       aim.full   he can't take any more: the words, while they show
import * as THREE from 'three';
import { E } from '../shared/press.js';
import { AIM } from '../fence/look.js';
import { emit } from '../shared/bus.js';
import { makeGlow } from './glow.js';
import { nameOf } from './grabs.js';
import { size } from './outline.js';
import { makeKeepOff } from './keepoff.js';
import { PAST } from './fallen.js';
import { dress } from './keys.js';
import { lift } from '../shared/rise.js';

const { sin, cos, hypot, min, max, PI } = Math, H = 1 / 60, NO = [], HOLD = 0.35, EACH = 0.13, WHY = { full: 'Hands full', none: 'None left', other: 'Put that down first', jump: 'Put that down to jump or climb' };

export function makeAim({ scene, cam, me, y = () => 0, world, free, grabs, load, kit, work, parent = document.body }) {
  const st = me.state; let L = NO, now = null, near = NO, t = 0, eT = -9, sT = -9, hold = null, note = null, on = false, reach = AIM.ahead, at = [0, 0], shown = null, put = '', putAt = null, putT = 0, fullT = 0, fullSay = '', stayT = 0, putK = '', putW = -9, walk = null;
  const GEAR = (s) => s.tag === 'gear', wall = (x, z) => !world.free(x, z, 0.05, GEAR);      // what the skid steer wears lies there to be pointed at (play/gear.js)
  /** Nothing in reach, and the truck, the trailer or a machine in the way: what rolled under it he can still get, as far in as AIM.under. Else the work could wait for something nobody can pick up. */
  function below(P, r) { let A = null; for (let d = r + 0.2; d <= AIM.under; d += 0.2) { if (!world.free(...P(d), 0.05, PAST)) break; A ||= L.filter((o) => o.key.startsWith('pile:')); if (!A.length) break; const c = grabs.under(A, ...P(d), now?.key); if (c) return [c, d]; } return [null, r]; }
  const no = (why) => { if (!WHY[why]) return; fullT = AIM.full.secs; fullSay = WHY[why]; hold = null; emit('handsFull', { x: st.x, y: 4, z: st.z, q: 0.3 }); };
  /** What E puts down when there is nothing under the circle to pick up. */
  const inHands = () => { const a = load()?.arm; if (st.carry === 'barrow') return load()?.cart?.() ? 'Put the wheelbarrow on the truck' : ''; if (load()?.flying) return 'Let it fly'; { const o = grabs.scrap?.say; if (o) return o; } if (load()?.onIt) return `Put the ${nameOf(a.k, a.n)} on the truck`; if (st.tool && kit()?.stowAt?.()) return `Put ${kit().nameOf(st.tool)} on the truck`; if (a) return `Put the ${nameOf(a.k, a.n)} down`; return st.carry ? 'Put it down' : st.tool ? `Put ${kit().nameOf(st.tool)} down` : st.driver ? 'Put the hand driver away' : ''; };
  /** The same as play/outline.js has it, for how much ground it takes. A wheelbarrow stays where its wheel is. */
  const what = () => { const a = load()?.arm, o = grabs.scrap?.what; return o ? o : a ? { k: a.k, n: a.n } : st.carry ? { c: st.carry } : st.tool && st.tool !== 'mixbarrow' ? { tool: st.tool } : null; };
  let also = null, wasJob = null;
  const off = (hush) => { also = null; E.on = hush; E.key = E.at = E.job = E.put = null; now = hold = putAt = null; putK = ''; near = NO; put = ''; on = false; walk = null; eT = sT = -9; load()?.closeMenu?.(); };
  E.fit = (...v) => grabs.fit(...v);
  /** The way he goes, and how long it may take him. */
  function going(o, path, again = 0) { let d = 0, a = [st.x, st.z]; for (const p of path) { d += hypot(p[0] - a[0], p[1] - a[1]); a = p; } return { key: o.key, path, i: 0, t: 0, most: 0.8 + d / 8, at: o.stand, again }; }
  /** On his way round to the grips of a wheelbarrow: he walks there by himself, then he has it. Space stops him. Somebody else took it: he stops as well. */
  function goRound(input) {
    const o = L.find((q) => q.key === walk.key), [x, z] = walk.path[walk.i], dx = x - st.x, dz = z - st.z, d = hypot(dx, dz), last = walk.i === walk.path.length - 1; if (!o?.e || input.act.pressed) { input.act.pressed = false; walk = null; return false; }
    if (hypot(o.stand[0] - walk.at[0], o.stand[1] - walk.at[1]) > 0.8) { const P2 = walk.again < 3 ? grabs.way(o) : NO, n = walk.again + 1; if (!P2.length) { walk = null; if (hypot(o.stand[0] - st.x, o.stand[1] - st.z) > 9) return false; o.e(); return true; } walk = going(o, P2, n); return goRound(input); }      // it was knocked away a bit: the new way to it. He asked for it, so he gets it
    grabs.steady();
    walk.t += H; input.use.pressed = false; now = o; reach = min(reach, AIM.ahead); at = [o.x, o.z]; hold = putAt = null; E.put = null; put = ''; if (last ? d < 0.7 : d < 0.9) { if (last) { walk = null; o.e(); return true; } walk.i++; } else if (walk.t > walk.most) { walk = null; o.e(); return true; }
    const yaw = input.yaw ?? 0, s = sin(yaw), c = cos(yaw), k = d > 0.01 ? 1 / d : 0; input.mx = (c * dx - s * dz) * k; input.my = (-s * dx - c * dz) * k; input.run = !last || d > 2.5; return true;
  }

  const aim = {
    point: true, get now() { return now; }, get others() { return NO; }, get list() { return near; }, get job() { return now?.s === 'job' ? now : (on && also) || null; }, get why() { return null; }, get put() { return put; }, get menu() { return !!load()?.menu; }, /** Stepping round to the grips. */ get going() { return !!walk; }, get full() { return fullT > 0 ? fullSay : ''; }, /** The low buzz and the faint words over his head. */ no, get at() { return at; }, /** For the camera: keep this in sight. */ get tip() { return on ? [at[0], y(at[0], at[1]) || 0, at[1]] : null; }, get all() { return L; },
    set note(v) { note = v; },
    step(input) {
      t += H; fullT -= H; const go = free(); if (!go || go === 'hush') return off(go === 'hush'); const push = st.carry === 'barrow', ld = load(); if (ld) ld.swing = input.act.down; const fly = !!ld?.flying; on = true; E.on = true; E.key = 'none'; E.at = E.job = null;
      // where the circle is: straight ahead, stopped by whatever you can't reach through, and closer in when that is where something is
      const fx = -sin(st.heading), fz = -cos(st.heading), P = (d) => [st.x + fx * d, st.z + fz * d], far = push || st.tool === 'mixbarrow' ? AIM.push : AIM.ahead; L = grabs.all(push); let r = 0.4; for (let d = 0.6; d <= far + 0.001; d += 0.2) { if (!push && wall(...P(d))) break; r = d; }
      const tow = grabs.holding; if (tow) { also = null; for (const o of L) o.e = o.s = null; if (input.use.pressed) { input.use.pressed = false; tow.drop(); } reach = r; at = P(r); now = hold = putAt = null; near = NO; E.put = null; eT = sT = -9; put = tow.say; ld?.closeMenu?.(); return; }      // the hose is in his hand: E lets go of it, and nothing else is taken with it
      if (walk && goRound(input)) { also = null; near = L.filter((o) => (o.e || o.s) && grabs.from(o, st.x, st.z) < AIM.see); return; }
      let c = null, d = r, hose = null; for (; d >= 0.5 && !c; d -= 0.2) { c = grabs.under(L, ...P(d), now?.key); if (c?.area && d < r) c = null; if (c?.line) { hose ||= { c, d, x: c.x, z: c.z }; c = null; } if (c) break; } if (!c && hose) { const w = push || fly || st.carry ? null : grabs.facing(L, st.x, st.z, st.heading, now?.key), h = P(r); if (w && !(hose.d === r && hypot(hose.x - h[0], hose.z - h[1]) < AIM.hoseOn * (now?.line ? 1.6 : 1))) { c = w; d = r; } else { ({ c, d } = hose); c.x = c.line.x = hose.x; c.z = c.line.z = hose.z; } }      /* a hose lies along every fence sooner or later: the fence he looks at wins, unless the circle is right on the hose */ if (!c && !push && r < far) [c, d] = below(P, r); if (!c && !push && !fly && !st.carry) { c = grabs.facing(L, st.x, st.z, st.heading, now?.key); if (c) d = r; } if (c?.s === 'job' && !grabs.on(c, ...P(r), 0)) { const k = grabs.facing(L, st.x, st.z, st.heading, now?.key); if (k && k !== c) { c = k; d = r; } }      /* only the edge of it, or a ring he looks past: where he looks says which, and he keeps the one he has */ if (c?.s === 'job' && !push && !st.carry) { const h = P(r); for (const o of L) if (o.line && o.e) { const a = o.line.near(...h); if (hypot(a.x - h[0], a.z - h[1]) < AIM.hoseOn * (now?.line ? 1.6 : 1)) { c = o; c.x = c.line.x = a.x; c.z = c.line.z = a.z; d = r; break; } } }      /* right on the hose: E is for the hose, Space still for the fence behind it */ if (c?.last) { const k = grabs.facing(L, st.x, st.z, st.heading, now?.key); if (k && !c.stops?.(k)) { c = k; d = r; } } /* somebody standing about never takes Space from the work he faces (play/folks.js) */ if (!c && !push && !st.carry && r < far) { let bd = 99; for (const o of L) if (o.kind === 'step' && o.s) { const a = grabs.from(o, st.x, st.z); if (a < bd && a < (o.beside ?? AIM.beside)) { bd = a; c = o; d = r; } } } /* up against the truck and nothing else there: somebody at the door is no reason that he can't get in */ if (fly) c = null; const was = now && c && c.key !== now.key && !c.moving && stayT < AIM.stay ? L.find((o) => o.key === now.key && (o.e || o.s) && grabs.on(o, ...P(d))) : null; if (was) { stayT += H; was.tag = c.tag; c = was; } else stayT = 0; reach = c ? d : r; at = P(reach); now = c; near = L.filter((o) => (o.e || o.s) && grabs.from(o, st.x, st.z) < AIM.see);
      // something to pick up lies in front of the work: E is for the one and Space for the other, and the label says both
      also = c && !c.s && !c.area && !push && !fly && !ld?.menu ? (st.carry ? grabs.under(L.filter((o) => o.s === 'job'), ...at, also?.key) : grabs.facing(L, st.x, st.z, st.heading, also?.key || wasJob)) : null; wasJob = c?.s === 'job' ? c.key : also?.key || null;
      if (c?.more) c.n = grabs.here(c.k, ...at);

      const U = input.use, A = input.act;
      if (ld?.menu) { if (now?.key !== ld.menu.key) ld.closeMenu(); else { const w = ld.menuStep(input); if (w && w !== true) no(w); put = ''; return; } }
      put = c?.e ? '' : inHands(); if (put && !push && (putT -= H) <= 0) { putT = 0.1; const w = what(), q = P(max(1.6, r)), k = w && [q[0].toFixed(1), q[1].toFixed(1), st.heading.toFixed(1), w.k || w.c || w.tool || w.scrap?.id, w.n].join(); if (k !== putK || t - putW > 0.5) { putK = k; putW = t; putAt = w && grabs.fit(w, ...q, st.heading, false, true); } }      /* worked out again when he moves, or twice a second */ if (!put || push) { putAt = null; putT = 0; putK = ''; } E.put = putAt;
      // ── E ──
      if (U.pressed && push && put) { U.pressed = false; ld.cart(true); }
      if (U.pressed && !push) { if (c?.e || !put) { eT = t; U.pressed = false; } else { eT = -9; if ((st.tool || st.driver) && !st.carry) E.key = 'toolDown'; } }
      if (c?.e && t - eT < AIM.early && !push) { eT = -9; if (c.via) { E.key = c.key; U.pressed = true; } else { const P1 = c.stand ? grabs.way(c) : NO; if (P1.length) { walk = going(c, P1); if (goRound(input)) return; } const w = c.e(); if (w && w !== true) no(w); else hold = c.more ? { k: c.k, t: -HOLD } : null; } }
      // held down: one more of the same kind, and one more, the one under the circle first and then the nearest ones, until his arms are as full as they go or there are no more here
      if (hold) { if (!U.down) hold = null; else if ((hold.t += H) > 0) { hold.t = -EACH; const q = c?.k === hold.k && c.e ? c : grabs.next(hold.k, ...at), w = q?.e(); if (!q) hold = null; else if (w !== true) no(w); } }
      // ── Space ──
      if (A.pressed && !c?.s && !also && !st.carry) sT = t;
      const w1 = c?.s ? c : also; if (w1) { const go1 = A.pressed || t - sT < AIM.early; if (w1.s === 'job') { E.job = w1.id; if (go1) { A.pressed = true; sT = -9; } } else if (go1 && !push) { sT = -9; A.pressed = false; if (c.via) { E.key = c.key; U.pressed = true; } else c.s(); } }
    },
    draw(dt, touch) { paint(dt); label(touch); glow.set(dt, on && now && !note ? now : null, y); glow.faint(on && !note ? near : NO, now, (o) => (AIM.edge[o.sort] || 0.5) * fade(o)); }, get edges() { return glow.edges; },
    dispose() { tag.remove(); faint.remove(); css.remove(); root.removeFromParent(); glow.dispose(); E.on = false; E.key = E.at = E.job = E.put = E.fit = null; },
  };

  /** Has it a body to light? Then its own edge lights and there is no ring. Work on the fence and the step of a machine have none. */
  const body = (o) => !!o.obj && [].concat(o.obj).length > 0 && o.sort !== 'work' && o.sort !== 'machine', fade = (o) => min(1, max(0, (AIM.see - grabs.from(o, st.x, st.z)) / 2.5));
  // ── Rings on the grass ── one shape for each sort, all of them one foot across to the middle: the size comes from the scale
  const root = new THREE.Group(); root.name = 'aim'; scene.add(root); const glow = makeGlow(scene), W = AIM.line;
  const flat = (g) => g.rotateX(-PI / 2), ring = (a, b, from = 0, len = PI * 2) => new THREE.RingGeometry(a, b, max(8, Math.round(len * 9)), 1, from, len);
  const join = (list) => { const pos = [], idx = []; let n = 0; for (const g of list) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) pos.push(p.getX(i), p.getY(i), p.getZ(i)); for (const i of g.index.array) idx.push(i + n); n += p.count; g.dispose(); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return g; };
  const SHAPE = {
    tool: (r) => flat(ring(1 - W / r, 1)), machine: (r) => flat(join([ring(1 - W / r, 1), ring(0.74 - W / r, 0.74)])), material: (r) => flat(join([0, 1, 2, 3].map((i) => ring(1 - W * 1.3 / r, 1, i * PI / 2 + 0.2, PI / 2 - 0.4)))),
    work: (r) => flat(join([ring(1 - W / r, 1), new THREE.CircleGeometry(0.17, 20)])), other: (r) => flat(join(Array.from({ length: 12 }, (_, i) => new THREE.CircleGeometry(W * 0.8 / r, 10).translate(cos(i * PI / 6) * 0.94, sin(i * PI / 6) * 0.94, 0)))),
  }, geo = {}, pool = {}, used = {};
  const paper = (color, o = {}) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, depthWrite: false, toneMapped: false, fog: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, ...o });
  for (const k in SHAPE) { geo[k] = SHAPE[k](AIM.r[k]); pool[k] = []; }
  const ringOf = (k) => { const i = used[k] = (used[k] || 0) + 1; return pool[k][i - 1] || (pool[k][i - 1] = (() => { const m = new THREE.Mesh(geo[k], paper(AIM.color[k])); m.renderOrder = 5; root.add(m); return m; })()); };
  const c1 = new THREE.Mesh(flat(ring(1 - AIM.circle.line / AIM.size, 1)), paper(AIM.circle.color)), c2 = new THREE.Mesh(c1.geometry, paper(AIM.circle.color, { depthTest: false })); c1.renderOrder = 7; c2.renderOrder = 8; root.add(c1, c2);
  const four = (color) => [0, 1, 2, 3].map(() => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 6, 6).rotateX(-PI / 2), paper(color)); m.renderOrder = 5; root.add(m); return m; }), bars = four(AIM.color.material), down = four('#ffffff');
  /** The four sides of a box on the grass: middle, half its width and length, how it points, how wide the line is. */
  const frame = (list, x, z, h, a, b, line, k) => list.forEach((m, i) => { m.visible = k > 0; if (!m.visible) return; const c = cos(h), s = sin(h), u = i < 2 ? 0 : i === 2 ? a : -a, v = i < 2 ? (i ? b : -b) : 0, X = x + u * c + v * s, Z = z - u * s + v * c; m.position.set(X, y(X, Z) + 0.1, Z); m.rotation.y = h; m.scale.set(i < 2 ? a * 2 + line : line, 1, i < 2 ? line : b * 2 - line); m.material.opacity = k; });
  let beat = 0, cx = 0, cz = 0, fresh = true;
  function paint(dt) {
    beat += dt; for (const k in used) used[k] = 0; const show = on && !note; let A = null; grabs.dim();
    if (show) for (const o of near) {
      const lit = o === now, k = lit ? AIM.lit * (0.86 + 0.14 * sin(beat * 6)) : AIM.faint * fade(o);
      if (o.area) { if (!A || lit) A = { o, k }; continue; } if (o.line) { o.line.show(k); continue; } if (body(o)) continue; const m = ringOf(o.sort); m.position.set(o.x, y(o.x, o.z) + 0.09, o.z); m.scale.setScalar(o.ring || o.zone.spot ? o.ring || o.zone.p : size(o.zone)); m.material.opacity = k; m.visible = true;
    }
    for (const k in pool) for (let i = used[k] || 0; i < pool[k].length; i++) pool[k][i].visible = false;
    // a storage place is as big as it is painted: its whole edge is the ring
    { const a = A?.o.area; if (a) frame(bars, a.x, a.z, a.h, a.w / 2 - 0.35, a.d / 2 - 0.35, 0.14, A.k); else frame(bars, 0, 0, 0, 0, 0, 0, 0); }
    c1.visible = c2.visible = show; if (show) { const e = fresh ? 1 : min(1, dt * 22); cx += (at[0] - cx) * e; cz += (at[1] - cz) * e; fresh = false; const lit = !!now, k = lit ? AIM.circle.lit : AIM.circle.rest, s = AIM.size * (lit ? 1.06 : 1); for (const m of [c1, c2]) { m.position.set(cx, y(cx, cz) + 0.12, cz); m.scale.setScalar(s); } c1.material.opacity = k * (1 - AIM.circle.through); c2.material.opacity = k * AIM.circle.through; } else fresh = true;
    { const q = show && putAt?.zone; if (q) frame(down, q.x, q.z, q.h, q.a + 0.12, q.b + 0.12, 0.07, 0.4); else frame(down, 0, 0, 0, 0, 0, 0, 0); }      // what is in his hands: the outline of it, right where it would lie
  }

  // ── The label, over the thing itself ──
  const css = document.createElement('style'); css.textContent = '.alab{position:fixed;left:0;top:0;pointer-events:none;z-index:4;transition:opacity .1s;white-space:nowrap;padding:5px 12px 6px 7px;border-radius:10px;background:rgba(16,20,24,.74);border-left:4px solid #fff;font-size:17px;font-weight:700;line-height:1.35;box-shadow:0 2px 9px rgba(0,0,0,.28)} .alab b{display:inline-block;min-width:1.15em;padding:0 7px;margin-right:8px;border-radius:5px;background:#eef3f5;color:#1a2024;text-align:center} .alab small{display:block;font-size:13px;font-weight:600;opacity:.8;margin-left:3px} .alab.dim{border-left-color:rgba(255,255,255,.4)} .afull{position:fixed;left:0;top:0;pointer-events:none;z-index:4;font-size:16px;font-weight:700;color:#fff;text-shadow:0 1px 4px rgba(0,0,0,.8);white-space:nowrap} @media (max-width:700px){.alab{font-size:15px}}'; document.head.append(css);
  const tag = document.createElement('div'), faint = document.createElement('div'); tag.id = 'pick'; tag.className = 'alab off'; faint.id = 'full'; faint.className = 'afull'; faint.style.opacity = 0; parent.append(tag, faint); const V = new THREE.Vector3(), keepOff = makeKeepOff(); let text = '', px = 0, py = 0, w = 0, h = 0;
  const screen = (x, up, z) => { lift(V.set(x, y(x, z) + up, z)).applyMatrix4(cam.matrixWorldInverse); const back = V.z > -0.5, f = 1 / Math.tan(cam.fov * PI / 360), d = max(0.5, -V.z); return [((back ? (V.x < 0 ? -1 : 1) : V.x * f / cam.aspect / d) + 1) / 2 * innerWidth, (1 - (back ? -0.3 : V.y * f / d)) / 2 * innerHeight]; };
  function rows(c, touch) {
    const K = (k, s) => `<div>${touch ? '' : `<b>${k}</b>`}${s}</div>`; let j = '', dim = false; { const o = c.s === 'job' ? c : also, S = o && work(o.id); if (o === c && !S) return null; dim = o === c && !!S.dead; if (S && (o === c || !S.dead)) j = S.dead ? `<div style="margin-left:4px">${S.say}</div>` : K('Space', S.say); }
    const a = load()?.arm, small = c.more ? [c.n > 1 ? `${c.n} here${!c.eSay || c.single || touch ? '' : '. Hold E for more'}` : '', a && a.k === c.k ? `${a.n} in your arms` : c.have ? `${c.have} in your arms` : ''].filter(Boolean).join(', ') : ''; return { html: (c.e && c.eSay ? K('E', c.eSay) : '') + (c.s && c.sSay ? K('Space', c.sSay) : '') + j + (small ? `<small>${small}</small>` : ''), dim };
  }
  function label(touch) {
    const c = on && !load()?.menu ? now : null, n = note ? { html: `<div style="margin-left:4px">${note.say}</div>`, dim: false } : c && rows(c, touch), o = note || c;
    if (!n?.html) { if (shown) { shown = null; text = ''; tag.classList.add('off'); } } else {
      if (n.html !== text) { text = n.html; tag.innerHTML = text; dress(tag); w = tag.offsetWidth; h = tag.offsetHeight; } tag.style.borderLeftColor = note ? '#ff6a4a' : n.dim ? '' : AIM.color[c.sort]; tag.classList.toggle('dim', n.dim);
      const p = o.area && !note ? [cx, cz] : o.tag || [o.x, o.z], [X, Y] = screen(p[0], o.y ?? 3, p[1]), [tx, ty] = keepOff(min(innerWidth - w / 2 - 12, max(w / 2 + 12, X)), min(innerHeight * 0.74 - h, max(innerHeight * 0.16, max(Y, screen(p[0], 0, p[1])[1] - innerHeight * 0.22) - h - 10)), w, h), k = shown ? 0.4 : 1; px += (tx - px) * k; py += (ty - py) * k; tag.style.transform = `translate(${(px - w / 2).toFixed(1)}px,${py.toFixed(1)}px)`; if (!shown) tag.classList.remove('off'); shown = o;
    }
    const f = fullT > 0; faint.style.opacity = f ? AIM.full.opacity * min(1, fullT / 0.35) : 0; if (f) { if (faint.textContent !== fullSay) faint.textContent = fullSay; const [X, Y] = screen(st.x, 6.6, st.z); faint.style.transform = `translate(calc(${X.toFixed(1)}px - 50%),${(Y - 18).toFixed(1)}px)`; }
  }
  return aim;
}

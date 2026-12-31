// mayhem/delivery.js — V3: trucks in and out of the shop's yard while you fence it. No three.js.
//
// A delivery truck comes down the street, turns up the drive and stops short of the gate line. He honks. Somebody has to
// wave him in (H, from anywhere near) and, once the gate is hung, open it first (the same H, at the gate). He unloads,
// wants out again, backs down the drive beeping, and is gone. Shut the gate behind him (E) for a few dollars.
// He never drives into anything: a person, the machine or a shut gate in his way and he sits there on the horn.
// In the street he looks out for your truck, trailer, machines and material like everybody else (life/steer.js): he goes round, or waits, and when he can't get by he turns back and tries again later.
// Leave him waiting at the street too long and he gives up, which costs.
//
// off -> come -> wait -> in -> unload -> ask -> back -> away -> off          (wait too long: -> back, never having been in)
// While the gate itself is being hung nobody drives through it: no truck turns up, and one that is waiting just waits.
// The host works it out; the friend gets pack().   ctx.dock = play/yard.js: { lot, x, front, back, gate(), swing(open), blocked(x, z, r), traffic(x, z, r), place(dv|null) }
import { H } from './world.js';
import { emit } from '../shared/bus.js';
import { makeDriver, goAway, tired, seenBy } from '../life/steer.js';

const { sin, cos, abs, min, max, hypot, atan2, PI, sign } = Math, clamp = (v, a = 0, b = 1) => min(b, max(a, v));
export const TRUCK = { hx: 4.1, hz: 12.2 }, NAMES = ['CITY FREIGHT', 'RELIABLE CARTAGE', 'NORTH END COURIER', 'LAKESHORE TRANSFER'];
const LANE = 20.4, TURN = 19, FAR = 420, STREET = 27, YARD = 7.5, BACK = 5, TIRED = 30, AGAIN = 45, WIDE = 11.2;      // lot feet: the lane he comes down, how tight he turns in, how far off he first shows; feet a second. TIRED: seconds he stands for something in the street before he turns back, AGAIN: and so many till he tries again, from the other end of the street. WIDE: how much further over the lane on that side is

/** The line he drives, from the lot: along the street, round into the drive, down to where he parks. World feet. k0 -1: from the other end of the street, in the lane on that side, so he turns in wider. */
export function dockLine(D, k0 = 1) {
  const L = D.lot, c = cos(L.rot), s = sin(L.rot), w = (x, z) => [L.x + x * c + z * s, L.z - x * s + z * c], T = k0 > 0 ? TURN : TURN + WIDE, Z = k0 > 0 ? LANE : LANE + WIDE, pts = [w(D.x + k0 * (T + FAR), Z), w(D.x + k0 * T, Z)];
  for (let k = 1; k <= 10; k++) { const a = k / 10 * PI / 2; pts.push(w(D.x + k0 * (T - T * sin(a)), Z - T + T * cos(a))); }
  const park = D.back + 8 + TRUCK.hz; pts.push(w(D.x, park));
  const len = [0]; for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const end = len.at(-1), sOf = (z) => end - (z - park), at = (q) => { q = clamp(q, 0, end); let i = 1; while (i < pts.length - 1 && len[i] < q) i++; const a = pts[i - 1], b = pts[i], k = (q - len[i - 1]) / (len[i] - len[i - 1] || 1); return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]; };
  const pose = (q) => { const p = at(q), a = at(q - 3.5), b = at(q + 3.5); return [p[0], p[1], atan2(-(b[0] - a[0]), -(b[1] - a[1]))]; };
  const out = w(D.x + k0 * (T + 9), Z), far = w(D.x + k0 * (T + 9 - FAR - 60), Z), mid = w(D.x, D.front), watch = [10, 50, 90, 130].map((x) => w(D.x + k0 * x, Z));
  return { pts, end, at, pose, turn: FAR - 9, stop: sOf(D.front + 5 + TRUCK.hz), gate: sOf(D.front), inside: sOf(D.front - 10.5 - TRUCK.hz), outside: sOf(D.front + 1.5 + TRUCK.hz), park: end, out, far, away: hypot(far[0] - out[0], far[1] - out[1]), mid, watch };
}

export function makeDelivery({ M, ctx, far, players }) {
  const F = M.folk, R = M.rng, full = () => M.level >= 0.8, r1 = (v) => Math.round(v * 10) / 10, r2 = (v) => Math.round(v * 100) / 100, D = ctx.dock || null, ways = D ? [dockLine(D), dockLine(D, -1)] : [null], post = D && M.W?.machine ? M.W.machine('lorry') : null;
  const dv = { active: false, mode: 'off', s: 0, v: 0, x: 0, z: 0, h: 0, t: 0, block: 0, honk: 0, beep: 0, waved: false, been: false, n: 0, col: 0, due: false, paid: false };
  let P = ways[0], next = D ? (full() ? R.range(38, 60) : R.range(70, 100)) : 1e9, over = false;
  /** self: as the town saw him last. A slow picture is up to a tenth of a second late, 3 ft at his speed. */
  const sight = { hx: TRUCK.hx, hz: TRUCK.hz, see: () => seenBy(ctx.dog), self: (o) => abs(o.x - dv.x) < 6 && abs(o.z - dv.z) < 6 && (o.hz > 11 || o.L > 22), honk: () => {} };
  /** Him at the wheel: along his line in, and along the street on the way off (less than 0 is back where he came from). */
  const wheel = P && makeDriver({ ...sight, at: (s) => P.pose(s), side: (s) => s < P.stop - 14 }), off = P && makeDriver({ ...sight, at: (s) => { const dx = (P.far[0] - P.out[0]) / P.away, dz = (P.far[1] - P.out[1]) / P.away; return [P.out[0] + dx * s, P.out[1] + dz * s, atan2(-dx, -dz)]; }, side: () => true }); let q = null, tries = 0;
  const mood = (m) => { dv.mode = m; dv.t = 0; dv.block = 0; dv.hold = 0; dv.give = 0; }, note = (text) => emit('digNote', { text, who: 'you' }), horn = (n = 1) => { for (let k = 0; k < n; k++) setTimeout(() => dv.active && emit('horn', { who: 'car', x: dv.x, y: 6, z: dv.z }), k * 330); dv.honk = 0; };
  const gate = () => D.gate(), busy = () => gate() === 3, hung = () => gate() > 0, open = () => gate() === 0 || gate() === 2, away = () => dv.mode === 'away';
  const put = () => { [dv.x, dv.z, dv.h] = (away() ? off : wheel).pose; };

  const near = () => min(1e9, ...F.list.map((p) => far(p, dv.x, dv.z)));
  function spawn() { if (!D || dv.active) return null; const s0 = [6, 0.6].flatMap((pad) => [0, 30, 60].filter((s) => wheel.clear(s, pad)))[0]; if (s0 === undefined) { if (++tries > 3) { tries = 0; P = ways[P === ways[0] ? 1 : 0]; } return null; } tries = 0; wheel.reset(s0).v = STREET; Object.assign(dv, { active: true, s: s0, v: STREET, waved: false, been: false, turned: false, left: false, told: false, due: false, paid: false, n: dv.n + 1, col: R.int(0, 3) }); mood('come'); put(); return dv; }
  /** A pole or a hydrant that always stands close by his way in: he sees that himself (life/steer.js), and it is no reason to stand there for ever. */
  const known = [new Map(), new Map()]; const fixed = (q) => { const E = seenBy(ctx.dog); if (!E) return false; const i = Math.round(q), K = known[P === ways[0] ? 0 : 1]; if (!K.has(i)) { const [x, z] = P.at(i); K.set(i, (E.fixed || []).some((o) => hypot(o.x - x, o.z - z) < 5 + (o.r ?? hypot(o.hx, o.hz)))); } return K.get(i); };
  /** Who or what is in front of the end that leads. go: +1 nose first, -1 backing. Only on the lot does he look for machines. */
  function ahead(go) {
    let who = null, thing = false; const lot = !away() && dv.s > P.turn + 6;
    for (const d of [1.2, 4, 7, 10]) { const q = dv.s + go * (TRUCK.hz + d); if (away()) break; if (q > P.end + 1) break; const [x, z] = P.at(q); for (const p of F.list) if (!F.driving(p) && F.here(p) && hypot(p.st.x - x, p.st.z - z) < 4.9) who ||= p; if (lot && q > P.turn + 26 && d < 8 && !(q < P.gate - 16 && fixed(q)) && D.blocked(x, z, 3.9)) thing = true; }
    return { who, thing };
  }
  /** Somebody walked into the side of him while he was moving: onto their behind, off to the side. He never drives over anyone. */
  function bump(go) {
    const sn = sin(dv.h), cs = cos(dv.h), quick = abs(dv.v); if (quick < 1.4) return;
    for (const p of F.list) {
      if (F.driving(p) || !F.standing(p) || !F.here(p)) continue; const dx = p.st.x - dv.x, dz = p.st.z - dv.z; if (hypot(dx, dz) > 20) continue;
      const lx = dx * cs - dz * sn, f = -(dx * sn + dz * cs) * go, side = lx >= 0 ? 1 : -1; if (abs(lx) > TRUCK.hx + 0.75 || f < -TRUCK.hz - 0.8 || f - TRUCK.hz > 0.8) continue;
      const k = min(10, 3 + quick * 0.35), a = 4 + quick * 0.18, vx = -sn * go * k + cs * side * a, vz = -cs * go * k - sn * side * a, l = hypot(vx, vz) || 1;
      if (F.knock(p, { v: [vx, 4.8 + min(4, quick * 0.12), vz], spin: [vz / l * 2.4, 0, -vx / l * 2.4], by: 'delivery', how: 'machine', speed: min(20, quick) })) { dv.v *= 0.25; M.jolt?.(p, 8); }
    }
  }
  /** Drive toward s = to at up to top feet a second, stopping for whatever is in the way. True once there. */
  function drive(to, top) {
    const go = sign(to - dv.s) || 1, left = abs(to - dv.s), w = ahead(go); let want = min(top, 1.2 + left * 0.9);
    if (w.who || w.thing || (wheel.who && wheel.v < 0.4)) {
      dv.block += H; if (w.who || w.thing) want = 0; if (dv.block > 0.35 && dv.honk > (dv.block > 12 ? 1.6 : 3.2)) horn(dv.block > 12 ? 2 : 1);
      if (w.who && w.who.kind !== 'you' && dv.block > 1.3 && F.standing(w.who)) { const sn = sin(dv.h), cs = cos(dv.h), side = (w.who.st.x - dv.x) * cs - (w.who.st.z - dv.z) * sn >= 0 ? 1 : -1; F.knock(w.who, { v: [cs * side * 15, 8, -sn * side * 15], spin: [-sn * side * 2.4, 0, -cs * side * 2.4], by: 'delivery', how: 'dive', speed: 5 }); }      // the crew jump clear
      if (dv.block > 12 && !w.thing && w.who) want = 1.9;                         // you've had your warning. Right up to you, never into you (life/steer.js)
    } else dv.block = max(0, dv.block - H * 3);
    wheel.v = abs(dv.v); dv.s = wheel.step(H, dv.s, to, want, { acc: 5 }); dv.v = go * wheel.v; if (go * (to - dv.s) <= 0.05) { dv.s = to; dv.v = 0; return true; } bump(go); return false;
  }
  const wants = () => dv.active && (dv.mode === 'wait' || dv.mode === 'ask') && !dv.waved && !busy();
  /** H: wave him through. With the gate hung and shut you have to be at it, and it opens first. */
  function waveHint(p) {
    if (!wants() || p.mode !== 'free') return null; const shut = hung() && !open(), d = far(p, P.mid[0], P.mid[1]);
    if (shut) return d < 17 && !F.driving(p) ? 'Open the gate for the truck' : null; return d < 70 || far(p, dv.x, dv.z) < 40 ? (dv.mode === 'ask' ? 'Wave the truck out' : 'Wave the truck in') : null;
  }
  function wave(p) {
    if (!waveHint(p)) return false; dv.waved = true; if (hung() && !open()) D.swing(true); 
    if (dv.t < (full() ? 10 : 14)) { ctx.pay?.(10, dv.x, dv.z, p); note(dv.mode === 'ask' ? 'Waved him straight out. +$10' : 'Waved him straight in. +$10'); } return true;
  }
  /** E at the gate: shut it behind him. */
  const offer = (p) => (D && dv.due && hung() && gate() === 2 && !p.working && far(p, P.mid[0], P.mid[1]) < 13 && !(dv.active && abs(dv.s - P.gate) < TRUCK.hz + 12 && !away()) ? { k: 'truck', label: 'Shut the gate' } : null);
  function use(p) { if (!offer(p)) return false; D.swing(false); dv.due = false; if (!dv.paid) { dv.paid = true; ctx.pay?.(5, P.mid[0], P.mid[1], p); note('Gate shut behind him. +$5'); } return true; }
  const mark = () => (wants() && dv.t > 2 ? [dv.x, 13.5, dv.z, dv.mode === 'ask' ? 'Truck wants out' : 'Truck'] : null);

  function step() {
    if (!D) return; if (M.remote) { D.place(dv.active ? dv : null); if (post) { if (dv.active) post.set(dv.x, M.W.gy(dv.x, dv.z), dv.z, dv.h); else post.off(); } return; }
    dv.honk += H;
    if (!dv.active) {
      if (over || M.level <= 0) return; if (ctx.done?.()) { over = true; if (hung() && gate() !== 1) D.swing(false); return; }
      if ((ctx.going && !ctx.going()) || busy()) return; next -= H; if (next <= 0) { if (!spawn()) { next = 2; return; } next = full() ? R.range(55, 95) : R.range(110, 160); }
      D.place(null); post?.off(); return;
    }
    dv.t += H; const done = !!ctx.done?.(); if (done && (dv.mode === 'come' || dv.mode === 'wait')) mood('back'); else if (done && !dv.waved && dv.mode === 'ask') { dv.waved = true; if (hung() && !open()) D.swing(true); }      // the fence is finished: nobody has to mind him now
    if (dv.mode === 'back' && wheel.who === 'his' && wheel.stuck > 12) { if (!dv.told) { dv.told = true; note('The delivery truck can\'t get out. Clear the way'); horn(1); } } else if (dv.mode !== 'back') dv.told = false;
    if (dv.mode === 'come' && wheel.stuck > TIRED && dv.s < P.turn + 34) { note('The delivery truck can\'t get past. It will try again'); horn(1); dv.turned = true; if (dv.s >= P.turn) { mood('back'); wheel.stuck = wheel.total = 0; } else { mood('away'); q = { s: -(P.turn - dv.s), way: -1, tries: 9, u0: 0 }; off.reset(q.s); off.join(q.s, wheel.pose); } }
    if (dv.mode === 'come') { if (drive(P.stop, dv.s < P.turn - 30 ? STREET : dv.s < P.turn + 4 ? 11 : YARD)) { mood('wait'); emit('airBrake', { x: dv.x, y: 3, z: dv.z }); horn(2); } }
    else if (dv.mode === 'wait' || dv.mode === 'ask') {
      const inn = dv.mode === 'wait'; if (busy()) dv.t -= H;
      if (dv.waved) { if (open()) { mood(inn ? 'in' : 'back'); wheel.stuck = wheel.total = 0; } }
      else if (inn && dv.t > (full() ? 40 : 55)) { mood('back'); ctx.fine?.(20); note('The driver gave up waiting and left. -$20'); horn(1); }
      else if (dv.honk > (dv.t > 22 ? 4 : 9)) horn(dv.t > 22 ? 2 : 1);
    } else if (dv.mode === 'in') { if (drive(P.park, YARD)) { mood('unload'); dv.been = true; dv.unload = full() ? R.range(16, 24) : R.range(20, 30); emit('airBrake', { x: dv.x, y: 3, z: dv.z }); if (hung() && gate() === 2) { dv.due = true; dv.paid = false; } } }
    else if (dv.mode === 'unload') { if (dv.t > dv.unload || done) { mood('ask'); dv.waved = done; if (done && hung() && !open()) D.swing(true); horn(1); } }
    else if (dv.mode === 'back') {
      if (wheel.v < 0.4 && wheel.stuck > 1 && wheel.who === 'his' && !dv.told) { dv.told = true; note('Something is behind the delivery truck'); } if (tired(wheel, near())) { dv.active = false; mood('off'); D.place(null); post?.off(); return; }
      dv.beep += H; if (dv.v < -0.3 && dv.beep > 1.05) { dv.beep = 0; emit('backup', { x: dv.x, y: 4, z: dv.z }); }
      const cars = dv.s > P.stop - 1 && dv.s < P.stop + 4 && dv.hold < 10 && !!D.traffic && P.watch.some(([x, z]) => D.traffic(x, z, 24));      // he looks up the street before his tail goes out into it
      if (cars) { dv.hold += H; dv.v *= 0.85; } else if (dv.give) { if ((drive(dv.give, 4) || abs(dv.v) < 0.2) && (dv.gave += H) > 5) { dv.give = 0; dv.v = 0; } }      // a vehicle of the town stands behind him: it is waiting for him, so he goes back in a bit and lets it by
      else if (wheel.who === 'town' && wheel.stuck > 8 && dv.s < P.outside + 6) { dv.give = min(P.outside, dv.s + 18); dv.gave = 0; wheel.stuck = 0; } else if (drive(P.turn, dv.s > P.turn + 34 ? BACK : 4)) { mood('away'); q = { s: 0 }; off.reset(0); off.join(0, wheel.pose); dv.v = 0; dv.turned = dv.turned && !dv.been; } if (dv.been && !dv.left && dv.s < P.outside) { dv.left = true; if (hung() && gate() === 2) { dv.due = true; dv.paid = false; } }
    } else if (dv.mode === 'away') { goAway(off, q, H, { ends: [-P.turn, P.away], fast: STREET, acc: 6, near: near() }); dv.s = q.s; dv.v = off.v * q.way; if (off.v < 0.4 && off.stuck > 1.5 && dv.honk > 5) horn(1); if (q.gone) { dv.active = false; if (dv.turned) { next = min(next, AGAIN); P = ways[P === ways[0] ? 1 : 0]; } mood('off'); if (hung() && gate() === 2 && (done || !dv.been)) D.swing(false); } }
    put(); D.place(dv.active ? dv : null); if (post) { if (dv.active) post.set(dv.x, M.W.gy(dv.x, dv.z), dv.z, dv.h); else post.off(); }
  }
  return {
    dv, get line() { return P; }, /** Him at the wheel, for the checks. */ get wheel() { return away() ? off : wheel; }, spawn, step, waveHint, wave, offer, use, mark, wants,
    pack() { return dv.active ? { m: dv.mode, x: r1(dv.x), z: r1(dv.z), h: r2(dv.h), v: r1(dv.v), w: dv.waved ? 1 : 0, d: dv.due ? 1 : 0, c: dv.col, t: Math.round(dv.t) } : dv.due ? { m: 'off', d: 1 } : null; },
    unpack(B, go) { if (!B || B.m === 'off') { dv.active = false; dv.mode = 'off'; dv.due = !!B?.d; return; } if (!dv.active) Object.assign(dv, { x: B.x, z: B.z, h: B.h }); go(dv, B.x, B.z, B.h, 0.34); Object.assign(dv, { active: true, mode: B.m, v: B.v, waved: !!B.w, due: !!B.d, col: B.c, t: B.t }); },
  };
}

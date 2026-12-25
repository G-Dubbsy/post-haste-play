// play/outmen.js: a crew that builds a call on its own (play/outplay.js of the Career): where their truck and each of the men are, on every page. No three.js: play/outview.js draws it.
//
//   the truck    comes down the road just before they start, stands at the curb in front of the fence while they are at it, and drives off when all of them are back in it
//   the men      are where they really work: outs.lots says so. Afterwards they walk to the truck. Back to put something right: one man at the fence, for the time it takes
//   close by     now and then one of them says something (OUTS in play/castwords.js)
// Everything here follows from what every page has already (the seconds they are gone, the lots), so nothing is sent for it. Any number of players, crews and men. Nobody is run over: the truck waits.
//
//   const O = makeOutMen({ S, life, world, nearest, players, boss, say, quiet, get truck, get outs, get co })
//   O.step(dt)      O.list  [{ at, id: which truck, x, z, h, v, odo, on: it is here, stands, men: [{ name, tag, st, in }] }]      O.at(tag)  { x, z } for the words over his head      O.movers()  their trucks on the move, for the cars of the town
import * as PR from './prices.js';
import { lineOf } from '../gen/street.js';
import { lotToWorld } from '../gen/lot.js';
import { unpack } from './town.js';
import { OUTS } from './castwords.js';

const { hypot, min, max, abs, sin, cos, sign, atan2 } = Math, clamp = (v, a, b) => max(a, min(b, v));
/** Numbers to change. v: feet a second on the road, brake: how hard. from: how far off it comes into sight, and goes out of it. pace: how fast they walk back to it. wait: seconds the truck waits for the last man. near, gap: how close you stand before somebody says something, and seconds between that. */
export const OUTMEN = { v: 27, brake: 9, from: 420, pace: 6, wait: 26, near: 13, gap: [16, 40] };
const TRUCK = { W: 7.4, L: 20.4 };
/** A hired man looks the same everywhere: in your yard and out on his own. For makePerson. */
export const lookOf = (man) => { let h = 7; for (const c of String(man?.name || '')) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h % 90; };
/** Where they park: the same place your truck stands when you build there, behind you when that is taken. */
export function curbAt(S, lot, taken = []) {
  const H = lot.house, { cw } = lineOf(lot), dir = lot.side > 0 ? 1 : -1, dm = (H.drive.x0 + H.drive.x1) / 2, x0 = lot.u - dir * (lot.curb !== undefined ? lot.curb : dm > 0 ? -cw + 13 : cw - 13); let x = x0;
  for (const d of [0, 26, -48, -74]) { x = x0 - dir * d; if (!taken.some((o) => o && abs(o.x - x) < 22 && sign(o.z) === lot.side && abs(abs(o.z) - 10.9) < 8)) break; } return { x, dir, s: lot.side };
}

export function makeOutMen(X) {
  const { life, world, nearest } = X, T = life.T, all = new Map(); let t = 0, next = 8, n = 0;
  const start = (W) => W?.from ?? PR.OUT?.start ?? 90, wide = (id) => (/rack|dually/.test(id) ? 7.9 : TRUCK.W);
  /** How far it still has to come, so many seconds before they start. */
  const away = (s) => { const { v, brake: b } = OUTMEN, near = v * v / (2 * b), ts = v / b; return s <= 0 ? 0 : s < ts ? b * s * s / 2 : near + v * (s - ts); };
  /** On its way in or out, d feet from the curb: how far from the middle of the road. */
  const across = (s, d) => { const q = clamp(d / 42, 0, 1); return s * (10.9 - 6.9 * q * q * (3 - 2 * q)); };
  function place(r, d, out) { const { x, dir, s } = r.spot, w = out ? 1 : -1, px = x + dir * d * w, z = (k) => T.bend(x + dir * k * w) + across(s, max(0, k)); r.x = px; r.z = z(d); r.h = atan2(-dir, -clamp((z(d + 1) - z(d)) * w, -0.4, 0.4)); }
  /** Somebody in front of it, on the way it goes. */
  const blocked = (r, out = false) => { const { dir, s } = r.spot, K = X.truck?.state; return [...X.players(), K].some((o) => { if (!o || o.x === undefined) return false; const big = o === K || o.mode === 'truck', d = (o.x - r.x) * dir, end = out ? 1e9 : r.d; return d > 0 && d < min(22 + r.v * r.v / 20, end + 11) + (big ? 10 : 1) && abs(o.z - T.bend(o.x) - across(s, max(0, r.d + (out ? d : -d)))) < (big ? 6.4 : 5.2); }); };
  /** The two spots where a man who came back has something to put right: at a gate first, or along the front. */
  function fixAt(r, L) {
    const f = unpack(X.co?.done?.[L.at] || '') || X.outs?.sims?.get?.(L.at)?.fence, S = [];      /* a friend's page has no fence in its book for what was built today: the one it worked out itself is the same */
    if (f?.sides?.length) { const g = f.runs?.find((q) => q.gate), add = (s, k) => S.push([s.ax + s.ux * k + s.nx * 2.2, s.az + s.uz * k + s.nz * 2.2, atan2(s.nx, s.nz)]); if (g) add(f.sides[g.side], g.s0 + g.len / 2); add(f.sides[0], f.sides[0].len * 0.35); add(f.sides.at(-1), f.sides.at(-1).len * 0.6); }
    else { const l = lineOf(L.lot), z = (l.front ?? 0) - 4; for (const x of [0, l.cw * 0.5]) S.push([...lotToWorld(L.lot, x, z), 0]); } return S.slice(0, 2);
  }
  const still = (r) => { return [r.x - r.spot.dir * 2, r.z + r.spot.s * 5.4]; };
  const person = (x, z, h = 0) => ({ x, z, heading: h, speed: 0, mode: 'walk', pose: 'idle', carry: null, up: 0, back: 0 });
  /** Walk there, by the way there is, else straight. True when he is there. */
  function walk(m, g, dt) {
    const st = m.st; if (!m.goal || hypot(m.goal[0] - g[0], m.goal[1] - g[1]) > 1) { m.goal = g; const P = T.nav.path(st.x, st.z, g[0], g[1], 'person'); m.path = [...(P || []).slice(1), g]; }
    let d = OUTMEN.pace * dt; while (m.path.length) { const [x, z] = m.path[0], l = hypot(x - st.x, z - st.z); if (l > d) { const h = atan2(st.x - x, st.z - z); st.heading += clamp(atan2(sin(h - st.heading), cos(h - st.heading)), -8 * dt, 8 * dt); st.x += (x - st.x) / l * d; st.z += (z - st.z) / l * d; break; } st.x = x; st.z = z; d -= l; m.path.shift(); }
    const there = !m.path.length; st.speed = there ? 0 : OUTMEN.pace; st.pose = there ? 'idle' : 'walk'; st.carry = null; return there;
  }
  function stand(r, on) { if (on === !!r.solid) return; if (on) { const s = r.solid = { x: r.x, z: r.z, hx: 3.5, hz: 10.2, rot: r.h, top: 7, tag: 'crewtruck' }; world?.add(s); } else { world?.remove(r.solid); r.solid = null; } }
  function at(L, dt) {
    let r = all.get(L.at); if (!r) { all.set(L.at, r = { at: L.at, lot: L.lot, id: L.truck, spot: null, x: 0, z: 0, h: 0, v: 0, odo: 0, on: false, stands: false, d: null, men: [], out: 0, fix: null }); }
    r.id = L.truck; const o = (X.co?.out || []).find((q) => q.at === L.at), W = X.outs?.sims?.get?.(L.at), left = start(W) - (o?.s ?? 1e9), want = L.there ? 0 : away(left);
    if (want > OUTMEN.from && r.d === null) return; r.spot ||= curbAt(X.S, L.lot, [X.truck?.state, ...[...all.values()].filter((q) => q !== r && q.on)]);
    if (r.d === null || nearest(r.spot.x, r.spot.s * 10).d > 700) r.d = want; else { place(r, r.d); if (!blocked(r)) r.d += clamp(want - r.d, -OUTMEN.v * 1.15 * dt, 0); } const was = r.x; place(r, r.d); r.v = r.on && dt > 0 && abs(r.x - was) < 6 ? abs(r.x - was) / dt : 0; r.odo += r.v * dt; r.on = true; r.stands = r.d < 0.3; stand(r, r.stands); if (!L.there) return;
    if (L.fix) {
      r.fix ||= fixAt(r, L); L.men.forEach((q, i) => { const m = r.men[i] ||= { name: q.name, tag: `O${L.at}:${i}`, st: person(...still(r)), in: false }, g = r.fix[(i + (L.k > 0.5 ? 1 : 0)) % r.fix.length]; if (L.k > 0.96) { if (walk(m, still(r), dt)) m.in = true; } else if (g && walk(m, [g[0], g[1]], dt)) { m.st.heading = g[2]; m.st.pose = 'tie'; } }); return;
    }
    L.men.forEach((q, i) => { if (!q.st) return; const m = r.men[i] ||= { name: q.name, tag: `O${L.at}:${i}`, st: q.st, in: false }; m.st = q.st; m.name = q.name; m.work = q.work; });
  }
  /** They are done: back to the truck, and off. */
  function leave(r, dt) {
    if (!r.with && X.co?.today?.offs?.some((o) => o.at === r.at && o.j) && X.co.done?.[r.at] === undefined) { r.with = true; r.men = []; }      // he came to help: the men stay in the yard (play/gang.js), only the truck goes
    if (!r.on || !r.spot || nearest(r.spot.x, r.spot.s * 10).d > 640) { gone(r); return; } r.out += dt;
    if (!r.go) { r.v = 0; if (r.d > 0.3) { place(r, r.d = max(0, r.d - OUTMEN.v * dt)); return; } let all1 = true; for (const m of r.men) { if (m.in) continue; if (!m.own) { m.own = true; m.st = person(m.st.x, m.st.z, m.st.heading); } if (walk(m, still(r), dt) || r.out > OUTMEN.wait) m.in = true; else all1 = false; } if (!all1) return; r.go = true; r.d = 0; stand(r, false); }
    r.stands = false; r.v = blocked(r, true) ? max(0, r.v - 22 * dt) : min(OUTMEN.v, r.v + 7 * dt); r.d += r.v * dt; r.odo += r.v * dt; place(r, r.d, true); if (r.d > OUTMEN.from) gone(r);
  }
  const gone = (r) => { stand(r, false); all.delete(r.at); };
  function talk() {
    if (!X.boss || t < next || !X.quiet()) return; for (const r of all.values()) for (const m of r.men) { if (m.in || !r.on) continue; const N = nearest(m.st.x, m.st.z); if (N.d > OUTMEN.near || N.s.mode === 'truck') continue; const L = OUTS[r.go || m.own ? 'done' : r.fix ? 'fix' : 'work'], w = L[n++ % L.length]; next = t + OUTMEN.gap[0] + (OUTMEN.gap[1] - OUTMEN.gap[0]) * ((n * 0.618) % 1); X.say({ tag: m.tag, id: m.tag }, w, 4); return; }
  }
  return {
    get list() { return [...all.values()]; }, /** The men that stand somewhere now, for their tools (play/toolview.js). */ get out() { return [...all.values()].flatMap((r) => (r.on ? r.men.filter((m) => !m.in) : [])); },
    at: (tag) => { for (const r of all.values()) { const m = r.men.find((q) => q.tag === tag && !q.in); if (m) return { x: m.st.x, z: m.st.z, y: 0 }; } return null; },
    movers: () => [...all.values()].filter((r) => r.on && !r.stands && r.spot).map((r) => ({ x: r.x, z: r.z, h: r.h, v: r.v, W: wide(r.id), L: TRUCK.L })),
    /** Their trucks that stand at the curb: people and dogs go round them. */ stood: () => [...all.values()].filter((r) => r.on && r.solid).map((r) => r.solid),
    step(dt) { t += dt; const L = X.outs?.lots || [], now = new Set(); for (const l of L) if (l.lot) { now.add(l.at); at(l, dt); } for (const r of [...all.values()]) if (!now.has(r.at)) leave(r, dt); if (all.size) talk(); },
  };
}

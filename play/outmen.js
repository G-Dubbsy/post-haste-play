// play/outmen.js: a crew that builds a call on its own (play/outplay.js of the Career): where their truck and each of the men are, on every page. No three.js: play/outview.js draws it.
//
//   the truck    comes down the road just before they start, stands at the curb in front of the fence while they are at it, and drives off when all of them are back in it
//                It drives into nothing (life/steer.js): it slows down, goes round where there is room, and takes another place at the curb where there is none, nose first or backing in. It never stays standing in the road. On its way out it backs off the other way
//   the men      are where they really work: outs.lots says so. Afterwards they walk to the truck. Back to put something right: one man at the fence, for the time it takes
//   close by     now and then one of them says something (OUTS in play/castwords.js)
// The men follow from what every page has already (the seconds they are gone, the lots), so nothing is sent for them. Where the truck is, the host says (O.pack(), O.hear(v)): it goes round the vehicles of the town, and a friend sees
// those a bit later than the host does. Any number of players, crews and men. Nobody is run over: the truck waits.
//
//   const O = makeOutMen({ S, life, world, nearest, players, boss, say, quiet, get truck, get outs, get co })      boss: false on the page of a friend
//   O.step(dt)      O.list  [{ at, id: which truck, x, z, h, v, odo, on: it is here, stands, men: [{ name, tag, st, in }] }]      O.at(tag)  { x, z } for the words over his head      O.movers()  their trucks on the move, for the cars of the town
import * as PR from './prices.js';
import { lineOf } from '../gen/street.js';
import { lotToWorld } from '../gen/lot.js';
import { unpack } from './town.js';
import { OUTS } from './castwords.js';
import { emit } from '../shared/bus.js';
import { makeDriver, goAway, curbLine, curbFree, otherCurb } from '../life/steer.js';

const { hypot, min, max, abs, sin, cos, sign, atan2, sqrt } = Math, clamp = (v, a, b) => max(a, min(b, v));
/** Numbers to change. v: feet a second on the road, brake: how hard. from: how far off it comes into sight, and goes out of it. pace: how fast they walk back to it. wait: seconds the truck waits for the last man. near, gap: how close you stand before somebody says something, and seconds between that.
 *  short: seconds it stands for something in its way before it takes another place, and jam: so many times longer for a vehicle of the town: that one drives on. */
export const OUTMEN = { v: 27, brake: 9, from: 420, pace: 6, wait: 26, near: 13, gap: [16, 40], short: 12, jam: 2 };
const TRUCK = { W: 7.4, L: 20.4 };
/** A hired man looks the same everywhere: in your yard and out on his own. For makePerson. */
export const lookOf = (man) => { let h = 7; for (const c of String(man?.name || '')) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h % 90; };
/** Where they park: the same place your truck stands when you build there, behind you when that is taken. free(x, dir, s): nothing else stands there either. */
export function curbAt(S, lot, taken = [], free = null) {
  const H = lot.house, { cw } = lineOf(lot), dir = lot.side > 0 ? 1 : -1, dm = (H.drive.x0 + H.drive.x1) / 2, x0 = lot.u - dir * (lot.curb !== undefined ? lot.curb : dm > 0 ? -cw + 13 : cw - 13); let x = x0;
  const ok = (d) => { x = x0 - dir * d; return !taken.some((o) => o && abs(o.x - x) < 22 && sign(o.z) === lot.side && abs(abs(o.z) - 10.9) < 8) && (!free || free(x, dir, lot.side)); };
  if (![0, 26, -48, -74, ...(free ? [52, 74, 96, -100, -126, 122, 148] : [])].some(ok)) x = x0 - dir * -74; return { x, dir, s: lot.side };
}

export function makeOutMen(X) {
  const { life, world, nearest } = X, T = life.T, all = new Map(); let t = 0, next = 8, n = 0, told = [];
  const start = (W) => W?.from ?? PR.OUT?.start ?? 90, wide = (id) => (/rack|dually/.test(id) ? 7.9 : TRUCK.W);
  /** How far it still has to come, so many seconds before they start. */
  const away = (s) => { const { v, brake: b } = OUTMEN, near = v * v / (2 * b), ts = v / b; return s <= 0 ? 0 : s < ts ? b * s * s / 2 : near + v * (s - ts); };
  const wheel = (r) => (r.D ||= makeDriver({ hx: wide(r.id) / 2, hz: TRUCK.L / 2, at: (u) => curbLine(T, r.spot, u), see: () => (life.W ? { W: life.W, T, still: life.cars.still } : null), folk: X.players, side: (u) => !!r.go || abs(u) > 30, self: (o) => o === r.solid || (abs((o.x ?? 1e9) - r.x) < 6 && abs(o.z - r.z) < 4 && (o.L === TRUCK.L || o.hz === 10.2)), honk: () => emit('horn', { who: 'car', x: r.x, y: 4, z: r.z }) }));
  const show = (r, p) => { [r.x, r.z, r.h] = p; };
  /** Could a truck pull in and stand at the curb there? */
  const freeAt = (r) => (x, dir, s) => curbFree(wheel(r), T, { x, dir, s });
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
  /** Solid, standing and on the move: nobody drives or walks into it either. */
  function stand(r, on) { const o = r.solid; if (on && o && o.x === r.x && o.z === r.z && o.rot === r.h) return; if (o) { world?.remove(o); r.solid = null; } if (on) world?.add(r.solid = Object.assign(o || { hx: 3.5, hz: 10.2, top: 7, tag: 'crewtruck' }, { x: r.x, z: r.z, rot: r.h })); }
  function at(L, dt) {
    let r = all.get(L.at); if (!r) { all.set(L.at, r = { at: L.at, lot: L.lot, id: L.truck, spot: null, x: 0, z: 0, h: 0, v: 0, odo: 0, on: false, stands: false, d: null, men: [], out: 0, fix: null }); }
    r.id = L.truck; if (!X.boss) { if (!follow(r, dt)) { if (r.on) gone(r); return; } men(r, L, dt); return; } const o = (X.co?.out || []).find((q) => q.at === L.at), W = X.outs?.sims?.get?.(L.at), left = start(W) - (o?.s ?? 1e9), want = L.there ? 0 : away(left);
    if (want > OUTMEN.from && r.d === null) return; const pick = () => curbAt(X.S, L.lot, [X.truck?.state, ...[...all.values()].filter((q) => q !== r && q.on)], freeAt(r)); r.spot ||= pick();
    const D = wheel(r); if (r.d === null || nearest(r.spot.x, r.spot.s * 10).d > 700) { r.d = want; for (let k = 0; k < 12 && r.d > 0.3 && !D.clear(-r.d); k++) r.d += 24; show(r, D.reset(-r.d).pose); D.v = r.d > 0.3 ? OUTMEN.v : 0; r.v = 0; }
    else if (abs(r.d) > 0.3) {      // something stands there now: another place further on, while there is still road to get over
      if ((r.look = (r.look || 0) - dt) <= 0) { r.look = 0.5; if (r.d > 50 && r.d < 200 && !freeAt(r)(r.spot.x, r.spot.dir, r.spot.s)) { const p = pick(), d = (p.x - r.x) * p.dir; if (d > 46) { r.spot = p; r.d = d; } } }
      const v = OUTMEN.v * 1.15; if (r.d < 0) roll(r, dt); else { r.d = -D.step(dt, -r.d, -min(want, r.d), min(v, sqrt(2 * OUTMEN.brake * r.d) + 1.5), { acc: r.late ? 9 : 99, end: min(want, r.d) }); r.late = r.d > want + 1; r.way = 1; show(r, D.pose); r.v = D.v; r.odo += r.v * dt; }
      blocked(r);
    } else { r.v = 0; } r.on = true; r.stands = abs(r.d) < 0.3; stand(r, true); men(r, L, dt);
  }
  /** The page of a friend: the truck is where the host has it. False: it is not here. */
  function follow(r, dt) {
    const v = told.find((q) => q[0] === r.at); if (!v) return false; const [, x, z, h, how] = v, dx = x - r.x, dz = z - r.z, l = hypot(dx, dz), k = !r.on || l > 40 ? 1 : min(1, dt * 10); r.spot ||= { x, dir: r.lot.side > 0 ? 1 : -1, s: r.lot.side };
    r.way = how & 4 ? -1 : 1; r.v = k < 1 && l > 0.02 ? l * 10 : 0; r.odo += r.v * dt * r.way; r.x += dx * k; r.z += dz * k; r.h += atan2(sin(h - r.h), cos(h - r.h)) * k; r.stands = !!(how & 1); r.go = !!(how & 2); r.on = true; stand(r, true); return true;
  }
  /** The men of it, while they are at it. */
  function men(r, L, dt) {
    if (!L.there) return;
    if (L.fix) {
      r.fix ||= fixAt(r, L); L.men.forEach((q, i) => { const m = r.men[i] ||= { name: q.name, tag: `O${L.at}:${i}`, st: person(...still(r)), in: false }, g = r.fix[(i + (L.k > 0.5 ? 1 : 0)) % r.fix.length]; if (L.k > 0.96) { if (walk(m, still(r), dt)) m.in = true; } else if (g && walk(m, [g[0], g[1]], dt)) { m.st.heading = g[2]; m.st.pose = 'tie'; } }); return;
    }
    L.men.forEach((q, i) => { if (!q.st) return; const m = r.men[i] ||= { name: q.name, tag: `O${L.at}:${i}`, st: q.st, in: false }; m.st = q.st; m.name = q.name; m.work = q.work; });
  }
  /** To its place, nose first or backing in. */
  function roll(r, dt) { const D = wheel(r), back = r.d < 0; r.d = -D.step(dt, -r.d, 0, min(back ? 7 : OUTMEN.v, sqrt(2 * OUTMEN.brake * abs(r.d)) + 1.5)); r.way = back ? -1 : 1; show(r, D.pose); r.v = D.v; r.odo += r.v * dt * r.way; }
  /** It has stood for something long enough: another place at the curb. None: it waits on, and looks again. It never stays standing in the road. */
  function blocked(r) {
    const D = r.D; if (D.stuck < OUTMEN.short * (D.who === 'town' && D.thing?.mode !== 'parked' ? OUTMEN.jam : 1)) return; const P = otherCurb(D, T, r.spot, -r.d, { ok: (x) => !X.S.crosses?.some((c) => abs(c - x) < 34), tried: (r.tried ||= []) }); if (!P) { r.tried = []; D.stuck = 0; return; }
    r.d = (P.x - r.x) * P.dir; r.spot = P; seat(r, -r.d); r.late = true;
  }
  /** On its new line exactly where it stands: a truck at a slant would slide a foot or two along the road. */
  function seat(r, s) { const at = [r.x, r.z, r.h]; let p = wheel(r).join(s, at); for (let k = 0; k < 3 && Math.abs(p[0] - at[0]) > 0.02; k++) { r.spot.x += at[0] - p[0]; p = r.D.join(s, at); } return p; }
  /** They are done: back to the truck, and off. */
  function leave(r, dt) {
    if (!r.with && X.co?.today?.offs?.some((o) => o.at === r.at && o.j) && X.co.done?.[r.at] === undefined) { r.with = true; r.men = []; }      // he came to help: the men stay in the yard (play/gang.js), only the truck goes
    if (!r.on || !r.spot || nearest(r.spot.x, r.spot.s * 10).d > 640) { gone(r); return; } r.out += dt;
    if (!X.boss) { if (!follow(r, dt)) { gone(r); return; } walkBack(r, dt); if (r.go) for (const m of r.men) m.in = true; return; }
    if (!r.go) { r.v = 0; if (abs(r.d) > 0.3) { roll(r, dt); stand(r, true); blocked(r); return; } if (!walkBack(r, dt)) return; r.go = true; r.d = 0; r.q = { s: 0 }; wheel(r).stuck = r.D.total = 0; }
    const D = wheel(r), near = nearest(r.x, r.z).d, far = OUTMEN.from + (near < 220 ? 260 : 0), q = goAway(D, r.q, dt, { ends: [-far, far], fast: OUTMEN.v, near });      /* not while somebody stands that close */ r.stands = false; r.way = q.way; r.d = abs(q.s); r.v = D.v; r.odo += r.v * dt * q.way; show(r, D.pose); stand(r, true); if (q.gone) gone(r);
  }
  /** The men walk to the truck. True when all of them are in it. */
  function walkBack(r, dt) { let all1 = true; for (const m of r.men) { if (m.in) continue; if (!m.own) { m.own = true; m.st = person(m.st.x, m.st.z, m.st.heading); } if (walk(m, still(r), dt) || r.out > OUTMEN.wait) m.in = true; else all1 = false; } return all1; }
  const gone = (r) => { stand(r, false); all.delete(r.at); };
  function talk() {
    if (!X.boss || t < next || !X.quiet()) return; for (const r of all.values()) for (const m of r.men) { if (m.in || !r.on) continue; const N = nearest(m.st.x, m.st.z); if (N.d > OUTMEN.near || N.s.mode === 'truck') continue; const L = OUTS[r.go || m.own ? 'done' : r.fix ? 'fix' : 'work'], w = L[n++ % L.length]; next = t + OUTMEN.gap[0] + (OUTMEN.gap[1] - OUTMEN.gap[0]) * ((n * 0.618) % 1); X.say({ tag: m.tag, id: m.tag }, w, 4); return; }
  }
  return {
    get list() { return [...all.values()]; }, /** The men that stand somewhere now, for their tools (play/toolview.js). */ get out() { return [...all.values()].flatMap((r) => (r.on ? r.men.filter((m) => !m.in) : [])); },
    at: (tag) => { for (const r of all.values()) { const m = r.men.find((q) => q.tag === tag && !q.in); if (m) return { x: m.st.x, z: m.st.z, y: 0 }; } return null; },
    movers: () => [...all.values()].filter((r) => r.on && !r.stands && r.spot).map((r) => ({ x: r.x, z: r.z, h: r.h, v: r.v, back: r.way < 0, W: wide(r.id), L: TRUCK.L })),
    /** Their trucks that stand at the curb: people and dogs go round them. */ stood: () => [...all.values()].filter((r) => r.on && r.stands && r.solid).map((r) => r.solid),
    /** For everybody else in the yard: where each truck is, [at, x, z, h, 1 stands + 2 drives off + 4 backwards]. */
    pack: () => { const L = [...all.values()].filter((r) => r.on).map((r) => [r.at, Math.round(r.x * 10) / 10, Math.round(r.z * 10) / 10, Math.round(r.h * 100) / 100, (r.stands ? 1 : 0) + (r.go ? 2 : 0) + (r.way < 0 ? 4 : 0)]); return L.length ? L : 0; }, hear(v) { told = Array.isArray(v) ? v : []; },
    step(dt) { t += dt; const L = X.outs?.lots || [], now = new Set(); for (const l of L) if (l.lot) { now.add(l.at); at(l, dt); } for (const r of [...all.values()]) if (!now.has(r.at)) leave(r, dt); if (all.size) talk(); },
  };
}

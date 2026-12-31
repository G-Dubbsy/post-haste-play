// play/ready.js: the concrete truck. On a big Project he orders it on the board (play/careerplay.js). It backs up the driveway, or any hard ground on the lot, as near
// the holes as it fits; where there is none, or it is not clear, it stands at the curb. Then its clock runs: so many
// minutes come with the order, then it costs money till it is sent off, or till the last post is set. Prices: play/prices.js READY. No three.js; the picture: play/readyview.js.
//
//   const T = makeReady({ world, fence, at, people, carts, bag, pay, money, calm, say, guest, ends, hard, things })      fence, at, people, carts: functions, they change from Project to Project
//   at() where the company's truck parks here   people() [{ x, z, player, pours }]   carts() [{ id, x, z, over, who }]   bag(n) a post's concrete that is no bag   ends(Q) feet of road behind and ahead
//   hard() the strips it may back up (hardOf below)   things() [{ x, z }] what lies about loose: it does not back over it
//   T.can()        why it can't be ordered: '' it can, null this Project is not for it, or a few words        T.holes()   how many posts here stand in concrete
//   T.order()      T.send()   off it goes        T.clear()   gone at once: the next Project        T.price()   what ordering it costs now        T.poured   posts set in its concrete: no bags for those (play/careerplay.js)
//   T.load(id)     how many posts the concrete in that wheelbarrow is good for        T.take(id, n)   T.lose(id)
//   T.near(x, z)   does the chute reach there?        T.chutes()   the players it reaches        T.step(dt)       T.pack() / T.hear(v)   for everybody else in the yard
//
// off -> soon (ordered) -> come -> wait -> go -> off. The host works it out. It drives into nothing: whoever is in front of it, it stops for and honks.
// On the road it goes round what stands there when it fits (life/steer.js). When it does not, it stands where it is, or on its way out it turns back.
// A wheelbarrow behind it, by the chute, is filled in one go: LOAD posts, wet already, so no bags and no hose. A hole the chute reaches needs no wheelbarrow.
import { READY } from './prices.js';
import { emit } from '../shared/bus.js';
import { lotToWorld } from '../gen/lot.js';
import { pavedOf } from '../gen/paved.js';
import { makeDriver, goAway, seenBy } from '../life/steer.js';

const { sin, cos, abs, min, max, hypot, ceil, round } = Math, MODES = ['off', 'soon', 'come', 'wait', 'go'];
/** Half its size. How far the chute reaches from the back of it, how near a wheelbarrow stands to be filled, and how long that takes. FAR: how far off it first shows. LANE: how far toward the middle of the road it drives past what is parked. */
export const MIXER = { hx: 4.1, hz: 13.5, top: 12.5 }, REACH = 22, BY = 14, SECS = 1.4, FAR = 420, LANE = 9.5;
/** Backing in: the turn off the road it tries (feet), how near the fence line its back end stops, how fast it goes, and after how many seconds of something in the way it stays where it is. */
export const BACK = { turns: [28, 24, 32, 36], line: 7, speed: 5.5, wait: 25, gain: 8 };
/** On the road: seconds of something in the way before it stands where it is, and how many times longer it waits when it is `far` feet from its place, or for a vehicle of the town: that one drives on. tell: seconds of something of his in the way before it says so. */
const ROAD = { wait: 16, far: 24, more: 4, tell: 9 };
/** Out of the drive with a vehicle of the town in front of it: seconds it waits, feet it goes back in, seconds it stays there. */
const GIVE = { after: 8, ft: 18, stay: 5 };
/** Feet ahead of the company's truck, or behind it past its trailer, the nearest first. */
const SPOTS = [...Array.from({ length: 27 }, (_, i) => 42 + i * 6), ...Array.from({ length: 23 }, (_, i) => -62 - i * 6)].sort((a, b) => abs(a) - abs(b)), ease = (k) => { k = min(1, max(0, k)); return k * k * (3 - 2 * k); };

/** How much road there is behind and ahead of a place on it, to the closed crossings at its ends. S: the street (gen/street.js). */
export const endsOn = (S) => (q) => { const f = -sin(q.h), X = S.roads.nodes.filter((n) => abs(n.z) < 3).map((n) => (n.x - q.x) * f); return X.length ? [max(70, -min(...X) - 45), max(70, max(...X) - 45)] : [FAR, FAR]; };

/** The strips of hard ground on a lot that run in from the road: [{ x, z (its middle at the lot line), in: [ix, iz], hard(deep) }], deep in feet from the lot line. surface: play/place.js. */
export function hardOf(lot, surface) {
  if (!lot?.house || lot.field) return []; const out = []; for (const p of pavedOf(lot)) {
    if (p.what !== 'drive' || p.x1 - p.x0 < 7.5 || p.z1 < 8) continue; const w = p.x1 - p.x0, m = (p.x0 + p.x1) / 2, L = w > 13 ? [m, p.x0 + 5, p.x1 - 5] : [m];
    for (const x of L) { const a = lotToWorld(lot, x, 0), b = lotToWorld(lot, x, -1), I = [b[0] - a[0], b[1] - a[1]]; out.push({ x: a[0], z: a[1], in: I, hard: (d) => [-3, 3].every((o) => /concrete|gravel|road/.test(surface(a[0] + I[0] * d - I[1] * o, a[1] + I[1] * d + I[0] * o))) }); }
  } return out;
}

export function makeReady({ world = null, fence, at, people = () => [], carts = () => [], bag = () => {}, pay = () => {}, money = () => Infinity, calm = () => false, say = () => {}, guest = false, ends = () => [FAR, FAR], hard = () => [], things = () => [] }) {
  const loads = new Map(), filling = new Map(), S = { mode: 'off', s: 0, v: 0, x: 0, z: 0, h: 0, left: 0, soon: 0, holes: 0, aim: null, pour: 0, in: false, back: false }; let P = null, solid = null, honk = 0, billed = 0, warned = false, stuck = 0, poured = 0; const bag0 = bag; bag = (n) => { poured += n; bag0(n); };
  const wet = () => fence().posts.filter((p) => !p.driven && !p.plate), plain = () => !fence().spec.temp && !fence().spec.farm, holes = () => (plain() ? wet().length : 0), todo = () => (plain() ? wet().filter((p) => p.state !== 'set').length : 0);
  /** Its way: s is the feet past the place it stands on, before it is less than 0. Down the middle of the road, and in to the curb over the last of it. */
  const way = (Q, s) => { const f = [-sin(Q.h), -cos(Q.h)], k = LANE * (Q.turn ? 1 : ease((abs(s) - 3) / 34)); return [Q.x + f[0] * s + Q.mid[0] * k, Q.z + f[1] * s + Q.mid[1] * k]; };
  const pose = (Q, s) => { const a = way(Q, s - 6), b = way(Q, s + 6), p = way(Q, s); return [p[0], p[1], Math.atan2(-(b[0] - a[0]), -(b[1] - a[1]))]; };
  /** Backing in, b feet from where it stopped on the road: round the turn, then straight in, its back end first. */
  const turned = (Q, b) => { const R = Q.turn, a = min(Math.PI / 2, b / R), k = b - R * a, f = [-sin(Q.h), -cos(Q.h)], I = Q.in, o = [Q.x + Q.mid[0] * LANE, Q.z + Q.mid[1] * LANE]; const d = [f[0] * cos(a) - I[0] * sin(a), f[1] * cos(a) - I[1] * sin(a)]; return [o[0] - f[0] * R * sin(a) + I[0] * (R * (1 - cos(a)) + k), o[1] - f[1] * R * sin(a) + I[1] * (R * (1 - cos(a)) + k), Math.atan2(-d[0], -d[1])]; };
  /** Where it is at s. On its way in: s to 0 on the road, then (S.in) back below 0 on the drive; on its way out the same, forward. */
  const spot = (s) => (S.in && s < 0 ? turned(P, -s) : pose(P, s));
  /** How far a place is from the side of it, standing at x, z, h. */
  const gap = (q, [x, z, h]) => { const dx = q.x - x, dz = q.z - z, a = dx * cos(h) - dz * sin(h), b = dx * sin(h) + dz * cos(h); return hypot(max(0, abs(a) - MIXER.hx), max(0, abs(b) - MIXER.hz)); };
  const mine = (o) => o === solid || o.tag === 'traffic' || !!o.light, open = (Q, s, b = null) => { const [x, z, h] = b === null ? pose(Q, s) : turned(Q, b); if (b !== null && things().some((q) => gap(q, [x, z, h]) < 1.2)) return false; for (const k of b === null ? [-10.5, -5.5, 0, 5.5, 10.5, 13.5] : [-10.5, -5.5, 0, 5.5, 10.5]) if (!world.free(x - sin(h) * k, z - cos(h) * k, b === null ? 4.3 : 4.1, mine)) return false; return true; };
  /** Where it can stand on this road: near the truck of the company, clear of it and of whatever is parked there, with room behind it for a wheelbarrow, and the way in and out open. */
  function curb() {
    const T = at(); if (!T) return null; const f = [-sin(T.heading), -cos(T.heading)], L = [cos(T.heading), -sin(T.heading)], sg = abs(T.z + L[1]) < abs(T.z) ? 1 : -1, mid = [L[0] * sg, L[1] * sg];
    for (const d of SPOTS) { const Q = { x: T.x + f[0] * d, z: T.z + f[1] * d, h: T.heading, mid }; let ok = !world || world.free(Q.x - f[0] * (MIXER.hz + 5), Q.z - f[1] * (MIXER.hz + 5), 3, mine); for (let s = -66; ok && world && s <= 66; s += 3) ok = open(Q, s); if (ok) { const [a, b] = ends(Q); return { ...Q, from: -min(FAR, a), to: min(FAR, b) }; } } return null;
  }
  /** Up the driveway, as near the holes as it fits: { x, z, h, mid, turn, in, deep (feet it backs) }. null where there is no hard ground, it is not clear, or the curb is as near. */
  function drive() {
    const T = at(); if (!T || !world) return null; const f0 = [-sin(T.heading), -cos(T.heading)], L = [cos(T.heading), -sin(T.heading)], sg = abs(T.z + L[1]) < abs(T.z) ? 1 : -1, mid = [L[0] * sg, L[1] * sg], F = fence(), holes = wet(); let best = null;
    const near = (x, z) => { let b = 1e9; for (const p of F.posts) b = min(b, hypot(p.x - x, p.z - z)); for (const s of F.sides) { const k = max(0, min(s.len, (x - s.ax) * s.ux + (z - s.az) * s.uz)); b = min(b, hypot(s.ax + s.ux * k - x, s.az + s.uz * k - z)); } return b; };
    const far = (x, z) => holes.reduce((a, p) => a + max(0, hypot(p.mx - x, p.mz - z) - REACH), 0) / (holes.length || 1);
    for (const D of hard()) for (const way of [1, -1]) for (const turn of BACK.turns) {
      const f = [f0[0] * way, f0[1] * way], h = Math.atan2(-f[0], -f[1]), u = (D.x - T.x) * f0[0] + (D.z - T.z) * f0[1], Q = { x: T.x + f0[0] * u + f[0] * turn, z: T.z + f0[1] * u + f[1] * turn, h, mid, turn, in: D.in };
      if (D.in[0] * mid[0] + D.in[1] * mid[1] > -0.9) continue; let ok = true; for (let s = -66; ok && s <= 66; s += 3) ok = open(Q, s); if (!ok) continue; const arc = turn * Math.PI / 2; for (let b = 0; ok && b < arc; b += 3) ok = open(Q, 0, b); if (!ok) continue;
      for (let b = arc; b < arc + 150; b += 2) { const [x, z, a] = turned(Q, b), rx = x + sin(a) * MIXER.hz, rz = z + cos(a) * MIXER.hz, deep = (rx - D.x) * D.in[0] + (rz - D.z) * D.in[1]; if ((deep > 0 && !D.hard(deep)) || !open(Q, 0, b) || near(rx, rz) < BACK.line) break; if (deep < 1 || !world.free(rx + D.in[0] * 5, rz + D.in[1] * 5, 2, mine)) continue; const m = far(rx, rz); if (!best || m < best.m - 0.5) best = { m, Q: { ...Q, deep: b } }; }
      if (best?.Q.turn === turn && best.Q.in === D.in) break;
    }
    if (!best) return null; const C = curb(); if (C && far(C.x + sin(C.h) * MIXER.hz, C.z + cos(C.h) * MIXER.hz) < best.m + BACK.gain) return null; const [a, b] = ends(best.Q); return { ...best.Q, from: -min(FAR, a), to: min(FAR, b) };
  }
  const near = (x, z) => people().reduce((b, p) => (p.player ? min(b, hypot(p.x - x, p.z - z)) : b), 1e9); let q = null, D = null, tell = 0, toldRoad = false, give = null, gave = 0;
  /** Him at the wheel, in a town that has eyes for him (life/steer.js). null: none, and it looks for itself as it always did. */
  const wheel = () => (world && seenBy(world) ? D ||= makeDriver({ hx: MIXER.hx, hz: MIXER.hz, at: spot, see: () => seenBy(world), side: (s) => !S.in && (S.mode === 'go' || s < (P.turn ? -26 : -44)), rest: (s) => (s > -90 && s < 45 ? 0 : -2.6 * Math.sign(P.mid[0] * cos(P.h) - P.mid[1] * sin(P.h))), self: (o) => abs(o.x - S.x) < 6 && abs(o.z - S.z) < 6 && (o.hz > 13 || o.L > 26), honk: () => emit('horn', { who: 'car', x: S.x, y: 6, z: S.z }) }) : null);
  const place = () => drive() || curb();
  const rear = (k = MIXER.hz) => [S.x + sin(S.h) * k, S.z + cos(S.h) * k], here = () => S.mode === 'wait';
  function put(p = null) { [S.x, S.z, S.h] = p || spot(S.s); if (!world) return; if (solid) world.remove(solid); solid ||= { hx: MIXER.hx, hz: MIXER.hz, top: MIXER.top, tag: 'delivery' }; solid.x = S.x; solid.z = S.z; solid.rot = S.h; world.add(solid); }
  const off = () => { q = give = null; S.mode = 'off'; S.v = 0; S.in = S.back = false; S.aim = null; P = null; if (solid) { world.remove(solid); solid = null; } };
  /** Toward s = to, forward or backing. Somebody or something at the end that goes first, or beside it where it swings: it waits. */
  function move(to, top, dt) {
    const sg = to < S.s ? -1 : 1, left = abs(to - S.s), now = spot(S.s); S.back = sg < 0; let want = min(top, 1.5 + left * 0.55), who = false; const D = wheel(), road = D && !S.in;
    for (const k of sg > 0 ? [3, 8, 14] : [3, 8]) { if (k > left + 4) break; const [x, z, h] = spot(S.s + k * sg), nx = x - sin(h) * MIXER.hz * sg, nz = z - cos(h) * MIXER.hz * sg; if (!road && people().some((p) => hypot(p.x - nx, p.z - nz) < 6) || (S.in && things().some((p) => hypot(p.x - nx, p.z - nz) < 4.5)) || (!road && world && !world.free(nx, nz, 4, mine))) who = true; }
    if (S.in && !who) { const next = spot(S.s + 2.5 * sg); who = people().some((p) => { const g = gap(p, next); return g < 1.2 && g < gap(p, now) - 0.05; }); }
    if (who) { want = 0; stuck += dt; if ((honk -= dt) <= 0 && stuck > 0.6) { honk = 4; emit('horn', { who: 'car', x: S.x, y: 6, z: S.z }); } } else { stuck = 0; }
    if (D) { D.v = max(0, S.v); S.s = D.step(dt, S.s, to, want, { acc: 9 }); S.v = D.v; stuck = max(stuck, D.stuck); put(D.pose); if (S.back) beep(dt); return abs(to - S.s) < 0.05; }
    S.v += max(-26 * dt, min(9 * dt, want - S.v)); S.s = sg > 0 ? min(to, S.s + max(0, S.v) * dt) : max(to, S.s - max(0, S.v) * dt); put(); if (S.back) beep(dt); return abs(to - S.s) < 0.05;
  }
  let bt = 0; const beep = (dt) => { if ((bt -= dt) <= 0) { bt = 1.05; emit('backup', { x: S.x, y: 4, z: S.z }); } }, hum = (dt) => { if (S.mode === 'off' || S.mode === 'soon') return; const v = abs(S.v); if (S.mode !== 'wait') rev += (min(1, 0.15 + v / 34) - rev) * min(1, dt * 3); else rev += ((S.pour > 0 ? 0.5 : 0.12) - rev) * min(1, dt * 3); emit('engine', { who: 'diesel', x: S.x, y: 4, z: S.z, rate: rev, load: S.pour > 0 ? 0.7 : S.mode === 'wait' ? 0.15 : 0.45, speed: v, gain: S.mode === 'wait' ? 0.55 : 1 }); }; let rev = 0.15;
  const T = {
    state: S, /** Him at the wheel, for the checks. */ get wheel() { return D; }, holes, todo, place, curb, price: () => READY.order + READY.post * todo(), get poured() { return poured; }, set poured(n) { poured = n; }, get on() { return S.mode !== 'off'; }, get here() { return here(); }, load: (id) => loads.get(id) || 0,
    can() { if (guest || S.mode !== 'off' || holes() < READY.holes || todo() < 1) return null; if (money() < T.price()) return `$${ceil(T.price() - money())} short`; return place() ? '' : 'No room for it on the road'; },
    order() { if (T.can() !== '') return false; P = place(); Object.assign(S, { mode: 'soon', soon: READY.soon, s: P.from, v: 0, in: false, back: false, left: READY.free, holes: holes() }); billed = 0; warned = toldRoad = false; pay(T.price(), 'Concrete truck'); return true; },
    send(words = 'The concrete truck drives off') { if (guest || (S.mode !== 'wait' && S.mode !== 'come' && S.mode !== 'soon')) return false; if (S.mode === 'soon' || (!S.in && S.s < P.from + 1)) off(); else { S.mode = 'go'; S.aim = null; } say(words, 5); return true; },
    clear() { if (S.mode !== 'off') off(); loads.clear(); filling.clear(); poured = 0; },
    near: (x, z) => { if (!here()) return false; const [a, b] = rear(); return hypot(x - a, z - b) < REACH; },
    /** One that stands with him while the chute reaches the hole he is at: play/tools.js and play/load.js take it for a full wheelbarrow. */
    chutes: () => (here() ? people().filter((p) => p.player && T.near(p.x, p.z)).map((p) => ({ x: p.x, z: p.z, n: 99, wet: true, chute: true, use: (k) => bag(k) })) : []),
    take(id, n) { const k = min(n, T.load(id)); if (k > 0) { loads.set(id, T.load(id) - k); bag(k); } return k; },
    lose(id) { const n = T.load(id); loads.delete(id); return n > 0; },
    step(dt) {
      if (guest || S.mode === 'off') return; S.pour = max(0, S.pour - dt); hum(dt);
      if (S.mode === 'soon') { if ((S.soon -= dt) <= 0) { const D = wheel(); if (D) { let s = P.from; while (s < -24 && !D.clear(s)) s += 8; if (s >= -24) { S.soon = 1; if (!((tell = (tell || 0) + 1) % 25)) say('The concrete truck can\'t get in. Clear the road', 5); return; } S.s = s; } D?.reset(S.s); S.mode = 'come'; put(); } return; }
      if (S.mode === 'come') { const inn = S.in, here = move(inn ? -P.deep : 0, inn ? BACK.speed : 27, dt), no = S.v < 0.5 && stuck > (inn ? BACK.wait : wheel() ? ROAD.wait * (abs(S.s) > ROAD.far || (D?.who === 'town' && D.thing?.mode !== 'parked') ? ROAD.more : 1) : Infinity); if (D?.who === 'his' && !inn && stuck > ROAD.tell && !toldRoad) { toldRoad = true; say('The concrete truck can\'t get by. Clear the road for it', 5); } if (here && P.turn && !inn) { S.in = true; S.v = 0; bt = 0; return; } if (here || no) { S.mode = 'wait'; S.v = 0; S.back = false; stuck = 0; if (no) { say('Something is in the way. The concrete truck stays where it is: bring the wheelbarrow to the chute', 6); return; } emit('horn', { who: 'car', x: S.x, y: 6, z: S.z }); const n = todo(), open = wet().filter((p) => p.state === 'hole').length; say(`The concrete truck is here. Bring the wheelbarrow to the chute${open < n / 2 ? ', and dig the rest of the holes' : ''}`, 6); } return; }
      if (S.mode === 'go' && !S.in && wheel()) { if (!q) { q = { s: S.s }; D.total = D.stuck = 0; D.v = max(0, S.v); } goAway(D, q, dt, { ends: [P.from, P.to], fast: 30, acc: 9, near: near(S.x, S.z) }); S.s = q.s; S.v = D.v; S.back = q.way < 0; put(D.pose); if (S.back) beep(dt); if (q.gone) off(); return; }
      if (S.mode === 'go' && S.in && S.s > -0.5 && wheel()) { S.in = false; q = null; return; }
      if (S.mode === 'go' && S.in && D) {      // out of the drive and a vehicle of the town stands there: it is waiting for him, so he goes back in a bit and lets it by
        if (give !== null) { if ((move(give, 4, dt) || S.v < 0.2) && (gave += dt) > GIVE.stay) { give = null; S.v = 0; } return; } if (D.who === 'town' && D.stuck > GIVE.after) { give = max(-P.deep, S.s - GIVE.ft); gave = 0; D.stuck = 0; return; }
      }
      if (S.mode === 'go') { if (move(P.to, S.in && S.s < 0 ? 9 : 30, dt)) off(); return; }
      if (!todo()) { T.send('The last post is set. The concrete truck drives off'); return; }
      if (!calm()) S.left -= dt; if (!warned && S.left < 60) { warned = true; say(`The concrete truck has a minute left. After that it is $${READY.late} every ${READY.every} seconds`, 5); }
      if (S.left < 0) { const n = ceil(-S.left / READY.every); if (n > billed) { billed = n; pay(READY.late, 'Concrete truck, waiting'); } if (-S.left > READY.most) T.send('The concrete truck has waited long enough and drives off'); }
      const [a, b] = rear(MIXER.hz + 3); let aim = null, best = 1e9;
      for (const c of carts()) {
        const d = hypot(c.x - a, c.z - b); if (d > BY || c.over || T.load(c.id) >= READY.load) { filling.delete(c.id); continue; } if (d < best) { best = d; aim = [c.x, c.z]; }
        const k = (filling.get(c.id) || 0) + dt; if (k < SECS) { filling.set(c.id, k); S.pour = 0.4; continue; } filling.delete(c.id); const had = T.load(c.id); loads.set(c.id, READY.load); emit('pour', { x: c.x, y: 2, z: c.z }); if (had < READY.load - 1) emit('digNote', { text: `The wheelbarrow is full: good for ${READY.load} posts, and no water needed`, who: c.who || 'you' });
      }
      for (const p of people()) if (!aim && p.player && p.pours && T.near(p.x, p.z)) { aim = p.pours; S.pour = 0.4; } S.aim = aim;
    },
    /** For the little clock on the screen: '' nothing to say. */
    words() { if (S.mode === 'soon' || S.mode === 'come') return 'The concrete truck is on its way'; if (!here()) return ''; const t = max(0, ceil(S.left)); return calm() ? 'Concrete truck' : S.left > 0 ? `Concrete truck: ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')} left` : `Concrete truck waiting: $${READY.late} every ${READY.every} seconds`; },
    pack() { const r = (v) => round(v * 10) / 10, L = [...loads].filter(([, n]) => n > 0); return { cm: S.mode === 'off' && !L.length ? 0 : [MODES.indexOf(S.mode), r(S.x), r(S.z), round(S.h * 100) / 100, ceil(S.left), S.pour > 0 ? 1 : 0, S.aim ? S.aim.map(r) : 0, L, calm() ? 1 : 0, S.back ? 1 : 0] }; },
    hear(v, dt = 1 / 60) {
      if (!guest) return; if (!Array.isArray(v)) { if (S.mode !== 'off' || loads.size) T.clear(); return; } const m = MODES[v[0]] || 'off', fresh = !solid; if (m === 'off' || m === 'soon') { if (solid) { world?.remove(solid); solid = null; } } S.mode = m; S.back = !!v[9]; S.left = +v[4] || 0; S.pour = v[5] ? 0.4 : 0; S.aim = Array.isArray(v[6]) ? v[6] : null; loads.clear(); for (const [id, n] of v[7] || []) loads.set(id, +n || 0);
      if (m === 'off' || m === 'soon') return; const k = fresh ? 1 : min(1, dt * 10); S.v = hypot(v[1] - S.x, v[2] - S.z) * 10; S.x += (v[1] - S.x) * k; S.z += (v[2] - S.z) * k; S.h = v[3]; hum(dt); if (!world) return; if (solid) world.remove(solid); solid ||= { hx: MIXER.hx, hz: MIXER.hz, top: MIXER.top, tag: 'delivery' }; solid.x = S.x; solid.z = S.z; solid.rot = S.h; world.add(solid);
    },
  };
  return T;
}

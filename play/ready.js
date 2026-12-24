// play/ready.js: the concrete truck. On a big Project he orders it on the board (play/careerplay.js). It pulls up on the road, and its clock runs: so many
// minutes come with the order, then it costs money till it is sent off, or till the last post is set. Prices: play/prices.js READY. No three.js; the picture: play/readyview.js.
//
//   const T = makeReady({ world, fence, at, people, carts, bag, pay, money, calm, say, guest, ends })      fence, at, people, carts: functions, they change from Project to Project
//   at() where the company's truck parks here   people() [{ x, z, player, pours }]   carts() [{ id, x, z, over, who }]   bag(n) a post's concrete that is no bag   ends(Q) feet of road behind and ahead
//   T.can()        why it can't be ordered: '' it can, null this Project is not for it, or a few words        T.holes()   how many posts here stand in concrete
//   T.order()      T.send()   off it goes        T.clear()   gone at once: the next Project        T.price()   what ordering it costs now        T.poured   posts set in its concrete: no bags for those (play/careerplay.js)
//   T.load(id)     how many posts the concrete in that wheelbarrow is good for        T.take(id, n)   T.lose(id)
//   T.near(x, z)   does the chute reach there?        T.chutes()   the players it reaches        T.step(dt)       T.pack() / T.hear(v)   for everybody else in the yard
//
// off -> soon (ordered) -> come -> wait -> go -> off. The host works it out. It drives into nothing: whoever is in front of it, it stops for and honks.
// A wheelbarrow behind it, by the chute, is filled in one go: LOAD posts, wet already, so no bags and no hose. A hole the chute reaches needs no wheelbarrow.
import { READY } from './prices.js';
import { emit } from '../shared/bus.js';

const { sin, cos, abs, min, max, hypot, ceil, round } = Math, MODES = ['off', 'soon', 'come', 'wait', 'go'];
/** Half its size. How far the chute reaches from the back of it, how near a wheelbarrow stands to be filled, and how long that takes. FAR: how far off it first shows. LANE: how far toward the middle of the road it drives past what is parked. */
export const MIXER = { hx: 4.1, hz: 13.5, top: 12.5 }, REACH = 22, BY = 14, SECS = 1.4, FAR = 420, LANE = 9.5;
/** Feet ahead of the company's truck, or behind it past its trailer, the nearest first. */
const SPOTS = [...Array.from({ length: 27 }, (_, i) => 42 + i * 6), ...Array.from({ length: 23 }, (_, i) => -62 - i * 6)].sort((a, b) => abs(a) - abs(b)), ease = (k) => { k = min(1, max(0, k)); return k * k * (3 - 2 * k); };

/** How much road there is behind and ahead of a place on it, to the closed crossings at its ends. S: the street (gen/street.js). */
export const endsOn = (S) => (q) => { const f = -sin(q.h), X = S.roads.nodes.filter((n) => abs(n.z) < 3).map((n) => (n.x - q.x) * f); return X.length ? [max(70, -min(...X) - 45), max(70, max(...X) - 45)] : [FAR, FAR]; };

export function makeReady({ world = null, fence, at, people = () => [], carts = () => [], bag = () => {}, pay = () => {}, money = () => Infinity, calm = () => false, say = () => {}, guest = false, ends = () => [FAR, FAR] }) {
  const loads = new Map(), filling = new Map(), S = { mode: 'off', s: 0, v: 0, x: 0, z: 0, h: 0, left: 0, soon: 0, holes: 0, aim: null, pour: 0 }; let P = null, solid = null, honk = 0, billed = 0, warned = false, stuck = 0, poured = 0; const bag0 = bag; bag = (n) => { poured += n; bag0(n); };
  const wet = () => fence().posts.filter((p) => !p.driven && !p.plate), plain = () => !fence().spec.temp && !fence().spec.farm, holes = () => (plain() ? wet().length : 0), todo = () => (plain() ? wet().filter((p) => p.state !== 'set').length : 0);
  /** Its way: s is the feet past the place it stands on, before it is less than 0. Down the middle of the road, and in to the curb over the last of it. */
  const way = (Q, s) => { const f = [-sin(Q.h), -cos(Q.h)], k = LANE * ease((abs(s) - 3) / 34); return [Q.x + f[0] * s + Q.mid[0] * k, Q.z + f[1] * s + Q.mid[1] * k]; };
  const pose = (Q, s) => { const a = way(Q, s - 6), b = way(Q, s + 6), p = way(Q, s); return [p[0], p[1], Math.atan2(-(b[0] - a[0]), -(b[1] - a[1]))]; };
  const mine = (o) => o === solid || o.tag === 'traffic' || !!o.light, open = (Q, s) => { const [x, z, h] = pose(Q, s); for (const k of [-10.5, -5.5, 0, 5.5, 10.5, 13.5]) if (!world.free(x - sin(h) * k, z - cos(h) * k, 4.3, mine)) return false; return true; };
  /** Where it can stand on this road: near the truck of the company, clear of it and of whatever is parked there, with room behind it for a wheelbarrow, and the way in and out open. */
  function place() {
    const T = at(); if (!T) return null; const f = [-sin(T.heading), -cos(T.heading)], L = [cos(T.heading), -sin(T.heading)], sg = abs(T.z + L[1]) < abs(T.z) ? 1 : -1, mid = [L[0] * sg, L[1] * sg];
    for (const d of SPOTS) { const Q = { x: T.x + f[0] * d, z: T.z + f[1] * d, h: T.heading, mid }; let ok = !world || world.free(Q.x - f[0] * (MIXER.hz + 5), Q.z - f[1] * (MIXER.hz + 5), 3, mine); for (let s = -66; ok && world && s <= 66; s += 6) ok = open(Q, s); if (ok) { const [a, b] = ends(Q); return { ...Q, from: -min(FAR, a), to: min(FAR, b) }; } } return null;
  }
  const rear = (k = MIXER.hz) => [S.x + sin(S.h) * k, S.z + cos(S.h) * k], here = () => S.mode === 'wait';
  function put() { [S.x, S.z, S.h] = pose(P, S.s); if (!world) return; if (solid) world.remove(solid); solid ||= { hx: MIXER.hx, hz: MIXER.hz, top: MIXER.top, tag: 'delivery' }; solid.x = S.x; solid.z = S.z; solid.rot = S.h; world.add(solid); }
  const off = () => { S.mode = 'off'; S.v = 0; S.aim = null; P = null; if (solid) { world.remove(solid); solid = null; } };
  /** Toward s = to. Somebody or something in front of it: it waits. */
  function drive(to, top, dt) {
    const left = to - S.s; let want = min(top, 1.5 + left * 0.55), who = false; for (const k of [3, 8, 14]) { if (S.s + k > to + 4) break; const [x, z, h] = pose(P, S.s + k), nx = x - sin(h) * MIXER.hz, nz = z - cos(h) * MIXER.hz; if (people().some((p) => hypot(p.x - nx, p.z - nz) < 6) || (world && !world.free(nx, nz, 4, mine))) who = true; }
    if (who) { want = 0; stuck += dt; if ((honk -= dt) <= 0 && stuck > 0.6) { honk = 4; emit('horn', { who: 'car', x: S.x, y: 6, z: S.z }); } } else { stuck = 0; }
    S.v += max(-26 * dt, min(9 * dt, want - S.v)); S.s = min(to, S.s + max(0, S.v) * dt); put(); return to - S.s < 0.05;
  }
  const T = {
    state: S, holes, todo, place, get on() { return S.mode !== 'off'; }, get here() { return here(); }, load: (id) => loads.get(id) || 0, price: () => READY.order + READY.post * todo(), get poured() { return poured; }, set poured(n) { poured = n; },
    can() { if (guest || S.mode !== 'off' || holes() < READY.holes || todo() < 1) return null; if (money() < T.price()) return `$${ceil(T.price() - money())} short`; return place() ? '' : 'No room for it on the road'; },
    order() { if (T.can() !== '') return false; P = place(); Object.assign(S, { mode: 'soon', soon: READY.soon, s: P.from, v: 0, left: READY.free, holes: holes() }); billed = 0; warned = false; pay(T.price(), 'Concrete truck'); return true; },
    send(words = 'The concrete truck drives off') { if (guest || (S.mode !== 'wait' && S.mode !== 'come' && S.mode !== 'soon')) return false; if (S.mode === 'soon' || S.s < P.from + 1) off(); else { S.mode = 'go'; S.aim = null; } say(words, 5); return true; },
    clear() { if (S.mode !== 'off') off(); loads.clear(); filling.clear(); poured = 0; },
    near: (x, z) => { if (!here()) return false; const [a, b] = rear(); return hypot(x - a, z - b) < REACH; },
    /** One that stands with him while the chute reaches the hole he is at: play/tools.js and play/load.js take it for a full wheelbarrow. */
    chutes: () => (here() ? people().filter((p) => p.player && T.near(p.x, p.z)).map((p) => ({ x: p.x, z: p.z, n: 99, wet: true, chute: true, use: (k) => bag(k) })) : []),
    take(id, n) { const k = min(n, T.load(id)); if (k > 0) { loads.set(id, T.load(id) - k); bag(k); } return k; },
    lose(id) { const n = T.load(id); loads.delete(id); return n > 0; },
    step(dt) {
      if (guest || S.mode === 'off') return; S.pour = max(0, S.pour - dt);
      if (S.mode === 'soon') { if ((S.soon -= dt) <= 0) { S.mode = 'come'; put(); } return; }
      if (S.mode === 'come') { if (drive(0, 27, dt)) { S.mode = 'wait'; S.v = 0; emit('horn', { who: 'car', x: S.x, y: 6, z: S.z }); const n = todo(), open = wet().filter((p) => p.state === 'hole').length; say(`The concrete truck is here. Bring the wheelbarrow to the chute${open < n / 2 ? ', and dig the rest of the holes' : ''}`, 6); } return; }
      if (S.mode === 'go') { if (drive(P.to, 30, dt)) off(); return; }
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
    pack() { const r = (v) => round(v * 10) / 10, L = [...loads].filter(([, n]) => n > 0); return { cm: S.mode === 'off' && !L.length ? 0 : [MODES.indexOf(S.mode), r(S.x), r(S.z), round(S.h * 100) / 100, ceil(S.left), S.pour > 0 ? 1 : 0, S.aim ? S.aim.map(r) : 0, L, calm() ? 1 : 0] }; },
    hear(v, dt = 1 / 60) {
      if (!guest) return; if (!Array.isArray(v)) { if (S.mode !== 'off' || loads.size) T.clear(); return; } const m = MODES[v[0]] || 'off', fresh = !solid; if (m === 'off' || m === 'soon') { if (solid) { world?.remove(solid); solid = null; } } S.mode = m; S.left = +v[4] || 0; S.pour = v[5] ? 0.4 : 0; S.aim = Array.isArray(v[6]) ? v[6] : null; loads.clear(); for (const [id, n] of v[7] || []) loads.set(id, +n || 0);
      if (m === 'off' || m === 'soon') return; const k = fresh ? 1 : min(1, dt * 10); S.v = hypot(v[1] - S.x, v[2] - S.z) * 10; S.x += (v[1] - S.x) * k; S.z += (v[2] - S.z) * k; S.h = v[3]; if (!world) return; if (solid) world.remove(solid); solid ||= { hx: MIXER.hx, hz: MIXER.hz, top: MIXER.top, tag: 'delivery' }; solid.x = S.x; solid.z = S.z; solid.rot = S.h; world.add(solid);
    },
  };
  return T;
}

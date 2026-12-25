// play/locals.js: Career K5, the town remembers. Bernie, Dot and Agnes (gen/locals.js where they live, play/castwords.js what they say), and everybody whose fence you built.
//
//   on the street   now and then one of the three comes out, walks past the fence you are building, stops, says what they think of it and goes home. Agnes has her beagle along
//   at the door     come by a house where you did a Project: four or five stars and they come out and wave. One or two and they come out, see who it is and turn their back
//   anybody who walks out of such a house waves or looks away too (life/people.js asks mind)
//   their own story   the first time you meet them after something happened to them (play/story.js)
//   as a neighbour on your line, and as the customer: play/folks.js, with their own words from here
// What they remember is the company's own book of stars (play/stars.js co.stars.last), and what you left half done (co.theirs). Without a company (Quick Build) nobody remembers anything.
// The host has them, everybody sees them (duo/folksync.js). Any number of players. No three.js. Nobody is ever hurt.
//
//   const L = makeLocals({ S, life, seed, send, say, openAt, nearest, quality, quiet, get co() })
//   L.step(dt)     L.words(p, key)     their own words for it, or null     L.mind(p)     'happy' | 'cross' | undefined     L.near(d)     one of the three who lives near and is at home     L.dress(p, h)
import { stream } from '../gen/rand.js';
import { CAST, ANY } from './castwords.js';
import { freshWords } from './story.js';

const { hypot, min, max, abs } = Math;
/** Seconds and feet, all guesses. first, gap: when one of the three goes for a walk. see: how near you have to come before somebody comes to the door, on foot and at the wheel. rest: before the same door opens for you again. */
export const LOCALS = { first: [25, 60], gap: [80, 170], reach: 330, see: [95, 210], rest: [150, 280], most: 2, stay: 24, meet: 24, look: 6.5, from: 7, to: 20.5 };

/** When they have news of their own (play/story.js) they tell it instead of one of these, once. */
const TELL = /^(street|chat)$/;

export function makeLocals(X) {
  const { S, life, send, say, openAt, nearest, quality, quiet } = X, A = life.people, T = life.T, R = stream(X.seed, 'locals/out'), W = life.W, homes = T.homes.filter((h) => h.lot.who);
  let t = 0, next = R.range(...LOCALS.first), think = 0, lastSaid = -99; const rest = new Map(), door = new Set(); let stars = new Map(), people = {}; const told = new Map();
  /** What the book says, once a second: this part of town by address, and the three of them wherever they lived when you built it. */
  function read() {
    stars = new Map(); people = {}; const co = X.co; if (!co) return; for (const r of co.stars?.last || []) { const [m, at] = r.at.split('/'); if (+m === (co.moves || 0)) stars.set(at, r.s); if (r.p) people[r.p] = r.s; }
    for (const [at, v] of Object.entries(co.theirs || {})) if (v.k === 'left') stars.set(at, 1);
  }
  const feel = (s) => (s >= 4 ? 'happy' : s <= 2 ? 'cross' : undefined), mind = (p) => feel(p.cast ? people[p.cast] : stars.get(p.home?.lot.key)), out = (id) => A.people.some((p) => p.cast === id && !p.gone && (!p.hidden || p.role !== 'customer'));
  const words = (p, k) => { const tale = p.cast && (TELL.test(k) || (k === 'hello' && p.cast === 'ray')) && told.get(p.cast) !== X.co?.story?.[p.cast]?.n && freshWords(X.co, p.cast); if (tale) { told.set(p.cast, X.co.story[p.cast].n); return tale; } const m = mind(p), of = (w) => w && ((m && w[`${k}_${m}`]) || w[k]); return of(CAST[p.cast]?.say) || (p.role === 'customer' && k !== 'street' ? null : of(ANY)) || null; };
  const open = (h) => h.ok && !A.kit.busy(h) && h.lot !== S.customer && (h !== T.customer || A.customer.hidden), day = () => life.opt.time > LOCALS.from && life.opt.time < LOCALS.to && !W.wet;
  /** Who it is that comes out of that house: always the same body, and the dog on the lead. */
  function dress(p, h) { p.home = h; p.cast = h.lot.who; p.seed = (X.seed * 31 + h.i * 977 + 13) >>> 0; const c = CAST[p.cast]; if (c) { p.pace = c.pace; if (c.dog) p.dog = { x: h.inside[0], z: h.inside[1], h: 0, v: 0, gait: 0, sniff: 0, kind: c.dog, col: '#8a3f6a' }; } return p; }
  const hired = (h) => { const p = A.hire('walker'); p.mode = 'new'; return dress(p, h); }, start = (p, h, list) => { if (send(p, h, list)) return true; p.gone = true; return false; }, speak = (p, k, secs = 4.2) => { if (!quiet() || t - lastSaid < 5) return false; lastSaid = t; say(p, k, secs); return true; };

  /** The customer you are building for right now has other things to do than hold a grudge. */
  const here = (p) => p.role === 'customer' && p.home?.lot === S.customer && !X.done;
  /** Somebody walks past you: wave or look away, and now and then a word. */
  function met(p, m) { if (here(p)) return; const d = nearest(p.x, p.z, p).d; if ((p.cast || m) && d < LOCALS.meet) speak(p, 'street'); }
  /** The same while they are on their way somewhere: they stop for it. True as long as they stand. */
  const meet = (p, dt) => {
    const n = nearest(p.x, p.z, p), m = mind(p); if (n.d > 30 || n.s.mode === 'truck') { if (p.hello > 0) p.hello -= dt; return p.hello > 0; } if (m === 'cross') A.kit.turnAway(p, n.s); else p.lookAt = n.s; if (p.greeted || n.d > LOCALS.meet) { if (p.hello > 0) p.hello -= dt; if (p.hello > 0 && m !== 'cross') A.kit.face(p, n.s.x, n.s.z, dt, 3); return p.hello > 0; }
    p.greeted = true; p.hello = speak(p, 'street') ? 3 : m === 'cross' ? 0 : 1.6; return p.hello > 0;
  };
  const poseIn = (p) => (mind(p) === 'cross' ? 'idle' : 'wave');

  /** Out for a walk: past the fence if there is one near, on a bit, and home. */
  function walkOut(h) {
    const C = S.customer, here = C.onMain && !C.unit && !C.place && !C.field && !C.works && !C.shop && abs(C.u - h.u) < LOCALS.reach, p = hired(h), L = [], pace = p.pace, on = (u, side) => openAt([max(-225, min(275, u)), side * 23.5]), go = (g) => g && L.push({ go: g, pace, meet, poseIn });
    if (here) {
      go(on(C.u + (h.u > C.u ? 14 : -14), C.side)); L.push({ do: (q, dt, s) => {
        const F = X.fence, n = nearest(q.x, q.z, q), up = F?.posts.filter((o) => o.state === 'set') || [], o = up.reduce((b, k) => { const d = hypot(k.x - q.x, k.z - q.z); return d < b.d ? { k, d } : b; }, { d: 1e9 }).k || F?.posts[0]; if (o) { A.kit.face(q, o.x, o.z, dt, 3); q.lookAt = o; } q.hips = q.dog ? 0 : 1;
        if (s > 1.5 && !q.judged) { q.judged = true; if (n.d < 110 && !X.failing?.()) { const v = up.length ? quality() : -1; speak(q, v < 0 ? 'look_bare' : v >= 0.82 ? 'look_good' : v >= 0.6 ? 'look_fair' : 'look_poor', 5); } } return s > LOCALS.look;
      } }); go(on(C.u + (h.u > C.u ? -70 : 70), R.chance(0.5) ? C.side : -C.side));
    } else { const n = nearest(...h.foot).s; go(on(n.x + R.range(-30, 30), h.side)); go(on(h.u + R.range(90, 170) * R.pick([1, -1]), R.pick([1, -1]))); }
    return start(p, h, L);
  }
  /** To the door because it is you. */
  function toDoor(h, key, m) {
    const [x, z] = h.foot, g = openAt([x + R.range(-3, 3), z + (h.side * 23.5 - z) * 0.4]) || h.foot; const p = hired(h); let seen = 0, back = 0; rest.set(key, 1e9); door.add(p);
    if (!start(p, h, [{ go: g, pace: max(4.6, p.pace) }, { do: (q, dt, s) => {
      const n = nearest(q.x, q.z, q), P = n.s; q.hips = 0;
      if (m === 'cross') { if (n.d < 80 && !seen) { seen = s; } if (seen && !back && s - seen > 0.8 && ((n.d < 72 && speak(q, 'street', 3.6)) || s - seen > 10)) back = s; if (back && s - back > 1.6) { A.kit.face(q, 2 * q.x - P.x, 2 * q.z - P.z, dt, 3); q.hips = 1; } else { A.kit.face(q, P.x, P.z, dt, 3); q.lookAt = P; q.hips = s > 0.5 ? 1 : 0; } }
      else { A.kit.face(q, P.x, P.z, dt, 4); q.lookAt = P; if (n.d < 120 && s % 7 < 3.4) q.pose = 'wave'; if (!seen && n.d < (P.mode === 'truck' ? 110 : 72)) seen = speak(q, 'street') ? s || 0.01 : 0; }
      const told = m === 'cross' ? back : seen; return s > 60 || (told && s - told > 9) || (s > LOCALS.stay && n.d > 70) || (s > 5 && n.d > 140);
    } }, { do: (q) => { door.delete(q); rest.set(key, t + R.range(...LOCALS.rest)); return true; } }])) { door.delete(p); rest.set(key, t + 15); }
  }
  A.mind = (p) => (here(p) ? undefined : mind(p)); A.near = (p) => nearest(p.x, p.z, p).s; A.met = met;
  return {
    words, mind, dress, homes, out, get stars() { return stars; }, get people() { return people; }, /** For a check: one of them out now. */ now: (id) => { const h = homes.find((q) => q.lot.who === id); return !!h && walkOut(h); },
    /** One of the three who lives near (x, z) and is at home, now and then: for the neighbour who comes to talk (play/folks.js). */
    near(x, z, far = LOCALS.reach) { const L = homes.filter((h) => open(h) && !out(h.lot.who) && hypot(h.foot[0] - x, h.foot[1] - z) < far); return L.length && R.chance(0.6) ? R.pick(L) : null; },
    step(dt) {
      t += dt; if ((think -= dt) > 0) return; think = 0.5; read(); for (const p of door) if (p.gone || p.fall || !A.people.includes(p)) { door.delete(p); const k = p.home?.lot.key; if (k) rest.set(k, t + R.range(...LOCALS.rest)); } if (!day()) return;
      if (door.size < LOCALS.most) for (const h of homes.concat(T.homes)) { const k = h.lot.key, m = k && feel(stars.get(k)); if (!m || h === T.customer /* life/people.js has him: he comes out by himself */ || !open(h) || t < (rest.get(k) || 0) || (h.lot.who && out(h.lot.who))) continue; const n = nearest(...h.foot); if (n.d < LOCALS.see[n.s.mode === 'truck' ? 1 : 0]) { toDoor(h, k, m); break; } }
      if (t < next) return; next = t + R.range(...LOCALS.gap); const L = homes.filter((h) => open(h) && !out(h.lot.who) && nearest(...h.foot).d < LOCALS.reach); if (!L.length || !walkOut(R.pick(L))) next = t + 12;
    },
  };
}

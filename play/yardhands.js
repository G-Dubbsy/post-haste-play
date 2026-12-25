// play/yardhands.js: a works yard with people in it, while you fence it (gen/areas.js, lot.works). One goes down the stock with a clipboard and counts it, one or two carry boxes from one
// stack to another, one sweeps in front of the big doors. They stay by the building: well away from the line, from the gate's opening and from where your own things lie. A machine that comes
// too near and they step aside, like anybody on the street (mayhem/street.js): nobody is ever hurt. Who the foreman is, the customer here: play/folks.js, CAST.foreman in play/castwords.js.
// The host has them; everybody else is told where they are with the rest of the street (duo/folksync.js). What they say: YARDS in play/castwords.js. No three.js. Any number of players.
//   const hands = makeYardHands({ S, life, seed, nearest, say, quiet, get fence, get spots })      hands.step(dt, time)      hands.list
import { stream } from '../gen/rand.js';
import { lotToWorld } from '../gen/lot.js';
import { YARDS } from './castwords.js';

const { hypot, max, min, sin } = Math;
/** from, to: the hours they work. see: they do not go home while somebody is this near. line, gate, pile: how far they keep from the fence, the opening and what lies there. pace: walking, with a box, with the broom. */
export const HANDS = { from: 6.5, to: 17.5, see: 150, line: 7, gate: 12, pile: 7, pace: { count: 3.6, carry: 4.2, sweep: 1.5 }, count: [5, 10], lift: [1.2, 2.4], sweep: [3, 7], near: 13, gap: [22, 45], second: 0.5 };
/** Where the stock lies (gen/yard.js) and where somebody stands in front of it, in lot feet. */
const STOCK = { pallets: 1, drums: 1, piperack: 1 }, OFF = 3.7;

export function makeYardHands(X) {
  const { S, life, seed, nearest, say, quiet } = X, A = life.people, T = life.T; let at = null, L = [], t = 0, next = 6, again = 0;
  const clear = () => { for (const p of L) p.gone = true; L = []; };
  /** Is this a place to stand: off the line, out of the gate, not where the material lies? */
  function fine([x, z]) {
    const f = X.fence; for (const q of X.spots || []) if (hypot(q.x - x, q.z - z) < HANDS.pile) return false; if (!T.nav.nearest(x, z, 1.6)) return false;
    for (const s of f?.sides || []) { const k = max(0, min(s.len, (x - s.ax) * s.ux + (z - s.az) * s.uz)); if (hypot(s.ax + s.ux * k - x, s.az + s.uz * k - z) < HANDS.line) return false; }
    for (const g of f?.runs || []) if (g.gate) { const s = f.sides[g.side], k = max(g.s0, min(g.s0 + g.len, (x - s.ax) * s.ux + (z - s.az) * s.uz)); if (hypot(s.ax + s.ux * k - x, s.az + s.uz * k - z) < HANDS.gate) return false; } return true;
  }
  function open(lot) {
    clear(); const H = lot.house, R = stream(seed, `hands/${lot.key}`), w = (x, z) => lotToWorld(lot, x, z), D = H.dock;
    const stock = (lot.items || []).filter((o) => STOCK[o.t] && o.x > H.x1 && o.z < D.front && o.z > D.back).map((o) => ({ p: w(o.x + OFF, o.z), o: w(o.x, o.z), t: o.t }));
    const apron = []; for (let x = H.x0 + 17; x < H.x1 - 5; x += 4) for (const z of [H.front + 5, H.front + 10]) apron.push(w(x, z));
    const kinds = ['count', 'carry', 'sweep', ...(R.next() < HANDS.second ? ['carry'] : [])];
    for (const kind of kinds) {
      const all = kind === 'sweep' ? apron.map((p) => ({ p })) : kind === 'carry' ? stock.filter((q) => q.t !== 'piperack') : stock, spots = () => all.filter((q) => fine(q.p)), first = spots(); if (first.length < 2) continue;
      const q0 = first.find((q) => !L.some((m) => hypot(m.x - q.p[0], m.z - q.p[1]) < 3)); if (!q0) continue; const p = A.hire('crew'); p.cast = kind === 'count' ? 'yardclerk' : 'yardhand'; p.work = kind; [p.x, p.z] = q0.p; p.h = R.range(-3, 3); p.hidden = false; p.free = false; p.mode = 'task'; let q = q0, wait = R.range(0.5, 3), full = false, stuck = 0;
      const face = (o, dt) => { if (q.o) A.kit.face(o, q.o[0], q.o[1], dt, 4); };
      /** On to another place, not the one where somebody else is at it. */
      const on = (o) => { const C = spots().filter((k) => k !== q && !L.some((m) => m !== o && (m.to === k.p || hypot(m.x - k.p[0], m.z - k.p[1]) < 3))); if (!C.length) return false; const k = kind === 'sweep' ? C.sort((a, b) => hypot(a.p[0] - o.x, a.p[1] - o.z) - hypot(b.p[0] - o.x, b.p[1] - o.z))[R.int(0, min(2, C.length - 1))] : R.pick(C); if (!A.kit.go(T, o, k.p[0], k.p[1], 'person')) return false; q = k; o.to = k.p; stuck = 0; return true; };
      /** Two in the same lane: they give each other room. */
      const room = (o, dt) => { for (const m of L) { if (m === o) continue; const dx = o.x - m.x, dz = o.z - m.z, d = hypot(dx, dz); if (d > 2.4) continue; const a = d > 0.05 ? [dx / d, dz / d] : [o.id > m.id ? 1 : -1, 0], x = o.x + a[0] * 3 * dt, z = o.z + a[1] * 3 * dt; if (T.nav.open(x, z)) { o.x = x; o.z = z; } } };
      p.task = (o, dt, W) => {
        room(o, dt);
        const v = HANDS.pace[kind], N = nearest(o.x, o.z, o), by = N.d < HANDS.near; o.carry = kind === 'sweep' ? 'broom' : full ? 'box' : null;
        if (o.path) { const there = A.kit.stroll(o, dt, W, v, { stop: 0.7 }) || (stuck += dt) > 30; o.pose = kind === 'sweep' ? 'sweep' : A.kit.gaitPose(o); if (!there) return; o.path = null; wait = R.range(...(kind === 'count' ? HANDS.count : kind === 'carry' ? HANDS.lift : HANDS.sweep)); return; }
        A.kit.walk(T, o, dt, 0); face(o, dt); o.pose = kind === 'sweep' && !by ? 'sweep' : 'idle'; if (by) o.lookAt = N.s; if (o.wave > 0) { o.wave -= dt; if (!o.carry) o.pose = 'wave'; } if ((wait -= dt) > 0) return;
        if (kind === 'carry') full = !full; if (!on(o)) { if (kind === 'carry') full = !full; wait = 3; }
      }; L.push(p);
    }
  }
  /** One of them says something to whoever walks up. */
  function talk() { if (t < next || !quiet()) return; for (const p of L) { const N = nearest(p.x, p.z, p); if (N.d > HANDS.near || N.s.mode === 'truck') continue; const l = YARDS[p.work]; next = t + HANDS.gap[0] + (HANDS.gap[1] - HANDS.gap[0]) * (0.5 + 0.5 * sin(t)); p.said1 = ((p.said1 ?? (p.seed % l.length)) + 1) % l.length; if (!p.carry && !p.path) p.wave = 1.3; say(p, l[p.said1], 4); return; } }
  return {
    get list() { return L; },
    step(dt, time = 12) {
      t += dt; const lot = S.customer, day = time > HANDS.from && time < HANDS.to; if (lot !== at) { clear(); at = lot; again = 0; }
      if (L.length) { if (!day && L.every((p) => nearest(p.x, p.z, p).d > HANDS.see)) clear(); else talk(); } else if (lot.works && lot.house?.dock && day && X.fence && t > again) { open(lot); again = t + 20; }
    },
  };
}

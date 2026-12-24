// gen/farm.js: the farm Project, page wire along the road front of the field (gen/field.js). Plain data, no three.js.
//   farmPlan(S, lot, R)   { pts: lot feet, gates, inside, start, feet, ret }
//   farmProject(S, seed, want, k)   the record every other Project has, or null when something else was asked for
import { stream } from './rand.js';
import { lotToWorld } from './lot.js';
import { specFor } from '../fence/model.js';
import { farmWords } from '../fence/farm.js';

const { abs, min, max, round } = Math;
export const CLEAR = 13;                        // open grass kept on both sides of the new line and past its ends: he pulls the wire from out there, and machines drive along it
/** Tube gates come in these lengths. A long one is harder to hang, a short one easier: fence/passes/gate.js. */
export const GATES = [8, 10, 12, 14, 16];
/** How many of the farm Projects have a hot wire along the top: 0 none, 1 all of them. hot=1 or hot=0 on the link settles it. */
export const HOT_ODDS = 0.5;

export function farmPlan(S, lot, R, GATE = 14) {
  const { X, lane, wide, line } = lot.plan, g0 = lane - GATE / 2, g1 = lane + GATE / 2, a = R.range(45, min(70, g0 - CLEAR)), far = wide - CLEAR, room = far - g1;
  const straight = R.next() < 1 / 3 && a + GATE + room >= 262, d0 = g0 - a, long = straight ? R.range(max(130, 262 - a - GATE), min(room, 300 - a - GATE)) : R.range(130, min(190, room)), d1 = g1 + long, lead = a + GATE + long;
  const deep = straight ? 0 : R.range(max(70, 262 - lead), min(110, 378 - lead)), pts = [[X(d0), line], [X(d1), line]]; if (deep) pts.push([X(d1), line - deep]);
  // both ends join the old rail fence round the field: a piece of it comes to the start along the road, and one to the far end
  const old = (d, z, to) => ({ kind: 'rail', a: [X(d), z], b: [X(to), z], age: lot.old ?? 0.5 }), fences = [old(0, line, d0 - 0.9), old(wide, line - deep, d1 + 0.9)];
  return { pts, fences, gates: [{ side: 0, at: a + GATE / 2, width: GATE }], inside: [X(min(g1 + 45, d1 - 40)), line - 40], start: [X(g0 - 15), line - 14], feet: lead + deep, ret: !!deep };
}

/** The whole front of the field, all the way round behind the barn: 600 ft and up, for a company that takes on Projects of several days (play/career.js). It stays in front of the bales and of the hole the cows come through. */
export function fieldPlan(S, lot, GATE = 14) {
  const { X, lane, wide, line } = lot.plan, a = 10, far = wide - CLEAR, back = min(lot.house.back - CLEAR, -124), P = [[X(a), line], [X(far), line], [X(far), back], [X(a), back]], old = (d, to) => ({ kind: 'rail', a: [X(d), line], b: [X(to), line], age: lot.old ?? 0.5 });
  return { pts: P, closed: true, fences: [old(0, a - 0.9), old(wide, far + 0.9)], gates: [{ side: 0, at: lane - a, width: GATE }], inside: [X(lane + 50), line - 40], start: [X(lane - GATE / 2 - 15), line - 14], feet: 2 * (far - a) + 2 * abs(line - back), ret: true };
}

export function farmProject(S, seed, want = {}, k = 0) {
  const lot = S.customer; if (!lot.field || (want.kind && want.kind !== 'farm') || (want.shape && want.shape !== 'farm') || want.old) return null;
  const GATE = GATES.includes(+want.gate) ? +want.gate : stream(seed, k ? `farmgate/${k}` : 'farmgate').pick(GATES), R = stream(seed, k ? `farm/${k}` : 'farm'), big = !!want.big, P = big ? fieldPlan(S, lot, GATE) : farmPlan(S, lot, R, GATE), at = ([x, z]) => lotToWorld(lot, x, z), hot = want.hot === '1' ? true : want.hot === '0' ? false : stream(seed, k ? `farmhot/${k}` : 'farmhot').next() < HOT_ODDS, spec = specFor({ kind: 'farm', hot }), gate = `${GATE} ft tube gate`;
  // Gold time: driven posts and long pulls go quicker by the foot than chain link. A guess, to be played in.
  const par = round(1.9 * P.feet + 14 * (P.ret ? 3 : 2) + 22 + 30 * (big ? 8 : P.ret ? 6 : 4));
  return { shape: 'farm', ...(big ? { big } : null), points: P.pts.map(at), lot: P.pts, closed: big, pads: [], gates: P.gates, gaps: [], spec, house: false, inside: at(P.inside), start: at(P.start), words: `${farmWords(P.feet, gate, hot)}${big ? ', all the way round' : ''}`, feet: P.feet, par, things: [], fences: P.fences, colour: spec.colour, weight: spec.weight, key: { shape: 'farm', height: spec.height, colour: spec.colour, gate } };
}

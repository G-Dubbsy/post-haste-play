// gen/locals.js: where the people everybody in town knows live (Bernie, Dot, Agnes). Two of them at an address that wants a fence some day, so you build for them, the third in a
// house in between. By the town's seed, so it is the same on every computer. lot.who = 'bernie' | 'dot' | 'agnes'. Who they are and what they say: play/castwords.js. No three.js.
import { stream } from './rand.js';

export const LOCAL_IDS = ['bernie', 'dot', 'agnes'];
export function layLocals(S) {
  const R = stream(S.seed, 'locals'), home = (l) => l.onMain && !l.unit && !l.shop && !l.works && !l.place && !l.field && Math.abs(l.u) < 230, calls = R.shuffle(S.sites.filter(home)), rest = S.lots.filter((l) => home(l) && !S.sites.includes(l) && l.near), who = R.shuffle([...LOCAL_IDS]);
  for (const l of S.lots) delete l.who; who.forEach((id, i) => { const l = i < 2 ? calls[i] : rest.length ? R.pick(rest) : calls[i]; if (l) l.who = id; }); return S;
}

// fence/temp.js — temp fence panels as plain data: what a joint needs, what keeps a panel up in the wind, the words. No three.js.
//
// Real sizes: rent-a-fence panels are 12 ft wide (146 1/4 in.), 6 ft or 8 ft high,
// a frame of 1 3/8 in. galvanized tube with 2 x 4 in. welded mesh. A run of N panels stands on N + 1 galvanized feet (30 x 4 in. foot,
// 6 in. pins) with a U clip over each pair of uprights and a panel clamp at each joint. Sandbags and braces are the game's own.
// The fence keeps it like this:
//   post (a joint):  temp, state 'spot' (paint only) -> 'set' (a base sits on it, x z where it really went), q how well,
//                    cl 1 clamped, clq how tight (under LOOSE it rattles), bag 1 + bagq, br 1 a brace (corners)
//   bay (a panel):   pan 0 none or lying down, 1 standing in its two bases. fell 1 = blown over and lying there, fdir which side.
//                    sq how well it went into the bases. q is worked out here (bayQ)
//   run.panel:       { fin, any } like V5's panels, so fence/route.js and duo/game.js wall it off bay by bay
//   leaf:            temp: a 12 ft panel on a wheel. state 'none' -> 'shut'; tg the step it is at, hq wq cq the three steps' marks
export const TEMP = { panel: 12, height: 6, foot: 30 / 12, tube: 1.375 / 12, clampY: 5.2, LOOSE: 0.5 };
export const TEMP_KINDS = ['base', 'tpanel', 'clamp', 'bag', 'tgate'];
export const TEMP_NAMES = { base: 'Bases', tpanel: 'Panels', clamp: 'Clamps', bag: 'Sandbags', tgate: 'Gate' };
export const TEMP_WORDS = { base: 'Put out the bases', tpanel: 'Stand the panels up', clamp: 'Clamp the joints', bag: 'Sandbags and braces', tgate: 'Hang the gate' };
export const TEMP_THE = { base: 'the bases', tpanel: 'the panels', clamp: 'the clamps', bag: 'the sandbags', tgate: 'the gate' };
export const TEMP_DOING = { base: 'putting out bases', tpanel: 'on the panels', clamp: 'clamping', bag: 'bagging', tgate: 'hanging the gate' };
export const TEMP_TIPS = {
  base: 'At the orange box <b>Space</b>picks up bases. Carry them to the paint and tap <b>Space</b>when the base is on the line',
  tpanel: 'Pick up a panel at the box, <b>W</b>carry it to its bases. Hold <b>Space</b>to stand it up, let go at the ring, then tap as the legs line up',
  clamp: 'At every joint, head high: tap <b>Space</b>three times as the ratchet comes round. A loose clamp rattles in the wind',
  bag: 'A sandbag on every base, a brace at each corner. Hold <b>Space</b>to lift, let go when the ring closes',
  tgate: 'The gate is a panel on a wheel: two hinge clamps, set the wheel down level, then the chain and lock',
};
const { max, min, abs, hypot } = Math;
const clamp = (v, a = 0, b = 1) => max(a, min(b, v));

/** Bays touching each post that are panels (not the gate). */
export function panelsAt(f, p) { const out = []; for (const b of f.bays) if (!b.gate && (b.a === p.id || b.b === p.id)) out.push(b); return out; }
/** The joints side sd clamps: two panels meet there. A corner is clamped by whichever of its two sides gets its panel up last, so any side can be finished before
 *  the one next to it is begun. count: for the materials, before anything stands: a corner is the next side's then, the very first corner the last side's. */
export function clampJoints(f, sd, count = false) {
  const last = f.sides.length - 1, ids = sd.posts, out = [], other = (p) => panelsAt(f, p).filter((b) => f.runs[b.run].side !== sd.i);
  ids.forEach((id, k) => {
    const p = f.posts[id]; if (panelsAt(f, p).length < 2) return;
    if (count) { if (k === 0 && sd.i === 0 && f.closed) return; if (k === ids.length - 1 && !(f.closed && sd.i === last)) return; } else if (other(p).some((b) => b.pan !== 1)) return; if (!out.includes(p)) out.push(p);
  });
  return out;
}
/** Which side each post's base and bag are counted on (the first side it is on: the same as play/spots.js). */
export function ownerOf(f) { const o = []; f.sides.forEach((s, i) => { for (const id of s.posts) if (o[id] === undefined) o[id] = i; }); return o; }
/** What goes on side sd's bases: a sandbag on each, a brace instead at a corner. A corner is on both its sides: the first one there does it. count: only the ones counted on this side. */
export function bagJoints(f, sd, count = false) { const o = ownerOf(f); return sd.posts.filter((id, k) => (o[id] === sd.i || (!count && panelsAt(f, f.posts[id]).some((b) => f.runs[b.run].side === sd.i))) && sd.posts.indexOf(id) === k).map((id) => f.posts[id]); }
export const braced = (p) => p.kind === 'corner';
/** Is this end of a standing panel held: a good clamp, a sandbag, a brace. Somebody holding it counts too (held). */
export function holds(p, held = false) { return held || (p.cl === 1 && (p.clq ?? 1) >= TEMP.LOOSE) || p.bag === 1 || p.br === 1; }
/** 0, 1 or 2 ends of this panel that nothing holds. */
export function loose(f, b, held = null) { if (b.gate || b.pan !== 1) return 0; return [f.posts[b.a], f.posts[b.b]].filter((p) => !holds(p, held?.(p))).length; }
/** The panel's mark: how well it went in, the line its bases make, how it is held. */
export function bayQ(f, b) {
  const a = f.posts[b.a], c = f.posts[b.b], end = (p) => (p.cl === 1 ? 0.5 * (p.clq ?? 1) : 0) + (p.bag === 1 ? 0.5 * (p.bagq ?? 1) : p.br === 1 ? 0.5 * (p.brq ?? 1) : 0);
  const want = (p) => (panelsAt(f, p).length > 1 ? 1 : 0.5), held = (min(1, end(a) / want(a)) + min(1, end(c) / want(c))) / 2;
  return b.pan === 1 ? clamp(0.55 * (b.sq ?? 0.5) + 0.45 * held) : 0;
}
export function settle(f) { for (const b of f.bays) if (!b.gate && f.spec.temp) { b.q = bayQ(f, b); const done = b.pan === 1 && [f.posts[b.a], f.posts[b.b]].every((p) => p.bag === 1 || p.br === 1); b.rail = b.mesh = done ? 1 : 0; } }
/** Where the stuff waits when there is no orange box (the checks): 7 ft in from the middle of the side. */
export function pileFor(f, sd) { const b = f.tempBox?.(sd.i); if (b) return b; const k = sd.len / 2; return [sd.ax + sd.ux * k + sd.nx * 7, sd.az + sd.uz * k + sd.nz * 7]; }
/** The running order for one side: bases out, then each run's panels up and clamped, bags and braces, then the gate. */
export function tempOrder(f, sd, M) {
  const rs = sd.runs.map((i) => f.runs[i]), out = [(c) => M.base(c, sd)];
  for (const r of rs) if (!r.gate) out.push((c) => M.panel(c, r), (c) => M.clamp(c, sd));      // clamp each run as soon as its panels are up
  out.push((c) => M.bag(c, sd));
  for (const r of rs) if (r.gate) out.push((c) => M.gate(c, r));
  return out;
}
/** Two players' list: is this piece of temp work done, and may it start. */
export function tempDone(f, q) {
  const r = q.run, ps = q.side.posts.map((i) => f.posts[i]);
  switch (q.kind) { case 'base': return ps.every((p) => p.state === 'set'); case 'tpanel': return !!r.panel.fin; case 'clamp': return clampJoints(f, q.side).every((p) => p.cl === 1); case 'bag': return bagJoints(f, q.side).every((p) => p.bag === 1 || p.br === 1); default: return r.leaf.state === 'shut'; }
}
export function tempReady(f, q, done) {
  const r = q.run, sd = q.side, rs = sd.runs.map((i) => f.runs[i]);
  switch (q.kind) {
    case 'base': return true;
    case 'tpanel': return r.posts.every((i) => f.posts[i].state === 'set');
    case 'clamp': return clampJoints(f, sd).some((p) => p.cl !== 1 && panelsAt(f, p).every((b) => b.pan === 1));
    case 'bag': return bagJoints(f, sd).some((p) => p.bag !== 1 && p.br !== 1 && p.state === 'set' && panelsAt(f, p).some((b) => b.pan === 1));
    default: return rs.filter((x) => !x.gate).every((x) => x.panel.fin) && done({ kind: 'bag', side: sd, run: null });
  }
}
/** The project card: plain words. */
export function tempWords(J, f) { const n = f ? f.bays.filter((b) => !b.gate).length : J.panels ?? Math.round(J.feet / 12); return `Temp fence: ${n} panels, ${J.spec.height} ft high, ${J.what}. ${J.gate}`; }
void abs; void hypot;
/** What a temp fence Project needs, per side and per run, in play/spots.js's kinds: posts = bases, concrete = sandbags, pipe = braces, mesh = a bucket of clamps. */
export function tempNeeds(f) {
  const none = () => ({ posts: 0, concrete: 0, pipe: 0, mesh: 0, gate: 0, panel: 0 }), need = f.sides.map(none), runNeed = [], padN = f.sides.map(() => ({ posts: 0 })), o = ownerOf(f);
  f.sides.forEach((s, i) => {
    for (const p of bagJoints(f, s, true)) if (braced(p)) need[i].pipe++; else need[i].concrete++;
    need[i].posts = s.posts.filter((id, k) => o[id] === i && s.posts.indexOf(id) === k).length; need[i].mesh = clampJoints(f, s, true).length ? 1 : 0;
    for (const k of s.runs) { const r = f.runs[k]; runNeed[k] = { posts: 0, concrete: 0, pipe: 0, mesh: 0, gate: r.gate ? 1 : 0, panel: r.gate ? 0 : r.bays.length }; need[i].gate += runNeed[k].gate; need[i].panel += runNeed[k].panel; }
  });
  return { need, runNeed, padN };
}

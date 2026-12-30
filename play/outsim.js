// play/outsim.js: a crew on its own builds a fence somewhere else in town. The same hands as in his own yard (fence/hired.js), so it is as fast and as good as those men are. No three.js, no page.
//
//   const W = makeOuting({ lot, J, seed, men, trips })      men: from co.crew, two or more. trips: how many loads their truck takes
//   W.to(secs, ms)     work up to that many seconds after they left, for no longer than ms on this frame. True: it has got there
//   W.k                0 to 1, how much of the fence there is       W.there      they have arrived     W.done     the last of it is in, W.secs: when that was
//   W.fence            the fence as it stands     W.men     [{ id, name, x, z, heading, pose, carry, work }] where each of them is, for whoever draws them
//   W.freeze()         hands off, everybody: it stays as it stands. siteOut(co, o, c, W, S0) makes the record of that yard (play/site.js), so he can go on with it, or a crew another day (was)
//   closeOut(...)  closeOuts(...)      what it comes to in the books, one of them or all at the end of the day
//   W.sum              what the grades came to: { money, work, best, bads, awfuls }       W.q      how good the fence is, 0 to 1
// It runs on its own clock in even steps off its own dice: the same men on the same fence do the same thing on every page and after every reload, so only the seconds are saved (co.out).
import { makeFence, overallQ } from '../fence/model.js';
import { makeGround } from '../fence/ground.js';
import { makePlayer } from '../fence/standin.js';
import { byMachine } from '../fence/driven.js';
import { stepFor } from '../fence/passes/drive.js';
import { oldOn, oldLeft, stripAt, strip, pullOut } from '../fence/old.js';
import { makeHands, jobsOf, leftOf, stepsOf, STEPS } from '../fence/hired.js';
import { makeRng } from '../shared/rng.js';
import { stream } from '../gen/rand.js';
import { isLong, crewSite, layFence } from './site.js';
import { pack, jobSeed } from './town.js';
import { finish, DAY } from './career.js';
import { billOf } from './paid.js';
import { cost, payLawn, rutsLeft } from './spend.js';
import { rate, review, reviewOf } from './stars.js';
import { MOODS, weighOf } from './moods.js';
import { inspects } from './ray.js';
import { menOf, namesOf, tripsFor } from './out.js';
import { OUT, ASK } from './prices.js';

const { hypot, min, max, atan2, round } = Math, DT = 1 / 60, NEED = new Set(['set', 'drive', 'rail', 'mesh', 'stringer', 'board', 'fset', 'fbrace', 'fwire', 'base', 'tpanel', 'clamp', 'bag']), LONGS = new Set(['rail', 'mesh', 'ties', 'rings', 'fwire', 'fclip', 'fhot']), mid = (men, k) => men.reduce((a, m) => a + m[k], 0) / men.length;
/** Which fences a crew can do without him: chain link, wood and temp, in a day, an old fence taken out first where there is one, and no machine. '' yes, or why not. */
export function cantBuild(J) { const s = J.spec || {}; return isLong(J) ? 'Too big: that one takes you' : s.panel || s.kind === 'panel' ? 'Ornamental is not for them yet' : s.barb ? 'Barbed wire is not for them yet' : J.pads?.length ? 'Posts on concrete: that one takes you' : s.driven === 'machine' || s.farm ? 'That one takes the mini excavator with the post pounder on it, and you' : inspects(J) ? 'Inspector Ray wants to see you there' : ''; }

/** job: the yard's own number, for the old fence: the same one as when he goes there himself. */
const bareOf = (lot, J, seed, job = seed, ground = makeGround({ seed, along: J.points, trees: [], from: lot?.from, kind: J.soil || 'easy' })) => oldOn(makeFence({ points: J.points, ground, inside: J.inside, gates: J.gates, closed: J.closed, pads: J.pads || [], spec: J.spec, house: J.house, gaps: J.gaps }), J, { ground, inside: J.inside, seed: job });
export function makeOuting({ lot, J, seed, men, trips = 1, was = null, job = seed }) {
  const f = bareOf(lot, J, seed, job), steps = stepsOf(f), R = makeRng((seed * 17 + 5) >>> 0); f.t = 0; f.gang = () => L.map((g) => g.st);
  const from = OUT.start + (trips - 1) * OUT.trip, sum = {}, c = J.inside || J.points[0], q0 = 0.55 + 0.45 * mid(men, 'accuracy'), all = steps.reduce((a, k) => a + leftOf(f, k), 0) + f.runs.filter((r) => r.gate).length + oldLeft(f.old, true).length || 1;
  const L = men.map((m, i) => { const st = makePlayer(c[0] + i * 3, c[1]); return { m, st, H: makeHands({ fence: f, man: m, st, seed: (seed * 13 + i * 7 + 5) >>> 0, pay: (d) => { for (const k in d) sum[k] = (sum[k] || 0) + d[k]; } }), u: null, leg: '', t: 0, to: null, have: 0, of: '', skip: new Map(), pace: 4.6 + 3 * m.speed }; });
  if (was) { layFence(f, was); for (const k in was.b) sum[k] = was.b[k]; }      // begun already: they go on with it
  let t = 0, got = was?.p || 0, done = false, scan = 0; const tries = new Map(), left = () => steps.reduce((a, k) => a + leftOf(f, k), 0), open = () => f.runs.find((r) => r.gate && r.leaf && r.leaf.state !== 'shut' && !L.some((g) => g.u?.gate === r) && r.posts.every((i) => f.posts[i].state === 'set'));
  const same = (a, b) => (a.old || b.old ? a.old === b.old : a.gate || b.gate ? a.gate === b.gate : a.run && b.run && !a.bay && !b.bay ? a.run === b.run : a.cp >= 0 && a.cp === b.cp);
  /** There is one step ladder: nobody starts on a tall driven post while somebody else drives one (play/gang.js has the same rule). */
  const ladder = (g, u) => u.kind === 'drive' && stepFor(f, u.post, false) > 0 && L.some((o) => o !== g && o.u?.kind === 'drive');
  /** The next piece for him: near, early in the order, and where nobody else is. */
  function next(g) {
    let b = null, bs = 1e9; for (const u of oldLeft(f.old)) { if (L.some((o) => o !== g && o.u && same(o.u, u))) continue; if (u.side) { const k = stripAt(u.old), s = u.old.s0 + u.old.len * (k < 0.5 ? 2 * k : 2 - 2 * k); u.x = u.side.ax + u.side.ux * s; u.z = u.side.az + u.side.uz * s; } const s = hypot(u.x - g.st.x, u.z - g.st.z); if (s < bs) { b = u; bs = s; } } if (b) return b;      // the old fence first
    steps.forEach((k, i) => { const crowd = L.filter((o) => o !== g && o.u?.kind === k).length; for (const u of jobsOf(f, k)) { if ((g.skip.get(u.id) || 0) > t || L.some((o) => o !== g && o.u && same(o.u, u)) || ladder(g, u)) continue; const s = hypot(u.x - g.st.x, u.z - g.st.z) + i * 22 + crowd * 30; if (s < bs) { b = u; bs = s; } } });
    if (!b) { const r = open(); if (r) { const s = f.sides[r.side], k = r.s0 + r.len / 2; b = { gate: r, kind: 'gate', x: s.ax + s.ux * k, z: s.az + s.uz * k }; } } return b;
  }
  /** One man at the old fence: along a stretch and back, or at a post. */
  function tear(g) {
    const u = g.u, st = g.st, v = DT * (0.6 + 0.6 * g.m.speed), T = OUT.tear, done = (n) => { const q = min(1, max(0.1, g.m.accuracy + (R.next() - 0.5) * 0.3)); sum.best = (sum.best || 0) + n; sum.work = (sum.work || 0) + n * q; free(g); return q; }; st.speed = 0;
    if (u.kind === 'pull') { st.pose = 'pull'; if ((g.k += v / T.post) >= 1) pullOut(u.old, done(T.pull)); return; }
    const r = u.old, s = u.side; g.k = min(1, g.k + v / (T.foot * r.len)); strip(f.old, r, g.k); const k = r.s0 + r.len * (g.k < 0.5 ? 2 * g.k : 2 - 2 * g.k), off = (J.closed || c[0] !== undefined) && (s.ax - c[0]) * s.nx + (s.az - c[1]) * s.nz > 0 ? -1.6 : 1.6; st.pose = g.k < 0.5 ? 'pull' : 'tie'; st.x = s.ax + s.ux * k + s.nx * off; st.z = s.az + s.uz * k + s.nz * off; st.heading = atan2(-s.ux, -s.uz) + (g.k < 0.5 ? 0 : Math.PI); if (g.k >= 1) done(T.pays * r.len);
  }
  const free = (g) => { g.u = null; g.leg = ''; g.t = 0.6; g.st.speed = 0; };
  function man(g) {
    if ((g.t -= DT) > 0) return; const st = g.st;
    if (!g.u) { const u = next(g); if (!u) { g.t = 1; return; } g.u = u; g.leg = 'walk'; g.to = [u.x, u.z]; if (NEED.has(u.kind) && !u.begun) { if (g.of !== u.kind) { g.of = u.kind; g.have = 0; } if (g.have-- <= 0) { g.have = 2; g.t = OUT.fetch; st.speed = 0; return; } } }
    const u = g.u;
    if (g.leg === 'walk' || g.leg === 'step') {
      const dx = g.to[0] - st.x, dz = g.to[1] - st.z, d = hypot(dx, dz), v = g.pace * DT; if (d > max(v, g.leg === 'walk' ? 2 : 0)) { st.x += dx / d * v; st.z += dz / d * v; st.heading = atan2(-dx, -dz); st.pose = 'walk'; st.speed = g.pace; return; } st.speed = 0;
      if (g.leg === 'step') { [st.x, st.z] = g.to; g.leg = 'at'; return; }
      if (u.old) { g.leg = 'tear'; g.k = u.side ? stripAt(u.old) : 0; return; }
      if (u.gate) { g.leg = 'gate'; g.t = OUT.gate / (0.6 + 0.6 * g.m.speed); st.pose = 'tie'; return; } if (!jobsOf(f, u.kind, u.side).some((v2) => v2.id === u.id)) return free(g); g.to = g.H.begin(u); g.leg = 'step'; return;
    }
    if (g.leg === 'tear') return tear(g);
    if (g.leg === 'gate') { const l = u.gate.leaf, q = min(1, max(0.1, g.m.accuracy + (R.next() - 0.5) * 0.3)); Object.assign(l, { state: 'shut', q, swing: 0, want: 0, pins: 2, drop: 0, lift: 0, sag: (1 - q) * 4 }); for (const i of u.gate.bays) f.bays[i].q = q; sum.best = (sum.best || 0) + OUT.gatePay; sum.work = (sum.work || 0) + OUT.gatePay * q; return free(g); }
    const r = g.H.step(DT); if (r === 'on') return; if (r !== 'done') { g.skip.set(u.id, t + (r === 'stuck' ? 20 : 2)); const n = tries.get(u.id) || 0; tries.set(u.id, n + 1); if (n && u.post && u.kind !== 'tops') { sum.stuck = (sum.stuck || 0) + 1; Object.assign(u.post, { state: 'set', q: 0.35, setQ: 0.35, depth: u.post.depth || 3, high: 0, lean: u.post.lean || 0 }); } } free(g);      // a post that will not go (rock under it): the second time they leave it the way it is, and that is a bad one
  }
  function tick() {
    t += DT; if (t < from || done) return; f.t += DT; for (const p of f.posts) if (byMachine(f, p) && p.state !== 'set') Object.assign(p, { state: 'set', q: q0, setQ: q0, depth: 3, lean: 0, high: 0, x: p.mx, z: p.mz }); for (const g of L) man(g);
    if ((scan += DT) < 1) return; scan = 0; const n = count(); if (!n && L.every((g) => !g.u)) { done = true; f.done = true; W.secs = round(t); for (const g of L) Object.assign(g.st, { speed: 0, pose: 'idle' }); }
  }
  const count = () => { const n = left() + f.runs.filter((r) => r.gate && r.leaf && r.leaf.state !== 'shut').length + oldLeft(f.old, true).length; got = 1 - n / all; return n; };
  const W = {
    freeze() { for (const g of L) { if (g.u && !g.u.gate && (g.leg === 'at' || g.leg === 'step')) g.H.stop(); free(g); } count(); },
    fence: f, sum, secs: 0, from, get t() { return t; }, get k() { return max(0, min(1, got)); }, get there() { return t >= from; }, get done() { return done; }, get q() { return overallQ(f); },
    to(secs, ms = Infinity) { const t0 = performance.now(); let n = 0; while (!done && t + DT / 2 < secs) { tick(); if ((++n & 63) === 0 && performance.now() - t0 > ms) return false; } return true; },
    get men() { return L.map(({ m, st, leg, u }) => ({ id: m.id, name: m.name, x: st.x, z: st.z, heading: st.heading, speed: st.speed || 0, pose: st.pose, carry: st.carry || null, st, work: leg === 'at' || leg === 'gate' || leg === 'tear' ? u.kind : '' })); },
    /** What is still to do, by step: for a check. */ rest: () => Object.fromEntries(STEPS.map((k) => [k, leftOf(f, k)]).filter(([, n]) => n)),
  };
  return W;
}

// ── What it comes to ──
const SAY = { chain: ['A tie wire sticks out at the gate', 'The gate drags on the ground', 'One post is loose'], wood: ['A board fell off', 'The gate drags on the ground', 'One post is loose'], temp: ['A clamp is missing', 'One panel fell over', 'Half the sandbags are missing'] };
const BROKE = ['drove over the flower bed', 'backed into the mailbox', 'broke a sprinkler', 'knocked the bird bath over', 'took the garden hose along on the bumper', 'flattened the garbage bins'];
const kindOf1 = (J) => (J.spec?.temp ? 'temp' : J.spec?.wood || J.spec?.kind === 'wood' ? 'wood' : 'chain');
/** Their own dice for this fence: the town, the day and the address. */
export const seedOut = (co, at) => Math.floor(stream(co.seed, `out/${co.day}/${at}`).next() * 4294967296) >>> 0;
const jobOf = (co, S0, at) => jobSeed(S0, co.seed, S0.sites.find((l) => l.key === at));
export const outingFor = (co, o, S0, c) => makeOuting({ lot: S0.sites.find((l) => l.key === c.at), J: c.J0 || c.J, seed: seedOut(co, c.at), job: jobOf(co, S0, c.at), men: menOf(co, o), trips: o.r || co.sites?.[c.at] ? 1 : tripsFor(o, c.J), was: o.r || co.sites?.[c.at] || null });
/** They stop where they are: the yard as it stands, for co.sites. join: he comes to help, and they stay. */
export function siteOut(co, o, c, W, S0, { join = false, calm = false } = {}) {
  W.freeze(); const men = menOf(co, o), J = c.J0 || c.J, was = co.sites[o.at] || null, k = max(0, W.k - (was?.p || 0));
  return crewSite({ fence: W.fence, bare: bareOf(S0.sites.find((l) => l.key === o.at), J, seedOut(co, o.at), jobOf(co, S0, o.at)), p: W.k, secs: (was?.secs || 0) + max(0, W.t - W.from), sum: W.sum, day: co.day, lvl: co.lvl, offer: c.offer, bid: ASK[co.bids[o.at]] ? co.bids[o.at] : 'fair', ruts: calm ? 0 : (1 - mid(men, 'care')) * c.feet * k * OUT.lawn, men: join ? men.map((m) => m.id) : null, was });
}
/** They are done: the price, the material, the stars, and what went wrong, in the company's books. c: the call. W: null when they only went back to put something right. late: after sundown. calm: nobody minds the time or the lawn. Gives back a line for the day sheet (co.today.sent). */
export function closeOut(co, o, c, W, { late = false, calm = false } = {}) {
  const men = menOf(co, o), names = namesOf(men), out = { at: o.at, names, t: '', s: 0, w: '', got: 0, fix: o.fix }; co.out = co.out.filter((q) => q !== o); (co.today.sent ||= []).push(out);
  if (late && men.length) { const m = round(men.reduce((a, q) => a + q.wage, 0) * OUT.late / 5) * 5; cost(co, 'wages', `Working late: ${names}`, m); out.late = m; }
  if (o.fix) { const b = co.back.find((q) => q.at === o.at), r = reviewOf(co, o.at); co.back = co.back.filter((q) => q !== b); out.t = b?.t || r?.t || o.at; if (r) { out.s = min(5, r.s + 1); out.w = 'They came back and put it right'; review(co, o.at, { stars: out.s, why: out.w }, r.t, r.m, r.p || ''); } return out; }
  const J = c.J0 || c.J, R = stream(co.seed, `slip/${co.day}/${o.at}`), slack = 1 - mid(men, 'care'), r1 = R.next(), r2 = R.next(), r3 = R.next(), broke = r1 < slack * OUT.broke ? round((OUT.from + (OUT.to - OUT.from) * r2) / 5) * 5 : 0, wrong = r3 < slack * OUT.back, work = W.sum.work || 0, t = `${c.num} ${c.street}`, was = co.today.at;
  const B = billOf({ price: c.pays, material: c.mat, parts: [{ money: work - broke, work, best: W.sum.best || 0, fined: broke }] }); out.t = t; finish(co, o.at, pack(W.fence, J, co.day), B, `${t}, your crew`); co.today.at = was;
  const lawn = calm ? 0 : payLawn(co, slack * c.feet * OUT.lawn * rutsLeft(co)), ask = ASK[co.bids[o.at]]?.star || 0, r = rate({ q: W.q, per: calm ? 0 : (W.secs - W.from) / (c.feet * 2.6), late, lawn, fines: broke, left: round(slack * slack * 3), alone: true, price: ask < 0 ? ask * (MOODS[c.mood]?.asks ?? 1) : ask }, ...weighOf(c.mood, false));
  if (wrong) { const L = SAY[kindOf1(J)], say = L[Math.floor(R.next() * L.length)]; r.stars = max(1, r.stars - 1); r.why = `${say}. Somebody has to come back`; (co.back ||= []).push({ at: o.at, t, say, d: co.day }); out.back = say; }
  review(co, o.at, r, t, c.mood, c.who); if (broke) out.broke = `They ${BROKE[Math.floor(r2 * 997) % BROKE.length]}`; Object.assign(out, { s: r.stars, w: r.why, got: B.total - lawn }); return out;
}
/** The end of the day: whoever is still out finishes. What does not fit before sundown is done late, for more wages. hour: what time it is now. sims: address -> the outing as the page has it. */
export function closeOuts(co, calls, S0, { hour = DAY.end, calm = false, sims = new Map() } = {}) {
  const day = Math.max(0, DAY.end - hour) / (DAY.end - DAY.start) * DAY.mins * 60, L = []; for (const o of [...co.out]) {
    const c = calls.find((q) => q.at === o.at); if (o.fix) { L.push(closeOut(co, o, null, null, { late: !calm && o.s + day < OUT.start + OUT.fix, calm })); continue; } if (!c || !menOf(co, o).length) { co.out = co.out.filter((q) => q !== o); continue; }
    const W = sims.get(o.at) || outingFor(co, o, S0, c); W.to(o.s + day); const late = !W.done && !calm; W.to(OUT.most); if (!W.done) { co.out = co.out.filter((q) => q !== o); continue; } L.push(closeOut(co, o, c, W, { late, calm }));
  } return L;
}

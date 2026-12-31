// play/yard.js — the Project: the real fence on the customer's lot, the machine that digs it, and what to do next.
// The passes own the work (fence/), and duo/work.js says what can be done where you stand: any side, any step the fence itself is ready
// for, in whatever order you like. This keeps the clock, makes what is finished solid, and ends the Project.
import { lotToWorld } from '../gen/lot.js';
import { makeGround, LOTS } from '../fence/ground.js';
import { makeFence, insideBy, isTall } from '../fence/model.js';
import { makeRoom } from './room.js';
import { needs, layout } from './spots.js';
import { makeWork } from '../duo/work.js';
import { makeKnocks } from '../fence/knocks.js';
import { shut } from '../fence/route.js';
import { makeProject } from '../gen/project.js';
import { FENCE } from '../actors/poses.js';
import { on, emit } from '../shared/bus.js';
import { drags } from './gates.js';
import { SLIDE } from '../fence/slide.js';
import { oldOn } from '../fence/old.js';
import { stepFor, MACH } from '../fence/passes/drive.js'; import { tallOf, byMachine } from '../fence/driven.js';
import { plugAt, rollAt } from '../fence/farm.js';
import { makeLooseBoxes } from './loosebox.js';
import { isUp as runUp, between } from '../fence/passes/down.js';
import { cures } from './site.js';
import { makeFenceSync } from '../duo/fencesync.js';
import { lowOf } from '../gen/slopelot.js';
import { makeHandover } from './handover.js';

const { hypot, atan2 } = Math, NAMES = { house: 'the house', tree: 'a tree', yardfence: 'your own fence', yardgate: 'the gate', truck: 'your truck', pole: 'a pole', deck: 'the deck', shed: 'the shed', pool: 'the pool', hedge: 'the hedge', powerbox: 'the power box', fence: "the neighbour's fence" };
/** ?shape= ?height= ?colour= ?weight= ?kind= ?style= ?stain= ?old= ?posts= on the link force what the Project rolls. */
export function ask() { const q = typeof location === 'undefined' ? null : new URLSearchParams(location.search), w = {}; if (!q) return w; for (const k of ['shape', 'colour', 'weight', 'kind', 'style', 'stain', 'old', 'posts', 'gate', 'hot', 'bend']) if (q.get(k)) w[k] = q.get(k); if (+q.get('height')) w.height = +q.get('height'); return w; }
/** ?ground=clay on the link: what the ground is like in Quick Build (LOTS in fence/ground.js). */
const askSoil = () => { const k = typeof location === 'undefined' ? '' : new URLSearchParams(location.search).get('ground'); return LOTS[k] ? k : ''; };
/** Where the machine with the post pounder is dropped off, and where the step ladder stands. Out of the way of the line, the piles, the house and the trees; worked out from the yard alone, so everybody has them in the same place. */
function dropOff({ fence, world, lay, auger, keep }) {
  const skip = (s) => /^yard|traffic|auger|loader|^ex$/.test(s.tag || ''), clear = (x, z, r) => world.free(x, z, r, skip) && lay.spots.every((q) => hypot(q.x - x, q.z - z) > 9 + r * 0.6) && (keep || hypot(auger.state.x - x, auger.state.z - z) > 8) && fence.sides.every((s) => { const k = Math.max(0, Math.min(s.len, (x - s.ax) * s.ux + (z - s.az) * s.uz)); return hypot(s.ax + s.ux * k - x, s.az + s.uz * k - z) > 4 + r; });
  const near = (p, r, tries) => { for (const d of tries) for (let a = 0; a < 6.28; a += 0.45) { const x = p[0] + Math.sin(a) * d, z = p[1] + Math.cos(a) * d; if (clear(x, z, r)) return [x, z]; } return null; };
  if (fence.rig) { const s = fence.sides[0], k = Math.min(9, s.len / 2), p = [s.ax + s.ux * k + s.nx * 13, s.az + s.uz * k + s.nz * 13], [x, z] = near(p, 4.6, [0, 4, 8, 12, 17, 23, 30]) || near(p, 3.4, [0, 4, 8, 12, 17, 23, 30, 40]) || p; fence.rigPlace = { x, z, h: atan2(-s.ux, -s.uz) }; }      // where the real machine is dropped off: nothing stands there by itself
  if (fence.posts.some((p) => p.driven && stepFor(fence, p, true) > 0)) { const s = lay.spots[0], q = near([s.x, s.z], 1.2, [10, 13, 17, 22]) || [s.x + 7, s.z]; fence.lad = { x: q[0], z: q[1], h: s.h || 0, at: null }; }
}
export function makeYard({ S, world, me, auger, loader = null, ex = null, seed, duo = null, project = null, keep = false, digger = null }) {      // Career: keep the machines where they are; digger: the one that digs this Project
  const C = S.customer, at = (x, z) => lotToWorld(C, x, z), J = project || makeProject(S, seed, ask()), { points, inside } = J; void at;
  const trees = S.trees.filter((t) => hypot(t.x - inside[0], t.z - inside[1]) < 55 && t.near).map((t) => ({ x: t.x, z: t.z, r: 10 * t.s }));
  const ground = makeGround({ seed, along: points, trees, from: S.customer.from, kind: J.soil || askSoil() || 'easy', low: lowOf(S, J) }), fence = oldOn(makeFence({ points, ground, inside, gates: J.gates, closed: J.closed, pads: J.pads || [], spec: J.spec, house: J.house, gaps: J.gaps, pads: J.pads || [] }), J, { ground, inside, seed }), free = (x, z) => world.free(x, z, 1, (s) => /^yard|traffic/.test(s.tag || '')), st = me.state;
  if (keep) { fence.cure = cures(J); fence.book = makeFenceSync(fence, { boss: true }); if (fence.old) fence.old.book = makeFenceSync(fence.old, { boss: true }); }      // Career: any yard may have to stay as it stands: one of several days, or one a crew of his began (play/site.js staysOpen)
  S.cut = fence.posts.map((p) => [p.x, p.z]);      // where a post goes through the front path the path is sawn out (play/place.js)
  fence.freeAt = (x, z) => world.free(x, z, 0.8, (s) => /^yard|traffic|auger/.test(s.tag || ''));      // nobody pulls mesh from inside the house
  /* the machine that wears the post pounder: does all of it fit at x, z, pointing h? Everything solid counts, our own fence too. How big it is: MACH.body in fence/passes/drive.js It is not in its own way. */ const soft = (s) => /^yard(?!fence|gate|old)|traffic/.test(s.tag || '') || s === fence.rig?.m?.solid;
  fence.rigFits = (x, z, h) => !world.fits || world.fits(x, z, ...MACH[fence.rig?.kind === 'ex' ? 'ex' : 'loader'].body, h, soft); /* and what it is in there, how deep: [[solid, feet]] */ fence.rigIn = (x, z, h) => (world.sunk ? world.sunk(x, z, ...MACH[fence.rig?.kind === 'ex' ? 'ex' : 'loader'].body, h, soft) : []); fence.standAt = (x, z) => world.free(x, z, 0.9, (s) => s === fence.rig?.m?.solid);      // standAt: room for somebody who gets off it, never in a town truck
  fence.cupTop = (x, z) => { let b = null, bd = 1; for (const p of fence.posts) if (p.state === 'post' && byMachine(fence, p)) { const d = hypot(p.x - x, p.z - z); if (d <= bd) { bd = d; b = p; } } return b && tallOf(fence, b) + b.high / 12; };      // how high the top of the post under the pounder's cup is over the ground, feet, or null: on every page from the fence itself (play/gear.js lets the cup sit on it)
  fence.wallTo = (ax, az, bx, bz) => !!world.cross?.(ax, az, bx, bz);      // somebody's fence, ours, or the house between two places
  FENCE.top = fence.spec.height;      // hands go to this fence's top rail
  const rigs = [auger, loader, ex].filter(Boolean), rides = () => !!me.on && rigs.includes(me.on), digs = (m) => !!m?.digs && rigs.includes(m), pounds = (m) => !!m?.pounds && rigs.includes(m) && !me.hopping && !(m.hold > 0) /* the piece is still being changed */ && !fence.rig?.aboard /* on the trailer or at the shop */, onRig = () => digs(me.on); let lastRig = digger || auger; fence.rigs = () => rigs;
  /** The machine that digs: the one somebody is on, or the last one anybody dug with. */
  const bigOne = () => ((fence.tall || fence.slide !== undefined) && fence.posts.some((p) => isTall(p) && p.state === 'mark') && !duo?.mates.some((m) => m.machine) && rigs.find((m) => m !== auger && digs(m))) || null;      // a tall fence with big holes left: the one that can dig them (fence/tall.js)
  const rig = () => (digs(me.on) ? (lastRig = me.on) : duo?.mates.some((m) => digs(m.machine)) ? (lastRig = duo.mates.find((m) => digs(m.machine)).machine) : bigOne() || (digs(lastRig) ? lastRig : auger));      // the skid steer digs while it has the auger on (play/gear.js)
  fence.parked = () => rigs.filter((m) => me.on !== m && m.obj.visible);      // the machine stays where it was left: the work goes round it. Not one that is not here at all
  /** One person: the same work list as for two (duo/work.js), with nobody at the other end. */
  const alone = () => { const hand = { st, get onAuger() { return onRig(); }, /** He sits on the one that wears the post pounder. */ get onPound() { return pounds(me.on); }, /** The lift he stands on (actors/lift.js), for the higher parts of a tall fence. */ lift: () => me.lift?.() || null, rig, get hopping() { return me.hopping; }, get full() { return !B.pass && (!!st.carry || !!st.busy); } }, B = makeWork({ fence, hand, auger, pal: { on: false, c: '', w: 0, cp: -1, ph: '', hp: 0, tk: '', ta: 0, mode: 'walk', name: '' }, boss: true, shout: emit, free }); return B; };
  const build = duo ? duo.work(fence, me, auger, free, ex) : alone(), walled = new Map(); let clock = 0, cold = false, warned = false, outing = null, tallyT = 0;
  /** Beside side i, s feet along it and r feet in, facing down it. */
  const spot = (i, s, r) => { const q = fence.sides[i]; return [q.ax + q.ux * s + q.nx * r, q.az + q.uz * s + q.nz * r, atan2(-q.ux, -q.uz)]; };
  /** Where the auger waits for a side: lined up on the first post still to dig, clear of the corner behind it. */
  const ahead = (i) => { const q = fence.sides[i], p = q.posts.map((k) => fence.posts[k]).find((o) => o.state === 'mark') || fence.posts[q.posts[1]]; return spot(i, Math.max(0.5, (p.x - q.ax) * q.ux + (p.z - q.az) * q.uz - 2.8), 4.6); };      // V5: the first post still to dig (on a pool deck the near ones are bolted, not dug)
  if (!keep) { const k = Math.min(1, fence.sides.length - 1), s = fence.sides[k]; let p = J.start && world.free(J.start[0], J.start[1], 3.6, auger.solid) ? [...J.start, atan2(J.inside[0] - J.start[0], J.inside[1] - J.start[1]) + Math.PI] : null; if (!p) for (const [a, r] of [[7, 6.5], [10, 8], [5, 9], [14, 7], [7, 12]]) { const q = spot(k, Math.min(a, s.len - 3), r); if (world.free(q[0], q[1], 3.6, auger.solid)) { p = q; break; } } auger.place(...(p || spot(k, 6, 6))); }      // waiting in the yard, near the start of the first long side
  const room = makeRoom({ S, fence, world, shape: J.shape, inside }), lay = layout(fence, needs(fence).need, spot, room.free, room, S.truck ? [S.truck.x, S.truck.z] : null);      // where everything else goes: decided before anybody is put anywhere
  dropOff({ fence, world, lay, auger, keep }); if (fence.spec.hot) plugAt(fence, (x, z) => lay.spots.every((q) => hypot(q.x - x, q.z - z) > 10));      // the energizer, not under a pile
  const OUT = 250;      // OUT: what it costs when a section has to come down to get the machine out
  /** The machine that stands in the yard with nobody on it and no gate it fits through: the one the work is about first, then any other. A machine on the trailer is not in it, nor one the yard crew dropped off and fetches (theirs, Career), nor the one with the post pounder of a page that plays by itself: nobody there drives it out. */
  const kept = () => (fence.runs.some((r) => r.gate && r.len >= 9.5) ? null : [...new Set([rig(), ...rigs])].find((m) => me.on !== m && !m.ride?.() && m !== G.theirs?.() && !(build.auto && m.pounds) && insideBy(fence, m.state.x, m.state.z, 0)) || null), manned = (R) => !!duo?.mates.some((m) => m.machine === R), leaves = (m, best) => { const a = m.state; fence.outing = outing = { ...best, m, t: 0, x: a.x, z: a.z, h: a.heading }; };
  const G = {
    room, lay, onWall: null, fence, build, rig, /** Career: this is the machine the work waits for now. */ digWith(m) { if (digs(m)) lastRig = m; }, ground, points, inside, spot, ahead, project: J, feet: fence.sides.reduce((a, s) => a + s.len, 0), par: J.par || fence.sides.reduce((a, s) => a + s.len, 0) * 2.6, get clock() { return clock; }, /** Back at a yard of several days: the clock goes on where it was, once somebody works. */ wind(t) { clock = t; cold = true; },
    /** Quick Build: easy ground, a bit of everything on the hardest level. Before the work starts. True when it changed. */
    groundFor(level) { if (J.soil || askSoil() || !ground.turn(level >= 1 ? 'mixed' : 'easy')) return false; for (const p of fence.posts) p.ground = ground.at(p.mx, p.mz); return true; },
    /** The next thing it would suggest is digging, and nobody is on the machine yet. */
    get waiting() { return !build.pass && !build.done && !build.hands && build.plan?.kind === 'dig' && !build.cut?.has(build.plan.side.i); },
    get working() { return build.working && !build.done; }, /** Where a machine that drives posts is dropped off in this yard: { x, z, h }, or null. */ rigPlace: fence.rigPlace || null,
    /** A gate hung badly is taken up again (play/gates.js), also when the fence is finished. A panel that blew over is back on the list by itself. */
    redo(run, wait = false) { if (run.gate && !wait) build.take(run); else build.reopen(); },
    /** Career: nothing here to dig with, so it is done by hand (play/careerplay.js). */
    byHand: null, /** What the work you stand at is short of. */ get lacking() { return build.lacking || null; },
    /** The machine sits on the line of the work you stand at. */
    get stop() { return build.stop || null; }, get atStart() { return !!build.atStart; },
    /** For play/pick.js: everything that can be done where you stand, or what is missing. */
    choices: () => build.choices(), /** The line of help and where the arrow goes: a suggestion. */ tell: (K) => (!build.pass && ((G.ray?.st && G.ray.tell(me.state)) || hand.tell())) || build.tell(K), /** The end (play/handover.js): everything is up; he has told them he is done; he tells them now. */ hand: null, get up() { return hand.up; }, get told() { return hand.told; }, tellDone: () => hand.tellDone(), /** Career: the inspector, on a Project he comes to (play/ray.js). */ ray: null,
    get aim() { return null; },
    /** Fenced in the machine: { cost } once it has been got out. */
    trapped: null,
    /** Is a machine shut in the yard with no gate it fits through? Whatever it wears. */
    get shut() { return !!kept(); },
    /** The last open side is going up with the machine still in there: say so, once. */
    warn() {
      const P = build.pass; if (warned || !P || P.kind === 'dig') return; const open = new Set(fence.runs.filter((r) => !r.gate && !r.up && !shut(r)).map((r) => r.side)); if (open.size !== 1 || !open.has(P.side.i) || !G.shut) return;
      warned = true; emit('digNote', { text: "Machine's still in there. Drive it out before you close it up", who: 'you' });
    },
    /** The bay that lets it out: the nearest one with room outside for it. null: there is none. */
    gap(R = kept() || rig()) {
      const a = R.state, ok = (x, z, r) => world.free(x, z, r, (s) => /^yard/.test(s.tag || '') || s === R.solid); let best = null;
      for (const r of fence.runs) if (!r.gate && r.rail && !(r.tiers > 1)) r.bays.forEach((id, k) => {
        const b = fence.bays[id], s = fence.sides[r.side], m = r.s0 + r.at[k] + b.len / 2, [ix, iz] = spot(s.i, m, 6), [ox, oz] = spot(s.i, m, -8); if (b.len < 7 || !ok(ox, oz, 2.6) || insideBy(fence, ox, oz, 0)) return;
        let d = hypot(ix - a.x, iz - a.z), hit = 0; for (let q = 0.2; q < 1; q += 0.2) if (!ok(a.x + (ix - a.x) * q, a.z + (iz - a.z) * q, 2)) hit++; d += hit * 25; if (!best || d < best.d) best = { d, b, ix, iz, ox, oz };
      }); return best;
    },
    /** Closed it up anyway: a bay comes down, the machine drives out over it, the bay goes back up. It costs. */
    getOut() {
      const R = kept(); if (G.trapped || !R || manned(R)) return 0; const best = G.gap(R); if (!best) { G.trapped = { cost: 0 }; emit('digNote', { text: `The ${R.name || 'auger'} is shut in, and there is no room to bring it out here. It stays in the yard`, who: 'you' }); return 0; }      // nothing moves, so nothing is paid
      const cost = OUT; G.trapped = { cost }; build.money -= cost; leaves(R, best);
      emit('digNote', { text: `You fenced the machine in. A section had to come down and go back up. -$${cost}`, who: 'you' }); return cost;
    },
    /** The machine driving out over the section that came down. */
    goOut(dt) {
      const o = outing; if (!o) return; o.t += dt; const { b, t } = o, e = (v) => { const k = Math.max(0, Math.min(1, v)); return k * k * (3 - 2 * k); }; b.out = e(t / 0.7) * (1 - e((t - 4.2) / 0.8));
      const k1 = e((t - 0.5) / 1.5), k2 = e((t - 2) / 1.9), x = t < 2 ? o.x + (o.ix - o.x) * k1 : o.ix + (o.ox - o.ix) * k2, z = t < 2 ? o.z + (o.iz - o.z) * k1 : o.iz + (o.oz - o.iz) * k2, want = atan2(-(o.ox - o.ix), -(o.oz - o.iz)), turn = atan2(Math.sin(want - o.h), Math.cos(want - o.h));
      if (t < 4) o.m.place(x, z, o.h + turn * k1); if (t > 5) { b.out = 0; fence.outing = outing = null; const R = kept(), more = R && R !== o.m && !manned(R) ? G.gap(R) : null; if (more) leaves(R, more); }      // two of them in there: the other one comes out the same way, for the same money
    },
    /** The machine is a drive away from the marks it is wanted at (for the pretend players: they are put there). */
    get far() { const a = rig().state, q = build.pass || build.plan; let d = 1e9; for (const p of q?.kind === 'dig' ? q.side.posts.map((i) => fence.posts[i]) : fence.posts) if (p.state === 'mark') d = Math.min(d, hypot(a.x - p.mx, a.z - p.mz)); return d > 27; }, /** Set by the page: he is on the ground, or getting up. */ down: null,
    step(dt, input) {
      if (!build.pass && !duo) build.hands = !!G.byHand?.() && !onRig(); if (!build.done && !hand.still && ((clock > 0 && !cold) || build.pass)) { cold = false; clock += dt; }
      build.update(dt, input, { down: !!G.down?.() }); if (build.pass?.kind !== 'dig' && !build.pass?.free) G.warn();
      if ((tallyT -= dt) > 0) return; tallyT = 0.25; const all = build.tally(); solid();      // a run at a time, in whatever order they go up
      if (hand.step(0.25, all, !!build.pass)) { G.armsDown?.(); build.finish(); G.getOut(); const p = fence.posts[0]; emit('fenceDone', { x: p.x, y: 3, z: p.z, q: build.quality, money: build.money }); }
    },
  };
  let gapAt = '', gapWas = false; const hasGap = () => { const R = kept() || rig(), a = R.state, k = `${R.kind} ${Math.round(a.x)} ${Math.round(a.z)}`; if (k !== gapAt) { gapAt = k; gapWas = !!G.gap(R); } return gapWas; };      // looked at again when the machine stands somewhere else
  const hand = G.hand = makeHandover({ fence, build, boss: !duo?.guest, ray: () => G.ray }); hand.shut = () => (!G.trapped && G.shut && !manned(kept()) ? `The ${kept().name || 'auger'} is shut in the yard${hasGap() ? `: $${OUT} to get it out` : '. There is no way out for it'}` : '');      // nothing ends by itself: he tells them (play/handover.js)
  /**
   * Any order means you can close the yard up before the back of it is dug, with the machine on the wrong side. Whatever it can't get to any more
   * is dug by hand (build.cut: those sides). Looked at when something went up or the machine was left somewhere else, a few hundred spots a step.
   */
  let look = null, looked = ''; const HARD = /^yardfence$/, PASS = /^(auger|loader|ex|traffic|delivery|truck|trailer|gear|yardlift|yardold|yardthing|bin)$/;
  function* flood(old, mark = null) {
    const R = rig(), D = 3, big = R.kind === 'loader', wideR = big ? 2.9 : 1.9, from = big ? 8.1 : 5.5, d0 = big ? 6.2 : 3.6, d1 = big ? 9.8 : 7.6, a = R.state, xs = fence.posts.map((p) => p.mx), zs = fence.posts.map((p) => p.mz), x0 = Math.min(a.x, ...xs) - 60, x1 = Math.max(a.x, ...xs) + 60, z0 = Math.min(a.z, ...zs) - 60, z1 = Math.max(a.z, ...zs) + 60, W = Math.ceil((x1 - x0) / D), seen = new Set(), wide = new Set(fence.runs.filter((r) => r.gate && r.len >= 9.5).map((r) => r.wall));
    const far = new Set(fence.posts.filter((p) => p.state === 'mark').map((p) => p.id)), q = [[a.x, a.z]], key = (x, z) => Math.round((x - x0) / D) + Math.round((z - z0) / D) * (W + 2), ok = (x, z) => world.free(x, z, wideR, (s) => s === R.solid || PASS.test(s.tag || '') || wide.has(s) || (old && HARD.test(s.tag || ''))); if (mark) { q.length = 0; for (const id of mark) { const p = fence.posts[id]; for (let h = 0; h < 6.2; h += 0.5) { const x = x0 + Math.round((p.mx + Math.sin(h) * from - x0) / D) * D, z = z0 + Math.round((p.mz + Math.cos(h) * from - z0) / D) * D; if (!seen.has(key(x, z)) && ok(x, z)) { seen.add(key(x, z)); q.push([x, z]); } } } } else seen.add(key(a.x, a.z)); spread = (x, z) => seen.has(key(x, z)) && ok(x, z);
    for (let i = 0, n = 0; i < q.length && (mark || far.size); i++) {
      const [x, z] = q[i]; if (!mark) for (const id of far) { const p = fence.posts[id], d = hypot(p.mx - x, p.mz - z); if (d > d0 && d < d1) far.delete(id); }
      for (const [dx, dz] of [[D, 0], [-D, 0], [0, D], [0, -D]]) { const u = x + dx, v = z + dz, k = key(u, v); if (u < x0 || u > x1 || v < z0 || v > z1 || seen.has(k)) continue; seen.add(k); if (ok(u, v)) q.push([u, v]); if (++n % 250 === 0) yield null; }
    }
    return far;
  }
  let spread = null, helps = null;      // helps: the finished stretches it would get through, once one of them is down
  function* reachable() {
    helps = null; const far = yield* flood(false), here = spread; if (!far.size || (rig().kind === 'loader' && !fence.runs.some(isUp))) return far;      /* beside the house, between two trees: too tight for the skid steer, so those are dug by hand */ const never = yield* flood(true); if (rig().kind !== 'loader') for (const id of never) far.delete(id);      // a spot it never could get to is not the new fence's doing
    if (far.size) { yield* flood(false, far); const R = rig(); helps = between(fence, { here, beyond: spread, clear: (x, z, r) => world.free(x, z, 1.9, (s) => s === R.solid || s === walled.get(r) || PASS.test(s.tag || '')) }); } return far;
  }
  function shutOut() {
    if (look) { const r = look.next(); if (!r.done) return; look = null; const cut = new Set(fence.sides.filter((s) => { const m = s.posts.filter((k) => fence.posts[k].state === 'mark'); return m.length && m.every((k) => r.value.has(k)); }).map((s) => s.i)), was = build.cut; build.cut = cut; build.open = cut.size ? helps : null; if ([...cut].some((i) => !was?.has(i))) emit('digNote', { text: `The ${rig().name || 'auger'} can't get to ${cut.size > 1 ? 'those holes' : `side ${[...cut][0] + 1}`}${rig().kind === 'loader' ? '' : ' any more'}. Dig by hand there${helps?.size ? `, or take a stretch of side ${[...new Set([...helps].map((i) => fence.runs[i].side + 1))].join(' or ')} back down to let it through` : ''}`, who: 'you' }); return; }
    const n = me.on ? 0 : fence.runs.filter(isUp).length; const big = rig().kind === 'loader'; if (!me.on && !n && !big && build.cut?.size) { build.cut = build.open = null; looked = ''; } if ((!n && !(big && !me.on)) || duo?.mates.some((m) => digs(m.machine)) || build.done || build.hands || !fence.posts.some((p) => p.state === 'mark')) return; const a = rig().state, k = `${n} ${Math.round(a.x / 6)} ${Math.round(a.z / 6)} ${gateOn.size}${big ? ` ${fence.posts.filter((p) => p.state === 'mark').length}` : ''}`; if (k === looked) return; looked = k; look = reachable();
  }
  /** What is up is something you walk round: a run at a time, in whatever order they go up. */
  const isUp = (r) => runUp(r) || !!r.panel?.fin || r.leaf?.state === 'shut';
  function solid() {
    for (const r of fence.runs) if (r.up) continue; else if (!walled.has(r)) { if (isUp(r)) { walled.set(r, null); wall({ ...fence.sides[r.side.i ?? r.side], runs: [r.id] }); } } else if (r.dn && !isUp(r) && walled.get(r)) { world.remove(walled.get(r)); walled.delete(r); G.offWall?.(r); }      // taken back down (fence/passes/down.js): you walk and drive through again
  }
  /** Somewhere open inside the yard, off every line, near where the side ended. */
  function parking(i) {
    const s = fence.sides[i]; for (const r of [14, 17, 20, 24]) for (const b of [12, 18, 24, 6]) { const [x, z, h] = spot(i, s.len - b, r); if (world.free(x, z, 4.6, auger.solid) && fence.sides.every((q) => (x - q.ax) * q.nx + (z - q.az) * q.nz > 9)) return [x, z, h]; } return null;
  }
  function wall(side) {
    for (const r of side.runs.map((k) => fence.runs[k])) { const m = r.s0 + r.len / 2; const o = { x: side.ax + side.ux * m, z: side.az + side.uz * m, hx: r.len / 2, hz: 0.12, rot: -atan2(side.uz, side.ux), top: 5, tall: (fence.spec.height || 5) * (r.tiers || 1), tag: r.gate ? 'yardgate' : 'yardfence' }; if (r.gate) { r.wall = o; o.gate = r.id; } else { o.run = r.id; world.add(o); walled.set(r, o); } }      // a gate is only a wall while it is hung and shut: see gateTick
    G.onWall?.(side);
  }
  // ── A real machine in a tight yard ── what it knocks over, and what that costs whoever is driving
  const knocks = makeKnocks(fence, { emit, free }), knocks2 = loader ? makeKnocks(fence, { emit, free, hx: loader.solid.hx, hz: loader.solid.hz }) : null, knocks3 = ex ? makeKnocks(fence, { emit, free, hx: ex.solid.hx, hz: ex.solid.hz }) : null, yard = duo ? duo.yard(G, { solid, parking }) : G, run = yard.step, driving = () => me.on === auger && !me.hopping; let sore = 0; yard.loader = loader; yard.ex = ex;
  // ── The shop: its gate opens and shuts for the trucks, and the truck is something you walk round (mayhem/delivery.js) ──
  const gateRun = fence.runs.find((r) => r.gate && r.leaf.double) || null, lorry = { x: 0, z: 0, hx: 4.1, hz: 12.2, rot: 0, top: 12, tag: 'delivery' }; let lorryOn = false;
  const gateRuns = fence.runs.filter((r) => r.gate), gateOn = new Set();
  function gateTick(dt) {
    for (const r of gateRuns) {
      const L = r.leaf, o = r.wall; if (L.state === 'shut' && L.want !== undefined && L.swing !== L.want) { const v = dt * (L.slide ? SLIDE.run / r.len * (drags(L) ? 0.2 + 0.25 * Math.max(0, Math.sin(L.swing * 40)) : 1) : drags(L) ? 0.28 : 0.8); L.swing += Math.max(-v, Math.min(v, L.want - L.swing)); if (L.swing === 0) { L.hit = fence.t; emit('gateShut', { x: o?.x ?? st.x, y: 3, z: o?.z ?? st.z }); } }      // one hung badly drags round
      const shut = !!o && L.state === 'shut' && L.swing <= 0.12; if (shut !== gateOn.has(r)) { if (shut) { gateOn.add(r); world.add(o); } else { gateOn.delete(r); world.remove(o); } }
    }
  }
  // gate(): 0 no gate yet, 1 shut, 1.5 swinging, 2 open, 3 being hung
  G.dock = C.house.dock && gateRun ? { lot: C, ...C.house.dock, gate() { const L = gateRun.leaf; return L.state === 'none' ? 0 : L.state !== 'shut' ? 3 : L.swing > 0.93 ? 2 : L.swing < 0.04 ? 1 : 1.5; }, swing(open) { gateRun.leaf.want = open ? 1 : 0; }, blocked: (x, z, r) => !world.free(x, z, r, (s) => s === lorry || s.tag === 'traffic'),
    place(d) { if (lorryOn) { world.remove(lorry); lorryOn = false; } if (d) { lorry.x = d.x; lorry.z = d.z; lorry.rot = d.h; world.add(lorry); lorryOn = true; } } } : null; if (yard !== G) yard.dock = G.dock;
  // ── The roll of page wire on the grass is something you walk round, on every page: nobody who comes to help stands in it. Knocked over or running off it is not ──
  const rolls = new Map(), loose = yard.lies = makeLooseBoxes({ world, me, fence, build: () => build });
  function rollTick() { for (const r of fence.spec.farm ? fence.runs : []) {
    if (r.gate) continue; const R = rollAt(r); let o = rolls.get(r); if (o) world.remove(o); if (!R) { rolls.delete(r); continue; } if (!o) rolls.set(r, o = { hx: 0, hz: 0, rot: 0, top: 1.9, tag: 'yardroll' });
    const s = fence.sides[r.side]; Object.assign(o, { x: s.ax + s.ux * R.s + s.nx * R.o, z: s.az + s.uz * R.s + s.nz * R.o, hx: R.r, hz: R.half, rot: -atan2(s.uz, s.ux) }); world.add(o);
  } }
  yard.step = (dt, input) => { sore -= dt; gateTick(dt); rollTick(); loose.step(); run(dt, input); shutOut(); G.goOut(dt); if (duo) G.warn(); knocks.step(dt, auger, driving(), input); knocks2?.step(dt, loader, me.on === loader && !me.hopping, input); knocks3?.step(dt, ex, me.on === ex && !me.hopping, input); };
  const offs = [on('twang', (d) => { if (d.far && fence.sides[d.side]) fence.sides[d.side].down = 9; }), on('bump', (d) => { if (d.far || !(d.v > 3) || !me.on || me.on.kind !== d.who || !rides() || me.hopping || sore > 0 || build.done || /gnome|traffic|auger|loader|yard(roll|pile|cart|ladder|post|leaf)|^ex$/.test(d.tag || '')) return; sore = 2; const off = Math.min(Math.round(build.money), Math.round(4 + d.v * 2.5)); build.money -= off; build.streak = Math.floor(build.streak * 0.35); emit('digNote', { text: `You hit ${NAMES[d.tag] || 'something'}${off ? `. That is $${off} off` : ''}` }); })];
  /** Career: this Project is put away, the next one is here. Its fence stays standing. */
  yard.dispose = () => { for (const f of offs) f(); loose.clear(); for (const r of gateOn) if (r.wall) world.remove(r.wall); gateOn.clear(); };
  /** It stays as it is for now: what was solid here goes with its picture (play/standing.js). */
  yard.clear = () => { for (const o of walled.values()) if (o) world.remove(o); walled.clear(); for (const r of gateOn) if (r.wall) world.remove(r.wall); gateOn.clear(); for (const o of rolls.values()) world.remove(o); rolls.clear(); loose.clear(); };
  return yard;
}

// fence/build.js — the running order, the money and the streak. No three.js.
//
// Each side goes: dig out, set back, rail out, mesh back, ties out. You never walk back for nothing, the big
// pull always lands on the post you started from, and you finish at the corner where the next side begins.
import { emit } from '../shared/bus.js';
import { clamp } from './passes/common.js';
import { overallQ } from './model.js'; import { GRADES, GOOD, BAD, PERFECT, SLIP, SLIP_GAP, stepOf, takeWhen } from './grade.js';
import { makeDig } from './passes/dig.js';
import { makeSet } from './passes/set.js';
import { makeRail } from './passes/rail.js';
import { makeMesh } from './passes/mesh.js';
import { makeBarb } from './passes/barb.js';
import { makeTies } from './passes/ties.js';
import { makeRings } from './passes/rings.js';
import { makeGate } from './passes/gate.js';
import { makePlate } from './passes/plate.js';
import { makePanel } from './passes/panel.js';
import { makePoolGate } from './passes/poolgate.js';
import { woodOrder } from './woodbuild.js';
import { makeWalk } from './route.js';
import { pullRev } from './around.js';
import { makeHandDig } from './passes/handdig.js';
import { makeDrive } from './passes/drive.js';
import { byMachine } from './driven.js';
import { tearOrder } from './old.js';
import { tempPass } from './passes/temp.js';
import { tempOrder, gateAgain, fallen } from './temphands.js';
import { farmOrder } from './farmbuild.js';
import { makeFGate } from './passes/farm.js';
import { slideOrder } from './passes/slide.js';

/** What a piece of work pays, by its grade (fence/grade.js). REALLY BAD costs money. */
export const payFor = (base, q) => base * GRADES[stepOf(q)].pay;
/** What doing a bad one again pays of its price. The same as a gate hung a second time. */
const AGAIN = 0.4;
const NO_ACT = { down: false, pressed: false, released: false, held: 0 };

/** What a pass is given to work with. B keeps the money and the streak of whoever is doing it. */
export function makeCtx(B, fence, shout) {
  let told = -9, slipped = -99; const now = () => fence.t ?? B.time ?? 0;
  /** Say how that went: one word, once, however many things happen in the same instant (fence/fx.js shows it, sound/ plays it). */
  /** A stretch that was taken back down (fence/passes/down.js): what was done and paid before is neither paid nor charged a second time. */
  const twice = () => { const P = B.pass, a = P?.kind === 'down' ? 2 : P?.run?.again?.[P.kind]; return a !== undefined && (a >= 2 || (P.progress || 0) <= a + 1e-6); };
  const grade = (step, when, at, run) => { const t = now(); if (Math.abs(t - told) < 0.09) return; told = t; shout('grade', run === undefined ? { step, when, ...at } : { step, when, run, ...at }); };
  /** PERFECTs in a row in one piece of work, for the new passes only (P.now, fence/now/grammar.js): the sound of each climbs. The old ones say nothing about it. */
  let runs = 0, of = null; const inRow = (step, quiet) => { const P = B.pass; if (!P?.now) return undefined; if (of !== P) { of = P; runs = 0; } if (step < PERFECT) runs = 0; else if (quiet !== true) runs++; return runs; };
  return {
    /** A hit that pays nothing by itself, or is paid later. */
    grade: (q, at) => { if (B.pass) B.pass.got = true; grade(stepOf(q), takeWhen(), at); },
    fence, emit: (t, d) => shout(t, d),
    flow: () => clamp(B.streak / 18),                       // 0..1, how well it's going right now. Speeds your hands and feet.
    kick: (k) => { B.kickNow = Math.max(B.kickNow, k); },
    /** It went wrong. why: what to say under REALLY BAD, null: say nothing (it was not a slip). */
    miss: (keep = 0.35, why = '') => {
      const w = takeWhen(); if (why === '' && B.pass?.foot && !B.pass.got) return;      // he walked up to it and has not got one yet: nothing has started, so nothing went wrong
      B.streak = Math.floor(B.streak * keep); if (why === null) return; const g = B.pass?.guide?.(), e = B.pass?.err;
      const pays = !twice() && now() - slipped > SLIP_GAP; if (pays) { slipped = now(); B.money -= SLIP; B.work = (B.work || 0) - SLIP; B.graded = (B.graded || 0) + SLIP; B.cost = (B.cost || 0) + SLIP; B.awfuls = (B.awfuls || 0) + 1; B.slips = (B.slips || 0) + 1; }
      if (g && (g.x || g.z)) { const at = { x: g.x, y: (g.y ?? 2) + 0.8, z: g.z }; grade(0, why || w || (e < 0 ? 'early' : e > 0 ? 'late' : ''), at); if (pays) shout('money', { amount: -SLIP, q: 0, streak: B.streak, ...at }); }
    },
    /** One that went down badly, done again (fence/passes/fix.js). Better than it was: 40% of its price, and it is no longer on the bad list. No better: it stays as it was, and it costs nothing. */
    mend: (old, raw, base, at) => {
      if (B.pass) B.pass.got = true; const a = stepOf(old), k = stepOf(raw); grade(k, takeWhen(), at); if (k <= a) return false; const amount = Math.max(0, payFor(base, GRADES[k].q) * AGAIN), less = (n) => { B[n] = Math.max(0, (B[n] || 0) - 1); };
      if (a <= BAD) less(a ? 'bads' : 'awfuls'); if (k === BAD) B.bads = (B.bads || 0) + 1; B.sumQ = (B.sumQ || 0) + GRADES[k].q - GRADES[a].q; B.cost = Math.max(0, (B.cost || 0) - amount); B.money += amount; if (amount) shout('money', { amount, q: GRADES[k].q, streak: B.streak, ...at }); return true;
    },
    /** Pays by the step it falls in (fence/grade.js). less: part pay, for a second try. quiet: true for one of many at once, no word. */
    hit: (raw, base, at, quiet = false, less = 1) => {
      if (B.pass) B.pass.got = true; const step = stepOf(raw), q = GRADES[step].q, when = takeWhen(), run = inRow(step, quiet); if (quiet !== true) grade(step, when, at, run);
      if (twice()) { if (q >= 0.8) B.streak = Math.min(24, B.streak + 1); else if (q < 0.5 && !quiet) B.streak = Math.floor(B.streak * 0.5); return; }
      const full = payFor(base, q), amount = full > 0 ? full * less : full; B.money += amount; B.work = (B.work || 0) + amount; if (amount < 0) B.graded = (B.graded || 0) - amount; /* work: what the grades came to, apart from tips and fines. graded: how much of that went down (play/paid.js) */ if (step <= BAD) { B.cost = (B.cost || 0) + payFor(base, GRADES[GOOD].q) - full; if (step) B.bads = (B.bads || 0) + 1; else B.awfuls = (B.awfuls || 0) + 1; } B.hits = (B.hits || 0) + 1; B.sumQ = (B.sumQ || 0) + q; B.best += payFor(base, 1);
      if (q >= 0.8) B.streak = Math.min(24, B.streak + 1); else if (q < 0.5 && !quiet) B.streak = Math.floor(B.streak * 0.5);
      shout('money', { amount, q, streak: B.streak, ...at }); if (q >= 0.93) shout('perfect', { q, streak: B.streak, quiet, ...at });
    },
  };
}
/** Wherever you are when a pass starts, its line reaches you. */
export function reach(st) { const h = st.path; if (!h) return; const L = Math.hypot(h.bx - h.ax, h.bz - h.az) || 1, ux = (h.bx - h.ax) / L, uz = (h.bz - h.az) / L, s = (st.x - h.ax) * ux + (st.z - h.az) * uz; if (s < 0) { h.ax += ux * s; h.az += uz * s; } if (s > L) { h.bx += ux * (s - L); h.bz += uz * (s - L); } }

/** free(x, z): somewhere a person fits, so he walks round the house and not through it. */
export function makeBuild(fence, { shout = emit, free = null, me } = {}) {
  const runs = fence.runs, order = tearOrder(fence);      // tear out and replace: the old fence comes down first (fence/old.js)
  for (const sd of fence.sides) {
    const rs = sd.runs.map((i) => runs[i]), work = rs.filter((r) => !r.gate);
    const drives = [false, true].filter((m) => sd.posts.some((i) => fence.posts[i].driven && byMachine(fence, fence.posts[i]) === m)).map((m) => (c) => makeDrive(c, sd, false, m));      // driven posts: any that are dug and set go first (fence/passes/drive.js)
    if (fence.spec.wood) { const a = woodOrder(fence, sd); a.splice(2, 0, ...drives); order.push(...a); continue; }      // wood: fence/woodbuild.js
    if (fence.spec.temp) { order.push(...tempOrder(fence, sd, tempPass)); continue; }      // temp fence panels: one spot after another (fence/temphands.js). The game itself takes them in any order: duo/tempwork.js
    if (fence.spec.farm) { order.push(...farmOrder(fence, sd, farmEnd)); continue; }      // farm fence: posts, line posts, braces, wire, staples, the tube gate (fence/farmbuild.js)
    order.push((c) => makeDig(c, sd, false), (c) => makeSet(c, sd, true));
    order.push(...drives);
    if (fence.spec.panel) { order.push((c) => makePlate(c, sd, false)); for (const r of rs) order.push((c) => (r.gate ? makePoolGate(c, r, false) : makePanel(c, r, false))); continue; }      // ornamental: plates on the deck, then a panel in every bay
    for (const r of work) order.push((c) => makeRail(c, r, false));
    for (const r of [...work].reverse()) order.push((c) => makeMesh(c, r, pullRev(fence, r, true)));
    for (const r of rs) if (r.leaf?.slide) order.push(...slideOrder(r)); else order.push((c) => (r.gate ? makeGate(c, r, false) : makeTies(c, r, farEnd(c, r))));
    for (const r of [...work].reverse()) order.push((c) => makeRings(c, r, ringEnd(c, r)));      // back down the side: hog rings on the bottom wire
    if (fence.spec.barb) for (const r of [...work].reverse()) order.push((c) => makeBarb(c, r, barbEnd(c, r)));
  }
  const B = { fence, pass: null, index: -1, count: order.length, money: 0, best: 0, streak: 0, time: 0, kickNow: 0, done: false, progress: 0, log: [] };
  let rest = 0, st = null, fresh = null; const walk = makeWalk(fence, free);
  /** Ties: from whichever end is the shorter walk. He comes off the pull outside the fence. */
  function farEnd(c, r) { if (!st) return false; const [a, b] = [false, true].map((v) => walk.dist(st, makeTies(c, r, v).enter(st))); r.tieQ = []; return b < a - 1; }
  function ringEnd(c, r) { if (!st) return true; const [a, b] = [false, true].map((v) => walk.dist(st, makeRings(c, r, v).enter(st))); r.ringQ = []; return b < a - 1; }
  function farmEnd(make) { if (!st) return false; const [a, b] = [false, true].map((v) => walk.dist(st, make(v).enter(st))); return b < a - 1; }
  function barbEnd(c, r) { if (!st) return false; const [a, b] = [false, true].map((v) => walk.dist(st, makeBarb(c, r, v).enter(st))); r.barb.q = []; return b < a - 1; }
  const ctx = makeCtx(B, fence, shout); ctx.me = me; ctx.walk = walk; ctx.auto = () => !!B.auto; ctx.has = (id) => (B.kit ? B.kit.has(id) : true); ctx.mixed = () => !!B.kit?.mixed; ctx.pace = (k) => (B.kit ? B.kit.pace(k) : 1); ctx.rough = (k) => B.kit?.rough?.(k) || 0; ctx.hand = (k) => B.kit?.hand?.(k) || null;      // the big tools (play/tools.js)
  const next = () => {
    B.index++;
    while (B.index < order.length) { B.pass = order[B.index](ctx); if (!B.pass.done) break; B.index++; }
    if (B.index >= order.length) { B.pass = null; B.done = fence.done = true; B.quality = overallQ(fence); B.progress = 1; const p = fence.posts[0]; shout('fenceDone', { x: p.x, y: 3, z: p.z, q: B.quality, money: B.money }); } else { fresh = B.pass; B.pass.t0 = B.time; B.pass.m0 = B.money; B.pass.b0 = B.best; rest = 0.35; }
  };
  /** Walking round to the next piece of work: nothing to press, and the camera goes along. */
  Object.defineProperty(B, 'going', { get: () => walk.long });
  /** A gate that was hung badly is taken up again, now: levelled and latched once more. Whatever was next waits its turn. */
  B.redo = (run) => { const mk = (c) => (run.leaf?.farm ? makeFGate : run.leaf?.pool ? makePoolGate : makeGate)(c, run, false), add = run.temp && !run.gate ? fallen(fence, run, tempPass).map((m) => (c) => Object.assign(m(c), { redo: true })) : run.leaf?.temp ? gateAgain(fence, run, tempPass) : [mk]; if (B.done) { B.done = fence.done = false; B.index = order.length - 1; B.pass = null; } const at = B.pass ? B.index : B.index + 1; if (run.temp && !run.gate && B.pass && order[at]) { const cur = order[at]; order[at] = (c) => Object.assign(cur(c), { redo: true }); }      // blown over: up again at once, then back to what he was doing, no E
    order.splice(at, 0, ...add); B.index = at - 1; B.pass = null; B.count = order.length; };
  /** No machine came along: this side's holes are dug by hand (on), or the machine is here again (off). Only while nobody is at it. */
  B.byHand = (on) => { const P = B.pass, o = P && { t0: P.t0, m0: P.m0, b0: P.b0 }; if (!P || (P.kind === 'handdig') === on || (P.kind !== 'dig' && P.kind !== 'handdig')) return; const N = (on ? makeHandDig : makeDig)(ctx, P.side, false); if (!N.done) B.pass = Object.assign(N, o); };
  /** Line up the first pass without starting it. */
  B.begin = () => { if (!B.pass && !B.done) next(); };
  B.update = (dt, world) => {
    fence.t = (fence.t || 0) + dt;                            // the fence's own clock: rings and wobbles die down on it
    for (const p of fence.posts) if (p.setT === undefined && p.state === 'set') p.setT = fence.t;      // when it went in: pulling the mesh on concrete that is still wet shows later (fence/aged.js)
    if (B.done) { world.player.path = null; return; }
    if (!B.pass) next();
    st = world.player; B.time += dt; B.kickNow = Math.max(0, B.kickNow - dt * 4.5);
    if (rest > 0) { rest -= dt; world = { ...world, input: { ...world.input, act: NO_ACT } }; }   // a button still down from the last pass doesn't start this one
    if (fresh) { const to = fresh === B.pass && B.pass.enter ? B.pass.enter(st) : null; if (to) walk.go(st, to); fresh = null; }
    if (walk.step(dt, st)) { B.pass.carry?.(dt, st); return; }                            // round the end or through the gate, never through the fence
    B.pass.update(dt, world); if (fence.spec.temp && B.pass.soft) world.player.path = null;
    reach(world.player);
    B.progress = (B.index + B.pass.progress) / order.length;
    if (B.pass.done) {
      const p = B.pass, q = Math.max(0, (B.money - p.m0) / Math.max(1, B.best - p.b0)); B.log.push({ kind: p.kind, side: p.side.i, secs: B.time - p.t0, money: B.money - p.m0, q });
      shout('passDone', { x: world.player.x, y: 3, z: world.player.z, kind: p.kind, q }); next();
    }
  };
  return B;
}

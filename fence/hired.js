// fence/hired.js: the hands of a hired man. He does the same steps a player does (fence/passes/), with the pretend player's eyes and hands (fence/bots.js), so what he builds is
// the same fence, seen as it goes up and graded the same way. play/gang.js says who does what and walks him there. No three.js, so dev/gang-check.mjs runs it.
//
//   const H = makeHands({ fence, man: { speed, accuracy, care }, st, seed, shout, pay })
//   jobsOf(fence, kind, side)     what can be done now: [{ id, kind, side, run | post | bay | brace | spot, cp, x, z, rev }]      leftOf(fence, kind, side)   how much of it there is at all
//   H.begin(u, st)                he takes it on: where to walk to first, [x, z]        H.step(dt)   'on', 'done', 'lost': he was moved away from it, or 'stuck'        H.stop()
// speed: his pace. accuracy: 0..1, the grades he gets. A man who is not accurate digs beside the paint, stands posts that lean and leaves bad ties: they hang there and can be done again.
import { makeCtx } from './build.js';
import { makeBot } from './bots.js';
import { stepPlayer, button, press } from './standin.js';
import { makeHandDig } from './passes/handdig.js';
import { makeSet } from './passes/set.js';
import { makeDrive } from './passes/drive.js';
import { byMachine } from './driven.js';
import { makeWalk } from './route.js';
import { makeRail } from './passes/rail.js';
import { makeMesh } from './passes/mesh.js';
import { makeTies } from './passes/ties.js';
import { makeRings } from './passes/rings.js';
import { makeStringer } from './passes/stringer.js';
import { makeBoard, bayFull } from './passes/board.js';
import { makeTops } from './passes/tops.js';
import { FARM_MAKERS as FM } from './passes/farm.js';
import { tempPass } from './passes/temp.js';
import { rowsAt } from './wood.js';
import { dugOnes, bracesOf, openBrace, farmDone, farmReady, shocks } from './farm.js';
import { clampJoints, bagJoints } from './temp.js';
import { openFor, openBare } from './temphands.js';
import { railWait } from './../duo/order.js';
import { cureWait, railGoes } from './cure.js';
import { inWay, sideClear } from './old.js';
import { pullRev } from './around.js';
import { GRADES } from './grade.js';
import { isTall } from './model.js';      // the big posts of a tall fence take a machine: a man on his own leaves them, and stands by to help
import { makeRng } from '../shared/rng.js';

const { hypot, max, min, round } = Math, clamp = (v, a = 0, b = 1) => max(a, min(b, v)), lerp = (a, b, k) => a + (b - a) * k;
/** The steps a man can be sent to, in the order a fence goes up. */
export const STEPS = ['dig', 'set', 'fset', 'drive', 'fbrace', 'rail', 'stringer', 'mesh', 'fwire', 'board', 'ties', 'fclip', 'rings', 'tops', 'fhot', 'base', 'tpanel', 'clamp', 'bag'];
export const STEP = { dig: { say: 'Dig', doing: 'Digging', one: 'hole', many: 'holes' }, set: { say: 'Set posts', doing: 'Setting posts', one: 'post', many: 'posts' }, drive: { say: 'Drive posts', doing: 'Driving posts', one: 'post', many: 'posts' }, rail: { say: 'Top rail', doing: 'Hanging the top rail', one: 'stretch', many: 'stretches' }, mesh: { say: 'Mesh', doing: 'Rolling out the mesh', one: 'stretch', many: 'stretches' }, ties: { say: 'Tie', doing: 'Tying', one: 'stretch', many: 'stretches' }, rings: { say: 'Hog rings', doing: 'Hog ringing', one: 'stretch', many: 'stretches' },
  stringer: { say: 'Stringers', doing: 'Putting the stringers up' }, board: { say: 'Boards', doing: 'Nailing boards' }, tops: { say: 'Post tops', doing: 'Cutting post tops' },
  fset: { say: 'Set wood posts', doing: 'Tamping posts' }, fbrace: { say: 'Brace the ends', doing: 'On a brace' }, fwire: { say: 'Page wire', doing: 'On the wire' }, fclip: { say: 'Staple and clip', doing: 'Stapling' }, fhot: { say: 'Hot wire', doing: 'On the hot wire' },
  base: { say: 'Bases', doing: 'Putting the bases down' }, tpanel: { say: 'Panels', doing: 'Standing panels up' }, clamp: { say: 'Clamps', doing: 'Clamping' }, bag: { say: 'Sandbags and braces', doing: 'Carrying sandbags' } };
/** Guesses. pace: the slowest and the quickest man, 1 is a good player. off: how many feet beside the paint the worst man digs, corner: of that, at a corner. stall: this many seconds without getting anywhere and he lets go of it. mix, drive: how fast he pours and drives a post, 1 is the good wheelbarrow and the gas pounder. */
export const HIRED = { pace: [0.5, 0.95], off: 1.15, corner: 0.35, lost: 1.6, mix: 0.4, drive: 0.6, stall: 50 };

const posts = (f, sd) => sd.posts.map((i) => f.posts[i]), at = (sd, s, n = 0) => [sd.ax + sd.ux * s + sd.nx * n, sd.az + sd.uz * s + sd.nz * n], along = (sd, p) => (p.x - sd.ax) * sd.ux + (p.z - sd.az) * sd.uz;
const POST = { dig: 1, set: 1, drive: 1 }, drives = (f, p) => p.driven && p.state !== 'set' && !byMachine(f, p), digs = (p) => p.state === 'mark' && !p.driven && !p.plate && !isTall(p), sets = (p) => p.ft === undefined && (p.state === 'hole' || p.state === 'post') && !p.driven && !p.plate && !isTall(p), chain = (r) => !r.gate && !r.up && !!r.rail && !!r.mesh && !r.farm;
// ── Wood, farm and temp fence: by the bay, the post, the brace, the stretch or the spot ──
// all: what there is of it on a side. over: it is done. can: it can be done now
const bays = (f, sd) => sd.runs.flatMap((i) => (f.runs[i].wood ? f.runs[i].bays.map((id, j) => ({ run: f.runs[i], bay: f.bays[id], j })) : [])), strung = (f, b) => (b.ws?.length || 0) >= rowsAt(f.spec).length, wires = (f, sd) => sd.runs.map((i) => ({ run: f.runs[i] })).filter((o) => o.run.farm), farmed = (kind) => ({ farm: true, all: wires, over: (f, o) => farmDone(f, { kind, run: o.run }), can: (f, o) => farmReady(f, { kind, run: o.run }) });
const panels = (f, sd) => sd.runs.flatMap((i) => (f.runs[i].temp ? f.runs[i].bays.map((id) => ({ bay: f.bays[id] })) : [])), at0 = (f, sd, ids) => ids.map((p) => ({ post: p })), spots = (f, k) => (k === 'tpanel' ? [...openFor(f, 'panel'), ...openBare(f).filter((S) => S.bay)] : k === 'base' ? openFor(f, 'posts') : k === 'clamp' ? openFor(f, 'mesh') : [...openFor(f, 'concrete'), ...openFor(f, 'pipe')]);
const MORE = {
  stringer: { all: bays, over: (f, o) => strung(f, o.bay), can: (f, o) => o.run.posts.every((i) => f.posts[i].state === 'set') },
  board: { all: bays, over: (f, o) => bayFull(o.bay), can: (f, o) => strung(f, o.bay) },
  tops: { all: (f, sd) => at0(f, sd, posts(f, sd)), over: (f, o) => !!o.post.wcut, can: (f, o) => o.post.state === 'set' && f.sides.every((s) => !s.posts.includes(o.post.id) || s.runs.every((i) => f.runs[i].gate || f.runs[i].wood.bd)) },
  fset: { farm: true, all: (f, sd) => at0(f, sd, dugOnes(f, sd)), over: (f, o) => o.post.state === 'set', can: (f, o) => o.post.state === 'hole' || o.post.state === 'post' },
  fbrace: { farm: true, all: (f, sd) => bracesOf(f, sd).map((brace) => ({ brace })), over: (f, o) => !openBrace(o.brace), can: (f, o) => f.posts[o.brace.a].state === 'set' && f.posts[o.brace.b].state === 'set' },
  fwire: farmed('fwire'), fclip: farmed('fclip'), fhot: { ...farmed('fhot'), all: (f, sd) => (f.spec.hot ? wires(f, sd) : []) },
  base: { temp: true, all: (f, sd) => at0(f, sd, posts(f, sd)), over: (f, o) => o.post.state === 'set' }, tpanel: { temp: true, all: panels, over: (f, o) => o.bay.pan === 1 }, clamp: { temp: true, all: (f, sd) => at0(f, sd, clampJoints(f, sd)), over: (f, o) => o.post.cl === 1 }, bag: { temp: true, all: (f, sd) => at0(f, sd, bagJoints(f, sd)), over: (f, o) => o.post.bag === 1 || o.post.br === 1 },
};
MORE.fwire.can = (f, o) => farmReady(f, { kind: 'fwire', run: o.run }) && !f.braces.some((b) => b.run === o.run.id && b.state === 'none');      // an end without its brace goes over: he waits for it
/** What can be done now of one of those. */
function moreOf(f, kind, sides) {
  const M = MORE[kind], L = [], had = new Set(), put = (sd, o, id, cp, x, z, rev = false, begun = false) => { if (had.has(id)) return; had.add(id); L.push({ id: `${kind}:${id}`, kind, side: sd, cp, x, z, rev, begun, ...o }); };
  if (M.temp) { for (const S of spots(f, kind)) { const sd = sides.find((s) => (S.post ? s.posts.includes(S.post.id) : S.side === s)); if (sd) put(sd, { spot: S, run: S.run }, S.key, S.id, S.mx, S.mz); } return L; }
  if (M.farm && f.live && shocks(kind)) return L;
  for (const sd of sides) {
    if (f.old && !sideClear(f.old, sd.i)) continue; for (const o of M.all(f, sd)) {
      if (M.over(f, o) || !M.can(f, o)) continue; const { run: r, bay: b, post: p, brace: c } = o; if (r && cureWait(f, r, kind)) continue;
      if (b) { const [x, z] = at(sd, r.s0 + (r.at[o.j] + r.at[o.j + 1]) / 2), some = kind === 'board' ? b.wb?.some((v, i) => i % 3 === 0 && v !== 99) : b.ws?.length > 0; put(sd, o, `b${b.i}`, 1000 + b.i, x, z, !!some && (kind === 'board' ? b.wb[0] === 99 : b.wf === 1), !!some); }
      else if (p) put(sd, o, p.id, p.id, p.x, p.z); else if (c) { const A = f.posts[c.a], Z = f.posts[c.b]; put(sd, o, `c${c.i}`, 2000 + f.braces.indexOf(c), (A.x + Z.x) / 2, (A.z + Z.z) / 2, false, c.state !== 'none'); }
      else { const begun = kind === 'fwire' ? (r.mesh.state === 'none' ? null : r.mesh.from === 1) : null; for (const rev of begun !== null ? [begun] : [false, true]) { const [x, z] = at(sd, r.s0 + (rev ? r.len : 0)); L.push({ id: `${kind}:r${r.id}`, kind, side: sd, run: r, cp: -1, rev, x, z, begun: begun !== null }); } }
    }
  } return L;
}
/** Which steps this fence has at all. */
const has = (f, k) => (MORE[k].temp ? !!f.spec.temp : MORE[k].farm ? !!f.spec.farm : !!f.spec.wood);
export const stepsOf = (f) => STEPS.filter((k) => (MORE[k] ? has(f, k) && f.sides.some((s) => MORE[k].all(f, s).length) : f.spec.temp ? false : k === 'drive' ? f.posts.some((p) => p.driven && !byMachine(f, p)) : k === 'dig' || k === 'set' ? f.posts.some((p) => !p.driven && !p.plate && (k === 'dig' || p.ft === undefined)) : f.runs.some(chain)));
const over = { rail: (r) => !!r.rail.fin, mesh: (r) => r.mesh.state === 'tight', ties: (r) => !!r.tied, rings: (r) => !!r.ringed };
/** How many are left of a step on a side (or on all of them: side null), ready or not. A corner post is counted once. */
export function leftOf(f, kind, side = null) {
  const S = side ? [side] : f.sides; if (MORE[kind]) return !has(f, kind) ? 0 : new Set(S.flatMap((s) => MORE[kind].all(f, s).filter((o) => !MORE[kind].over(f, o)).map((o) => o.bay || o.post || o.brace || o.run))).size; if (f.spec.temp) return 0; if (kind === 'dig') return new Set(S.flatMap((s) => posts(f, s).filter(digs))).size; if (kind === 'set') return new Set(S.flatMap((s) => posts(f, s).filter((p) => digs(p) || sets(p)))).size;
  if (kind === 'drive') return new Set(S.flatMap((s) => posts(f, s).filter((p) => drives(f, p)))).size;
  return S.flatMap((s) => s.runs.map((i) => f.runs[i])).filter((r) => chain(r) && !over[kind](r)).length;
}
/** Everything he could start on now. Nothing that waits for something else, and nothing on a stretch that was taken down to let the machine through: that is for a player. */
export function jobsOf(f, kind, side = null) {
  if (MORE[kind] ? !has(f, kind) : f.spec.temp) return []; if (MORE[kind]) return moreOf(f, kind, side ? [side] : f.sides); const L = [], had = new Set(), stood = (r) => r.posts.every((i) => f.posts[i].state === 'set');
  for (const sd of side ? [side] : f.sides) {
    if (POST[kind]) { for (const p of posts(f, sd)) if (!had.has(p) && (kind === 'set' ? sets(p) : (kind === 'dig' ? digs(p) : drives(f, p)) && !(f.old && inWay(f.old, p.mx, p.mz)))) { had.add(p); const x = kind === 'set' ? p.x : p.mx, z = kind === 'set' ? p.z : p.mz; L.push({ id: `${kind}:${p.id}`, kind, side: sd, post: p, cp: p.id, x, z }); } continue; }
    if (f.old && !sideClear(f.old, sd.i)) continue;
    for (const i of sd.runs) {
      const r = f.runs[i]; if (!chain(r) || r.dn || over[kind](r) || cureWait(f, r, kind)) continue; if (kind === 'rail' ? railWait(f, r) : kind === 'mesh' ? !r.rail.fin || !stood(r) : kind === 'ties' ? r.mesh.state !== 'tight' : !r.tied) continue;
      const M = r.mesh, begun = kind === 'rail' ? (r.rail.done?.length ? !!r.rail.rev : null) : kind === 'mesh' ? (M.state !== 'none' ? M.from === 1 : null) : kind === 'ties' ? (r.tieQ?.length ? !!r.tieRev : null) : r.ringQ?.length ? !!r.ringRev : null;
      for (const rev of begun !== null ? [begun] : kind === 'mesh' ? [...new Set([pullRev(f, r, false), pullRev(f, r, true)])] : [false, true]) { if (kind === 'rail' && !railGoes(f, r, rev)) continue; const [x, z] = at(sd, r.s0 + (rev ? r.len : 0)); L.push({ id: `${kind}:r${r.id}`, kind, side: sd, run: r, cp: -1, rev, x, z, begun: begun !== null }); }
    }
  } return L;
}

/** The pretend player with this man's hands: the three in fence/bots.js and what lies between them. */
function handsOf(a) { const A = { lag: 0.17, hand: 0.035, steer: 1, dead: 0.5, shy: 0.74, late: 0, pour: 0.02 }, Z = { lag: 0.42, hand: 0.2, steer: 0.45, dead: 3.6, shy: 9, late: 0.1, pour: 0.26 }, k = (1 - clamp(a)) ** 0.65; return Object.fromEntries(Object.keys(A).map((n) => [n, lerp(A[n], Z[n], k)])); }

export function makeHands({ fence: f, man, st, free = null, seed = 1, shout = () => {}, pay = () => {}, used = null }) {
  const R = makeRng((seed * 131 + 17) >>> 0), acc = clamp(man.accuracy), name = acc > 0.66 ? 'good' : acc > 0.33 ? 'sloppy' : 'bad', think = makeBot(name, seed + 3, handsOf(acc)), pace = lerp(...HIRED.pace, clamp(man.speed)), act = button(), alt = button(), use = button();
  const B = { fence: f, pass: null, money: 0, best: 0, streak: 0, time: 0, kickNow: 0 }, KEEP = ['money', 'work', 'best', 'cost', 'graded', 'bads', 'awfuls', 'slips', 'hits', 'sumQ'], ctx = makeCtx(B, f, (t, d) => { if (!QUIET.has(t)) shout(t, d); });
  // his money is counted apart and handed over, so his slips never break a player's streak
  const hit = ctx.hit; ctx.foot = () => false; ctx.auto = () => true; ctx.used = used; ctx.help = () => 0; ctx.has = () => true; ctx.pace = (k) => (k === 'set' ? HIRED.mix : k === 'drive' ? HIRED.drive : 1); ctx.kick = () => {}; ctx.grade = () => {}; const walk = ctx.walk = makeWalk(f, free), STILL = { mx: 0, my: 0 };      // walk: to the ladder and back, round the fence
  let u = null, was = null, own = null, idle = 0, at1 = '';
  /** By hand every hole is as good as the last (play/toolrules.js), so how he digs is worked out here: beside the paint, a bit too shallow in his care. */
  ctx.hit = (q, ...a) => { if (B.pass?.kind === 'handdig') { const p = u.post, k = own; p.digQ = p.q = k; if (p.hole) p.hole.q = k; return hit(k, ...a); } return hit(q, ...a); };
  const bank = () => { const d = {}; let any = false; for (const k of KEEP) { const v = B[k] || 0; if (v) { d[k] = v; any = true; } B[k] = 0; } if (any) pay(d); };
  /** Where his line is, when he is not on it (he went to get the ladder): he walks there. */
  const off = (h) => { if (!h) return null; const L = hypot(h.bx - h.ax, h.bz - h.az) || 1, ux = (h.bx - h.ax) / L, uz = (h.bz - h.az) / L, s = clamp((st.x - h.ax) * ux + (st.z - h.az) * uz, 0, L), x = h.ax + ux * s - uz * (h.side || 0), z = h.az + uz * s + ux * (h.side || 0); return hypot(x - st.x, z - st.z) > 3.5 ? [x, z] : null; };
  const H = {
    get unit() { return u; }, get pass() { return B.pass; }, pace,
    begin(unit) {
      u = unit; was = null; idle = 0; at1 = ''; const { kind, side, run, post } = u; f.t ??= 0;
      if (kind === 'dig') {
        if (!post.hole?.part && !post.hole) { const k = (post.terminal ? HIRED.corner : 1) * HIRED.off * (1 - acc) ** 1.5 * R.range(0.35, 1), h = R.range(0, 6.283); post.hole = { x: post.mx + Math.sin(h) * k, z: post.mz + Math.cos(h) * k, depth: 0, lean: 0, wide: 0, pile: 0, open: false, part: true, pl: 0, ml: 0, bites: 0, spot: 0 }; }
        own = GRADES[clamp(round(4 * acc + R.range(-1, 0.75)), 0, 4)].q; B.pass = makeHandDig(ctx, side, post, (p) => p === post); return B.pass.enter(st);
      }
      if (kind === 'set') { if (post.state === 'post') post.drop = 0; const s = along(side, post), rev = s < 3; B.pass = makeSet(ctx, side, rev, { taken: (p) => p !== post, first: () => post, more: () => false, limit: () => side.len }); const L = B.pass.lane, ok = (d) => !f.freeAt || f.freeAt(...L.at(L.ofPost(post) - 2.3, d * 2.1)); if (!ok(L.st) && ok(-L.st)) L.st = -L.st; return L.at(L.ofPost(post) - 2.6, L.st * 2.1); }
      if (kind === 'drive') { ctx.aim = { post }; B.pass = makeDrive(ctx, side, false, false); ctx.aim = null; return B.pass.enter(st); }
      if (MORE[kind]) {
        if (u.spot) B.pass = tempPass(ctx, u.spot); else { ctx.aim = u.bay ? { bay: u.bay } : post ? { post } : u.brace ? { brace: u.brace } : null; B.pass = kind === 'stringer' ? makeStringer(ctx, run, u.rev) : kind === 'board' ? makeBoard(ctx, run, u.rev, { from: u.j, to: u.j + 1 }) : kind === 'tops' ? makeTops(ctx, side, false) : run ? FM[kind](ctx, run, u.rev) : FM[kind](ctx, side); ctx.aim = null; }
        return B.pass.enter(st);
      }
      B.pass = (kind === 'rail' ? makeRail : kind === 'mesh' ? makeMesh : kind === 'ties' ? makeTies : makeRings)(ctx, run, u.rev); return B.pass.enter(st);
    },
    step(dt) {
      const P = B.pass; if (!P) return 'done'; if (was && hypot(st.x - was[0], st.z - was[1]) > HIRED.lost) { H.stop(); return 'lost'; } const d = dt * pace;
      if (walk.step(d, st)) { P.carry?.(d, st); stepPlayer(st, STILL, d); was = [st.x, st.z]; if ((idle += dt) > HIRED.stall) { H.stop(); return 'stuck'; } return 'on'; }
      if (u.kind === 'set' && P.post && u.post.state === 'set') { P.done = true; } st.mode = 'walk'; st.step ||= 0; st.facing ??= 0; B.time += d; const o = P.done ? null : think(d, B, st), I = { mx: o?.mx || 0, my: o?.my ?? 0, act: press(act, !!o?.act, d), alt: press(alt, !!o?.alt, d), use: press(use, false, d) };
      if (u.kind === 'fwire' && P.phase === 'pick') { P.way = 0; I.mx = 0; I.act = { down: true, pressed: true, released: false, held: 0 }; } if (u.kind === 'fbrace') I.alt = NO;      // by hand, with the come-along, and he leaves no brace off
      if (!P.done) { P.update(d, { input: I, player: st, auger: null }); const to = off(st.path); if (to) walk.go(st, to); if (!walk.on) stepPlayer(st, I, d); } was = [st.x, st.z]; st.vx = st.vz = 0; bank();
      if (P.done) { H.stop(); return 'done'; } const now = `${P.phase}${P.progress}${P.k ?? ''}${B.work}`; if (now !== at1) { at1 = now; idle = 0; } else if ((idle += dt) > HIRED.stall) { H.stop(); return 'stuck'; } return 'on';
    },
    /** Hands off: it stays as it is, and anybody can carry on with it. */
    stop() { const P = B.pass; if (P && u?.kind === 'dig') P.pause(); if (P && u?.kind === 'mesh') { const r = u.run, e = f.posts[r.posts[r.mesh.from === 1 ? 0 : r.posts.length - 1]]; if (e.pull) e.pull = null; r.mesh.tremble = 0; } if (P && MORE[u?.kind]) { if (typeof P.quit === 'function') P.quit(); P.pause?.(); if (u.kind === 'fwire') { for (const i of u.run.posts) f.posts[i].pull = null; u.run.mesh.tremble = 0; } } B.pass = null; was = null; walk.stop(); bank(); Object.assign(st, { up: 0, back: 0, rung: 0, path: null, pose: 'idle', carry: null, facing: 0, speed: 0 }); press(act, false, 0); },
  };
  return H;
}
const NO = { down: false, pressed: false, released: false, held: 0 };
/** What is only meant for whoever plays: the words over the work, the money, the notes. */
const QUIET = new Set(['grade', 'money', 'perfect', 'digNote', 'passDone', 'fling']);

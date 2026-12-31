// duo/work.js — the work on one fence, for one person or for two. No fixed order for a person, only for the fence: a hole before
// a post, posts before the rail, rail before the mesh, mesh before the ties (the whole list, in plain words: duo/order.js). You walk
// up to any part of it and E offers what can be done there now. The plan is only a suggestion: the nearest thing that can be done.
// With two of you, you each say which one you are at and the other one leaves it alone. Nobody waits for an answer: you start at
// once, and if you both reached for the same thing the friend lets go of it. No three.js.
//
// You do all the walking (duo/points.js): Space at a spot takes hold of you for the last couple of feet, that one thing gets done, and it lets
// go. B.auto (pages and players that play themselves) and B.rails (the older checks) still get walked from one to the next.
import { makeCtx, reach } from '../fence/build.js';
import { E as EP, mine as myE, startChoice } from '../shared/press.js';
import { overallQ, nearestMark } from '../fence/model.js';
import { makeDig } from '../fence/passes/dig.js';
import { makeSet } from '../fence/passes/set.js';
import { makeRail } from '../fence/passes/rail.js';
import { makeMesh } from '../fence/passes/mesh.js';
import { makeBarb } from '../fence/passes/barb.js';
import { makeTies } from '../fence/passes/ties.js';
import { makeRings, RING_GAP } from '../fence/passes/rings.js';
import { makeGate } from '../fence/passes/gate.js';
import { makePlate } from '../fence/passes/plate.js';
import { makePanel } from '../fence/passes/panel.js';
import { makePoolGate } from '../fence/passes/poolgate.js';
import { makeWalk, walls, blocked } from '../fence/route.js';
import { makeAround, pullRev } from '../fence/around.js';
import { makeFling, flingOf } from '../fence/passes/fling.js';
import { LANE } from '../fence/now/dials.js'; import { beatOn } from '../fence/now/grammar.js'; import { NOW_NAMES } from '../fence/vary.js'; import { vary } from '../play/groove.js';
import { makeWoodWork, WOOD_THE, WOOD_WORDS, WOOD_DOING } from './woodwork.js';
import { makeDriveWork, DRIVE_THE, DRIVE_WORDS, DRIVE_DOING, DRIVE_KIND } from './drivework.js';
import { makeDrive } from '../fence/passes/drive.js';
import { anyDriven } from '../fence/driven.js';
import { tearTasks } from './tearwork.js';
import { sideClear, inWay, IN_WAY_SAY, TEAR_THE, TEAR_START, TEAR_DOING } from '../fence/old.js';
import { TEMP_KIND, TEMP_WORDS, TEMP_THE, TEMP_DOING, tempTasks, tDone, tReady, tempMoved, makeTempWork } from './tempwork.js';
import { FARM_KIND, FARM_WORDS, FARM_THE, FARM_DOING, farmTasks, fDone, fReady, farmSpot, farmRev, farmBegin, farmMoved, farmHelp, farmTell, plugTasks, isPlug, lineAt } from './farmwork.js';
import { shocks } from '../fence/farm.js';
import { makeFGate } from '../fence/passes/farm.js';
import { fallStep } from '../fence/passes/pull.js';
import { makeHandDig } from '../fence/passes/handdig.js';
import { makeFix } from '../fence/passes/fix.js';
import { makeDown, isUp, isDown, halfDown } from '../fence/passes/down.js';
import { why, board, part, railWait } from './order.js';
import { cureWait } from '../fence/cure.js';
import { tallWait, tallStep, strong, BIG, FROM_LIFT } from '../fence/tall.js';
import { isTall, faceOf, lowOf } from '../fence/model.js';
import { byMachine } from '../fence/driven.js';
import { undriven, mastTip, rigOver } from '../fence/passes/drive.js';
import { makePoints, PIECES, REACH, STAY } from './points.js';
import { KINDS as SLIDE_KIND, S_WORDS, S_THE, S_DOING, isSlide, slideWhy, slideDone, slideMoved, slideSpots } from '../fence/slide.js';
import { slidePass } from '../fence/passes/slide.js';

const { hypot, abs, max, min } = Math, NO_ACT = { down: false, pressed: false, released: false, held: 0 }, NEAR = 11, STALL = 15, MOST = 6;
const THE = { dig: 'the digging', set: 'the posts', rail: 'the rail', mesh: 'the mesh', ties: 'the ties', rings: 'the hog rings', barb: 'the barbed wire', gate: 'the gate', plate: 'the posts on the deck', panel: 'the panels' };
export const WORDS = { dig: 'Dig', set: 'Set the posts', rail: 'Hang the top rail', mesh: 'Roll out the mesh', ties: 'Tie the mesh', rings: 'Hog ring the bottom wire', barb: 'String the barbed wire', gate: 'Hang the gate', plate: 'Bolt the posts to the deck', panel: 'Put the panels in' };
THE.fix = 'a bad one'; WORDS.fix = 'Do this one again';      // fence/passes/fix.js
THE.down = 'taking a stretch down'; WORDS.down = 'Take this stretch down to let the machine through';      // fence/passes/down.js
Object.assign(THE, WOOD_THE); Object.assign(WORDS, WOOD_WORDS);
const DOING = { fix: 'putting a bad one right', dig: 'digging', down: 'taking a stretch down', set: 'setting posts', rail: 'on the rail', mesh: 'on the mesh', ties: 'tying', rings: 'on the hog rings', barb: 'on the barbed wire', gate: 'hanging the gate', plate: 'bolting posts to the deck', panel: 'on the panels' };
Object.assign(THE, TEAR_THE); Object.assign(WORDS, TEAR_START); Object.assign(DOING, TEAR_DOING);      // tear out and replace: fence/old.js
Object.assign(THE, DRIVE_THE); Object.assign(WORDS, DRIVE_WORDS); Object.assign(DOING, DRIVE_DOING);      // driven line posts: duo/drivework.js
Object.assign(THE, TEMP_THE); Object.assign(WORDS, TEMP_WORDS); Object.assign(DOING, TEMP_DOING);      // temp fence panels: duo/tempwork.js
Object.assign(THE, S_THE); Object.assign(WORDS, S_WORDS); Object.assign(DOING, S_DOING);      // a slide gate: fence/slide.js
Object.assign(THE, FARM_THE); Object.assign(WORDS, FARM_WORDS); Object.assign(DOING, FARM_DOING);      // farm fence: duo/farmwork.js

/**
 * hand: { st, onAuger, onPound, hopping }   you. onAuger: he sits on a machine that digs. onPound: he sits on the one that wears the post pounder, and that is what starts and stops driving posts with it.  auger: the machine.  pal: what the other one last said, { on, c, w, cp, ph, mode, x, z, hp, name }.
 * boss: the host. When both reach for the same thing, the host keeps it.
 * With more than two of you: no is your number (0 the host) and the lower one keeps it; pal is then the one you work with, and others() the rest, each like pal.
 */
const NOBODY = [];
export function makeWork({ fence, hand, auger: auger0, pal, boss, shout, free = null, no = boss ? 0 : 1, others = () => NOBODY }) {
  // the machine that digs is whichever one somebody is on: the auger, the mini excavator, or the skid steer while it has its auger on
  const rig = () => hand.rig?.() || auger0, DIG = (m) => m === 'auger' || (m === 'ex' && !fence.rigs) || ((m === 'loader' || m === 'ex') && !!fence.rigs?.().some((r) => r.kind === m && r.digs)), CALL = { auger: 'auger', ex: 'mini excavator', loader: 'skid steer' }, NM = () => CALL[DIG(hand.st.near) ? hand.st.near : rig().kind] || 'auger', NMB = () => NM()[0].toUpperCase() + NM().slice(1);
  const st = hand.st, tasks = [], walk = makeWalk(fence, free), ways = new Map(), around = makeAround(fence, () => fence.rigs?.() || [auger0]); let t = 0, rest = 0, again = 0, hush = 0, hurt = false, shy = null, back = null, leaving = false, waved = false;
  Object.assign(DOING, WOOD_DOING); const WD = fence.spec.wood ? makeWoodWork(fence) : null, wk = (q) => !!WD && (q.kind === 'stringer' || q.kind === 'board' || q.kind === 'tops');      // wood: duo/woodwork.js
  /** Nothing here to dig with (B.hands, Career), or the new fence shuts the machine out of that side (B.cut, play/yard.js): the holes are dug by hand, and that starts at the line like all the other work. */
  /** Both reached for it: does it stay mine? m: the other one, a player or a hired man. */
  const mine1 = (m = pal) => (m.n === undefined || m.hired ? boss : no < m.n);
  const byH = (q) => q.kind === 'dig' && (!!B.hands || (!hand.onAuger && !!B.cut?.has(q.side.i))), DG = (q) => q.kind === 'dig' && !byH(q), kindOf = (q) => (byH(q) ? 'handdig' : q.kind);
  /** Nothing here to dig with, and all that is left to dig on this side are big posts: those take a machine with an auger (fence/passes/handdig.js), so nobody is sent there with a bar. */
  const bigOnly = (q) => !B.auto && !!B.hands && q.kind === 'dig' && !posts(q.side.posts).some((p) => p.state === 'mark' && !isTall(p));
  const say = (k, q = null) => (q && byH(q) ? (bigOnly(q) ? WORDS.dig : 'Dig the holes by hand') : DRIVE_KIND.has(k) ? DW.say(k) : k === 'gate' && q?.run && isSlide(q.run) ? 'Level the gate and roll it' : (k === 'rail' || k === 'rings') && beatOn && vary.on && !q?.run?.up ? NOW_NAMES[k] : WORDS[k]), lower = (w) => w[0].toLowerCase() + w.slice(1);
  const DW = anyDriven(fence) || !(fence.spec.temp || fence.spec.farm) ? makeDriveWork(fence) : null;      // driven posts, and a post held plumb for somebody: duo/drivework.js
  tearTasks(fence, tasks, { pal, others, st });      // tear out and replace: duo/tearwork.js
  for (const sd of fence.sides) {
    const add = (kind, run = null) => tasks.push({ id: `${kind}${run ? run.id : sd.i}`, kind, side: sd, run, n: tasks.length }); if (fence.spec.temp) { tempTasks(fence, sd, add); continue; } if (fence.spec.farm) { farmTasks(fence, sd, add); continue; } if (!sd.posts.every((i) => fence.posts[i].driven || fence.posts[i].plate)) { add('dig'); add('set'); } for (const k of DRIVE_KIND) if (DW?.any(sd, k)) add(k); if (sd.posts.some((i) => fence.posts[i].plate)) add('plate');
    if (WD) { WD.add(sd, tasks); continue; } const rs = sd.runs.map((i) => fence.runs[i]), work = rs.filter((r) => !r.gate); for (const k of fence.spec.panel ? ['panel'] : fence.spec.barb ? ['rail', 'mesh', 'ties', 'rings', 'barb'] : ['rail', 'mesh', 'ties', 'rings']) for (const r of work) if (!r.up) add(k, r); for (const r of rs) if (r.gate) { if (isSlide(r)) for (const k of SLIDE_KIND) add(k, r); add('gate', r); } if (fence.tall) for (let u = 1; u < fence.tall; u++) for (const k of ['rail', 'mesh', 'ties', 'rings']) for (const r of work) if (r.up === u) add(k, r);
  }
  const PL = plugTasks(fence, tasks.length); if (PL) tasks.push(PL.plug); let lit = fence.live || 0;      // the hot wire's plug: the very last thing on a farm fence that has one (duo/farmwork.js)
  // A finished stretch taken back down, so a machine that was fenced out can come through: never on the list of work and never suggested, only offered at a stretch that would help (B.open, play/yard.js), one at a time
  const downs = fence.spec.temp ? [] : fence.runs.filter((r) => !r.gate && !(r.tiers > 1)).map((r, i) => ({ id: `down${r.id}`, kind: 'down', side: fence.sides[r.side], run: r, n: tasks.length + i })), had = (r) => { const h = {}; for (const q of tasks) if (q.run === r && !q.tear && q.kind !== 'gate') h[q.kind] = max(h[q.kind] || 0, done(q) ? 2 : part(fence, q, done) || 0); return h; };
  /** He pushed the machine with the post pounder against this stretch, and it still has posts to drive (fence/passes/drive.js shoves). A stretch with only its rail on counts too. */
  const rigWants = (r) => !!fence.rigOpen?.has(r.id) && fence.posts.some((p) => p.state !== 'set' && byMachine(fence, p));
  const mayDown = (r) => (isUp(r) ? ((!!B.open?.has(r.id) && fence.sides.some((s) => B.cut?.has(s.i) && s.posts.some((i) => fence.posts[i].state === 'mark'))) || rigWants(r)) && !fence.runs.some((k) => k !== r && isDown(k)) : (!r.dn && rigWants(r) && !!r.rail?.sticks.some((s) => s.home)) || halfDown(r) && (r.mesh?.state !== 'none' || !!r.rail?.sticks.some((s) => s.home)) || (halfDown(r) && !!r.panel && r.bays.some((i) => fence.bays[i].pan > 0 || fence.bays[i].ws?.length || fence.bays[i].wb?.length)));
  /** The bad ones that are still there, side by side: never on the list of work, only offered where he points (fence/bad.js). */
  const fixes = fence.spec.temp ? [] : fence.sides.map((sd) => ({ id: `fix${sd.i}`, kind: 'fix', side: sd, run: null, n: tasks.length + 100 + sd.i }));
  const by = new Map([...tasks, ...fixes, ...downs, ...(PL ? [PL.pull] : [])].map((q) => [q.id, q])), posts = (a) => a.map((i) => fence.posts[i]);
  const B = { fence, pass: null, plan: null, money: 0, best: 0, streak: 0, time: 0, kickNow: 0, done: false, progress: 0, log: [], quality: 0, tasks, help: false, need: null, onBegin: null, lacking: null, hands: false, bd: null, /** The finished stretches that keep the machine from holes that are left: run ids (play/yard.js). */ open: null }, ctx = B.ctx = makeCtx(B, fence, shout); ctx.me = no; /* whose groove it is (play/groove.js) */ ctx.help = () => ((pal.on && pal.hp) || others().some((m) => m.hp && m.hw === no) ? 1 : 0) || (TW ? TW.helped() : fence.spec.farm ? farmHelp([pal, ...others()], st, B.pass) : 0); ctx.walk = walk; ctx.aim = null; ctx.foot = () => foot(); ctx.auto = () => !!B.auto; ctx.has = (id) => (B.kit ? B.kit.has(id) : true); ctx.mixed = () => !!B.kit?.mixed; ctx.pace = (k) => (B.kit ? B.kit.pace(k) : 1); ctx.water = () => B.kit?.water?.() ?? true; ctx.rough = (k) => B.kit?.rough?.(k) || 0; ctx.hand = (k) => B.kit?.hand?.(k) || null; ctx.tool = (id) => B.kit?.tool?.(id) || null; ctx.slow = (id, p) => B.kit?.slow?.(id, p);
  /** A big post of a tall fence: is there something, or somebody, at the hole to stand it up with? */
  ctx.lifter = (p) => !!B.auto || (fence.rigs?.() || []).some((m) => strong(m.kind) && hypot(m.state.x - p.x, m.state.z - p.z) < BIG.near) || mates().some((m) => hypot(m.x - p.x, m.z - p.z) < BIG.man);
  /** How many of the others stand close enough to a post to steady what hangs there: a player or a hired man. */
  ctx.hands = (p, far) => mates().filter((m) => hypot(m.x - p.x, m.z - p.z) < far).length;
  /** The lift he stands on, when it is up: { stop, up, moving, x, z, h } or null (actors/lift.js). Work over the first height is done from it, and only from it. */
  const aloft = () => { const l = fence.tall ? hand.lift?.() : null; return l && l.stop > 0 ? l : null; }, offLine = (q, l) => { const sd = q.side, r = q.run, k = max(r.s0, min(r.s0 + r.len, (l.x - sd.ax) * sd.ux + (l.z - sd.az) * sd.uz)); return hypot(sd.ax + sd.ux * k - l.x, sd.az + sd.uz * k - l.z); }, upTo = (q, l) => !!l && l.stop === q.run.up && !l.moving && offLine(q, l) < BIG.reach, GH = {};

  // ── Your own two feet ──
  /** You walk, and Space takes hold at a spot. */
  const foot = () => !B.auto && !B.rails && !TW, sum = new Map();
  const PT = makePoints({ fence, st, rev: (q) => WD?.rev(q) ?? null, holes: (q) => holes(q), marks: (q) => posts(q.side.posts).filter((p) => p.state === 'mark' && open2(p)), clear: (p) => open1(p), quiet: (r) => !mates().some((m) => m.w && by.get(m.c)?.run === r) });
  const FT = (q) => !!q && foot() && !DG(q) && !!PT.kinds[kindOf(q)], piece = (q) => FT(q) && PIECES.has(kindOf(q));
  /** The spots of one piece of work that nobody else has hold of. */
  let now = { t: -1, by: null }, keep = null, okay = null; const pts = (q) => { if (now.t !== t) now = { t, by: new Map() }; const m = now; if (!m.by.has(q)) m.by.set(q, PT.of(q, kindOf(q)).filter((o) => !(pal.on && !out && pal.w && o.cp !== undefined && pal.cp === o.cp) && !(o.cp >= 0 && (B.hired?.some((m) => m.cp === o.cp) || others().some((m) => m.w && m.cp === o.cp))) && !(q.run?.up && !B.auto && !upTo(q, aloft())))); return m.by.get(q); };
  /** From the lift: the work gets somebody who stands on the ground beside it, as far down the line as the lift is, so it is the same work as on the ground. */
  const stand1 = (P, l) => { const L = P.lane, s = L.along(l), own = P.kind === 'mesh' && (P.phase !== 'roll' || !P.on), sg = (l.x - L.ox) * L.rx + (l.z - L.oz) * L.rz < 0 ? -1 : 1; if (!own || GH.of !== P) { const [x, z] = L.at(s, P.row ?? sg * 2); GH.x = x; GH.z = z; } Object.assign(GH, { of: P, mode: 'walk', heading: Math.atan2(-L.ux, -L.uz), speed: Math.abs(st.speed || 0) }); };
  const nearPt = (q, a = st) => { let b = null, bd = 1e9; for (const o of pts(q)) { const d = hypot(o.x - a.x, o.z - a.z); if (d < bd) { bd = d; b = o; } } return b; };

  const TW = fence.spec.temp ? makeTempWork({ fence, hand, pal, others, B, ctx, tasks, shout }) : null;      // temp fence: what is in your hands decides the job

  // ── What the fence says ──
  const done = (q) => { if (q.kind === 'fix') return !pts(q).length; if (q.kind === 'down') return !mayDown(q.run); if (q.tear) return q.tear.done(); if (wk(q)) return WD.done(q); const r = q.run; if (SLIDE_KIND.has(q.kind)) return slideDone(fence, r, q.kind); if (TEMP_KIND.has(q.kind)) return tDone(fence, q); if (FARM_KIND.has(q.kind)) return fDone(fence, q); switch (q.kind) { case 'dig': return posts(q.side.posts).every((p) => p.state !== 'mark'); case 'set': return posts(q.side.posts).every((p) => p.state === 'set' || p.driven); case 'drive': case 'drivem': return DW.done(q); case 'rail': return !!r.rail.fin; case 'mesh': return r.mesh.state === 'tight'; case 'ties': return !!r.tied; case 'rings': return !!r.ringed; case 'barb': return !!r.barb.fin; case 'plate': return posts(q.side.posts).every((p) => p.state !== 'pad'); case 'panel': return !!r.panel.fin; default: return r.leaf.state === 'shut'; } };
  /** Everybody else on this Project who is really at work, as a list; the newer code (what can be done here, the board, the suggestions) only ever goes through this list. Each: { n, name, c: the piece, w: at it, mode } */
  const men = () => B.hired || NOBODY, mates = () => [...(pal.on && !out ? [pal] : []), ...others(), ...men()], nameOf = (m) => m.name || 'Your friend', atIt = (q) => mates().filter((m) => m.w && m.c === q.id), digger = () => mates().find((m) => DIG(m.mode));
  /** Taking a stretch down and working on that same stretch don't go together: whoever is at it goes first. */
  const clash = (q) => mates().filter((m) => m.w && m.c !== q.id && (q.kind === 'down' || m.c?.startsWith('down')) && by.get(m.c)?.run === q.run);
  /** The hole somebody else is in: one player to a hole, by machine or by hand, and the next one along is free. */
  let rival = null; const inHole = (p) => (p && mates().find((m) => m.w && m.ho === p.id)) || null, holeOpt = { taken: (p) => { const m = rival = inHole(p); return m ? nameOf(m) : ''; }, keeps: () => mine1(rival || pal) }, myHole = (P) => (P?.post && ((P.kind === 'dig' && (P.phase === 'drill' || P.phase === 'lift')) || (P.kind === 'handdig' && P.phase === 'dig')) ? P.post.id : -1);
  /** Where this page's step ladder stands: [x, z, heading, 1: at a post]. 0: in somebody's hands, or there is none. */
  const ladder = () => { const F = fence.lad; return F && !((fence.t || 0) - (F.up ?? -9) < 0.25) ? [round2(F.x), round2(F.z), round2(F.h), F.on || F.at != null ? 1 : 0] : 0; }, round2 = (v) => Math.round(v * 100) / 100;
  const theirs = (q) => pal.on && !out && pal.c === q.id, digging = (q) => pal.on && !out && pal.c === `dig${q.side.i}` && pal.w, holder = (p) => (pal.on && !out && pal.cp === p.id ? pal : others().find((m) => m.cp === p.id) || men().find((m) => m.cp === p.id)) || null, held = (p) => !!holder(p);
  /** A hired man is at that stretch (play/gang.js), or a player besides the one you work with. Who has the lower number keeps what he is at already. */
  const manned = (r) => !!r && (men().some((m) => m.r === r.id) || others().some((m) => m.w && !m.hp && by.get(m.c)?.run === r && !(B.pass && B.plan?.run === r && mine1(m))));

  // ── Nobody locks a step for good ──
  // What he is on is his for as long as it gets anywhere: the work moves, or he does. After STALL seconds of nothing it is
  // anybody's, from where he left it. tk is what you took over like that; hearing it, he lets go.
  let out = false, tk = '', note = null, W0 = { key: '', sig: '', t: 0, x: 0, z: 0, near: 1e9 };
  const r2 = (v) => Math.round((v || 0) * 2);
  /** What has changed on that piece of work. Not where the gate hinge is: it slides by itself, also when he has walked away from the keys. */
  function moved(q) {
    if (q.kind === 'fix') return pal.cp; if (q.kind === 'down') { const r = q.run; return `${r2(r.mesh?.rolled)},${r.rail?.sticks.filter((s) => s.home).length || 0},${r.bays.filter((i) => fence.bays[i].pan > 0).length}`; } if (q.tear) return q.tear.moved(); if (wk(q)) return WD.moved(q); if (DRIVE_KIND.has(q.kind)) return DW.moved(q, pal); const r = q.run; if (r && isSlide(r)) return slideMoved(r); if (TEMP_KIND.has(q.kind)) return tempMoved(fence, q); if (FARM_KIND.has(q.kind)) return farmMoved(fence, q, pal); if (q.kind === 'gate' && r.leaf.farm) return `${r.leaf.state}${Math.round((r.leaf.lift || 0) * 10)},${r.leaf.pins || 0},${Math.round(r.leaf.sag || 0)}`; if (pal.cp >= 0 && q.kind === 'set') { const p = fence.posts[pal.cp]; return `${p.state}${Math.round((p.fill || 0) * 20)},${r2(p.drop)},${Math.round(p.lean || 0)}${pal.ph}`; } if (q.kind === 'dig') return posts(q.side.posts).map((p) => `${p.state[0]}${r2(p.hole?.depth)}`).join() + fence.strays.map((h) => r2(h.depth)).join(); if (q.kind === 'set') return '';
    return q.kind === 'rail' ? r.rail.done?.length : q.kind === 'mesh' ? `${r.mesh.state}${r2(r.mesh.rolled)},${Math.round((pal.T || 0) * 10)}` : q.kind === 'ties' ? r.tieQ?.length : q.kind === 'rings' ? r.ringQ?.length : q.kind === 'barb' ? r.barb.q.length : q.kind === 'plate' ? posts(q.side.posts).map((p) => `${p.pl || 0}${p.ph || 0}`).join() : q.kind === 'panel' ? r.bays.map((i) => `${fence.bays[i].pan}${fence.bays[i].pbr}${Math.round((fence.bays[i].ptilt || 0) * 2)}${Math.round((fence.bays[i].lift || 0) * 10)}`).join() : `${Math.round((r.leaf.tens || 0) * 50)},${r.leaf.state}${Math.round((r.leaf.lift || 0) * 10)},${r.leaf.pins || 0},${Math.round(r.leaf.sag || 0)},${Math.round((r.leaf.swing || 0) * 10)}`;
  }
  function watch(dt) {
    if (note && (note.t -= dt) <= 0) note = null; const q = pal.on && by.get(pal.c), mine = q && (tk === q.id || (pal.cp >= 0 && tk === `post${pal.cp}`)); if (!mine) tk = ''; if (!q || (q.kind === 'set' && pal.cp < 0)) { out = false; W0.key = ''; return; } if (mine) { out = true; return; }
    const pull = q.kind === 'mesh' && pal.w && (pal.ph === 'pull' || pal.ph === 'rig'), key = `${pal.n}|${pal.c}|${pal.w}|${pal.cp}|${pull && B.help ? 1 : 0}`, sig = `${moved(q)}`, sd = q.side, k = (pal.x - sd.ax) * sd.ux + (pal.z - sd.az) * sd.uz, a = q.run ? q.run.s0 : 0, e = q.run ? q.run.s0 + q.run.len : sd.len, c = max(a, min(e, k));
    const near = q.kind === 'dig' && !DIG(pal.mode) ? hypot(pal.x - rig().state.x, pal.z - rig().state.z) : hypot(pal.x - sd.ax - sd.ux * c, pal.z - sd.az - sd.uz * c), went = hypot(pal.x - W0.x, pal.z - W0.z) > 3 && (pal.w || near < 15);
    if (key !== W0.key || sig !== W0.sig || went || near < W0.near - 3) { W0 = { key, sig, t: 0, x: pal.x, z: pal.z, near }; out = false; return; } W0.t += dt; out = W0.t > (pull && !B.help ? STALL * 3 : STALL);         // holding the line for a second pair of hands is not nothing
  }
  /** The mark on that side the machine is closest to. Any order will do. */
  const markOn = (q) => { const a = rig().state; let b = null, bd = 1e9; for (const p of posts(q.side.posts)) if (p.state === 'mark' && open1(p)) { const d = hypot(p.mx - a.x, p.mz - a.z); if (d < bd) { bd = d; b = p; } } return b; };
  /** One drives, the other stands at the mark and waves him in: that's as good as a tape measure. */
  const atMark = (x, z) => { const [p, d] = nearestMark(fence, rig().bit); return p && d < 14 && hypot(p.mx - x, p.mz - z) < 7 ? p : null; };
  /** The same for the machine with the post pounder: the mark he stands at, when the mast is on its way to it. */
  const atMast = (x, z) => { const R = fence.rig; if (!R?.on) return null; const t = mastTip(R); let b = null, bd = 14; for (const p of fence.posts) if (p.state === 'stake' && byMachine(fence, p)) { const d = hypot(p.mx - t.x, p.mz - t.z); if (d < bd) { bd = d; b = p; } } return b && hypot(b.mx - x, b.mz - z) < 7 ? b : null; }, pounding = () => !out && [pal, ...others()].some((m) => m.on && m.c?.startsWith('drivem') && m.ph === 'ride');
  const spotting = () => pounding() ? (st.mode === 'walk' && !hand.full && !B.pass && abs(st.speed || 0) < 1 ? atMast(st.x, st.z) : null) : pal.on && !out && DIG(pal.mode) && pal.ph === 'drive' && st.mode === 'walk' && !hand.full && abs(st.speed || 0) < 1 && (!B.pass || (B.pass.kind === 'set' && B.pass.phase !== 'drop' && B.pass.phase !== 'pour' && B.pass.phase !== 'plumb')) ? atMark(st.x, st.z) : null;
  const holes = (q) => posts(q.side.posts).filter((p) => (p.state === 'hole' || p.state === 'post') && !p.driven && !held(p));
  /** Only a corner hole is open here, and the side round the corner has more of them: it goes with those. */
  const lone = (q, h) => h.length === 1 && fence.sides.some((s) => s !== q.side && s.posts.includes(h[0].id) && holes({ side: s }).length > 1);
  /** The marks that may be dug now, on any side: wherever nothing of the old fence is in the way, mark by mark. Somebody can dig here while somebody else is still tearing out over there. */
  const open1 = (p) => !fence.old || !inWay(fence.old, p.mx, p.mz), open2 = (p) => open1(p) && !isTall(p), dg = { t: -1, a: [] }, digable = () => { if (dg.t !== t) { dg.t = t; dg.a = fence.posts.filter((p) => p.state === 'mark' && open1(p)); } else dg.a = dg.a.filter((p) => p.state === 'mark'); return dg.a; };
  const stood = (r) => posts(r.posts).every((p) => p.state === 'set');
  function ready(q) {
    if (fence.live && shocks(q.kind)) return false; if (q.run && ((!SLIDE_KIND.has(q.kind) && manned(q.run)) || clash(q).length)) return false; if (q.kind === 'fix') return foot() && !B.done && pts(q).length > 0; if (q.kind === 'down') return mayDown(q.run); if (TEMP_KIND.has(q.kind)) return tReady(fence, q, done); if (done(q)) return false; if (q.run && isSlide(q.run)) return !slideWhy(fence, q.run, q.kind, B.auto); if (q.run && (cureWait(fence, q.run, q.kind) || tallWait(fence, q.run))) return false; if (q.tear) return q.tear.ready(); if (q.kind === 'dig' && fence.old && !digable().some((p) => q.side.posts.includes(p.id))) return false; if (q.kind === 'drive' && fence.old && foot()) { if (!posts(q.side.posts).some((p) => undriven(p) && !byMachine(fence, p) && open1(p))) return false; } else if (q.kind !== 'dig' && q.kind !== 'set' && fence.old && !sideClear(fence.old, q.side.i)) return false; if (wk(q)) return WD.ready(q); if (FARM_KIND.has(q.kind)) return fReady(fence, q); const r = q.run;
    switch (q.kind) {
      case 'dig': if (bigOnly(q) && (!B.augerFor?.(true)?.here || tasks.some((k) => k.kind === 'drivem' && !done(k)))) return false; /* the machine's posts first: it has the pounder on. Then its auger, when that is here */ return !DG(q) || !((pal.on && DIG(pal.mode) && !out) || others().some((m) => DIG(m.mode))); case 'set': { const h = holes(q); if (foot()) return h.length > 0; return theirs(q) && pal.w ? h.length > 1 : (h.length > 0 && (digging(q) || !lone(q, h))) || digging(q) || (pal.on && !out && pal.c === `dig${q.side.i}` && !B.pass); }      // any side, any time. Behind the auger you can wait for the next hole
      case 'rail': return B.auto ? stood(r) : !railWait(fence, r); case 'mesh': return !!r.rail.fin && stood(r); case 'ties': return r.mesh.state === 'tight'; case 'rings': return !!r.tied; case 'barb': return !!r.ringed; case 'plate': return true; case 'drive': case 'drivem': return DW.ready(q) && !DW.taken(q, mates()); default: return posts(r.posts).every((p) => p.state === 'set');
    }
  }
  /**
   * The hole you stand at, if there is one. Else from the end of the line: the corner, end or gate post first, then down the string
   * in order. A line that is already started carries on where it was left. While the auger is still digging you follow it.
   */
  function firstPost(q) {
    const all = posts(q.side.posts), open = (p) => (p.state === 'hole' || p.state === 'post') && !p.driven && !held(p), n = all.length - 1, at = (st.x - q.side.ax) * q.side.ux + (st.z - q.side.az) * q.side.uz, digging = all.some((p) => p.state === 'mark');
    { let h = null, hd = 6; for (const p of all) { const d = hypot(p.x - st.x, p.z - st.z); if (open(p) && d < hd) { hd = d; h = p; } } if (h) { const i = all.indexOf(h), more = (a) => a.filter(open).length; return { rev: more(all.slice(0, i)) > more(all.slice(i + 1)), post: h }; } }
    if (digging) return { rev: false, post: all.find((p) => open(p)) || null }; const A = open(all[0]), Z = open(all[n]), begun = all.some((p, i) => i && i < n && (p.state === 'set' || held(p)));
    if (!begun && (A || Z)) { const rev = Z && (!A || at > q.side.len / 2); return { rev, post: all[rev ? n : 0] }; }
    let b = null, bd = 1e9; for (const p of all) { const d = hypot(p.x - st.x, p.z - st.z); if (open(p) && d < bd) { bd = d; b = p; } } const i = all.indexOf(b), up = !b || i === 0 || !open(all[i - 1]), down = !b || i === n || !open(all[i + 1]);      // up: what's behind it is done, so carry on away from there
    return { rev: up === down ? at > q.side.len / 2 : down, post: b };
  }
  /** The end that is the shorter walk, going round the fence and not through it. Worked out now and then, not every frame. */
  function farEnd(q) {
    const w = ways.get(q.id); if (w && t - w.t < 0.8) return w.rev; const r = q.run, sd = q.side, inn = q.kind === 'mesh' ? 2.3 * faceOf(fence) : 2, at = (s) => [sd.ax + sd.ux * (r.s0 + s) + sd.nx * inn, sd.az + sd.uz * (r.s0 + s) + sd.nz * inn];
    const a = walk.dist(st, at(1.3)), b = walk.dist(st, at(r.len - 1.3)), rev = q.kind === 'mesh' ? pullRev(fence, r, w ? (w.rev ? b < a + 3 : b < a - 3) : b < a) : w ? (w.rev ? b < a + 3 : b < a - 3) : b < a; ways.set(q.id, { t, rev }); return rev;
  }
  /** Which end to start from: where it was left, or the nearer one. */
  function rev(q) {
    if (q.tear || q.kind === 'down' || q.kind === 'fix') return false; const r = q.run, sd = q.side, k = (st.x - sd.ax) * sd.ux + (st.z - sd.az) * sd.uz; if (q.kind === 'dig' || q.kind === 'gate' || q.kind === 'plate' || TEMP_KIND.has(q.kind)) return false; if (FARM_KIND.has(q.kind)) { const v = farmRev(fence, q); return v === null ? farEnd(q) : v; } if (q.kind === 'set') return firstPost(q).rev; if (DRIVE_KIND.has(q.kind)) return DW.rev(q, st); void k; if (wk(q)) { const v = q.kind === 'tops' ? false : WD.rev(q); if (v !== null) return v; }
    if (q.kind === 'rail' && r.rail.done?.length) return !!r.rail.rev; if (q.kind === 'mesh' && r.mesh.state !== 'none') return r.mesh.from === 1; if (q.kind === 'ties' && r.tieQ?.length) return !!r.tieRev; if (q.kind === 'rings' && r.ringQ?.length) return !!r.ringRev; if (q.kind === 'barb' && r.barb.q.length) return !!r.barb.rev; return farEnd(q);
  }
  /** Where it starts. */
  function spot(q) {
    if (FT(q)) { const o = nearPt(q); if (o) return [o.x, o.z]; }
    if (SLIDE_KIND.has(q.kind)) { const o = slideSpots(fence, q.run, q.kind)[0]; if (o) return o.post ? [o.post.x, o.post.z] : [o.x, o.z]; } if (q.kind === 'down') { const g = along(q); return [g[0], g[1]]; } if (q.tear) return q.tear.spot(); if (wk(q)) return WD.spot(q, rev(q)); const sd = q.side, r = q.run, at = (s) => [sd.ax + sd.ux * s, sd.az + sd.uz * s]; if (TEMP_KIND.has(q.kind)) return tempSpot(fence, q); if (FARM_KIND.has(q.kind)) return farmSpot(fence, q, rev(q), st); if (byH(q) && !hand.onAuger) { const m = markNear(q); return m ? [m.mx, m.mz] : at(2); } if (q.kind === 'dig') { const m = hand.onAuger && markOn(q); return m ? [m.mx, m.mz] : [rig().state.x, rig().state.z]; }
    if (q.kind === 'set') { const b = firstPost(q).post; return b ? [b.x, b.z] : at(2); } if (DRIVE_KIND.has(q.kind)) return DW.spot(q, rev(q)); if (q.kind === 'plate') { const b = posts(q.side.posts).find((p) => p.state === 'pad'); return b ? [b.x, b.z] : at(2); }
    if (q.kind === 'panel') { const R = rev(q), j = R ? [...r.bays].reverse().findIndex((i) => fence.bays[i].pan < 3) : r.bays.findIndex((i) => fence.bays[i].pan < 3), k = j < 0 ? 0 : R ? r.bays.length - 1 - j : j; return at(r.s0 + (r.at[k] + r.at[k + 1]) / 2); }
    if (q.kind === 'gate') return at(r.s0 + r.len / 2); const R = rev(q); let d = 0; if (q.kind === 'mesh') d = r.mesh.state === 'none' ? 0 : min(r.len, r.mesh.rolled); else if (q.kind === 'rail') d = r.rail.done?.length ? min(r.len, r.rail.to) : 0; else if (q.kind === 'rings') d = (r.ringQ?.length || 0) * RING_GAP; else if (q.kind === 'barb') d = r.len * r.barb.q.length / (r.posts.length * 3); else d = (r.tieQ?.length || 0) * 2; d = min(r.len, d); return at(r.s0 + (R ? r.len - d : d));
  }
  const markNear = (q, a = st) => { const ok = byH(q) && !hand.onAuger ? open2 : open1; let b = null, bd = 1e9; for (const p of posts(q.side.posts)) if (p.state === 'mark' && ok(p) && !inHole(p)) { const d = hypot(p.mx - a.x, p.mz - a.z); if (d < bd) { bd = d; b = p; } } return b; };
  /** The stretch of fence a piece of work is about: the spot on it you are nearest to, and how far that is. */
  function along(q) {
    const sd = q.side, r = q.run, a = r ? r.s0 + (q.from ? r.at[q.from] : 0) : 0, e = r ? r.s0 + (q.to ? r.at[q.to] : r.len) : sd.len, k = max(a, min(e, (st.x - sd.ax) * sd.ux + (st.z - sd.az) * sd.uz)), x = sd.ax + sd.ux * k, z = sd.az + sd.uz * k; return [x, z, hypot(x - st.x, z - st.z)];
  }
  /** Is it here, where you stand: at the stretch itself, or at the place it starts from (the orange box for temp fence). [x, z, feet] or null. */
  function here(q) {
    { const g = q.kind === 'drivem' && DW.atRig(q, st, tasks.filter(ready)); if (g) return g; } const box = TEMP_KIND.has(q.kind) || q.kind === 'scrap', g = q.kind === 'scrap' || isPlug(q) ? null : along(q); if (g && g[2] > NEAR && !box) return null; const s = spot(q), d = hypot(s[0] - st.x, s[1] - st.z);
    return d < NEAR && !(g && g[2] < d - 5) ? [s[0], s[1], d] : g && g[2] < NEAR ? g : null;
  }
  let last = null;
  /** This stretch was taken down to let the machine through and there are holes left to dig: putting it back up is offered, but it is not the next thing to suggest. */
  const gap = (r) => !!r?.dn && !B.hands && isDown(r) && fence.posts.some((p) => p.state === 'mark');
  /** What to suggest: the nearest thing that can be done, with a little for what you were just at. Lower is better. */
  function score(q) { return B.auto ? inOrder(q) : wish(q); }
  function wish(q) {
    let s = q.n * 0.004 + (q === shy ? 12 : 0) + (out && pal.c === q.id ? 8 : 0) - (q === B.plan ? 2.2 : 0) - (last && last.kind === q.kind ? 0.8 : 0) - (last && last.side === q.side ? 0.8 : 0);
    if (DG(q)) { const a = rig().state, m = markNear(q, a), d = m ? hypot(m.mx - a.x, m.mz - a.z) : 0; return hand.onAuger ? d / 9 - 100 : s + (hypot(a.x - st.x, a.z - st.z) + d * 0.5) / 9 - (mates().length ? (mates().some((m) => m.c?.startsWith('dig')) ? -20 : 6) : 0); }      // with more than one of you somebody ought to be digging
    const h = q.kind === 'set' || q.kind === 'fset' ? holes(q) : null; let d; const np = FT(q) && nearPt(q); if (np) d = hypot(np.x - st.x, np.z - st.z); else if (h?.length) d = min(...h.map((p) => hypot(p.x - st.x, p.z - st.z))); else if (q.kind === 'scrap' || isPlug(q)) { const [x, z] = spot(q); d = hypot(x - st.x, z - st.z); s += 0.5; } else d = along(q)[2];
    if (h && !h.length) s += 2; if (q.kind === 'rail' && !stood(q.run)) s += 3; if (gap(q.run)) s += 30; if (around.blocker(q)) s += 3; else if (B.need?.(q)) s += 5; return s + d / 9;
  }
  /** The pretend players keep an order of their own: a side at a time. */
  function inOrder(q) {
    const [x, z] = spot(q), d = hypot(x - st.x, z - st.z); let s = d / 9 + q.side.i * 5 + (q === shy ? 12 : 0) + (!q.tear && fence.old && !sideClear(fence.old, q.side.i) ? 200 : 0) + (out && pal.c === q.id ? 15 : 0); if (DG(q)) s += hand.onAuger ? -100 : -9 - (pal.on && pal.c !== q.id ? 0 : 4); if (q.kind === 'set' && !holes(q).length) s += 2; return s;
  }
  /** He has it in mind but hasn't started, and you are standing at it while he is nowhere near: it's yours. */
  const far = (q, o) => { const [x, z] = spot(q); return hypot(x - o.x, z - o.z); }, loose = (q) => theirs(q) && !pal.w && q.kind !== 'dig' && q.kind !== 'set' && far(q, st) < NEAR + 2 && far(q, pal) > far(q, st) + 12;
  const armful = () => foot() && !!B.armful?.();      // material in his arms: it goes down on the grass beside him when he starts (play/load.js)
  const idle = () => !B.pass && !B.done && !B.help && !hand.hopping && (!hand.full || armful()) && (st.mode === 'walk' || !!aloft()), NONE = { go: [], stuck: [], at: null };
  /**
   * Nothing starts by itself. Everything that could be done where you stand, on whatever side that is. go: E starts it. stuck: it could
   * be, but the machine sits on the line or its materials are not there yet. at: the one the label is on (play/pick.js), else the suggested
   * one, else the nearest.
   */
  let seen = NONE; const listed = () => [...all(), ...fixes], all = () => (B.open?.size || fence.runs.some(halfDown) || (fence.rigOpen && fence.runs.some(rigWants)) ? [...tasks, ...downs, ...(PL ? [PL.pull] : [])] : fence.live && PL ? [...tasks, PL.pull] : tasks);
  function look() {
    if (!idle() || B.auto) return NONE; const a = [], up = aloft(); if (up) { for (const q of tasks) if (q.run?.up && ready(q) && !atIt(q).length) for (const o of pts(q)) { const d = hypot(o.x - up.x, o.z - up.z); if (d < BIG.reach + 1) a.push({ q, pt: o, x: o.x, z: o.z, d: d - (o.id === keep ? 0.8 : 0), stop: null, lack: B.need?.(q, o) || null }); } a.sort((p, o) => p.d - o.d); const go = a.filter((o) => !o.lack), stuck = a.filter((o) => o.lack); return { go: go.slice(0, 1), stuck, at: go[0] || stuck[0] || null }; }
    if (EP.point && foot()) { if (EP.on && EP.job) for (const q of listed()) if (FT(q) && ready(q)) for (const o of pts(q)) if (o.id === EP.job) a.push({ q, pt: o, x: o.x, z: o.z, d: 0, stop: null, lack: null }); if (!a.length) return NONE; } else      // pointing (play/aim.js): the one under the circle and nothing else
    for (const q of listed()) { if (DG(q) || !ready(q) || (atIt(q).length && q.kind !== 'set' && !piece(q)) || (q.kind === 'set' && !holes(q).length && !digging(q))) continue;
      if (FT(q)) { if (atIt(q).length && !piece(q)) continue; for (const o of pts(q)) { const d = hypot(o.x - st.x, o.z - st.z); if (d < (o.r || REACH) + (o.id === keep ? STAY : 0)) a.push({ q, pt: o, x: o.x, z: o.z, d: d - (q === last ? 0.8 : 0) - (o.id === keep ? 0.8 : 0), stop: null, lack: null }); } continue; }
      const g = here(q); if (g) a.push({ q, x: g[0], z: g[1], d: g[2], stop: null, lack: null }); }
    { const late = (q) => (q.kind === 'fix' ? 2 : q.kind === 'down' ? 1 : 0); a.sort((p, o) => late(p.q) - late(o.q) || p.d - o.d); } if (a.length > MOST) a.length = MOST; for (const o of a) { o.stop = o.pt && piece(o.q) ? around.on(o.x, o.z) : around.blocker(o.q); if (!o.stop) o.stop = B.folk?.(o.x, o.z, o.q) || null; if (!o.stop) o.lack = B.need?.(o.q, o.pt) || null; }
    const L = { go: a.filter((o) => !o.stop && !o.lack), stuck: a.filter((o) => o.stop || o.lack), at: null }, plan = (l) => l.find((o) => o.q === B.plan) || l[0] || null; L.at = (EP.job && L.go.find((o) => o.pt?.id === EP.job)) || (EP.on && EP.key === 'start' && L.go.find((o) => !o.pt && o.q.id === EP.at)) || (foot() ? L.go[0] || L.stuck[0] || null : plan(L.go) || plan(L.stuck)); return L;
  }
  const startable = () => (seen.at && seen.go.includes(seen.at) && !B.wantTool && idle() ? seen.at : null);
  /** Top rail in his arms, or the saw for it, at a stretch that is not ready for it: the one thing the order holds up, and why. */
  let told = 0; function railStop() {
    if (st.carry !== 'sticks' && st.carry !== 'rail' && st.tool !== 'bandsaw') return null; let r = null, rd = 8; for (const q of tasks) if (q.kind === 'rail' && !done(q)) { const g = along(q); if (g[2] < rd) { rd = g[2]; r = ready(q) ? null : { id: `${q.id}?`, x: g[0], z: g[1], say: why(fence, q, st) }; } } return r?.say ? r : null;
  }
  /** Nothing can be done here yet: what is missing, in plain words. { x, z, say, id } or null. */
  function missing() {
    if (B.auto || !idle() || seen.go.length) return null; const rl = railStop(); if (rl) return rl; const S = seen.at; if (EP.point && !S) return null; if (S) return { id: S.q.id, x: S.x, z: S.z, say: S.stop ? `Move the ${S.stop.name || 'auger'} off the fence line first` : S.pt ? `${say(S.q.kind, S.q)}: no ${(B.wordOf?.(S.lack) || 'materials').replace('the ', '')} here yet` : `${say(S.q.kind, S.q)}: bring ${B.wordOf?.(S.lack) || 'the materials'} to the orange box first` };
    let b = null, bd = 8; for (const q of tasks) { if (q.kind === 'scrap' || done(q)) continue; if (FT(q) && ready(q) && pts(q).length) { if (along(q)[2] < bd) return null; continue; } const g = isPlug(q) ? [...spot(q), far(q, st)] : along(q); if (g[2] < bd - 0.4) { bd = g[2]; b = { q, x: g[0], z: g[1] }; } } if (!b) return null;      // the first thing left on the stretch you are nearest to
    const q = b.q, o = { id: `${q.id}?`, x: b.x, z: b.z }; const w = atIt(q); if (w.length) return { ...o, say: `${w.map(nameOf).join(' and ')} ${w.length > 1 ? 'are' : 'is'} ${DOING[q.kind]} here` }; if (q.run) { const c = clash(q)[0]; if (c) return { ...o, say: `${nameOf(c)} is taking this stretch down` }; }
    if (DG(q)) { const m = posts(q.side.posts).filter((p) => p.state === 'mark').sort((a, c) => hypot(a.mx - st.x, a.mz - st.z) - hypot(c.mx - st.x, c.mz - st.z))[0], w0 = m && inWay(fence.old, m.mx, m.mz); if (w0) return { ...o, x: m.mx, z: m.mz, say: IN_WAY_SAY[w0] }; return { ...o, say: digger() ? `Holes first. ${nameOf(digger())} has the ${NM()}` : `Dig the holes here first. Get the ${NM()}` }; } return { ...o, say: DW?.wait(q, mates()) || (q.kind === 'drivem' && !fence.rig?.m && 'Hook up the post pounder first') || why(fence, q, st) || say(q.kind, q) };
  }
  function choose() {
    // the plug is only ever suggested when everything else is done, and with it in and work left on the fence, pulling it out is
    let b = null, bs = 1e9; if (B.plan && !B.auto && !ready(B.plan)) B.plan = null; const left = PL && tasks.some((q) => q !== PL.plug && !done(q)); for (const q of PL && fence.live && tasks.some((k) => shocks(k.kind) && !done(k)) ? [...tasks, PL.pull] : tasks) { if (!ready(q) || (left && q === PL.plug) || (theirs(q) && q.kind !== 'set' && !(piece(q) && pts(q).length) && !loose(q) && !(q === B.plan && mine1() && !pal.w))) continue; const s = score(q); if (s < bs) { bs = s; b = q; } } return b;
  }
  /** It went live, or safe again. (Off his feet already, pause() says no: it gets him when he is up again.) Whoever is at work on the fence gets a zap: he lets go of it and jumps back (play/hotwire.js does the jump), and it waits until somebody pulls the plug. */
  function plugged() {
    const v = fence.live || 0, P = B.pass; if (v && P && shocks(P.kind)) {
      if (P.pause?.() === false) return false; const w = lineAt(fence, st.x, st.z); P.leave?.(st); B.pass = null; B.plan = null; again = 1.2; tidy(); lit = v; B.zapped = w; shout('zap', { x: w.x, y: 4.3, z: w.z, q: 1 }); shout('digNote', { text: `${mates().length ? 'Somebody plugged in the hot wire' : 'The hot wire is live'}! Unplug it before you carry on`, who: 'you' }); return true;
    }
    if (v !== lit) { lit = v; shout('digNote', { text: v ? 'The hot wire is plugged in. Hands off the top wire!' : 'The hot wire is unplugged. The fence is safe to work on', who: 'you' }); } return false;
  }
  /** Both reached for it. Whoever is already at it keeps it; if that doesn't settle it, the host does. */
  function lost(q) {
    if (q.kind === 'drivem') { const m = DW.taken(q, mates()); if (m && !mine1(m)) return true; }      // both got on the one machine: the host keeps it
    if (B.pass && others().some((m) => m.w && !m.hp && m.c === q.id && !mine1(m) && (piece(q) ? B.pass.cp >= 0 && m.cp === B.pass.cp : !DG(q) && q.kind !== 'set'))) return true;      // the same between you and any of the rest
    if (!piece(q) && pal.on && pal.tk === q.id && tk !== q.id) { if (B.pass) note = { t: 5, text: `${pal.name || 'Your friend'} took over ${THE[q.kind]}` }; return true; } if (piece(q)) { if (B.pass && q.kind !== 'set' && pal.on && B.pass.cp >= 0 && pal.tk === `post${B.pass.cp}` && tk !== pal.tk) { note = { t: 5, text: `${pal.name || 'Your friend'} took over from you there` }; return true; } } if (piece(q)) return B.pass ? !mine1() && pal.on && !out && pal.w && B.pass.cp >= 0 && pal.cp === B.pass.cp : !ready(q); if (!theirs(q)) return false; if (loose(q)) return false; if (q.kind === 'set') return !B.pass && !ready(q); if (DG(q) && hand.onAuger && DIG(pal.mode)) return false;      /* two machines on one side: each its own hole (inHole) */ if (DG(q)) return DIG(pal.mode) ? !hand.onAuger || !mine1() : !hand.onAuger && !mine1(); const me = B.pass ? 1 : 0, they = pal.w ? 1 : 0; return me === they ? !mine1() : they > me;
  }

  /** You have other work, but you are standing where he left his. */
  const beside = () => { const q = out && by.get(pal.c); if (!q || FT(q) || q === B.plan || q.kind === 'set' || q.kind === 'dig' || B.pass || hand.full || st.mode !== 'walk' || !ready(q)) return null; const [x, z] = spot(q); return hypot(x - st.x, z - st.z) < NEAR ? q : null; };

  // ── Starting and stopping ──
  // The new walking jobs (P.now, plans/NEXT-fun.md 2.8): the work button is Space, and what comes in as alt (Shift+Space, Q, the right mouse button, Square) as well. OWN: work that has its own use for alt.
  const OWN = new Set(['dig', 'set', 'drive', 'drivem', 'fbrace']), either = (a, b) => { const down = !!(a.down || b.down); return { down, pressed: !!((a.pressed && !(b.down && !b.pressed)) || (b.pressed && !(a.down && !a.pressed))), released: !down && !!(a.released || b.released), held: max(a.held || 0, b.held || 0) }; };
  /** What the pass gets to read. The press that started it is nothing until it has been let go once (P.fresh). */
  function keysOf(P, inp) { const own = OWN.has(P.kind), act = own ? inp.act : either(inp.act || NO_ACT, inp.alt || NO_ACT), hush1 = P.fresh; if (hush1 && !act.down) P.fresh = false; return { ...inp, act: hush1 ? NO_ACT : act, alt: own ? inp.alt : NO_ACT, choose: 0 }; }
  const tidy = () => { walk.stop(); Object.assign(st, { path: null, facing: 0, carry: null, pose: 'idle', slow: 1, top: 0, lane: null }); if (hand.onAuger) rig().aim = null; };
  const live = (q, pt = null) => ({ taken: (p) => !!p.driven || held(p) || (!!pt && p !== pt.post), first: () => pt?.post || firstPost(q).post, more: () => !pt && posts(q.side.posts).some((p) => p.state === 'mark') && digging(q), limit: () => { const a = (rig().state.x - q.side.ax) * q.side.ux + (rig().state.z - q.side.az) * q.side.uz; return max(0, min(q.side.len, a - 8)); } });
  /** What he did here so far, spot by spot: it is one piece of work on the pay sheet, when the last of it is done. */
  function bank(P) { const q = P.task, a = sum.get(q) || { secs: 0, money: 0, best: 0 }; a.secs += B.time - P.t0; a.money += B.money - P.m0; a.best += B.best - P.b0; sum.set(q, a); return a; }
  /** He walked off, or he was knocked off his feet: it stays as it is, and he can come back to it. */
  function letGo() { const P = B.pass; if (!P) return true; const was = done(P.task); if (P.pause && P.pause() === false) return false; const open = parting(P) || (!!P.foot && !was && DRIVE_KIND.has(P.kind)), a = bank(P); B.pass = null; B.plan = null; again = 0; tidy(); if (open && done(P.task)) wrapUp(P, a); return true; }
  /** He lets go of it. True: one of the jobs he walks (P.now), with work still open till now. If it is done after that, his last press was the last of it (the pliers were still shutting), and it ends like any other: wrapUp. */
  function parting(P) { const open = !!P.now && !!P.foot && !done(P.task); P.leave?.(st); return open; }
  /** The last of a piece of work he did spot by spot: the pay sheet and the shout. */
  function wrapUp(P, a) { const q = P.task; sum.delete(q); const old = a.best < 0.5, g = old ? 1 : min(1, max(0, a.money / max(1, a.best))); if (!old) B.log.push({ kind: P.kind, side: P.side.i, secs: a.secs, money: a.money, q: g }); if (P.kind !== 'down' && P.kind !== 'fix') shout('passDone', { x: st.x, y: 3, z: st.z, kind: P.kind, q: g }); }
  function begin(q, pt = null) {
    if (!piece(q) && (out || loose(q)) && pal.c === q.id) { tk = q.id; if (q.kind === 'dig') B.release(); } if (piece(q) && out && pt?.cp >= 0 && pal.w && pal.cp === pt.cp) tk = `post${pt.cp}`; const R = pt ? !!pt.rev : rev(q), r = q.run; ctx.aim = pt; B.settle?.(); B.pass = q.kind === 'fix' ? makeFix(ctx, q.side, pt?.bad) : q.kind === 'down' ? makeDown(ctx, r, had(r)) : q.tear ? q.tear.make(ctx) : wk(q) ? WD.begin(ctx, q, R) : SLIDE_KIND.has(q.kind) ? slidePass(ctx, r, q.kind) : FARM_KIND.has(q.kind) ? farmBegin(ctx, q, R) : q.kind === 'dig' ? (byH(q) && !hand.onAuger ? makeHandDig(ctx, q.side, markNear(q), open2, holeOpt) : makeDig(ctx, q.side, false, { ...holeOpt, any: B.auto ? () => { const a = digable(), b = a.filter((p) => B.pass?.side.posts.includes(p.id) || (!B.pass && q.side.posts.includes(p.id))); return b.length ? b : B.pass ? [] : a; } : digable })) : q.kind === 'set' ? makeSet(ctx, q.side, R, live(q, pt)) : DRIVE_KIND.has(q.kind) ? makeDrive(ctx, q.side, R, q.kind === 'drivem') : q.kind === 'gate' ? (r.leaf.pool ? makePoolGate : r.leaf.farm ? makeFGate : makeGate)(ctx, r, false) : q.kind === 'plate' ? makePlate(ctx, q.side, false) : q.kind === 'panel' ? makePanel(ctx, r, R) : (q.kind === 'rail' ? makeRail : q.kind === 'mesh' ? makeMesh : q.kind === 'barb' ? makeBarb : q.kind === 'rings' ? makeRings : makeTies)(ctx, r, R);
    Object.assign(B.pass, { rv: R, t0: B.time, m0: B.money, b0: B.best, task: q }); last = q; rest = pt ? 0 : 0.35; seen = NONE; shy = null; back = null; ctx.aim = null; st.own = !!pt; { const to = B.pass.enter?.(st); if (to && !pt) walk.go(st, to); } if (pt && !B.pass.free) { B.pass.cp = pt.cp ?? -1; B.pass.foot = true; B.pass.begun = true; B.pass.fresh = true; }
  }
  /** On the machine that drives posts: the side with the post still to do that is nearest to the mast. than: only when it is clearly nearer than that. */
  function nextRide(q, than = 1e9) { let b = null, bd = than - 0.5; const at = fence.rig ? mastTip(fence.rig) : st; for (const k of tasks) if (k.kind === 'drivem' && k !== q && ready(k)) for (const p of posts(k.side.posts)) if (undriven(p) && byMachine(fence, p)) { const d = p.state === 'post' ? hypot(p.x - at.x, p.z - at.z) : hypot(p.mx - at.x, p.mz - at.z); if (d < bd) { bd = d; b = k; } } return b; }
  /** The work of the nearest post the machine he sits on has left: it starts as he sits down, and nothing about where he sits or how it drives is in here. False: it has none. */
  const RIG = () => ({ id: 'rig', x: st.x, z: st.z, rev: false }), pound = (k = nextRide(null)) => { if (!k) return false; B.plan = k; B.kit?.begin(k.kind); begin(k, RIG()); return true; };
  /** He carries on with another side. */
  function swap(k, q) { const a = bank(B.pass); B.pass = null; if (done(q)) { sum.delete(q); const old = a.best < 0.5, g = old ? 1 : min(1, max(0, a.money / max(1, a.best))); if (!old) B.log.push({ kind: q.kind, side: q.side.i, secs: a.secs, money: a.money, q: g }); shout('passDone', { x: st.x, y: 3, z: st.z, kind: q.kind, q: g }); } B.plan = k; begin(k, RIG()); }
  function end(q, whole) {
    if (B.pass?.kind === 'drivem' && B.pass.foot && hand.onPound) { const k = nextRide(q); if (k) return swap(k, q); }      // the last one is in: he stays in the seat
    if (B.pass?.foot) { const P = B.pass, a = bank(P); hush = 0.3; B.pass = null; B.plan = null; again = 0; tidy(); if (done(q)) wrapUp(P, a); return; }
    const P = B.pass; B.pass = null; B.plan = null; again = 0; if (P) { const old = B.best - P.b0 < 0.5 && (P.kind === 'down' || P.run?.again?.[P.kind] !== undefined), g = old ? 1 : max(0, (B.money - P.m0) / max(1, B.best - P.b0)); if (!old) B.log.push({ kind: P.kind, side: P.side.i, secs: B.time - P.t0, money: B.money - P.m0, q: g }); if (whole && done(q) && P.kind !== 'down') shout('passDone', { x: st.x, y: 3, z: st.z, kind: P.kind, q: g }); }
    if (P?.kind === 'dig' && whole && hand.onAuger && !digable().length) { st.mode = 'walk'; rig().aim = null; B.off = true; st.carry = null; st.pose = 'idle'; return; } tidy();       // no more digging: he hops off and it rolls clear
  }
  /** Step off and leave it as it is. */
  function leave(q) { const was = !!B.pass && done(B.pass.task); if (B.pass?.pause && B.pass.pause() === false) return false; const P = B.pass, open = !!P && (parting(P) || (!!P.foot && !was && DRIVE_KIND.has(P.kind))), dig = q.kind === 'dig', a = P?.foot ? bank(P) : null; B.pass = null; B.plan = null; shy = q; again = 1.2; tidy(); if (open && done(P.task)) wrapUp(P, a); if (dig) leaving = true; return true; }

  const W = B, calls = {
    /** True while the fence has hold of you. */
    get working() { return (!!B.pass && !(TW && EP.point && B.pass.soft)) || B.help; }, /** An E-to-start prompt is up: E is for that, not for a gate. */ get what() { return seen; }, get atStart() { return !foot() && !!startable(); }, /** You walk, and Space starts the work at a spot. */ get foot() { return foot(); }, /** For a check: every spot there is, and whose work it is. */ get spotsNow() { const L = []; if (foot()) for (const q of EP.point ? listed() : PL && fence.live ? [...tasks, PL.pull] : tasks) if (FT(q) && ready(q) && (piece(q) || !atIt(q).length) && !(EP.point && q.kind === 'scrap')) for (const o of pts(q)) L.push({ q, ...o }); return L; },
    /** A gate taken off its latch to be hung again (play/gates.js): it is yours, and it starts now. */
    /** Everything that can go in today is in, and the rest waits for the concrete (fence/cure.js). */ get overnight() { return !!fence.cure && !B.done && !B.pass && tasks.some((q) => q.run && !done(q) && cureWait(fence, q.run, q.kind)) && !tasks.some((q) => !done(q) && ready(q)) && fence.posts.every((p) => p.state === 'set'); },
    take(run) { const q = tasks.find((k) => (k.kind === 'gate' || k.kind === 'tgate') && k.run === run); if (!q) return; if (TW) { Object.assign(run.leaf, { tg: 1, swing: 0, want: undefined }); B.reopen(); return; } if (B.pass || B.help || theirs(q) || done(q)) return; B.reopen(); if (fence.live) { shout('digNote', { text: 'The hot wire is live. Unplug it, then hang the gate', who: 'you' }); return; } B.plan = q; shy = null; { const o = FT(q) ? nearPt(q) : null; begin(q, o); B.onBegin?.(q, o); } }, /** Walking round to it: the camera goes along. */ get going() { return !!B.pass && walk.long; }, get shy() { return shy; }, done1: done, ready,
    /** Finished, and then something is taken up again: a gate hung badly, a panel that blew over. */
    reopen() { if (B.done) { B.done = fence.done = false; B.tally(); } },
    /** For the tool he will need (play/tools.js): what sort of work it is, and where. */ sortOf: (q) => kindOf(q), placeOf: (q) => spot(q),
    /** What this piece of work is called. */ sayOf: (q) => say(kindOf(q), q),
    /** What is left, all round the fence (duo/order.js board): for the board on the screen. */
    board() { return board(fence, tasks, { done, ready: (q) => ready(q) && (q.kind !== 'set' || holes(q).length > 0), at: (q) => atIt(q).map((m) => m.n) }); },
    /** What the other one needs to know. */
    /** Temp fence, pointing: every spot he can point at (play/grabs.js). */ get tempSpots() { return TW && EP.point ? TW.points : []; },
    get wire() { if (TW) return TW.wire; const P = B.pass, q = B.plan; return { c: q ? q.id : '', w: P ? 1 : 0, cp: P?.foot && !DRIVE_KIND.has(P.kind) ? P.cp : (P?.kind === 'set' && P.post && P.phase !== 'wait') || (DRIVE_KIND.has(P?.kind) && P.post) ? P.post.id : -1, ph: P?.phase || '', h: P?.kind === 'drive' ? +P.byHand : P?.hand !== undefined ? Math.round(P.hand * 50) / 50 : P?.kind === 'set' || P?.kind === 'dig' ? 0 : 0, T: P?.kind === 'mesh' || P?.kind === 'fwire' ? Math.round((P.T || 0) * 100) / 100 : 0, ho: myHole(P), hp: B.help ? 1 : 0, tk, ta: B.seize ? 1 : 0, la: ladder(), ...(EP.point ? { pk: !P && seen.at?.pt ? `${seen.at.q.id}|${seen.at.pt.cp ?? -1}` : '' } : null) }; }, /** What everybody else points at or works on (play/section.js): [{ q, cp }]. */ get picks() { const L = []; for (const m of mates()) { const [id, cp] = m.w && !TW ? [m.c, m.cp] : (m.pk || '').split('|'), q = by.get(id); if (q) L.push({ q, cp: +cp }); } return L; }, /** He has stopped getting anywhere on this machine's work. */ get idle() { return out && pal.c?.startsWith('dig'); }, /** Any piece of work by its name, a stretch being taken down as well. */ task: (id) => by.get(id) || null,
    /** down: he is on the ground, or getting up. Everything stays as it was until he is back on his feet. */
    update(dt, input, { down = false } = {}) {
      fence.t = (fence.t || 0) + dt; if (boss) tallStep(fence, dt, (p) => p === B.pass?.post || held(p)); t += dt; B.time += dt; B.kickNow = max(0, B.kickNow - dt * 4.5); if (B.done) { if (st.path) tidy(); return; } if (TW) { if (down) TW.fall(); else TW.step(dt, input); return; }
      if (fence.old && B.pass?.kind !== 'pull') fallStep(fence.old, dt, shout, (p) => !pal.on || Math.floor(p.id / 100000) === (fence.old.who || 0));      // you walked off while the last one was still tipping over
      if (down && B.pass?.foot) { hurt = true; if (letGo()) hurt = false; st.path = null; st.lane = null; st.facing = 0; B.help = false; return; } if (down) { st.lane = null; if (B.pass && !B.pass.free && !back && hand.st.mode === 'walk') { back = [st.hx ?? st.x, st.hz ?? st.z]; walk.stop(); } if (st.path) st.path = null; st.facing = 0; B.help = false; return; }
      if (B.fl) { if (!B.fl.step(dt)) { B.fl = null; B.help = false; tidy(); } return; }      // thrown down the run with the one pulling: back up first
      if (B.off) { if (!hand.onAuger) { B.off = false; tidy(); } return; }
      if (leaving) { const b = rig().bit; b.depth = b.depth > 0 ? max(0, b.depth - dt * 11) : b.depth; b.load = 0; if (!hand.onAuger) leaving = false; }
      if (hurt && (!B.pass?.foot || letGo())) hurt = false; hush = max(0, hush - dt); watch(dt); if (PL && plugged()) return; if (B.pass?.kind === 'dig' && !hand.onAuger && !leaving) { B.pass = null; B.plan = null; tidy(); }
      if (B.pass?.kind === 'drivem' && B.pass.foot && !hand.onPound) letGo();      // off it, thrown off it, or it wears something else now: the post stays as it is (fence/passes/drive.js pause)
      if (hand.onPound && !B.pass && !B.help && !B.auto && !hand.hopping && foot() && !pound()) rigOver(fence, shout);
      const q = B.plan; if (q && (lost(q) || (!B.pass && !ready(q)))) { if (B.pass) { B.pass.pause?.(); B.pass.leave?.(st); tidy(); } B.pass = null; B.plan = null; again = 0; }
      if (hand.onAuger && B.plan?.kind !== 'dig' && !B.pass && !leaving && digable().length) { const d = tasks.filter((k) => k.kind === 'dig' && ready(k)).sort((a, b) => score(a) - score(b))[0]; if (d) B.plan = d; }
      if (!B.plan || B.pass) B.stop = null;
      if (!B.pass && (!B.plan || !B.auto) && (again -= dt) <= 0) { B.plan = choose(); again = B.plan && !B.auto ? 0.6 : 0.3; if (B.plan !== shy && B.auto) shy = null; }      // it is only a suggestion, so it follows you about
      const left = beside(); if (left && input.act.pressed) B.plan = left;
      helping(dt, input);
      if (B.pass || !B.plan) B.lacking = null; seen = NONE; if (!B.pass && !B.auto) { const r = (told - dt > 0 ? (told -= dt) : (told = 0)) || !idle() ? null : railStop(); if (r) { told = 7; shout('digNote', { text: r.say, who: 'you' }); } }      // said out loud: what he carries has the line of help
      if (!B.pass && !B.help && !hand.hopping && (B.plan || (!B.auto && (st.mode === 'walk' || aloft()) && look().at))) {      // no suggestion, because it is what your friend is told: you can still start it if you are the one standing there
        const p = B.plan; if (p && DG(p) && (B.auto || hand.onAuger)) { const n = markOn(p); if (hand.onAuger && !leaving && n && hypot(rig().state.x - n.mx, rig().state.z - n.mz) < 28) begin(p); }
        else if ((st.mode === 'walk' || aloft()) && (!hand.full || armful())) {
          const nt = B.kit?.near(); seen = look(); const S = seen.at; keep = S?.pt?.id ?? null; const g = S ? S.q : p, stop = S ? S.stop : DG(g) ? null : around.blocker(g), k = S ? S.lack : !stop && !DG(g) && B.need?.(g) || null; B.stop = stop; B.lacking = k;      // where you stand counts. Nothing here: what the suggested one is short of
          const close = !stop && !k && !DG(g) && (S ? true : B.auto ? !pal.on || hypot(spot(g)[0] - st.x, spot(g)[1] - st.z) < NEAR : false), go1 = S?.pt ? input.act : input.use, tl0 = close && (!gap(g.run) || go1.pressed) && !(S?.pt && okay === kindOf(g)) && !aloft() && B.kit?.wants(kindOf(g)) || null, tl = tl0, S1 = S?.pt ? S : null, mine = S1 ? true : EP.on ? myE('start') && (!S || EP.at === g.id) : tl ? !nt : !(nt && nt.id === B.kit.wanted);
          let go = close && !tl && !hush && (B.auto ? g !== shy || !pal.on || input.act.pressed : go1.pressed && mine); B.wantTool = tl; if (tl && mine && go1.pressed) { go1.pressed = false; B.plan = last = g; go = B.kit.insist(tl); if (go && S1) okay = kindOf(g); }
          if (go) { if (!S1) input.use.pressed = false; B.wantTool = null; B.plan = g; B.kit?.begin(kindOf(g)); if (S1) B.putDown?.(g); begin(g, S1?.pt); B.onBegin?.(g, S1?.pt); }      // E says go: walking past it starts nothing
        }      // the machine stays put: parked on this line, the work waits for somebody to move it
      }
      const sp = spotting(); B.spots = !!sp; if (sp && !B.pass) { st.pose = 'wave'; waved = true; const m = pounding() ? fence.rig : rig().state; st.heading = Math.atan2(-(m.x - st.x), -(m.z - st.z)); } else if (waved) { waved = false; if (st.pose === 'wave') st.pose = 'idle'; }
      const P = B.pass; if (!P) return; let inp = input; if (P.kind === 'dig') P.spotter = [pal, ...others()].some((m) => m.on && m.mode === 'walk' && m.cp < 0 && atMark(m.x, m.z)) ? 1 : 0; else if (P.kind === 'drivem' && P.phase === 'ride') P.spotter = [pal, ...others()].some((m) => m.on !== false && m.mode === 'walk' && !m.w && atMast(m.x, m.z)) ? 1 : 0; if (rest > 0) { rest -= dt; inp = { ...input, act: NO_ACT }; } if (P.now && P.foot) { inp = keysOf(P, inp); input.choose = 0; }
      if (back) { walk.go(st, back); back = null; }                                // back to where he was knocked away from
      if (input.use.pressed && !(P.kind === 'drivem' && P.foot)) P.off = 0.8; /* in the seat E is the machine's: it gets him off (actors/player.js), and that ends the work */ if (P.off > 0 && (P.pause || P.foot)) { if (leave(P.task)) return; P.off = EP.point ? P.off - dt : 0; }      // pointing: E in the middle of something short (a tie unwinding) counts the moment that is over
      if (walk.step(dt, st)) { P.carry?.(dt, st); return; }                        // round the end or through the gate, never through the fence
      if (P.kind === 'set' && P.post) { if (held(P.post)) { if (P.phase === 'walk') P.repick(); else if (!mine1(holder(P.post)) || pal.tk === `post${P.post.id}`) P.giveUp(); } else if (out && pal.cp === P.post.id && P.phase !== 'walk') tk = `post${P.post.id}`; }
      if (P.kind === 'drivem' && P.foot && P.phase === 'ride' && P.can && P.post && inp.act.pressed && fence.rig?.n === undefined) { /* until somebody loads it by hand (fence.rig.n, play/load.js) the post comes from a pile close by */ const k = B.feed?.(P.task, { x: P.post.mx, z: P.post.mz, post: P.post }); if (k) { inp = { ...inp, act: NO_ACT }; shout('digNote', { text: `No ${B.wordOf(k)} within reach. Put an armful down near this post`, who: 'you' }); } }
      let up = null; if (P.run?.up && !B.auto) { up = aloft(); if (!upTo(P.task, up)) { if (letGo()) return; up = null; } else stand1(P, up); }      // raised or lowered, or driven off: he lets go of it
      P.update(dt, { input: inp, player: up ? GH : st, auger: rig() }); if (up) { st.pose = GH.pose || 'idle'; st.carry = GH.carry || null; } if (!P.foot) around.adjust(st); if (P.kind === 'set') P.pouring = input.act.down; if (sp && st.mode === 'walk' && P.kind === 'set' && (P.phase === 'wait' || P.phase === 'walk')) { st.pose = 'wave'; st.carry = null; } if ((P.quit || st.lane?.push >= LANE.away + 0.1) && P.foot && !P.done && letGo()) return; if (P.foot && P.walks && !P.done) { const k = B.feed?.(P.task, { x: st.x, z: st.z }); if (k && letGo()) { shout('digNote', { text: `Out of ${B.wordOf(k)} here. Put another armful down close by`, who: 'you' }); return; } } if (P.kind === 'drivem' && P.phase === 'ride' && !P.done && P.foot) { const k = nextRide(P.task, P.near); if (k) return swap(k, P.task); } if (!P.foot || !P.walks) st.top = 0; reach(st); if (st.mode === 'walk') { st.hx = st.x; st.hz = st.z; }
      if (P.kind === 'dig' && P.post && !P.done && !P.side.posts.includes(P.post.id)) { const k = tasks.find((o) => o.kind === 'dig' && o.side.posts.includes(P.post.id)); if (k) { if (done(P.task)) shout('passDone', { x: st.x, y: 3, z: st.z, kind: 'dig', q: 1 }); P.side = k.side; P.task = B.plan = last = k; } }      // over at another side's marks: that is the side you are digging now
      if (PL && isPlug(P)) lit = fence.live || 0; if (P.done) end(P.task, true);
    },
    /** For play/pick.js: the work you could start where you stand. */
    choices() {
      if (TW) return EP.point ? TW.label() : []; if (B.auto || !idle()) return []; const m = missing(); if (m) return [{ key: 'why', id: m.id, x: m.x, z: m.z, y: 5, near: 4, say: m.say, bare: true, dead: true }];
      return seen.go.map((o, i) => { if (o.pt) { const k = kindOf(o.q), need = (o === seen.at ? B.wantTool && B.kit?.byName?.(B.wantTool) : okay === k ? '' : B.kit?.lacks?.(k)) || ''; return { key: 'start', k: 'Space', id: o.pt.id, at: o.q.id, x: o.x, z: o.z, y: 4.4 + (o.q.run ? lowOf(fence, o.q.run) : 0), near: o.q.run?.up ? 11 : 4, w: (need ? 2 : 0) + i * 0.05 - (o.q === last ? 1 : 0), say: `${o.pt.say || `${o.pt.begun ? 'Carry on: ' : ''}${o.pt.begun ? lower(say(k, o.q)) : say(k, o.q)}, side ${o.q.side.i + 1}`}${need ? `. Grab ${need} first` : ''}`, bare: true }; } const c = startChoice(o.x, o.z, `${say(o.q.kind, o.q)}, side ${o.q.side.i + 1}`, (o === seen.at ? B.wantTool && B.kit?.byName?.(B.wantTool) : B.kit?.lacks?.(kindOf(o.q))) || '', o.q === shy); c.id = o.q.id; c.w += i * 0.05 - (o.q === B.plan ? 1 : 0); return c; });
    },
    /** Once a second or so is enough. */
    tally() { const n = tasks.filter(done).length; B.bd = W.board(); B.progress = n === tasks.length ? 1 : min(0.99, max(n / tasks.length, B.bd.v)); return n === tasks.length; },
    finish() { if (B.done) return; B.pass = null; B.plan = null; B.help = false; if (hand.onAuger) st.mode = 'walk'; tidy(); B.done = fence.done = true; B.progress = 1; B.bd = W.board(); B.quality = overallQ(fence); },
    /** The other one is gone: what was half done can be picked up by anybody. */
    release() { B.settle?.(); if (!pal.on) for (const p of fence.posts) if (p.state === 'post' && p !== B.pass?.post) p.drop = 0; for (const p of fence.posts) if ((p.state === 'mark' || p.state === 'bydig') && p.hole && !p.hole.open && !p.hole.part && !(B.pass?.kind === 'dig' && B.pass.post === p)) Object.assign(p.hole, { part: true, pl: 0, ml: p.hole.lean || 0, bites: p.hole.bites || 0, spot: p.hole.spot || 0 }); },
    /** The one line of help, and where the arrow goes. */
    tell(K) {
      const q = B.plan, n = pal.name || 'your friend', N = pal.name || 'Your friend', side = (k) => `side ${k.side.i + 1}`; if (B.done || B.pass) return null; if (TW) return TW.tell(K, n); if (B.help) return { text: pal.c?.startsWith('stringer') ? 'Hold it level!' : /^(drive|set\d)/.test(pal.c || '') ? 'Hold it plumb!' : 'Pull!', loud: true };
      if (note) return { text: note.text }; const rl = idle() && !seen.go.length && railStop(); if (rl) return { text: rl.say, loud: true }; const th = fence.spec.farm && farmTell(pal, st, n); if (th?.close) return th; const dh = DW?.tell(pal, st, hand, out, K, n, foot(), !!seen.at); if (dh?.take) return dh; const hq = startable(); if (!hand.onAuger && (seen.at ? gap(seen.at.q.run) : q && byH(q) && fence.runs.some(gap))) { const a = rig().state; return { text: `Drive the ${NM()} through the gap and dig. Then this stretch goes back up`, mark: [a.x, 6, a.z, NMB()] }; } if (hq?.pt) return { text: K('Space', (hq.pt.say || say(hq.q.kind, hq.q)).toLowerCase()), loud: true, here: true }; if (hq) return { text: K('E', `${hq.q === shy ? 'Carry on' : 'Start'}: ${lower(say(hq.q.kind, hq.q))}, ${side(hq.q)}`), loud: true, mark: [hq.x, 4, hq.z, say(hq.q.kind, hq.q)], here: true };      // work at your feet comes before anything else it could say
      if (th) return th; if (B.spots) return { text: `You are the spotter. Stay here and wave ${n} in` }; const left = beside(); if (left) return { text: K('Space', `${N} has stopped. Take over ${THE[left.kind]}`), take: true }; const r = pal.on && pal.c?.startsWith('mesh') && pal.w && !out ? by.get(pal.c) : null, pulling = r && (pal.ph === 'pull' || pal.ph === 'rig');
      if (hand.onAuger && fence.old && !leaving && !digable().length && fence.posts.some((p) => p.state === 'mark')) { const a = rig().state, m = fence.posts.filter((p) => p.state === 'mark').sort((p, o) => hypot(p.mx - a.x, p.mz - a.z) - hypot(o.mx - a.x, o.mz - a.z))[0]; return { text: `Nothing to dig yet. ${IN_WAY_SAY[inWay(fence.old, m.mx, m.mz)] || ''}` }; }
      const wt = WD?.tell(pal, st, hand, out, K, n) || DW?.tell(pal, st, hand, out, K, n, false, !!seen.at); if (wt) return wt;
      if (pulling && hypot(pal.x - st.x, pal.z - st.z) < 40 && !hand.full && st.mode === 'walk') return { text: hypot(pal.x - st.x, pal.z - st.z) < (foot() ? 7 : 11) ? `${K('Space', `hold to help ${n} pull`)}` : `Help ${n} with the big pull`, mark: [pal.x, 7, pal.z, 'Pull here'], take: hypot(pal.x - st.x, pal.z - st.z) < 11 };
      if (!q && fence.live && PL && tasks.some((k) => shocks(k.kind) && !done(k))) { const [x, z] = spot(PL.pull); return { text: 'The hot wire is live. Unplug it before you work on the fence', mark: [x, 4, z, say('funplug')] }; }
      if (!q) {
        const w0 = B.hands && !B.auto && tasks.some((k) => k.kind === 'dig' && !done(k) && bigOnly(k)) && B.augerFor?.(true); if (w0) return w0;      // Career: only big posts are left to dig here
        const c = tasks.find((k) => !done(k) && !theirs(k)), mine = c && spot(c); if (r) return { text: `${N} is rolling out the mesh. Meet at the end post and help pull`, mark: endOf(r) };
        if (!c) { const o = tasks.find((k) => !done(k)); return { text: o ? `Last bit. ${N} is ${DOING[o.kind]}` : '' }; } const wait = tasks.find((k) => !done(k) && theirs(k)); return { text: `Next: ${lower(say(c.kind))}, ${side(c)}.${wait ? ` ${N} is ${DOING[wait.kind]} first` : ''}`, mark: c.kind === 'dig' ? null : [mine[0], 4, mine[1], say(c.kind)] };
      }
      if (q.run?.up && !aloft() && !B.auto) { const [x, z] = spot(q); return { text: `Next, higher up: ${lower(say(q.kind, q))}, ${side(q)}. ${FROM_LIFT}`, mark: [x, lowOf(fence, q.run) + 4, z, say(q.kind, q)] }; }
      if (B.stop?.folk) return { text: B.stop.say, loud: true, mark: [B.stop.x, 6, B.stop.z, B.stop.name === 'cow' ? 'Cow' : 'Neighbour'] };
      if (B.stop) { const m = B.stop.state ? B.stop : rig(), nm = m.name || 'auger'; return st.mode === m.kind ? { text: 'Drive it off the fence line, then get off' } : { text: st.near === m.kind ? K('E', `get on and move the ${nm}`) : `Move the ${nm}. It is on the fence line`, loud: true, mark: [m.state.x, 6, m.state.z, 'Move it'] }; }
      const [x, z] = spot(q); if (isPlug(q)) return { text: q.kind === 'fplug' ? 'Last thing: plug in the hot wire' : 'The hot wire is live. Unplug it before you work on the fence', mark: [x, 4, z, say(q.kind)] }; if (out && pal.c === q.id && !hand.onAuger) return { text: q.kind === 'dig' ? (DIG(st.near) ? K('E', `Take over the ${NM()}`) : `${N} has stopped. Take over the ${NM()}`) : `${N} has stopped. Take over ${THE[q.kind]}, ${side(q)}`, mark: DIG(st.near) && q.kind === 'dig' ? null : [x, q.kind === 'dig' ? 6 : 4, z, 'Take over'] };
      if (DG(q)) { if (hand.onAuger) { const p = markOn(q) || { mx: x, mz: z }; return leaving ? null : { text: `Bring the ${NM()} to the paint. Any mark, any side`, mark: [p.mx, 3, p.mz, 'Dig here'] }; } const swapIt = !B.auto && fence.rigs && !fence.rigs().some((r) => r.digs && Math.abs(r.state.z) < 5000) && fence.rigs().find((r) => !r.digs && Math.abs(r.state.z) < 5000); /* one stands here with something else on it */ if (swapIt) return { text: `You could dig next. Change to the auger on the ${swapIt.name} first`, mark: [swapIt.state.x, 6, swapIt.state.z, 'Change to the auger'] }; return { text: DIG(st.near) ? K('E', `Get on the ${NM()}`) : q === shy ? `The hole keeps. Get back on the ${NM()} any time` : `You could dig next. The ${NM()} is over there`, mark: DIG(st.near) ? null : [x, 6, z, 'Auger'] }; }
      if (q.kind === 'drivem' && !B.auto) { const w = DW.where(st, hand.onPound, K); if (w) return w; } if (B.hands && !B.auto && byH(q)) { const w = B.augerFor?.(bigOnly(q)); if (w) return w; }      // Career: a machine here has the post pounder on, and its auger is here too
      const close = hypot(x - st.x, z - st.z) < NEAR + 2; if (hand.full && close && st.carry !== 'barrow') return { text: K('E', 'Put it down to get to work') };
      if (B.auto && q === shy && close) return { text: K('Space', 'Carry on here') }; if (q.kind === 'set' && !holes(q).length) return { text: `Follow the ${CALL[rig().kind] || 'auger'}. You set the posts behind ${n}`, mark: [x, 4, z, 'Start here'] }; const big = B.kit?.lacks?.(kindOf(q)); return { text: `Next, if you like: ${lower(say(q.kind, q))}, ${side(q)}${big ? `. It takes ${big}` : ''}${byH(q) && B.open?.size && !fence.runs.some(isDown) ? `. Or take a stretch of ${[...new Set([...B.open].map((i) => `side ${fence.runs[i].side + 1}`))].join(' or ')} back down to let the ${NM()} through` : ''}`, mark: [x, 4, z, say(q.kind, q)] };
    },
  }; Object.defineProperties(B, Object.getOwnPropertyDescriptors(calls));
  const endOf = (q) => { const r = q.run, sd = q.side, s = r.s0 + (r.mesh.from === 1 ? -3 : r.len + 3); return [sd.ax + sd.ux * s, 5, sd.az + sd.uz * s, 'Pull here']; };
  /** A second pair of hands on the come-along. */
  function helping(dt, input) {
    if (DW && DW.hold(B, pal, st, out, hand, input, tidy, !!seen.at) !== null) return;      // a post to keep plumb while it goes down
    if (WD && WD.hold(B, pal, st, out, hand, input, tidy) !== null) return;      // a stringer to hold level, not a mesh to pull
    if (B.help && pal.ph === 'fling' && pal.c?.startsWith('mesh')) { const q = by.get(pal.c), d = q.run.mesh.from === 1 ? -1 : 1; B.fl = makeFling(st, { ux: -q.side.ux * d, uz: -q.side.uz * d, d: flingOf(fence.hard, q.run.len) + 2.4 }); shout('fling', { x: st.x, y: 3, z: st.z, who: 'you' }); return; }      // it let go: you go too
    const on = pal.on && pal.c?.startsWith('mesh') && pal.w && !out && (pal.ph === 'pull' || pal.ph === 'rig') && st.mode === 'walk' && !hand.full && !B.pass && input.act.down && hypot(pal.x - st.x, pal.z - st.z) < (foot() ? 7 : 12); if (!on) { if (B.help || B.round) { B.help = B.round = false; tidy(); } return; }
    B.round = false; const q = by.get(pal.c), sd = q.side, d = q.run.mesh.from === 1 ? -1 : 1, ux = sd.ux * d, uz = sd.uz * d, Wl = walls(fence); let x = pal.x + ux * 2.4, z = pal.z + uz * 2.4;
    if (!walk.on && blocked(Wl, st.x, st.z, x, z)) { const k = (x - sd.ax) * sd.ux + (z - sd.az) * sd.uz, mine = (st.x - sd.ax) * sd.nx + (st.z - sd.az) * sd.nz < 0 ? -1 : 1; x = sd.ax + sd.ux * k + sd.nx * mine * 1.8; z = sd.az + sd.uz * k + sd.nz * mine * 1.8; }      // he is on the other side of the mesh: grab it and heave from this side
    if (!foot() && (walk.on || blocked(Wl, st.x, st.z, x, z))) { if (!walk.on) walk.go(st, [x, z]); B.help = false; if (walk.step(dt, st)) { B.round = true; return; } } B.help = hypot(x - st.x, z - st.z) < 2.5; B.round = !B.help; st.path = { ax: x - ux * 6, az: z - uz * 6, bx: x, bz: z, side: 0, max: B.help ? 4 : 9, auto: true }; st.facing = -1; st.pose = 'pull'; reach(st);
  }
  void abs; return W;
}

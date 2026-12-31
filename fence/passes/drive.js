// fence/passes/drive.js: posts driven into the ground, no hole and no concrete. Every post with p.driven, of any kind: how tall, how fast, which
// tool and what it pays come from its row in fence/driven.js. No three.js.
//
// It goes down by blows, whatever drives it: the weight comes up, falls, and the post drops a step in that very moment (land). Between two
// blows it stands still. How big the step is: how far it would get in the time of one blow, so hard ground and a slow tool mean more blows.
//
// Carry a post to its paint mark, tap ACT and it goes up with the driver already on its top end. Hold ACT and it goes down. It creeps out of
// plumb as it goes: push it back the same way as a post in concrete (fence/passes/set.js), early, because the ground grips it more with every
// foot. Alone that is hard work; with somebody holding it, easy. Let go when the painted ring on the post meets the grass: 3 ft down on houses
// and farms, 4 ft on everything else. Too deep: pull it back up a little, or leave it and it is worth less. A rock does not stop it: it goes
// very slowly through that bit and gets knocked badly off plumb. Push it back while it is still in the rock.
//
// On the beat (VARY.beat in fence/vary.js): a ring closes on the post in time with the blows. Hold Space and it goes down as it always did; press on the ring and that
// blow goes further. Hard ground has a slower beat with heavier blows. Near the depth the ring is gone, so he can stop on the mark.
//
// Tall posts are driven from a step ladder: he carries it to the post, stands it level (a tap on the ring), and climbs it with W. As the post
// goes down he comes down with it. f.lad says where it stands: { x, z, h, at: the post it stands at or null, on: it is being stood up, up: when it was last in somebody's hands (f.t) }. duo/work.js tells the others.
//
// The machine: the real skid steer or the real mini excavator (actors/loader.js, actors/excavator.js) while it wears the post pounder. It is the only way to
// drive a wood farm post, and what big Projects use for all of them. That is a pass of its own on the same side (kind 'drivem'). f.rig says which machine that is (f.rig.m) and where it stands (fence/model.js rigRecord).
// This is the work and nothing else: the seat, the driving, the solid size and the place are the machine's own (actors/player.js), and duo/work.js starts and stops the work as he gets on and off, as it does when he digs.
// Nothing in here moves or turns it for him. A ring on the grass shows where the mast stands, another one where a post is wanted (fence/fx.js, as when he digs). Space: the post goes in where the mast is, on the mark or
// beside it, if a mark is within MAST.catch. Near a mark it goes slower (m.fine, m.fineT), and while a post is set, driven or pulled it stands still (m.still). W or S drives off.
// It holds one post: f.rig.n is 1 with one in the jaws and 0 without (play/load.js puts it in). It is 0 the moment that post stands in the ground by itself. No number at all: loaded.
// The page's own test player (build.auto) and dev/ builds without a player roll it beside the line from post to post and stand square to each, as they always did: only for them it is put there (rollOn).
//
// How deep (MAST, players with the new hands only): every blow drives it further, also past the mark, and letting go finishes nothing. It is finished when he leaves it: walks or drives off, or E.
// Q pulls one that is too low back up for as long as he holds it, and that costs MAST.loose of the grade.
// A finished one with nothing on it yet comes right out the same way: the mast over it, and Q held (takeOut). So his own posts never shut the machine out of the rest of the yard: he pulls one, drives through, and drives it
// again from the other side. It lies on the grass under the mast (play/load.js). It is not paid twice: only what is better than it was counts. Pushing on against a stretch that is up already: that one may come back down (f.rigOpen, fence/passes/down.js).
//
// Everything about a post is on the post, so anybody can carry on with it: state 'stake' (paint only), 'post' (standing, p.high is how far it
// still has to go), 'set'.
import { clamp, lerp, ramp, lane, brake, wob, near, handOn, jumps } from './common.js';
import { makeOf, tallOf, byMachine, driveDepth, drivenNames } from '../driven.js';
import { leanRight, setLeanRight, lineQ, refit, isTall, rigRecord } from '../model.js';
import { RUNGS, backAt } from '../../actors/rungs.js';
import { GRADES, PERFECT, GOOD, stepOf, beatBands, beatQ, fallBands, note, row, tighten, capped, zone } from '../grade.js';
import { VARY, beaten, beatIn, dealt, isShort, graded } from '../vary.js'; import { CATCH, helpOf, makeCalls, wayTo } from './dig.js';
import { handy, gradeAt, quickOf } from '../now/grammar.js'; import { toolOf, widen } from '../now/tool.js'; import { POST } from '../now/dials.js'; import { postNow, ring as putRing, clear, answer, older } from '../now/postsigns.js';
import { vary, groove, GROOVE, share } from '../../play/groove.js'; import { isUp } from './down.js'; import { makeRig } from '../standin.js';

export { driveDepth };
/** Every number to tune, for pipe. Another kind of post changes the ones it names (tune, in fence/driven.js). How deep is DEPTH in fence/driven.js. */
export const DRIVE = {
  feet: 0.6,           // feet a second with the gas pounder in easy ground
  easy: 0.45,          // the last feet, where it slows down on its own so you can stop on the mark
  slowest: 0.3,        // how slow, 1 = full speed
  ok: 1.25,            // inches off the ring that still count as on it
  deepest: 8,          // inches past the ring it can be driven
  drift: 4.3,          // degrees a second it wanders off plumb at the start, alone
  run: 0.55,           // how much a lean makes itself worse, alone
  held: 0.22,          // how much of those two is left with somebody holding it
  take: 1.3,           // how fast the ground takes the post where you push it
  stroke: 0.66,        // seconds a blow with the hand driver
  beat: 0.3,           // seconds a blow with the gas pounder
  bite: [1.29, 0.74],  // how much of its speed it has at the top, and at the ring: the steps get shorter on the way down. The whole post takes as long as at 1 all the way
  up: 0.95,            // seconds to walk the post up
  jack: 0.22,          // feet a second one that went too deep comes back up
  speed: 1.35,         // with a friend holding it
};
/** Where in a blow the weight lands, 0..1, and how high it is lifted then, 0..1: up, a breath, and down hard. */
export const LAND = 0.72, strokeOf = (s) => { const u = clamp(s / 0.5); return u * u * (3 - 2 * u) * (1 - clamp((s - 0.6) / 0.12) ** 2); };
/** The same blow on somebody else's screen, from when the last one rang (p.jolt): it goes up again and waits up there for the next one. beat: seconds a blow. */
export const swingOf = (f, p, beat) => { const s = LAND + ((f.t || 0) - (p.jolt ?? -99)) / beat; return s < 1 ? s : Math.min(0.6, s - 1); };
/** Seconds a blow in the ground of this post: tool 'gas', 'hand' or 'mach'. Slower in hard ground, and every blow is that much heavier, so the post takes as long. */
export const beatOf = (p, tool, D = DRIVE) => (tool === 'mach' ? MACH.beat : tool === 'gas' ? D.beat : D.stroke) * beatIn(p);
/** A rock: how fast the post goes through it (1 = no rock) with the gas pounder, the hand driver and the machine, and how hard it is knocked over. */
export const ROCK = { gas: 0.25, hand: 0.35, mach: 0.35, first: 108, knock: 81, every: 0.5, loose: 0.42 };      // his answer, 2026-12-22: a quarter of the speed, and the knock half as big again as it was (72 and 54)
/** The step ladder. over: handles higher than this over the grass need it (gas pounder, hand driver). reach: how high he likes them over his boots. most: the highest step. */
export const LADDER = { over: [7.7, 6.9], reach: [6.1, 5.5], handle: [0.55, -0.82], most: 7, step: 0.34, ring: 0.36, beat: 1.5, rock: 0.7, on: RUNGS.on, ease: 9 };
/** How tall the one step ladder of this Project is, feet: tall enough for its tallest post. */
const HIGH = new WeakMap();
export function ladderHigh(f) { if (!HIGH.has(f)) { let n = 0; for (const p of f.posts) if (p.driven) n = max(n, stepFor(f, { ...p, state: 'stake' }, true)); HIGH.set(f, max(5, n + 1.2)); } return HIGH.get(f); }
export { stepOut } from '../../actors/rungs.js';
/** The machine: how far from the post it stands, how far its arm sits to one side, how fast it rolls and turns, and what it changes in DRIVE. body: half its width and length, what has to be clear of everything solid (roomFor). */
export const MACH = { loader: { reach: 6.9, side: 0, seat: [0, 2.95, 0.35], body: [2.95, 3.85] }, ex: { reach: 8.2, side: 0.55, seat: [-1.32, 2.5, 0.2], body: [2.8, 3.7] }, roll: 9, turn: 2.6, beat: 0.42, tune: { drift: 2.1, run: 0.3, feet: 0.85 } };
/** A player on it, and how deep any player drives. catch: how far off a mark the mast may stand and still drive that post, feet. over: the same for a post that stands half driven already. near: from how far out to how close it gets slower
 *  and turns slower under his hands, feet, down to creep and turn of what it does elsewhere. aim: how near a mark gets its ring. slowest: DRIVE.slowest for him, so every blow near the mark still counts. deepest: inches past the mark it can be driven.
 *  loose: what pulling one back up costs of its grade. back: inches over the mark he can pull it. off: seconds of W to walk on from it, and of W or S to drive off. high: one that sticks up more inches than this is left standing half driven and not called finished. lower: seconds to let the post down from the jaws. out: seconds of Q to pull a finished one out, and grab: from how far off it, feet. push: seconds he pushes on against his own fence before he is told about it. */
export const MAST = { catch: CATCH, over: 1, near: [5, 1.2], creep: 0.4, turn: 0.32, aim: 12, slowest: 0.5, deepest: 12, loose: 0.15, back: 6, off: [0.4, 0.2], high: 6, lower: 0.35, out: 1.2, grab: 2, push: 0.8 };
/** Where the mast stands on the grass: right under the hammer, as it is drawn. R: { kind, x, z, h }. */
export const mastTip = (R) => { const m = MACH[R.kind] || MACH.loader, c = cos(R.h), n = sin(R.h); return { x: R.x - n * m.reach + c * m.side, z: R.z - c * m.reach - n * m.side }; };
/** Where the middle of the machine has to be for the mast to stand at x, z, pointing h. */
export const underMast = (R, x, z, h = R.h) => { const q = mastTip({ kind: R.kind, x: 0, z: 0, h }); return { x: x - q.x, z: z - q.z, h }; };
// What the ground does to a post going in. fast: speed. grip: how far down before it starts to hold and when it is solid. drift: wander.
const FEEL = {
  loam: {},
  clay: { fast: 0.74, grip: [0.08, 0.6], note: 'Clay grips early. Get it plumb in the first foot' },
  sand: { fast: 1.2, drift: 1.55, grip: [0.3, 1], note: 'Sand. It wanders, keep pushing it back' },
  rock: { fast: 0.9, note: 'Stones in the grass. Listen for a rock' },
  root: { fast: 0.88, note: 'Roots push it over' },
  wet: { fast: 1.3, drift: 1.25, grip: [0.35, 1], note: 'Soft and wet. It goes down fast' },
  fill: { fast: 0.86, drift: 1.1, note: 'Old bricks down there. They kick it over' },
};
/** The live scale (fence/grade.js): degrees off plumb, inches off the ring. */
/** A bad gas pounder rattles the post about: a knock this hard every so many seconds, as hard as its jump says. */
const RATTLE = 15, RATTLES = 0.42, /** In the groove: one blow near the mark is this big at the most, in parts of how far PERFECT reaches to one side. */ ONE = 1.5;
const PLUMB = fallBands(0.6, 5.4), DEEP = fallBands(0.8, 6.2), /** Feet off the paint, as dig.js has it. */ SPOT = fallBands(0.25, 1.45), LEVEL = beatBands(LADDER.ring);
const BEHIND = 1.45, HOUSE = 13, SLOW = new Set(['brick', 'root', 'stiff', 'rock']), { abs, ceil, hypot, min, max, sin, cos, atan2, sign } = Math, wrap = (a) => atan2(sin(a), cos(a));

const tuned = new Map();
/** The numbers for one kind of post. */
const tuneOf = (Y, mach) => { const k = Y.name + Y.r + !!mach; if (!tuned.has(k)) tuned.set(k, { ...DRIVE, ...Y.tune, ...(mach ? MACH.tune : null) }); return tuned.get(k); };
/** How far into the ground a driven post is now, feet. */
export const downOf = (f, p) => (p.state === 'post' || p.state === 'set' ? driveDepth(f, p) - p.high / 12 : 0);
/** Still to do, whoever started it. */
export const undriven = (p) => !!p.driven && p.state !== 'set';
/** The step he has to stand on for this post, feet over the grass. 0: he reaches it from the ground. on: he is up there already, so it is what he likes and not what he can just manage. */
export function stepFor(f, p, byHand, on = false) {
  if (byMachine(f, p)) return 0; const k = byHand ? 1 : 0, up = p.state === 'post' || p.state === 'set' ? p.high / 12 : driveDepth(f, p), h = tallOf(f, p) + up + LADDER.handle[k];
  return h <= (on ? LADDER.reach[k] + 0.1 : LADDER.over[k]) ? 0 : clamp(ceil(h - LADDER.reach[k] - 0.12), 1, LADDER.most);
}

/** A push that follows the picture, along (dx, dz): A D while that runs across the screen, W S once the camera has come round. No yaw: `plain`. flat: A D whatever he looks at, for whoever sits on the machine: W and S are the machine's. */
function pusher(dx, dz, plain, flat = false) {
  let deep = false, face = 1; const o = (input) => {
    const y = input.yaw; if (typeof y !== 'number') { deep = plain === 'my'; face = 1; return input[plain] || 0; }
    const a = Math.cos(y) * dx - Math.sin(y) * dz, b = -Math.sin(y) * dx - Math.cos(y) * dz; if (flat) { if (Math.abs(a) > 0.15) face = a < 0 ? -1 : 1; return (input.mx || 0) * face; } if (deep ? Math.abs(a) > 0.8 : Math.abs(a) < 0.6) deep = !deep;
    face = (deep ? b : a) < 0 ? -1 : 1; return (deep ? input.my || 0 : input.mx || 0) * face;
  };
  /** The key that pushes it that way (sign v). */
  o.key = (v) => (deep ? (v * face > 0 ? 'W' : 'S') : v * face > 0 ? 'D' : 'A'); o.words = (v) => (deep ? (v * face > 0 ? 'away from you' : 'toward you') : v * face > 0 ? 'to the right' : 'to the left');
  Object.defineProperty(o, 'deep', { get: () => deep }); return o;
}

/** mach: the posts the machine drives, with it. Else the ones driven by hand or with the gas pounder. */
export function makeDrive(ctx, side, rev = false, mach = false) {
  const f = ctx.fence, L = lane(f, side, rev), mine = side.posts.map((i) => f.posts[i]).filter((p) => p.driven && byMachine(f, p) === mach), only = !mach && ctx.aim?.post, foot = !!ctx.foot?.(), left = () => mine.filter((p) => p.state !== 'set' && (!only || p === only)); if (rev) mine.reverse(); if (mach && !foot && f.rig && !f.rigAt) makeRig(f);      // pretend players on a fence with no page round it (dev/, fence/check.mjs): a plain machine for them. In the game the real one is there already (play/gear.js)
 
  // the post in hand: its kind, its numbers, how deep it goes, how tall it stands
  let Y, D, T, tall; const pick = (p) => { Y = makeOf(f, p); D = tuneOf(Y, mach); T = driveDepth(f, p); tall = tallOf(f, p); };
  const P = { kind: mach ? 'drivem' : 'drive', mach, side, lane: L, progress: 0, done: !left().length, phase: 'walk', post: left()[0] || null, count: mine.length, lean: 0, leanV: 0, bias: 0, grip: 0, near: 9, t: 0, deep: 0, target: 0, gas: mach || (ctx.has?.('pounder') ?? true), swing: 0, step: 0, climb: 0, lad: false, on: false, rock: false, /** Seconds from the beat, or null: this one has none now. */ be: null, /** In the groove: straight down, he only lets go. */ short: false, /** In the groove, for a player himself: how much faster it goes than plain, 1 or more. 0: not in it. live: something pushes this one over (a rock, bricks or roots on the way down, sand, no string, a rattling pounder), so it leans as it always does and he pushes it back. twice: he let go just short of the mark and went on: it is worth what it is worth, and the groove is over. */ quick: 0, live: false, twice: false };
  if (P.post || mine[0]) { pick(P.post || mine[0]); P.target = T; }
  /** A player himself (fence/now/): six posts in ten that have the ring for the crew have it for him, it is up long enough to read, and what the post wants is on the name plate before the first blow. */
  const N = handy(ctx, { up: mine.some(isTall) }) ? postNow('drive', 'Drive the post', 'press', POST.beat) : null; let up1 = false, past = false, mist = 0; P.frame = !!N; /** He drives the machine himself. */ const own = mach && foot; P.spotter = 0; P.spot = 0; P.at = { x: 0, z: 0 };
  const rings = (p) => beaten(p) && (!N || dealt(p, 3) < VARY.beat.share * POST.beatShare);
  const STILL = { spot: 1, jump: 0 }, /** m.fine while he brakes for Space or Q. */ BRAKE = 0.001; let slow = 0, clock = 1, was1 = false, blows = 0, hot = 0, ring = false, carries = false, round1 = 0, tapped = -9, downAt = -9, heldT = 0, HD = STILL, rattle = 0, first = P.post, F = FEEL.loam, up = 0, away = 0, held = false, owed = false, band = null, loose = 0, bang = 0, wobble = 0, beat = 0, went = null, me = null, h = 0, stall = 0, loosely = 1, rise = 0, pace1 = 0, want = 0, said = -9, loaded = false; const call = makeCalls(ctx);
  const across = pusher(-L.uz, L.ux, 'mx', mach && foot), along = (p) => (p.mx - L.ox) * L.ux + (p.mz - L.oz) * L.uz, rig = () => rigOf(f), K = () => MACH[rig().kind] || MACH.loader;
  /** Which side of the line the machine works from: the yard side, unless there is no room for it there. */
  let lat = mach ? (() => { const r = K().reach, ok = (k) => !f.freeAt || mine.every((p) => { const [x, z] = L.at(along(p), k * r); return f.freeAt(x, z); }); return r * (ok(L.inR) || !ok(-L.inR) ? L.inR : -L.inR); })() : 0;
  let TL = null; const tool = () => { P.gas = mach || (ctx.has?.('pounder') ?? true); if (N && !mach) { TL = toolOf(ctx, 'drive'); N.tool = P.gas ? TL.title : 'Hand driver'; } const k = () => (TL ? TL.pace : ctx.pace?.('drive') ?? 1); return P.gas ? (mach ? 1 : Y.first === 'hand' && Y.hand ? lerp(Y.hand, 1, k()) : k()) : Y.hand ?? k(); };      // which driver he has, and how fast it goes with it. Posts that go in well by hand: every level of the gas pounder still beats that
  /** He faces the post, looking down the line. Close to the house he stands past it and looks back: the camera is behind him and must not be in the wall. The machine stands square to the line. */
  const stand = (p) => { const s = along(p); if (mach) return [s + K().side * (lat < 0 ? 1 : -1), s < HOUSE && s + BEHIND < L.len - 0.5 ? -1 : 1]; return s < HOUSE && s + BEHIND < L.len - 0.5 ? [s + BEHIND, -1] : [s - BEHIND, 1]; };
  /** Pretend players only: the machine's place for post p, square to the line where all of it fits (rigFits), else turned round the post as little as it takes: clear of the posts that stand and with room to back out, if there is such a place. */
  let slot = null; const place1 = (p, k, sd = sign(lat || 1)) => { const r = sd * K().reach, e = K().side * (r < 0 ? 1 : -1), c = cos(k), n = sin(k), turn = (x, z) => [p.mx + x * c + z * n, p.mz - x * n + z * c], [ax, az] = turn(L.ux * e, L.uz * e), [x, z] = turn(L.ux * e + L.rx * r, L.uz * e + L.rz * r); return { p, x, z, ax, az, h: atan2(x - ax, z - az), s: (x - L.ox) * L.ux + (z - L.oz) * L.uz, r: (x - L.ox) * L.rx + (z - L.oz) * L.rz }; };
  const findSlot = (p) => { for (const bare of [2, 1, 0]) for (let i = 0; i < 46; i++) for (const q of i ? [place1(p, i * 0.07), place1(p, -i * 0.07)] : [place1(p, 0)]) if (roomFor(f, q.x, q.z, q.h) && !f.wallTo?.(p.mx, p.mz, q.x, q.z) && (!bare || !i || !onPost(f, q)) && (bare < 2 || backs(f, q))) return q; return null; }, slotOf = (p) => (slot?.p === p ? slot : slot = findSlot(p) || place1(p, 0));
  const tally = () => { P.progress = mine.length ? mine.filter((p) => p.state === 'set').length / mine.length : 1; };
  const sees = (p) => { p.high = (T - P.deep) * 12; p.depth = P.deep; setLeanRight(p, P.lean, L.ux, L.uz); };
  const refits = (p) => { for (const r of f.runs) if (r.posts.includes(p.id)) refit(f, r); };
  /** It may drive again, now. */
  const free = () => { const m = rig().m; if (m) m.still = false; };
  /** The jaws let go of the post: it stands in the ground. */
  const spent = () => { const R = f.rig; if (own && loaded && R && R.n !== undefined) R.n = 0; loaded = false; };
  /** Hardly in the ground, or not at all: it comes out again. The machine's own stays in the jaws. */
  const undo = (p) => { p.state = 'stake'; p.high = p.lean = p.drop = 0; if (own) { p.x = p.mx; p.z = p.mz; refits(p); loaded = false; } };
  /** What he reads at the bottom when Space does nothing, once in a while and not at every press. */
  const say = (text) => { if (P.t - said > 1.5) { said = P.t; ctx.emit('digNote', { text, who: 'you' }); } };
  tally();
  // ── the machine ──
  const door = () => rigStep(f), /** Is he in the seat of the machine that wears the pounder? */ seated = (st) => { const m = rig().m; return !!m && st.mode === m.kind; };
  /** Pretend players only: where it rolls (V) while they lead it along st.path, a step of the way at a time. It stands still while they hammer. */
  let V = null; const rollOn = (dt, st) => {
    const p = V.path = st.path || V.path, m = rig().m; if (!p || !m) return; const l = hypot(p.bx - p.ax, p.bz - p.az) || 1, ux = (p.bx - p.ax) / l, uz = (p.bz - p.az) / l, rx = -uz, rz = ux, go = p.max; let s = (V.x - p.ax) * ux + (V.z - p.az) * uz, r = (V.x - p.ax) * rx + (V.z - p.az) * rz;
    V.speed = near(V.speed, go, dt * (go === 0 ? 40 : go < abs(V.speed) ? 26 : 16)); s = clamp(s + V.speed * dt, 0, hypot(p.bx - p.ax, p.bz - p.az)); r += (p.side - r) * min(1, dt * 4.5); V.x = p.ax + ux * s + rx * r; V.z = p.az + uz * s + rz * r; V.h = h + clamp(wrap(atan2(-ux, -uz) + (st.facing < 0 ? Math.PI : 0) - h), -dt * 6, dt * 6);
    if (P.phase === 'walk') m.place(V.x, V.z, h); else m.still = true; st.path = null; st.x = V.x; st.z = V.z;
  };
  /** On the machine while he is led round the fence to the next post (fence/build.js walks him there). */
  const inHand = () => { if (P.lad && f.lad) { f.lad.up = f.t || 0; f.lad.on = 0; } };
  P.carry = (dt, st) => { if (P.lad) { st.carry = 'stepladder'; inHand(); } if (own || !P.on || !V || !rig().m) return; st.mode = rig().m.kind; h += clamp(wrap(V.h - h), -MACH.turn * dt, MACH.turn * dt); rollOn(dt, st); };
  /** A pretend player gets off. Who plays himself gets off as he gets off any machine (actors/player.js). */
  const getOff = () => { if (own || !P.on) return; P.on = false; rig().m?.place(V.x, V.z, h); if (me) { const [x, z] = door(); me.x = x; me.z = z; me.mode = 'walk'; me.pose = 'idle'; me.path = null; } V = null; };
  /** He is off it all at once, in the middle of a post too: hardly in it comes out again, else it stays half driven. */
  const thrown = (p) => { letDown(); if (P.phase !== 'walk' && P.phase !== 'ride' && p?.state === 'post') { if (p.high > (T - 0.4) * 12) undo(p); else spent(); } P.swing = 0; P.be = null; };
  // ── the ladder ──
  /** He is on it: how high, and how far back from where he works, always outside it (actors/rungs.js). When nobody says this any more he climbs down (actors/player.js, crew.js). */
  const perch = (player, climbing, dt) => { rise = clamp(rise + (climbing ? 5 : -5) * dt); player.up = P.step; player.steps = ladderHigh(f); player.back = backAt(P.step, player.steps, rise * rise * (3 - 2 * rise)); player.rung = 3; };
  const needs = (p) => !mach && stepFor(f, p, !P.gas) > 0, laid = (p) => f.lad?.at === p.id;
  const lay = (x, z) => { f.lad = { x, z, h: atan2(-L.ux, -L.uz), at: null }; P.lad = false; };
  /** Is he there yet? Round the fence, not through it. */
  const goTo = (player, x, z, near = 1.3) => { if (hypot(player.x - x, player.z - z) < near) { went = null; return true; } const k = `${x.toFixed(1)},${z.toFixed(1)}`; if (went === k || !ctx.walk) { went = null; player.x = x; player.z = z; return true; } went = k; ctx.walk.go(player, [x, z]); return false; };

  if (mach && f.rig) YARD.set(f.rig, f); if (own) { P.on = true; h = rig().h; P.phase = 'ride'; first = null; }      // he sits on it already: that is what starts this work (duo/work.js)
  P.enter = (st) => { if (mach) { if (P.done || !st || foot) return null; const [x, z] = door(); return hypot(st.x - rig().x, st.z - rig().z) < 6 ? null : [x, z]; } const p = P.post || mine[0]; return p ? L.at(stand(p)[0], 0) : L.at(L.len / 2, 0); };

  let take = false; const next = () => {
    const was = P.post; P.swing = 0; P.be = null; P.post = left()[0] || null; if (P.post) { pick(P.post); P.target = T; } P.phase = 'walk'; P.lean = P.leanV = P.bias = P.step = P.climb = 0; P.rock = false; first = null; tally();
    if (was && laid(was) && !foot && P.post && needs(P.post)) take = true;      // it comes along to the next one, once he is down off it. On his own feet he leaves it standing until he wants it
    if (own) { P.phase = 'ride'; free(); } if (own && !P.post) rigOver(f, ctx.emit); if (!P.post) { P.done = true; P.progress = 1; if (P.lad && me) lay(me.x, me.z); if (!own) getOff(); }      // on his own feet he may go straight on to another side with it: duo/work.js
  };
  /** The ends and corners in concrete hold the string. Without it he can drive all he likes, only it wanders more. Farm fence has no string. */
  const strung = () => !!f.spec.farm || side.posts.every((i) => { const o = f.posts[i]; return o.driven || o.plate || o.state === 'set'; });
  const start = (p) => {
    pick(p); P.target = T; F = FEEL[p.ground.soil] || FEEL.loam; loosely = strung() ? 1 : 1.35; P.note = loosely > 1 ? 'No string yet: the end posts are not set. It wanders more' : F.note || ''; P.leanV = 0; away = 0; band = null; loose = 0; P.step = P.climb = rise = pace1 = P.swing = 0; P.rock = held = owed = false; P.short = isShort(ctx, 'drive'); P.quick = P.short && handy(ctx) ? 1 : 0; P.live = !!P.quick && (loosely > 1 || (F.drift || 1) > 1 || p.ground.bands.some((q) => SLOW.has(q.kind))); P.twice = was1 = false; slow = 0; clock = 1; blows = hot = heldT = 0; tapped = -9; P.be = null; ring = !P.short && rings(p); carries = !!P.quick && rings(p); if (P.quick) P.grip = 0; if (P.short) P.note = '';
    if (p.state === 'post') { p.drop = 0; P.deep = clamp(T - p.high / 12, 0, T + most() / 12); P.lean = P.bias = leanRight(p, L.ux, L.uz); P.phase = needs(p) ? 'climb' : 'hold'; return; }
    p.state = 'post'; P.deep = 0; P.lean = P.bias = P.short && !P.live ? 0 : p.ground.tilt * 1.6; p.drop = own ? 0 : 1; loaded = own; up = 0; sees(p); P.phase = 'stand'; ctx.emit('carryGrab', { x: p.x, y: 2, z: p.z, q: 0.5 });
  };
  /** How far past the mark it can be driven, inches. */
  const most = () => (N ? MAST.deepest : D.deepest);
  /** What it is worth. The live word and the pay both come from here. Too deep costs more than too high: the fence comes out low there. */
  const small = (b) => tighten(b, HD.spot), deeps = () => (HD.deep ? widen(DEEP, HD.deep) : small(DEEP)), /** On his feet with the gas pounder: he is on the ring where the depth bar says PERFECT, at every level, and so with the machine and the hand driver. The post is worth no more than its depth bar says, and PERFECT when both bars do. A pretend player: D.ok, an inch and a quarter. */ ok = () => (HD.deep || N ? deeps()[0] : D.ok), byBar = () => !!N || (HD.deep !== undefined && (HD.spot !== 1 || HD.deep !== 1)), /** Beside the mark, and pulled back up: off whatever the two bars say. */ less = () => 0.3 * ramp(P.spot, 0.25, 1.7) + (N ? loose : 0), worth = (high) => clamp(worth1(high) - less()), worth1 = (high) => { const q = clamp(0.68 * (1 - ramp(abs(P.lean), 0.6, 6)) + 0.32 * (1 - ramp(abs(high), 0.8, 7)) - 0.3 * ramp(-high, 1.4, 6) - (N ? 0 : loose)); if (byBar()) { const k = zone(high, deeps()), up = zone(P.lean, small(PLUMB)) === PERFECT; return k < PERFECT ? min(q, GRADES[k].q) : up ? max(q, GRADES[PERFECT].from) : capped(q, P.lean, small(PLUMB)); } return HD.spot < 1 ? capped(capped(q, P.lean, small(PLUMB)), high, deeps()) : q; };
  const finish = () => {
    const p = P.post; if (abs(P.lean) < 0.25) P.lean = 0; if (!N && abs(p.high) <= ok()) p.high = Math.round(p.high * 40) / 100;      // on the mark, near enough. A player's stays as he left it
    setLeanRight(p, P.lean, L.ux, L.uz); refits(p); p.state = 'set'; p.drop = 0; p.off = 0; spent();
    const two = vary.on && heldT > 0.8, far = byBar() ? ok() : 1.4, q = min(1, worth(p.high) + (two ? VARY.two.bonus : 0)); note(abs(P.lean) > 1.5 ? 'leaning' : p.high > far ? 'too high' : p.high < -far ? 'too deep' : P.twice ? 'two goes at it' : P.spot > 0.65 ? 'off the mark' : two && stepOf(q) >= GOOD ? 'two on it' : ''); p.setQ = q; graded(ctx, 'drive', q); if (P.twice) groove.end(ctx.me, 'drive'); if (ctx.who !== undefined) p.who = ctx.who; p.q = q * lerp(0.5, 1, lineQ(p));
    if (p.lean > 5) ctx.emit('crooked', { x: p.x, y: 3, z: p.z, q: lineQ(p), lean: p.lean });
    ctx.emit('postSet', { x: p.x, y: 0.1, z: p.z, q, terminal: false, driven: true, wood: Y.wood, ...(two ? { two: stepOf(q) + 1 } : {}) }); if (p.redo !== undefined && ctx.mend) { ctx.mend(p.redo, q, Y.pay, { x: p.x, y: tall + 0.9, z: p.z }); p.redo = max(p.redo, q); } else ctx.hit(q, Y.pay, { x: p.x, y: tall + 0.9, z: p.z });      // pays what the hole and the concrete would have
    next();
  };
  const knock = (deg) => { P.leanV += deg; };

  /** The post in the ground, whatever is going on: it leans, he pushes, the ground holds. blow: a blow just landed, and this is what it does to the plumb, in seconds of driving. */
  function sway(dt, input, blow = 0) {
    if (P.short && !P.live) { P.bias = P.leanV = 0; P.lean -= P.lean * Math.min(1, dt * 7); P.grip = ramp(P.deep / T, 0.14, 0.85); return; }      // in the groove it goes straight
    const G = F.grip || [0.14, 0.85], help = clamp(ctx.help?.() || 0), mx = across(input), p = P.post, own = lerp(1, D.held, help) * (1 + wobble); P.grip = ramp(P.deep / T, ...G) * (P.rock ? 1 - ROCK.loose : 1); const free = 1 - 0.93 * P.grip; P.helped = help > 0;
    if (blow) { P.bias += (wob(p.id * 7 + 3, P.t * 0.75) * D.drift * (F.drift || 1) * loosely + P.lean * D.run) * free * own * blow; P.bias += (P.lean - P.bias) * (1 - Math.exp(-D.take * blow)); }
    if (help) P.bias -= P.bias * help * 2.2 * free * dt;
    P.leanV += (mx * 74 * free - (P.lean - P.bias) * 13 * free) * dt; P.leanV -= P.leanV * (3.6 + 26 * P.grip) * dt; P.lean = clamp(P.lean + P.leanV * dt, -11, 11);
  }
  const clash = (p, q) => { ctx.emit('rock', { x: p.x, y: 0.2, z: p.z, q }); ctx.emit('clang', { x: p.x, y: tall + p.high / 12, z: p.z, q: 0.3 + 0.4 * q, wood: Y.wood }); };
  const bandAt = (d) => P.post.ground.bands.find((q) => SLOW.has(q.kind) && d >= q.d0 && d < q.d1) || null;
  /** In the groove: how much faster this one goes, from how long PERFECT is open on the mark at the plain speed: part of it is the slowing down there that goes, the rest quicker blows. But no blow so big that it jumps right over PERFECT. One that leans: no quicker than he can push it plumb (GROOVE.steer) while the ground is loose round it, and quicker as the ground takes hold, so at the mark it is as quick as any. A rock or roots right at the mark slow it down there as ever, and make it no quicker. */
  function quicker(pace) { slow = 0; const at = speedAt(T, 0) / through(bandAt(T)); P.quick = quickOf(ctx, 'drive', ok() / 12 / (at / (F.fast || 1) * pace) * 1000); ({ slow, clock } = share(P.quick, slowest())); const most = ONE * ok() / 12 / (speedAt(T, 0) / through(bandAt(T)) / slow * pace * beatOf(P.post, mach ? 'mach' : P.gas ? 'gas' : 'hand', D)); if (slow > most) { clock *= slow / most; slow = most; } if (P.live) clock = lerp(min(clock, share(min(P.quick, GROOVE.steer), slowest()).clock), clock, P.grip); }
  /** How fast it goes down d feet in, feet a second. */
  const through = (b) => (b?.kind === 'rock' ? (mach ? ROCK.mach : P.gas ? ROCK.gas : ROCK.hand) : b ? 0.5 : 1), slowest = () => (N && mach ? MAST.slowest : D.slowest), speedAt = (d, help) => { const b = bandAt(d); return D.feet * (F.fast || 1) * through(b) * lerp(...D.bite, clamp(d / T)) * lerp(slow || slowest(), 1, clamp((T - d) / D.easy)) * lerp(1, D.speed, help) * (1 + 0.15 * ctx.flow()); };
  /** The weight lands: the post drops a step, all at once, with the thud and the shake. In the groove there is no ring to press on: a post that has one otherwise goes down as if he hit every one (carries), so the first one in it is no slower than a plain one. */
  function land(pace, beat, help, end) {
    const p = P.post, was = P.deep, on1 = hot; hot = 0; if (on1) pace *= 1 + VARY.beat.gain[PERFECT - on1]; if (P.short && !P.quick) pace *= VARY.short.drive; if (carries && !P.rock && was < T - VARY.beat.quiet && blows > 1 && (blows - 1) % VARY.beat.every[mach ? 'mach' : P.gas ? 'gas' : 'hand'] === 0) pace *= 1 + VARY.beat.gain[0]; let d = was; for (let i = 0; i < 8; i++) d += speedAt(d, help) * pace * beat / 8; P.deep = min(d, end); owed = false; p.jolt = f.t; ctx.kick(mach ? 0.24 : P.gas ? 0.16 : 0.22);
    if (P.deep - was > 0.0005) ctx.emit('blow', { x: p.x, y: tall + (T - P.deep), z: p.z, q: mach ? 1 : (P.gas ? 0.6 : 0.8) + (on1 === PERFECT ? 0.2 : 0), wood: Y.wood, ...(on1 ? { hot: on1 } : {}) });
  }
  /** The ring, and what a press on it is worth. It has closed when the weight lands. One press counts for every time round, so hammering the key is worth nothing extra. */
  function onBeat(dt, input, on, beat, tool) {
    if (N) return beat1(input, on, beat, tool);
    const n = VARY.beat.every[tool], all = n * beat, was = P.be; if (!ring || !on || P.deep > T - VARY.beat.quiet || P.rock) { P.be = null; return; }
    const at = ((blows - (P.swing >= LAND ? 1 : 0)) % n + P.swing + n - LAND) % n * beat; P.be = at > all * 0.5 ? at - all : at; P.all = all; if (was === null || (was > 0 && P.be < 0)) round1 = 1;
    if (!input.act?.pressed || !round1 || was === null) return; round1 = 0; const k = zone(P.be, bandsOf(all)); hot = k >= 2 ? k : 0; if (hot) tapped = P.t; if (k === PERFECT) ctx.emit('onBeat', { x: P.post.x, y: 3.6, z: P.post.z });
  }
  /** The same for a player. up1: the ring of the blow to come is up and not pressed yet. past: the one that just landed can still be pressed, late. A ring he would see for less than POST.seen does not come up. */
  function beat1(input, on, beat, tool) {
    const n = VARY.beat.every[tool], all = n * beat, was = P.be === null ? null : P.at, y = 3.6, p = P.post, lead = min(all, POST.blow); clear(N); if (!ring || !on || all < POST.seen || P.deep > T - VARY.beat.quiet || P.rock) { P.be = null; up1 = past = false; return; }
    const at = P.at = ((blows - (P.swing >= LAND ? 1 : 0)) % n + P.swing + n - LAND) % n * beat, to = all - at; P.be = at > all * 0.5 ? -to : at; P.all = all; if (was === null) { up1 = to >= POST.seen; past = false; } else if (at < was) { past = up1; up1 = true; } if (past && at * 1000 > N.bands[1][3] + mist) past = false;
    if (input.act?.pressed && was !== null && (past || up1)) { const ms = (past ? at : -to) * 1000, g = gradeAt(ms, N.bands, mist), k = g.step; answer(N, k, g.side, -ms / 1000, lead, p.x, y, p.z); if (past) past = false; else up1 = false; hot = k >= 2 ? k : 0; if (hot) tapped = P.t; if (k === PERFECT) ctx.emit('onBeat', { x: p.x, y, z: p.z }); }
    if (past) putRing(N, -at, lead, p.x, y, p.z); if (up1) putRing(N, to, lead, p.x, y, p.z);
  }
  const bandsOf = (all) => tighten(beatBands(all * VARY.beat.w), HD.spot);
  /** on: he is at it. The weight goes up and comes down, one blow after the other. */
  function pound(dt, input, on) {
    const real = dt; if (P.quick) dt *= clock;      // in the groove the blows come faster
    const p = P.post, pace = tool(), gas = P.gas, help = clamp(ctx.help?.() || 0), end = T + most() / 12, beat = beatOf(p, mach ? 'mach' : gas ? 'gas' : 'hand', D), was = P.swing; let hit = false;
    if (on) { P.swing += dt / beat; hit = was < LAND && P.swing >= LAND; if (hit) blows++; if (P.swing >= 1) P.swing -= 1; } else P.swing = P.swing > 0.6 ? 0 : max(0, P.swing - dt * 2);
    if (on && help) heldT += real; onBeat(dt, input, on, beat, mach ? 'mach' : gas ? 'gas' : 'hand'); const open = P.deep < end; if (hit) land(pace, beat, help, end); const b = bandAt(P.deep), rock = b?.kind === 'rock'; P.rock = rock;
    if (b && b !== band && on) {
      band = b; if (rock) { knock(b.dir * ROCK.first * (1 - 0.4 * help)); clash(p, 1); ctx.kick(0.5); bang = ROCK.every; P.note = 'A rock! It goes in slowly and kicks over. Push it back'; if (!P.said) { P.said = true; ctx.emit('digNote', { text: 'A rock! Keep going, and push it back plumb' }); } }
      else { knock(b.dir * (b.kind === 'stiff' ? 6 : 15) * (1 - 0.7 * P.grip)); ctx.emit(b.kind === 'brick' ? 'rock' : 'root', { x: p.x, y: 0.2, z: p.z, q: 0.4 }); ctx.kick(0.25); }
    }
    HD = !gas || mach ? STILL : N ? { spot: TL.wide, jump: TL.shake, deep: TL.through } : handOn(ctx, 'drive'); if (N) { const w = HD === STILL ? POST.beat : TL.win(POST.beat); N.bands[0] = N.bands[1] = w; if (!mach && on) TL.spent(); }      // the hand driver is slow, not shaky. What kicks the post over comes with a blow too
    if (HD.jump && on && P.quick) P.live = true; if (P.quick) quicker(pace);
    if (HD.jump && on && !rock) { rattle -= dt; if (hit && rattle <= 0) { rattle = max(0, rattle + RATTLES); knock(jumps(p.id + 21, P.t) * RATTLE * HD.jump * (1 - 0.7 * P.grip) * (1 - 0.5 * help)); } }
    if (rock && on) { bang -= dt; if (hit && bang <= 0) { bang = max(0, bang + ROCK.every * (gas ? 1 : 1.3)); clash(p, 0.45); knock(b.dir * (wob(p.id + 11, P.t * 1.7) > -0.25 ? 1 : -0.8) * ROCK.knock * (0.6 + 0.6 * abs(wob(p.id, P.t * 5))) * (1 - 0.4 * help)); ctx.kick(0.3); } }
    sway(real, input, hit && open ? beat * (gas ? min(1, pace * 1.4) : pace * 1.4) : 0);
  }

  P.update = (dt, w) => {
    if (P.done) return; const { input, player } = w; me = player; P.t += dt; const act = !!input.act?.down, alt = !!input.alt?.down, p = P.post; if (!p || p.state === 'set') { next(); return; } tool();
    P.err = null; if (own) { P.on = seated(player); if (!P.on) { thrown(p); P.phase = 'ride'; return; } } else if (P.on && !seated(player)) { thrown(p); P.on = false; V = null; P.phase = 'walk'; }      // off it: it stays there, and he gets back on
    if (!own && !P.on) player.mode = 'walk';
    if (mach && !P.on) {      // a pretend player: to the machine, and on
      const R = rig(); player.gas = 0; if (!R.m) { player.path = null; player.pose = 'idle'; return; } if (P.phase !== 'mount') { P.phase = 'walk'; P.near = 9; const [x, z] = door(); if (hypot(player.x - R.x, player.z - R.z) > 6.2 && !goTo(player, x, z)) return; P.phase = 'mount'; up = 0; ctx.emit('step', { surface: 'concrete', x: player.x, y: 1, z: player.z, q: 0.7 }); }
      player.path = { ax: player.x, az: player.z, bx: player.x - (R.x - player.x) * 0.01 + 0.01, bz: player.z, side: 0, max: 0, auto: true }; player.pose = 'idle'; if ((up += dt) < 0.35) return;
      P.on = true; h = R.h; player.path.ax = R.x; player.x = R.x; player.z = R.z; player.heading = h; player.mode = R.m.kind; V = { x: R.x, z: R.z, h, speed: player.speed || 0 }; P.phase = 'walk'; first = p; const to = [slotOf(p).x, slotOf(p).z]; if (hypot(to[0] - R.x, to[1] - R.z) > 9) ctx.walk?.go(player, to); return;
    }
    if (P.phase === 'ride') return ride(dt, input, player);
    const [to0, way] = stand(p), q = mach && !own ? slotOf(p) : null, to = q ? q.s : to0, s = L.along(player), d = to - s; if (q) lat = q.r; const out = abs((player.x - L.ox) * L.rx + (player.z - L.oz) * L.rz - lat); P.near = own ? 0 : max(abs(d), out > (mach ? 0.3 : 0.5) ? out : 0);      // along the line and on it
    if (P.phase === 'walk') {
      if (player.up > 0) { player.path = null; return; } if (take) { take = false; f.lad.at = null; P.lad = true; }
      player.pose = 'carry'; player.gas = 0; player.facing = 1; const v = brake(abs(d) + 0.05, mach ? MACH.roll : (P.lad ? 6.5 : 7.5) + 2 * ctx.flow());
      const lad = needs(p) && !laid(p); if (lad && !P.lad && foot && !mach) { P.lad = true; if (f.lad) f.lad.at = null; } if (lad && !P.lad) { if (!f.lad) { const [x, z] = L.at(clamp(s, 2, max(2, L.len - 2)), L.inR * 5); lay(x, z); } if (!goTo(player, f.lad.x, f.lad.z)) return; P.lad = true; f.lad.at = null; ctx.emit('carryGrab', { x: player.x, y: 3, z: player.z, q: 0.5 }); if (out > 3 && ctx.walk) { player.carry = 'stepladder'; ctx.walk.go(player, L.at(to, 0)); return; } }      // it stood off the line: he walks back to the post with it
      inHand(); player.carry = P.lad ? 'stepladder' : p.state === 'stake' && !mach ? Y.carry : null;
      const beside = mach ? lat : abs(d) > 1.8 ? L.inR * 1.6 : 0; player.path = d >= 0 ? { ...L.path(-6, L.len + 6, beside, v), auto: true } : { ...L.path(L.len + 6, -6, -beside, v), auto: true };      // round the posts that stand, not through them
      stall = abs(d) < 0.3 && (mach || out < 3) ? stall + dt : 0;      // something is in the way: near enough
      if (mach) { const at = P.near < 0.25 || stall > 2.5, nose = player.heading; if (at) square(player, q); turnTo(dt, at ? atan2(player.x - q.ax, player.z - q.az) : nose, player); if (at && P.sq) { P.near = 0; if (act && (first === null || input.act.pressed || P.ask) || foot) start(p); P.ask = !act; } else P.near = max(P.near, 0.3); return; }
      if (P.near < 0.25 || stall > 2) { P.near = 0; player.facing = way; if (P.lad) { P.phase = 'lset'; beat = 0; return; } if (act && (first === null || input.act.pressed || P.ask) || foot) start(p); P.ask = !act; } return;
    }
    if (own) stay(player); else if (mach) { square(player, q); turnTo(dt, atan2(player.x - q.ax, player.z - q.az), player); } else { player.path = L.path(-6, L.len + 6, 0, 0); player.facing = way; player.carry = 'none'; player.pose = 'pound'; } player.gas = 0;
    if (P.phase === 'lset') {      // its feet in the grass: it rocks from one pair to the other, and stands level where the ring closes
      player.pose = 'set'; perch(player, false, dt); beat += dt; P.err = beat % LADDER.beat - LADDER.beat * 0.62; P.tiltL = P.err / LADDER.beat; f.lad = { x: player.x, z: player.z, h: player.heading, at: null, on: 1 };
      if (input.act?.pressed && beat > 0.12) { const q = beatQ(P.err, LADDER.ring); wobble = (1 - q) * LADDER.rock; f.lad = { x: player.x, z: player.z, h: player.heading, at: p.id, rock: 1 - q }; P.lad = false; P.err = null; P.tiltL = 0; ctx.grade?.(q, { x: player.x, y: 4, z: player.z }); ctx.emit('railStep', { x: player.x, y: 1, z: player.z, q }); if (q < 0.5) ctx.emit('digNote', { text: 'The ladder rocks. The post is harder to keep plumb from up there' }); P.phase = 'walk'; P.ask = false; first = p; } return;
    }
    if (P.phase === 'stand') { if (needs(p) && laid(p)) perch(player, false, dt); up += dt / (own ? MAST.lower : D.up); const k = clamp(up); p.drop = own ? 0 : 1 - k * k * (3 - 2 * k); player.gas = own ? 0 : 1 - k; if (up >= 1) { p.drop = 0; P.phase = needs(p) ? 'climb' : 'hold'; P.leanV = P.lean > 0 ? 8 : -8; ctx.emit('postDrop', { x: p.x, y: 0, z: p.z, q: 0.5, terminal: false, driven: true, wood: Y.wood }); ctx.kick(0.25); } return; }
    if (P.phase === 'climb') {      // up the ladder and down again, as he holds the key
      const n = max(1, stepFor(f, p, !P.gas, true)), was = P.step; if (!laid(p)) { P.phase = 'walk'; return; } const go = abs(input.my || 0) > 0.2 ? clamp(input.my, -1, 1) : 0; pace1 += clamp(go / LADDER.step - pace1, -dt * LADDER.ease, dt * LADDER.ease); P.step = clamp(P.step + pace1 * dt, 0, n); if (P.step === 0 && pace1 < 0 || P.step >= n) pace1 = 0; P.climb = P.step / n; if (Math.floor(P.step) !== Math.floor(was)) ctx.emit('step', { surface: 'concrete', x: player.x, y: P.step, z: player.z, q: 0.5 });
      player.pose = 'climb'; player.gas = P.step; perch(player, true, dt);
      sway(dt, { ...input, my: 0 }); sees(p); if (P.climb >= 1) { P.phase = 'hold'; away = -9; } return;
    }
    const off = (P.deep - T) * 12;      // inches past the ring
    if (N && (P.phase === 'deep' || (alt && !act && off > 0))) return pull(dt, alt && !act);
    if (P.phase === 'deep') {
      P.step = 0; if (alt && P.deep > T) { P.deep = max(T, P.deep - D.jack * dt); loose = 0.03; sees(p); if (P.deep <= T) finish(); return; }
      if (input.act?.pressed || (input.my > 0.3 && !across.deep && (away += dt) > 0.5)) finish(); return;
    }
    if (p.state === 'stake' && !own) p.state = 'post';      // two players: the other one laid it down as he let go of it, and it is in your hands
    if (P.quick && was1 && !act && T - P.deep < GROOVE.once.drive && -off > ok()) P.twice = true; was1 = act;      // one press does it
    if (act && !held) owed = true; if (act) downAt = P.t; held = act; const keeps = !act && P.be !== null && (P.t - downAt < VARY.beat.lift || P.t - tapped < P.all * VARY.beat.keep), on = act || owed || keeps;      // tapping along: between two taps it goes on
    P.phase = on ? 'pound' : 'hold'; pound(dt, input, on);      // owed: a tap is one whole blow
    P.close = P.phase === 'pound' && (HD.deep ? P.deep >= T - ok() / 12 : P.deep > T - 0.12); sees(p); if (P.step || (!mach && laid(p))) { if (P.step) P.step = max(min(P.step, stepFor(f, p, !P.gas, true)), P.step - 2.2 * dt); perch(player, false, dt); if (!on && input.my < -0.3 && !across.deep) { P.phase = 'climb'; pace1 = 0; return; } }      // he comes down as it goes down, and by himself with S
    if (N) { if (!(leaves(input) > 0.3)) away = 0; else if (!on) away += dt; if (away > MAST.off[mach ? 1 : 0]) goOn(); return; }
    if (!(input.my > 0.3)) away = 0; else if (!on && !across.deep) away += dt;      // walking on leaves it as it stands
    if (!on && abs(off) <= ok()) finish(); else if (!on && off > ok()) { P.phase = 'deep'; away = 0; } else if (away > 0.5 && P.deep > T * 0.6) finish();
  };
  // ── a player leaves it when he likes (N) ──
  /** How hard he pushes to walk or drive off: along the picture, or across it when the camera has come round and W and S push the post plumb. Up on the ladder, or at its foot, S is the ladder's. A stick pushed more to the side than up or down is for the plumb, not for leaving; two keys at once are for both. */
  const leaves = (input) => { const x = abs(input.mx || 0), y = abs(input.my || 0); return across.deep ? (x >= y * 0.98 ? x : 0) : y < x * 0.98 ? 0 : P.step > 0 ? input.my : y; }, leaveKeys = () => (across.deep ? 'A D' : P.step > 0 || (!mach && P.post && laid(P.post)) ? 'W' : 'W S');
  /** He walks or drives off: finished as it stands. With the machine a post that is still high is not finished, he can come back to it. */
  function goOn() {
    away = 0; const p = P.post; if (!mach) { if (P.deep > T * 0.6) finish(); return; } if ((T - P.deep) * 12 <= MAST.high) return finish(); if (P.deep < 0.4) undo(p); else { sees(p); setLeanRight(p, P.lean, L.ux, L.uz); refits(p); spent(); } P.phase = 'ride'; P.swing = 0; P.be = null; P.spot = 0; first = null; tally();
  }
  /** Q: up it comes for as long as he holds it. Where he stops is up to him. */
  function pull(dt, on) {
    P.close = false; P.swing = 0; P.be = null; P.step = 0; held = owed = false; if (on) { P.phase = 'deep'; loose = MAST.loose; P.deep = max(T - MAST.back / 12, P.deep - D.jack * dt); sees(P.post); return; } P.phase = needs(P.post) && laid(P.post) ? 'climb' : 'hold'; pace1 = away = 0;
  }
  // ── a player on the machine ──
  /** It stands where he stopped it while he hammers: no slide, no turn. */
  function stay(player) { const R = rig(); h = R.h; if (R.m) R.m.still = true; sits(player); }
  const sits = (player) => { player.pose = 'drive'; player.carry = null; player.path = null; };
  /** He drives it, wherever there is room for all of it. Space: the nearest mark under the mast gets its post right there. */
  function ride(dt, input, player) {
    const R = rig(), m = R.m, fast = () => abs(m.state.speed || 0) > 0.6; h = R.h; sits(player); P.walks = true; const tip = P.at = mastTip(R), at = (p) => (p.state === 'post' ? [p.x, p.z] : [p.mx, p.mz]); { const r = (R.x - L.ox) * L.rx + (R.z - L.oz) * L.rz; if (abs(r) > 2) lat = sign(r) * K().reach; }
    let b = null, bd = 1e9; for (const p of left()) { const [x, z] = at(p), d = hypot(x - tip.x, z - tip.z); if (d < bd) { bd = d; b = p; } } P.post = b; P.near = bd; if (!b) { next(); return; } if (first !== b) { first = b; pick(b); P.target = T; }
    const [x, z] = at(b), stands = b.state === 'post', dx = x - tip.x, dz = z - tip.z, fx = -sin(h), fz = -cos(h); P.fwd = dx * fx + dz * fz; P.right = dz * fx - dx * fz; P.empty = !stands && R.n === 0; P.under = bd < (stands ? MAST.over : MAST.catch); P.can = P.under && !P.empty; P.want = () => underMast(R, x, z);
    const k = 1 - ramp(bd, MAST.near[1], MAST.near[0]); m.fine = 1 - k * (1 - MAST.creep); m.fineT = 1 - k * (1 - MAST.turn);
    call(dt, P.spotter, tip, b, bd);      // the spotter claps him in, as when he digs
    shoves(dt, input); if (takeOut(dt, input, m, fast, tip)) { want = 0; return; } if (input.act?.pressed) want = 1; if (want <= 0) return; want -= dt; m.fine = BRAKE; if (fast()) return; want = 0;      // Space brakes first
    if (!P.under) { const o = f.posts.find((p) => p.driven && p.state !== 'set' && !byMachine(f, p) && hypot(at(p)[0] - tip.x, at(p)[1] - tip.z) < MAST.catch); return say(stands && bd < MAST.catch ? 'That post stands already. Bring the pounder right over it' : `${o ? `That mark is for ${makeOf(f, o).name}: they go in by hand` : 'No mark under the pounder'}. The arrow shows the machine's next post`); }
    if (P.empty) return say('No post in the pounder. Get off, carry one over and set it in'); if (!stands && overFence(tip, x, z)) return say('The pounder is over the fence. Back off a little');
    if (!stands) { b.x = Math.round(tip.x * 1000) / 1000; b.z = Math.round(tip.z * 1000) / 1000; refits(b); } P.spot = hypot(b.x - b.mx, b.z - b.mz); P.walks = false; P.near = 0; start(b); stay(player);
  }
  /** Q with the mast over a finished post that has nothing on it: it comes up for as long as he holds it, and at the end it is out. Let go sooner and it sits down again. */
  let lift = null, push = 0, told = -99, at0 = [0, 0]; const letDown = () => { if (lift) lift.p.high = lift.high; lift = null; };
  function takeOut(dt, input, m, fast, tip) {
    let o = null, od = MAST.grab; if (own) for (const p of f.posts) if (p.state === 'set' && byMachine(f, p)) { const d = hypot(p.x - tip.x, p.z - tip.z); if (d < od && bare(f, p) && !overFence(tip, p.x, p.z)) { od = d; o = p; } }
    P.out = o; const on = !!o && !!input.alt?.down && !input.act?.down; if (lift && (!on || lift.p !== o)) letDown(); P.lift = 0; if (!on) return false; m.fine = BRAKE; if (fast()) return true; m.still = true;      // Q brakes first, as Space does
    if (!lift) { lift = { p: o, high: o.high, t: 0 }; ctx.emit('carryGrab', { x: o.x, y: 3, z: o.z, q: 0.6 }); } lift.t += dt / MAST.out; P.lift = clamp(lift.t); o.high = lerp(lift.high, driveDepth(f, o) * 12, P.lift); ctx.kick(0.06); if (lift.t < 1) return true;
    lift = null; P.lift = 0; P.out = null; Object.assign(o, { redo: max(o.redo ?? 0, o.setQ ?? o.q ?? 0), q: 0, setQ: undefined, who: undefined, cap: false, depth: 0 }); undo(o); tally(); ctx.emit('postDrop', { x: o.x, y: 0.4, z: o.z, q: 0.6 }); say(rig().n === undefined ? 'It is out' : 'It is out. It lies on the grass, under the pounder'); return true;
  }
  /** He pushes on against his own fence: he is told what he can do about it, once in a while. */
  function shoves(dt, input) {
    const o = own && abs(input.my || 0) > 0.3 && abs(rig().m.state.speed || 0) < 1.5 ? stopsAt(sign(input.my), hypot(rig().x - at0[0], rig().z - at0[1]) < 0.01) : null; at0 = [rig().x, rig().z]; push = o ? push + dt : 0; if (push < MAST.push || P.t - told < 20) return;
    const p = o.p, hung = (r) => isUp(r) || !!r.rail?.sticks.some((s) => s.home), runs = p ? f.runs.filter((r) => !r.gate && r.posts.includes(p.id) && hung(r)) : f.runs.filter((r) => r.id === o.run && !r.gate); if (p && !runs.length && !(p.state === 'set' && byMachine(f, p) && bare(f, p))) return;
    told = P.t; if (!runs.length) return say('Your own post is in the way. Put the pounder over it and you can pull it out'); f.rigOpen ||= new Set(); for (const r of runs) f.rigOpen.add(r.id); say('Your own fence is in the way. Get off and you can take that stretch down');
  }
  /** What of our own fence is right in front of it (k 1) or behind it (k -1): { p: a post } or { run: a stretch that is up }. held: he pushes and it stands: what its tool or its nose is up against is further off than its body. The first thing that way counts. */
  function stopsAt(k, held = false) { const R = rig(); for (let a = 1; a <= (held ? 5 : 1); a++) { const x = R.x - sin(h) * k * a, z = R.z - cos(h) * k * a, p = postIn(f, R, x, z, h, h, 0.1); if (p) return { p }; const L = f.rigIn?.(x, z, h) || [], w = L.find(([s]) => s.run !== undefined)?.[0]; if (w) return { run: w.run }; if (L.length) return null; } return null; }
  /** Is the mast on the wrong side of somebody's fence: one between it and the mark (x, z)? Right at the mark it never is, a mark can lie two inches from one. */
  function overFence(tip, x, z) { return hypot(tip.x - x, tip.z - z) > 0.5 && !!f.wallTo?.(tip.x, tip.z, x, z); }
  /** A pretend player's machine, square to its post. */
  function square(player, q) { player.path = { ax: q.x * 2 - q.ax, az: q.z * 2 - q.az, bx: q.ax, bz: q.az, side: 0, max: 0, auto: true }; player.facing = 1; }
  function turnTo(dt, to, player) { const d = wrap(to - h); h += clamp(d, -MACH.turn * dt, MACH.turn * dt); P.sq = abs(d) < 0.07; player.pose = 'drive'; player.carry = null; }
  /** Stepped off: it keeps where it is. One only leaned up there is laid down again. */
  P.pause = () => {
    letDown();
    if ((P.phase === 'stand' && !own) || P.phase === 'mount') return false; if (N && P.post?.state === 'post' && /^(hold|pound|deep)$/.test(P.phase) && P.deep >= T - ok() / 12) finish(); const p = P.post;      // a player gets off, lets go or is knocked over: one that is on the mark or too low is finished, one that is still too high stays half driven and he can carry on
    if (p && p.state === 'post' && P.phase !== 'walk' && P.phase !== 'ride') { if (P.deep < 0.4) { undo(p); P.phase = 'walk'; } else { spent(); if (P.phase !== 'deep' || N) P.phase = 'hold'; } } if (P.lad && me) lay(me.x, me.z); P.step = P.swing = 0; if (own) free(); getOff(); return true;
  };
  /** What there is to read, after every step. */
  function signs() {
    const p = P.post, ph = P.phase, at = ph === 'hold' || ph === 'pound', before = ph === 'walk' || ph === 'stand' || ph === 'climb'; if (P.be === null) clear(N);
    const on = !!p && !P.done && (!mach || P.on) && (at ? P.be !== null || ring && P.deep < 0.02 : before && p.state !== 'post' && !isShort(ctx, 'drive') && rings(p) || (ph === 'stand' || ph === 'climb') && ring); P.now = on ? N : null; if (!on) return;
    const n = `${max(0, Math.round((T - P.deep) * 12))} in. to go`; N.say = P.be === null ? 'Tap <b>Space</b> as each ring closes' : abs(P.lean) > 1 && P.grip < 0.9 ? `<b>${across.key(-P.lean)}</b> push it plumb, ${n}` : `Tap <b>Space</b> as the ring closes, ${n}`;
  }
  if (N) { const step = P.update; P.update = (dt, w) => { P.fresh = false; older(N, dt); mist = clamp(w.input.late || 0, 0, 30); step(dt, w); signs(); }; }
  if (mach && !own) { const step = P.update; P.update = (dt, w) => { const st = w.player; if (P.on && V) { st.x = V.x; st.z = V.z; st.heading = V.h; st.speed = V.speed; } step(dt, w); if (P.on && V && !P.done) rollOn(dt, st); }; }
  P.guide = () => {
    const p = P.post; if (!p) return { x: 0, z: 0, label: '' }; const at = { x: p.x, z: p.z, lean: P.lean }, togo = Math.round((T - P.deep) * 12), n = togo > 0 || !HD.deep ? `${max(0, togo)} in. to go` : 'a hair to go', R = mach && !P.on ? rig() : null;
    if (R) return { x: R.x, y: 4, z: R.z, label: `To the ${rigName(f)}` };
    if (P.phase === 'ride') {      // the two rings, as when he digs: where the mast stands, and the mark. Words with a spotter, or on the easier settings
      const x = p.state === 'post' ? p.x : p.mx, z = p.state === 'post' ? p.z : p.mz, words = P.spotter || helpOf(f) > 0, G = { x, z, label: '', key: null, or: null, mark: P.near > MAST.catch ? [x, 4, z, p.state === 'post' ? 'Half in' : 'Post here'] : null, aim: P.near < MAST.aim ? { x, z, d: P.near } : null, landing: { ...P.at, d: P.near, step: zone(P.near, SPOT) } };
      if (P.lift > 0) return { ...G, on: true, label: '', key: ['Q', 'keep holding, it comes out'] }; const outs = P.out && abs(rig().m?.state.speed || 0) < 2.5 && ['Q', 'hold to pull this post out']; if (outs && !P.can) return { ...G, label: '', key: outs, or: ['E', 'get off'] };
      if (P.empty) return { ...G, label: 'No post in the pounder. Get off and set one in' }; if (!P.can) return { ...G, label: P.near > 7 || !words ? G.mark ? "Bring the ring to the arrow's mark" : 'Bring the ring onto the mark' : wayTo(P.fwd, P.right) };
      return { ...G, label: words && P.near >= 0.35 ? wayTo(P.fwd, P.right) : '', key: !words || P.near < 0.35 ? ['Space', p.state === 'post' ? 'carry on with this post' : 'drive the post here'] : null, or: ['E', 'get off'], live: words && P.near < 5 ? [row('On the mark', P.near, SPOT, { one: true, calm: true })] : null };
    }
    if (P.phase === 'lset') return { ...at, y: 3.4, ring: true, err: P.err, bands: LEVEL, key: ['Space', 'stand the ladder level, tap on the ring'] };
    if (P.phase === 'climb') return { ...at, on: true, label: '', key: P.step > 0.05 ? ['W S', 'up and down the ladder'] : ['W', 'hold to climb the ladder'] };
    if (P.phase === 'walk') return { ...at, x: p.mx, z: p.mz, label: P.near > 0.3 ? (P.lad ? 'Ladder to the post' : P.post === first ? 'To the post' : 'To the next post') : '', key: P.near > 0.3 ? null : ['Space', p.state === 'post' ? 'carry on with this post' : 'stand the post up'] };
    if (P.phase === 'stand') return { ...at, on: true, label: 'Up it goes' };
    const high = (T - P.deep) * 12; Object.assign(at, { live: [row('Plumb', P.lean * (stand(p)[1] < 0 ? -1 : 1), small(PLUMB)), row('Depth', -high, deeps(), { fill: true })], sofar: worth(min(0, high)) });
    if (N && P.phase === 'deep') return { ...at, on: true, label: '', key: ['Q', togo < 0 ? `let go on the mark, ${-togo} in. too low` : togo > 0 ? `too high now, ${togo} in.` : 'let go, that is the mark'] };
    if (N && P.phase === 'hold' && abs(high) <= ok()) return { ...at, on: true, label: '', key: [leaveKeys(), mach ? 'it is on the mark. Drive off' : 'it is on the mark. Walk on'] };
    if (N && high < -ok()) return { ...at, on: true, label: P.phase === 'pound' ? 'Too low!' : '', key: ['Q', `hold to pull it back up, ${max(1, -togo)} in. too low`], or: [leaveKeys(), 'leave it like that'] };
    if (P.phase === 'deep') return { ...at, on: true, label: '', key: ['Q', `hold to pull it back up, ${togo < 0 ? `${-togo} in.` : 'a hair'} too deep`], or: ['Space', 'leave it'] };
    if (P.be !== null) Object.assign(at, N ? { y: 3.6, now: N } : { y: 3.6, ring: true, err: P.be, bands: bandsOf(P.all) });      // the ring stays while he pushes it plumb: he can do both
    if (P.close || (HD.deep ? P.phase === 'pound' && P.deep > T : togo <= 0)) return { ...at, on: true, label: 'Let go!' };
    if (abs(P.lean) > 1 && P.grip < 0.9) return { ...at, on: true, label: '', key: [across.key(-P.lean), P.rock ? 'a rock! Push it back plumb' : 'push it plumb'], or: ['Space', n] };
    if (P.short) return { ...at, on: true, label: '', key: ['Space', `in the groove. Hold, let go on the mark, ${n}`] };
    if (P.be !== null) return { ...at, on: true, label: '', key: ['Space', `tap on the ring and it goes further, ${n}`] };
    return { ...at, on: true, label: '', key: ['Space', P.rock ? `a rock, it goes slowly. Keep going, ${n}` : `hold to drive it, ${n}`] };
  };
  P.cam = () => {      // the machine from behind, up high and a little to one side: the post leans across the screen
    if (P.phase === 'walk' || P.phase === 'ride' || P.phase === 'mount' || !P.post) return mach ? { dist: 21, height: 11, yaw: (Math.PI / 2 - 1) * sign(lat), look: null, k: 2.2 } : { dist: 12, height: 6.4, yaw: -0.3 * L.st, look: null, k: 2.4 };
    const p = P.post, hi = tall + p.high / 12, upK = P.phase === 'climb' ? 1 : clamp(P.step), tallK = 1 + 0.18 * upK; return { dist: (mach ? 17 : 11.5) * tallK, height: mach ? 11 : 5.6 * tallK, yaw: mach ? (Math.PI / 2 + (stand(p)[1] < 0 ? 1 : -1)) * sign(lat) : (stand(p)[1] < 0 ? Math.PI - 0.55 : -0.55) * L.st, look: { x: p.x, y: clamp(hi * 0.5, 2.7, mach ? 6 : lerp(4.6, 6, upK)), z: p.z }, k: 2.8 };
  };
  P.rig = () => (mach ? rig() : null); Object.defineProperties(P, { byHand: { get: () => !P.gas }, /** Where the machine's front points. */ face: { get: () => (own ? rig().h : h) } });
  Object.defineProperty(P, 'waits', { get: () => P.phase === 'walk' && P.post === first && !(mach && !P.on) });
  return P;
}
/** Is there room for all of it at x, z, pointing a (play/yard.js)? */
export const roomFor = (f, x, z, a) => !f.rigFits || f.rigFits(x, z, a);
/** Would it stand on one of our own posts there? */
const onPost = (f, q) => f.posts.some((o) => { if (o === q.p || (o.state !== 'post' && o.state !== 'set')) return false; const c = cos(q.h), n = sin(q.h), dx = o.x - q.x, dz = o.z - q.z; return abs(dx * c - dz * n) < 3.4 && abs(dx * n + dz * c) < 4.3; });
/** Can it back straight out of there? */
const backs = (f, q) => sweep(f, q, { x: q.x + sin(q.h) * 5, z: q.z + cos(q.h) * 5, h: q.h });
/** Can it go from a to b in a straight line with all of it clear of everything? a, b: { x, z, h }. */
function sweep(f, a, b) {
  if (!f.rigFits) return true;
  const d = hypot(b.x - a.x, b.z - a.z), w = wrap(b.h - a.h), T = max(d / 6, abs(w) / MACH.turn), n = max(1, ceil(T / 0.1)); let was = roomFor(f, a.x, a.z, a.h);
  for (let i = 1; i <= n; i++) { const t = T * i / n, k = d ? min(1, t * 6 / d) : 1, ok = roomFor(f, a.x + (b.x - a.x) * k, a.z + (b.z - a.z) * k, a.h + clamp(w, -MACH.turn * t, MACH.turn * t)); if (!ok && was) return false; was = ok; } return true;      // it may start out in something, and then it only has to get out of it once
}
/** Has this post nothing on it yet: no rail, mesh, panel or board on either side, no gate. */
const bare = (f, p) => !f.runs.some((r) => r.posts.includes(p.id) && (r.gate ? (r.leaf?.state ?? 'none') !== 'none' : isUp(r) || !!r.rail?.sticks.some((s) => s.home) || (r.mesh?.state ?? 'none') !== 'none' || r.bays.some((i) => { const b = f.bays[i]; return b.pan > 0 || b.ws?.length || b.wb?.length; })));
/** Half its width and length, the thickness of a post with it. */
export const BODY = (R) => { const [x, z] = (MACH[R.kind] || MACH.loader).body; return [x + 0.14, z + 0.14]; };
/** One of our own posts that stands and that it would get into, or further into, at x, z pointing a1. Now it is at R, pointing h: out of one it stands over it can always go. null: none. */
export function postIn(f, R, x, z, a1, h, more = 0) {
  const [hx, hz] = BODY(R).map((v) => v + more), deep = (p, x0, z0, a) => { const c = cos(a), n = sin(a), dx = p.x - x0, dz = p.z - z0; return min(hx - abs(dx * c - dz * n), hz - abs(dx * n + dz * c)); };
  for (const p of f.posts) { if (p.state !== 'post' && p.state !== 'set') continue; if (abs(p.x - x) > 6 || abs(p.z - z) > 6) continue; const d = deep(p, x, z, a1); if (d > 0 && d > deep(p, R.x, R.z, h) + 1e-6) return p; } return null;
}
/** Where somebody who gets off it stands: x, z. Beside it, else round it, else the nearest open ground: never in something, and never on the far side of a fence. */
export function rigStep(f) {
  const R = f.rig, c = cos(R.h), n = sin(R.h), at = ([x, z]) => [R.x + x * c + z * n, R.z - x * n + z * c], a = [[-4.3, -3], [4.3, -3], [-4.7, 0], [4.7, 0], [-4.5, 3], [4.5, 3], [0, 5.4], [0, -5.6]].map(at), open = f.standAt || f.freeAt, ok = ([x, z]) => (!open || open(x, z)) && !f.wallTo?.(R.x, R.z, x, z); let b = a.find(ok); if (b) return b;
  for (let d = 5.6; d < 40; d += 0.8) for (let i = 0; i < 32; i++) { b = [R.x + sin(i * Math.PI / 16) * d, R.z + cos(i * Math.PI / 16) * d]; if (ok(b)) return b; } return a.find(([x, z]) => open(x, z)) || a[0];
}
/** What there is to read about the post pounder and the machine that wears it. */
export const rigOf = (f) => (f.rig ||= rigRecord(f));
/** None left on this fence for the machine, and some still to go in by hand: he is told, once. Nothing about it is sent. */
export function rigOver(f, emit) {
  if (f.rigOver || f.posts.some((p) => p.state !== 'set' && byMachine(f, p)) || !f.posts.some((p) => p.driven && p.state !== 'set')) return;
  f.rigOver = true; emit('digNote', { text: `The machine has no posts left on this fence. The ${drivenNames(f, (p) => p.state !== 'set')} go in by hand`, who: 'you' });
}
/** The machine with the post pounder on it, by name. */
export const rigName = (f) => (f.rig?.kind === 'ex' ? 'mini excavator' : 'skid steer');
/** The machine with the post pounder, driven to a mark by the sticks alone (dev/ checks and pretend players on their own feet): back and forth till the mast is over x, z. R: fence.rig, st: whoever sits on it. Gives { mx, my, act }: act when it is within `close` feet.
 *  He turns where he stands till his nose is right, then goes straight. From closer than the mast reaches he backs off first. Posts that stand in the way of that: back off the line, along it, and square up to the mark. */
export function mastTo(R, st, x, z, close = 0.25) {
  const m = MACH[R.kind] || MACH.loader, reach = hypot(m.reach, m.side), dx = x - st.x, dz = z - st.z, d = hypot(dx, dz), t = mastTip(R), off = hypot(x - t.x, z - t.z), a = atan2(-dx, -dz) + atan2(m.side, m.reach) - st.heading, turn = atan2(sin(a), cos(a)), go = d - reach, still = abs(st.speed || 0) < 0.6;
  if (off < close) return { mx: 0, my: 0, act: still }; const f = YARD.get(R), was = WAY.get(R), on = !!was && was[0] === x && was[1] === z, open = !f || openWay(f, R, st, turn, go, on ? 0 : 0.3); if (open) WAY.set(R, [x, z]); else WAY.delete(R); const w = !open && roundPosts(f, R, st, x, z); if (w) return w; const tight = 0.02, mx = abs(turn) > tight ? -sign(turn) * max(0.2, min(1, abs(turn) * 3)) : 0, my = abs(go) > 0.08 && abs(turn) < 0.35 ? sign(go) * max(0.25, min(1, abs(go) * 0.3)) : 0; return { mx, my, act: false };
}
/** Which fence a machine belongs to: known once somebody drives it. */
const YARD = new WeakMap(), /** The mark one goes straight at now. */ WAY = new WeakMap();
/** Can it turn that far where it stands and then go straight on that many feet without getting into a post that stands? */
function openWay(f, R, st, turn, go, more) {
  const h = st.heading, a = h + turn, n = ceil(abs(go) / 0.8); const m = ceil(abs(turn) / 0.12); for (let i = 1; i <= m; i++) if (postIn(f, R, st.x, st.z, h + turn * i / m, h, more)) return false; for (let i = 1; i <= n; i++) { const d = go * i / n; if (postIn(f, R, st.x - sin(a) * d, st.z - cos(a) * d, a, h, more)) return false; } return true;
}
/** The sticks for the long way to the mark at x, z: far enough off the line to turn, along the line till it is straight in front of the mark, and square to it. */
function roundPosts(f, R, st, x, z) {
  let s = null, b = 1e9; for (const q of f.sides) { const k = clamp((x - q.ax) * q.ux + (z - q.az) * q.uz, 0, q.len), d = hypot(q.ax + q.ux * k - x, q.az + q.uz * k - z); if (d < b - 0.5) { b = d; s = q; } } if (!s) return null;
  const r = (st.x - x) * s.nx + (st.z - z) * s.nz, g = r < 0 ? -1 : 1, hs = atan2(s.nx * g, s.nz * g), S = underMast(R, x, z, hs), du = (S.x - st.x) * s.ux + (S.z - st.z) * s.uz, h = st.heading, fx = -sin(h), fz = -cos(h), near = (d) => f.posts.reduce((a, p) => (p.state === 'post' || p.state === 'set' ? min(a, hypot(p.x - st.x - fx * d, p.z - st.z - fz * d)) : a), 99), face = (a) => { const t = wrap(a - h); if (abs(t) < 0.03) return null; const m = ceil(abs(t) / 0.12); for (let i = 1; i <= m; i++) if (postIn(f, R, st.x, st.z, h + t * i / m, h)) { const d = [1, -1].filter((k) => !postIn(f, R, st.x + fx * k, st.z + fz * k, h, h)).sort((p, q) => near(q * 2) - near(p * 2))[0]; return { mx: 0, my: (d || -1) * 0.6, act: false }; } /* no room to turn: off, away from the posts, first */ return { mx: -sign(t) * max(0.2, min(1, abs(t) * 3)), my: 0, act: false }; }, go = (d) => ({ mx: 0, my: sign(d) * max(0.25, min(1, abs(d) * 0.3)), act: false });
  const pa = atan2(-s.ux, -s.uz), side1 = wrap(pa - h), rev = abs(side1) > Math.PI / 2, tilt = rev ? wrap(side1 + Math.PI) : side1; if (abs(du) > 0.2 && abs(tilt) < 0.35 && abs(r) > 3.5) { const o = go(rev ? -du : du); if (abs(tilt) > 0.03 && !postIn(f, R, st.x, st.z, h + sign(tilt) * 0.05, h)) o.mx = -sign(tilt) * max(0.2, min(1, abs(tilt) * 3)); return o; }      // along the line, and straighter as he goes
  if (abs(r) < 5.6 && abs(du) > 0.2) { const k = (fx * s.nx + fz * s.nz) * g; return abs(k) < 0.3 ? face(hs) : { mx: 0, my: k < 0 ? -1 : 1, act: false }; }
  if (abs(du) > 0.2) return face(rev ? pa + Math.PI : pa) || go(rev ? -du : du);
  return face(hs) || go((S.x - st.x) * -sin(hs) + (S.z - st.z) * -cos(hs));
}

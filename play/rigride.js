// NOT IN THE GAME ANY MORE (round 33): the post pounder hangs on the real skid steer or the real mini excavator, with that machine's own seat and driving. Nothing imports this. Kept as it was.
// play/rigride.js: on and off the machine with the post pounder, any time. It is one machine for the whole yard (fence.rig) and it is not one of the
// player's own (actors/loader.js): driving posts with it is a piece of work (fence/passes/drive.js). This is the rest of it: nobody on it, then anybody
// gets on, posts left or not. With posts left the work takes over once he sits (duo/work.js takeRig). With none he just drives it about, and E gets off.
// The last post is in: he stays in the seat and it is his to drive (build.onRig). It stays where he gets off it.
// play/mastrig.js draws whoever has the pose 'ride' on it, the friends' screens too. No three.js.
// With friends the host's word says who sits on it (duo/game.js pounder), the same as for every other machine: whoever is there first on the host's page. duo.seat is that word
// as this page has it: { who: the letter of whoever has it or '', sure: it is his own }. He may climb on before the word is there, but nothing moves until it is, and when it names
// somebody else he stands beside it again (lose).
//
//   const R = makeRigRide({ fence, me, build, duo, world });      world: where it is solid while nobody sits on it, drawn or not
//   R.machine(obj)      for play/grabs.js: the machine as something to climb on, or null (none here, somebody on it)
//   R.step(dt, input, down)   once a step, after the work.    R.on   he drives it with no work on it (build.riding says the same)
import { mine as myE, E as EP } from '../shared/press.js';
import { emit } from '../shared/bus.js';
import { rigStep, rigName, rigOver, MACH, BODY, postIn, roomFor } from '../fence/passes/drive.js';

const { sin, cos, hypot } = Math, CLIMB = 1.1, LOST = 4, STALE = 1, NONE = [], BOX = { hx: 3.1, hz: 4, top: 8, tag: 'yardrig' };

/** The yard crew took the machine he sat on. */
export const crewTook = (name) => `The yard crew took the ${name}`;
export function makeRigRide({ fence, me, build, duo = null, world = null }) {
  const st = me.state; let on = false, climb = 0, h = 0, stale = 0, times = 0, box = null;
  build.rides = true;      // somebody is here to keep him in the seat when the work is done (duo/work.js end)
  /** Everybody else who sits on it. */
  const seated = () => (duo?.mates || NONE).filter((m) => m.state?.pose === 'ride' && m.state.mode === 'walk'), working = () => build.pass?.kind === 'drivem' && !!build.pass.on, sure = () => !duo?.seat || duo.seat.sure;
  const at = (lx, lz) => { const R = fence.rig, c = cos(R.h), s = sin(R.h); return { side: Math.sign(lx) || 1, x: R.x + lx * c + lz * s, z: R.z - lx * s + lz * c }; };
  const M = { kind: 'loader', solid: { hx: 3.1, hz: 4 }, state: { x: 0, z: 0, heading: 0 }, doorsAt: () => [at(-4.5, -1.2), at(4.5, -1.2), at(0, 6.4)] };
  function getOn() {
    if (!fence.rig || on || working() || fence.rig.on || seated().length || me.on || me.hopping || st.busy || st.path || build.pass) return false;
    build.kit?.begin?.('drivem'); const R = fence.rig; times++; on = build.riding = R.on = true; climb = CLIMB; h = R.h; sit(); emit('step', { surface: 'concrete', x: R.x, y: 1, z: R.z, q: 0.7 }); return true;
  }
  /** In the seat where the machine stands. */
  function sit() { const R = fence.rig; st.x = R.x; st.z = R.z; st.heading = h; st.vx = st.vz = st.speed = st.gas = 0; put(); }
  const put = () => { const R = fence.rig; R.v = hypot(st.x - R.x, st.z - R.z); R.x = st.x; R.z = st.z; R.h = h; st.heading = h; st.pose = 'ride'; st.carry = null; };
  /** Off it. thrown: he is somewhere else already. */
  function off(thrown = false) {
    on = build.riding = false; st.top = 0; st.gas = 0; if (st.pose === 'ride') st.pose = 'idle'; fence.rig.on = false; if (thrown) return; const [x, z] = rigStep(fence); st.x = x; st.z = z; st.vx = st.vz = st.speed = 0; st.path = null;
  }
  /** Something you walk round while nobody drives it. Here and not in the picture (boxed: play/mastrig.js leaves it to this): a page that is not drawn has it too. */
  function solid(here = true) {
    const R = fence.rig, yes = here && !!R && !R.aboard && !R.on; if (!world) return; if (R) R.boxed = true; if (!box && !yes) return; if (box && yes && box.x === R.x && box.z === R.z && box.rot === R.h) return;
    if (box) { world.remove(box); box = null; } if (yes) world.add(box = { x: R.x, z: R.z, rot: R.h, ...BOX });
  }
  return {
    get on() { return on; }, getOn, /** Does he sit on it, driving it about or at work with it? */ get mine() { return on || working(); }, get working() { return working(); }, /** The how-manieth time he is on it: the host's word names that one. */ get times() { return times; },
    /** It is not his (any more), and why: off it on his feet, whatever he was doing with it. */
    lose(words) { if (!on && !working()) return; if (on) off(); else build.dropRig?.(true); build.onRig = false; if (words) emit('digNote', { text: words, who: 'you' }); }, name: () => rigName(fence),
    /** Free: nobody sits on it, whatever work is done or not. */
    get free() { return !!fence.rig && build.foot && !on && !working() && !fence.rig.on && !seated().length; },
    machine(obj = null) { if (!this.free) return null; const R = fence.rig; M.kind = R.kind === 'ex' ? 'ex' : 'loader'; Object.assign(M.state, { x: R.x, z: R.z, heading: R.h }); return Object.assign(M, { obj, name: rigName(fence) }); },
    /** For play/pick.js, where nothing is pointed at. */
    choice(obj = null) { const m = this.machine(obj); return m && hypot(m.state.x - st.x, m.state.z - st.z) < 7 ? [{ key: 'in:rig', x: m.state.x, z: m.state.z, y: 5, r: 4, w: 1, say: `Get on the ${m.name}`, obj, soft: true }] : NONE; },
    step(dt, input, down = false) { drive(dt, input, down); solid(); },
    /** This yard is put away, or the machine is. */
    clear() { if (on) off(true); solid(false); },
  };
  function drive(dt, input, down) {
      const R = fence.rig; if (!R) return;
      // thrown clear of it at work: he walks back on his feet. Still said to sit, he would take the machine along with him on every other page
      if (!on && !working() && st.pose === 'ride' && st.mode === 'walk') st.pose = 'idle';
      // marked as ridden with nobody on it (the work was taken off him, a friend left): it is free again
      if (R.on && !on && !working() && !seated().length) { if ((stale += dt) > STALE) { stale = 0; R.on = false; } } else stale = 0;
      if (build.onRig) { build.onRig = false; if (!on && R.on) { on = build.riding = true; climb = 0; h = R.h; st.x = R.x; st.z = R.z; put(); } }
      if (!on) { if (EP.on && !EP.point && input.use.pressed && myE('in:rig') && !st.carry && getOn()) input.use.pressed = false; return; }
      if (down || me.on || st.mode !== 'walk' || hypot(st.x - R.x, st.z - R.z) > LOST) return off(true);
      if (input.use.pressed) { input.use.pressed = false; return off(); }      // at once, also while he still climbs up
      if (climb > 0 || !sure()) { climb -= dt; h = R.h; return sit(); }
      if (build.takeRig?.()) { on = build.riding = false; return; } rigOver(fence, emit);
      h = rollRig(fence, st, h, dt); put();
  }
}

// ── How it drove ── (these were in fence/passes/drive.js)
const { abs, sign, max, min } = Math, clamp = (v, a = 0, b = 1) => max(a, min(b, v)), wrap = (a) => Math.atan2(sin(a), cos(a));
/** Where it is dropped off before anybody is here (play/yard.js), and nowhere else: out of whatever it stands in, to the nearest place it fits, on its own side of a fence. */
export function easeRig(f) {
  const R = f.rig; if (!R || roomFor(f, R.x, R.z, R.h)) return;
  for (let d = 0.5; d < 20; d += 0.5) for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2, x = R.x + sin(a) * d, z = R.z + cos(a) * d; if (roomFor(f, x, z, R.h) && !f.wallTo?.(R.x, R.z, x, z)) { R.x = x; R.z = z; return; } }
}
/** Somebody drives it about. actors/player.js (roll) moved him by the machine's own nose, h is how it stood before; here it stops where there is no room for all of it. Something that came up where it stands (a finished stretch of
 *  fence, a gate that shut) never holds it: it can go any way that takes it no deeper into that, so always back out the way it came. Gives back how it stands now. */
export function rollRig(f, st, h, dt) {
  const R = f.rig; YARD.set(R, f); const to = h + clamp(wrap(st.heading - h), -MACH.turn * 0.8 * dt, MACH.turn * 0.8 * dt); let a = to, was = null;
  const clear = (x, z, a1) => { if (roomFor(f, x, z, a1)) return true; if (!f.rigIn) return false; was ||= f.rigIn(R.x, R.z, h); return was.length > 0 && f.rigIn(x, z, a1).every(([s, d]) => was.some(([q, e]) => q === s && d <= e + 1e-6)); };
  HITS.delete(R); let post = null; const may = (x, z, a1) => { const p = postIn(f, R, x, z, a1, h); if (p) post ||= p; return !p && clear(x, z, a1); };
  if (!may(st.x, st.z, to)) {
    const up = post ? null : f.rigIn?.(st.x, st.z, to).find(([s]) => s.run !== undefined)?.[0]; if (post || up) HITS.set(R, { p: post, run: up?.run });
    if (post) f.knock?.(post, { x: st.x, z: st.z, heading: to, speed: st.speed || 0, turn: (to - h) / dt }, ...BODY(R));      // one of our own posts: it goes crooked, and stops him
    if (post && shutIn(f, R, h)) OVER.set(R, post);      // a friend set one behind him: he is never shut in, he gets out over the one he pushes on
    if (may(st.x, st.z, h)) a = h; else {      // along what he touches while he pushes on at a slant, as his other machines go, and else no further
      const dx = st.x - R.x, dz = st.z - R.z; let to1 = null; for (let i = 1; i <= 9 && !to1; i++) for (const k of [i * 0.105, -i * 0.105]) { const c = cos(k), n = sin(k), x = R.x + (dx * c - dz * n) * c, z = R.z + (dx * n + dz * c) * c; if (dx * dx + dz * dz < 1e-8) break; if (may(x, z, to)) { to1 = [x, z, to]; break; } if (may(x, z, h)) { to1 = [x, z, h]; break; } }
      if (to1) { const c = hypot(to1[0] - R.x, to1[1] - R.z) / hypot(dx, dz), k = (1 + c) / 2; [st.x, st.z, a] = to1; st.vx *= k; st.vz *= k; st.speed *= k; } else { st.x = R.x; st.z = R.z; st.vx = st.vz = st.speed = 0; if (!may(R.x, R.z, to)) a = h; }
    }
  }
  st.path = null; st.facing = 0; st.top = MACH.roll; st.fine = st.fineT = 1; st.gas = clamp(abs(st.speed || 0) / 6); return a;
}
/** What of our own fence stopped it just now: { p: a post } or { run: a stretch that is up }. */
const HITS = new WeakMap();
/** The post it is let over, because it was shut in. Till it is well clear of it. */
const OVER = new WeakMap();
/** Less than 3 ft to go in all, ahead and back together. */
function shutIn(f, R, h) { const no = (d) => { const x = R.x - sin(h) * d, z = R.z - cos(h) * d; return !!postIn(f, R, x, z, h, h) || !roomFor(f, x, z, h); }; for (let a = 0.25; a < 3; a += 0.25) if (no(a) && no(a - 3)) return true; return false; }

// ── What it ran into ── (this was bump in fence/knocks.js, given its shove, its fresh and the fence)
/*
  The machine with the post pounder ran into post p with one of its sides: it is stopped there (rollRig in fence/passes/drive.js), and the post goes crooked as it does for the others. s: { x, z, heading, speed, turn }, hx hz: half its size.
  function bump(p, s, hx, hz) {
    const c = cos(s.heading), n = sin(s.heading), dx = p.x - s.x, dz = p.z - s.z, x = dx * c - dz * n, z = dx * n + dz * c, gx = hx - abs(x), gz = hz - abs(z), side = gx < gz, lx = side ? sign(x) || 1 : 0, lz = side ? 0 : sign(z) || 1, wx = lx * c + lz * n, wz = -lx * n + lz * c, into = max(0, (-n * wx - c * wz) * s.speed + (side ? abs(s.turn || 0) * 2 : 0));
    if (into <= 0.8 || !fresh(`r${p.id}`)) return; shove(p, wx, wz, min(8, 1.5 + into * 1.1) * (f.hard <= 0 ? 0.4 : 1)); p.jolt = f.t; emit('postHit', { x: p.x, y: 2, z: p.z, q: min(1, into / 7), who: 'rig' }); emit('clang', { x: p.x, y: 2, z: p.z, q: min(1, 0.3 + into / 8) });
  }
*/

// ── Whose seat it was, with friends ── (this was pounder() in duo/game.js, with its own word on the line: pr from the host, r from a friend)
/*
  // ── The seat of the machine with the post pounder (fence.rig), and where it stands ──
  // One rule for every machine: whoever gets on it first on the host's page has it (two in the same step: the lower number, the host before anybody). The host says who, in every packet (pr), and where it
  // stands while nobody has it. Whoever drives it says where it is, by his own place; off it he says where he left it (r in what he says of himself), and that is its place from then on. All of it in the step.
  const QUIET = 2.2, RIG = { who: '', sure: false, near: false, t: 0, ex: '', Who sat on the mini excavator when it became this one: he is in the seat already. was: '', left: null }, quiet = (S) => boss && S.quiet > QUIET, aboard = () => !P.fence?.rig || !!P.fence.rig.aboard;
  What sits on what: true, he is on the machine with the pounder. 'ex': that machine is the mini excavator again and his own word is a moment behind. false: neither.
  const onRig = (S, o) => (RIG.who === S.id ? true : RIG.ex === S.id && o.p === 'ride' && o.m === 'walk' && !quiet(S) ? 'ex' : false);
  Is the word that he is off it already here, only not due yet? Between that and the one before it his place slides from the seat to where he stands, and the machine does not go along.
  const offSoon = (S) => (S.from || S).queue.some(([, { d }]) => { const o = S.from ? d?.o?.[S.n] : d?.me; const m = o?.m ?? S.me()?.m, p = o?.p ?? S.me()?.p; return !!o && m !== 'ex' && !(m === 'walk' && p === 'ride'); });
  Where he left it, for as long as he is off it: worked out in the very step he gets off. null: he had it from nobody, or somebody else was first.
  const placeOf = (R) => [round(R.x * 1000) / 1000, round(R.z * 1000) / 1000, round(R.h * 1e4) / 1e4], leftAt = () => { if (RIG.left === 'his') RIG.left = placeOf(P.fence.rig); return RIG.left; };
  function pounder(dt) {
    const R = P.fence?.rig, ride = P.yard?.ride, mine = !!ride?.mine; if (boss) for (const S of linked) S.quiet += dt; if (RIG.ex && seats.find((S) => S.id === RIG.ex)?.me()?.p !== 'ride') RIG.ex = '';
    if (aboard() || !ride) { RIG.was = seats.find((S) => S.body?.machine === P.ex)?.id || ''; RIG.t = 0; if (RIG.who && RIG.who !== me0) RIG.ex = RIG.who; Object.assign(RIG, { who: '', sure: false, near: false, left: null }); return; }
    const before = RIG.who, seat = (id) => seats.find((S) => S.id === id), says = (S) => { const o = S?.pal.on && !quiet(S) && S.me(); return !!o && ((o.m === 'walk' && o.p === 'ride' && !S.no.includes('rig')) || (o.m === 'ex' && D.career?.tow === 2 && !S.no.includes('ex'))); };      // still on the mini excavator, by his own word, and it is this one now
    if (boss) { if (before === me0 ? !mine : before && !says(seat(before))) { const r = seat(before)?.me()?.r; if (Array.isArray(r) && !quiet(seat(before)) && seat(before).pal.on) [R.x, R.z, R.h] = r; RIG.who = ''; } if (!RIG.who) RIG.who = mine ? me0 : seats.find(says)?.id || ''; }
    else { const w = now.pr; RIG.who = Array.isArray(w) ? w[0] : mine ? me0 : ''; if (mine && RIG.who && RIG.who !== me0) { ride.lose(`${D.nameOf(RIG.who)} got there first`); RIG.left = null; } else if (RIG.who === me0 && !mine) RIG.who = ''; else if (!RIG.who && !ride.working && Array.isArray(w) && w.length > 3) [, R.x, R.z, R.h] = w; }
    const on = ride.mine; RIG.sure = on && (boss ? RIG.who === me0 : RIG.who === me0 && now.pr?.[1] === ride.times); if (on) RIG.left = 'his'; else leftAt();
    R.on = on || !!RIG.who; if (RIG.who !== before) { RIG.near = !!RIG.who && RIG.was === RIG.who; RIG.was = ''; RIG.t = 0; } RIG.t += dt; if (RIG.t > 1) RIG.was = ''; if (!RIG.who || RIG.who === me0) return;
    // somebody else has it: it is where he is, from the moment he is in the seat. Until then his own place is still on its way there from beside it
    const S = seat(RIG.who), s = S?.body?.state, a = S?.pal.on && s && /* his own word that he is off it can be a packet ahead of the host's says(S) && !offSoon(S) ? S.track(`p${S.id}`).T.at(S.time()) : null; if (!a) return; RIG.near ||= hypot(a[0] - R.x, a[1] - R.z) < 0.12 || RIG.t > 1.4; if (RIG.near) { R.v = hypot(a[0] - R.x, a[1] - R.z); R.x = a[0]; R.z = a[1]; R.h = a[2]; }
  }
  For play/rigride.js: who has it, and is it his own by the host's word.
  D.seat = { get who() { return RIG.who; }, get sure() { return RIG.sure; }, He is off it without having sat on it here (play/careerplay.js flip): this is where he leaves it, for everybody. left() { RIG.left = placeOf(P.fence.rig); } };
*/

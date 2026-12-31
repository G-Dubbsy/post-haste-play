// fence/passes/set.js — stand the posts, walking back down the line. No three.js.
//
// A hollow post (chain link, ornamental, pool): hold ACT at the hole and pour. Let go when it crowns at the grass: he picks the post up off the
// grass and stands it in the wet concrete. A solid one (wood): it goes in the hole first, then the concrete round it. Either way the levelling is
// last: push it plumb while the concrete grabs. Held plumb it is done, and so is one the concrete has set round. Walk on.
// A straight hole holds the post straight for you. A crooked one keeps shoving it back over.
import { clamp, lerp, ramp, lane, brake, wob, handOn } from './common.js';
import { leanRight, setLeanRight, missOf, lineQ, refit, isTall, depthOf, mixOf } from '../model.js'; import { BIG, TOO_HEAVY } from '../tall.js';
import { inches } from './dig.js'; import { standOn } from '../route.js';
import { GRADES, PERFECT, GOOD, stepOf, fallBands, note, row, tighten, capped, zone } from '../grade.js'; import { vary, GROOVE } from '../../play/groove.js'; import { VARY, dealt, sighted, isShort, graded } from '../vary.js'; import { WX, WEATHER } from '../../play/weather.js';
import { handy, quickOf } from '../now/grammar.js'; import { toolOf, widen } from '../now/tool.js'; import { POST } from '../now/dials.js'; import { postNow, clear, ARC } from '../now/postsigns.js';

const LANE = 2.1, BEFORE = 2.3, CLOSE = [1.15, 0.95], { abs } = Math;
/** here: is there a wheelbarrow to draw? play/toolview.js says so once the models are in; with nobody drawing (the checks) there is. fill: how full the tool one looks, 0..1 (play/tools.js). */
export const BARROW = { here: true, fill: 1 };
/** Seconds until the concrete has hold of a post for good, how long it is held plumb before he walks on, and how long it takes to stand one in. */
/** The live scale (fence/grade.js): degrees off plumb, and how far off full the hole is: [short, over]. */
const SG = VARY.sight, PLUMB = fallBands(0.6, 5.4), FULL = [[0.068, 0.14, 0.24, 0.34], [0.111, 0.165, 0.24, 0.315]];
/** A bad wheelbarrow slops: a lump this big (1 = a full hole) comes out by itself every so many seconds, as big as its jump says. By hand there is hardly anything to slop. */
const SLOP = 0.065, EVERY = 1.1, CALM = 0.9;      // CALM: from this full on no lump comes for a player on his feet, or a lump would decide what he let go at
/** No hose near the wheelbarrow: the water comes by the pail, and that is so many seconds more for a full hole, whatever wheelbarrow it is. */
export const PAIL = 4;
/** Degrees: a hole dug this straight holds the post straight. More, and in the groove too he has to push it plumb. */
const STRAIGHT = 1, uneasy = (F, bias) => !!(F.drift || F.bob || F.jolts || F.back) || Math.abs(bias) > STRAIGHT;
const CURE = 2.1, HOLD = 0.45, STAND = { hollow: 0.42, solid: 0.2 };
// What the ground does to a post standing in it. grip: how far the concrete has gone off (0..1) before it starts to hold, and when it's solid.
// push: how easily you move it. flow: how fast it fills. drift: wanders by itself. bob: rocks like a float.
// back: degrees it keeps leaning back over. jolts: how far gone when it slips, kick: how hard.
const FEEL = {
  loam: {},
  clay: { grip: [0.14, 0.72], push: 0.72, flow: 1.12, note: 'Clay grabs fast. Get it plumb early' },
  sand: { grip: [0.5, 1], push: 1.2, flow: 0.84, drift: 3.4, note: 'Sand. The post wanders, keep nudging it' },
  rock: { jolts: [0.42], kick: 30, note: 'Sitting on a rock. It will slip' },
  root: { back: 2.6, push: 1.15, note: 'Roots push it back. Lean on it' },
  wet: { bob: 2.1, flow: 1.18, grip: [0.4, 0.96], note: 'Wet hole. The post floats, hold it steady' },
  fill: { jolts: [0.22, 0.5], kick: 18, note: 'Old bricks down there. It will slip twice' },
};

/** live (two players): { taken(p) the other one has it, first() the post to start with, more() holes are still being dug, limit() feet along the side you can walk to while you wait }. */
export function makeSet(ctx, side, rev = true, live = null) {
  const foot = !!ctx.foot?.(), f = ctx.fence, all = side.posts.map((i) => f.posts[i]), todo = all.filter((p) => !p.driven && (p.state === 'hole' || p.state === 'post'));      // a driven one that stands is not waiting for concrete
  if (rev) todo.reverse(); let L = lane(f, side, rev);
  const P = { kind: 'set', side, progress: todo.length ? 0 : 1, done: !todo.length, phase: 'walk', post: todo[0] || null, live: !!live, count: todo.length, lean: 0, leanV: 0, fill: 0, cure: 0, bias: 0, grip: 0, near: 9, t: 0, /** He looks down the string and nudges it in line, in place of the plumb check. */ sight: false, /** In the groove: he pours, and it stands. */ one: false, /** In the groove, for a player himself: how much faster it goes than plain, 1 or more. 0: not in it. A post with nothing wrong is one press (one). One the ground or a crooked hole pushes over he still has to push plumb. */ quick: 0, helped: false };
  /** A player on his own feet (fence/now/): that it goes by the string is said before he pours, and the concrete does not start to set until he first nudges it. Then an arc fills while it does. */
  const N = handy(ctx, { up: all.some(isTall) }) ? postNow('set', '', 'hold') : null; let nudged = false; P.frame = !!N;
  let to = 0, step = 1, again1 = 0, late = 0, heldT = 0, slop = EVERY, TL = null, HD = handOn(ctx, 'set'), redo = 0, spade = 0, F = FEEL.loam, way = 1, jolt = 0, k = 0, dropT = 0, away = 0, splash = 0, calm = 0, off = false; const hollow = !(f.spec.solid ?? f.spec.wood), ENOUGH = 0.8;

  // With two of you: the nearest hole nobody has, ahead first. None open yet: wait close behind the auger.
  let at = 0;
  const pick = () => {
    const lead = P.lead ? live.first?.() : null; let best = null, bd = 1e9; for (const p of all) { if ((p.state !== 'hole' && p.state !== 'post') || live.taken(p)) continue; const d = L.ofPost(p) - BEFORE - at, c = p === lead ? -1 : d < -3.4 ? 12 - d * 1.5 : Math.abs(d); if (c < bd) { bd = c; best = p; } }
    P.post = best; if (best) P.lead = false; P.progress = all.filter((p) => p.state === 'set').length / all.length; P.phase = best ? 'walk' : 'wait'; if (!best && !live.more()) P.done = true;
  };
  const start = (p, again = false) => {
    P.fix = ''; P.near = 9;
    P.fill = p.fill || 0; P.cure = 0; off = false; P.bias = leanRight(p, L.ux, L.uz) * 1.15; P.lean = again ? leanRight(p, L.ux, L.uz) : P.bias * 0.6 + p.ground.tilt; P.leanV = 0; P.grip = 0; away = 0; calm = 0;
    F = FEEL[p.ground.soil] || FEEL.loam; way = p.ground.tilt < 0 ? -1 : 1; jolt = again ? 9 : 0; P.pail = ctx.water?.() === false; if (P.pail && !f.pails) { f.pails = 1; ctx.emit('digNote', { text: 'No water near: you carry it by the pail. Bring the end of the garden hose close and the mix goes faster', who: 'you' }); } P.note = F.note || (WX.wet * WX.slick > 0.15 ? 'Rain in the hole. The good mark is smaller' : ''); if (!again) P.bias += way * (F.back || 0);
    P.helped = false; heldT = 0; P.one = !again && !isTall(p) && isShort(ctx, 'set'); P.quick = P.one && handy(ctx) ? 1 : 0; if (P.quick && uneasy(F, P.bias)) P.one = false; nudged = false; P.sight = again ? abs(p.off || 0) > 0.01 : !P.one && !isTall(p) && Math.abs(P.bias) < 3 && sighted(f, p, side); if (P.one || P.sight) P.lean = P.bias = 0; if (!P.sight) p.off = 0; else { P.note = ''; p.off = to = again ? p.off : (dealt(p, 5) < 0.5 ? -1 : 1) * lerp(...SG.off, dealt(p, 4)); step = lerp(...SG.nudge, dealt(p, 6)); again1 = late = 0; }
    if (again) P.phase = P.fill < ENOUGH ? 'pour' : 'plumb'; else if (hollow && P.fill < ENOUGH) P.phase = 'pour'; else raise(p);
  };
  /** Into the hole with it: dry for a wood post, into the wet concrete for a hollow one. */
  const stand = (p) => { P.phase = 'drop'; dropT = hollow ? STAND.hollow : STAND.solid; p.state = 'post'; p.drop = 1; setLeanRight(p, P.lean, L.ux, L.uz); };
  /** A big one takes a machine at the hole or somebody else (fence/tall.js). Nobody there: the concrete waits, and he can go and get one. */
  const raise = (p) => { if (isTall(p) && ctx.lifter && !ctx.lifter(p)) { P.phase = 'heavy'; P.quit = foot; ctx.emit('digNote', { text: TOO_HEAVY, who: 'you' }); return; } stand(p); };
  /** Two braces from the post to stakes in the grass, or it goes over before the concrete has set. */
  let brT = 0, knock = 0; const toBrace = (p) => { P.lean = rests(); setLeanRight(p, Math.abs(P.lean) < 0.25 ? 0 : P.lean, L.ux, L.uz); P.phase = 'brace'; brT = 0; knock = 0; away = 0; };
  if (live) { P.done = false; P.first = P.lead = true; P.repick = () => { if (P.phase === 'walk' || P.phase === 'wait') pick(); }; P.giveUp = () => pick(); P.pause = () => P.phase !== 'drop'; }

  // ── putting a bad hole right, by hand ── a little off: ream it over toward the paint. A lot off: fill it and dig a new one.
  P.fix = '';
  const wrong = (p) => { const d = missOf(p).d; return d > 1.1 ? 'redig' : d > 0.3 || p.lean > 3 ? 'ream' : ''; };
  const line = (p) => { for (const r of f.runs) if (r.posts.includes(p.id)) refit(f, r); };
  function mend(dt, p) {
    const h = p.hole; spade -= dt; if (spade <= 0) { spade = 0.45; ctx.emit('dirt', { x: h.x, y: 0.2, z: h.z, q: 0.8, soil: p.ground.soil, color: p.ground.dirt }); ctx.emit('shovel', { x: h.x, y: 0.2, z: h.z, q: 0.7 }); }
    if (P.fix === 'ream') {
      const m = missOf(p), k = m.d > 0.001 ? Math.min(1, dt * 0.3 / m.d) : 0; p.x -= m.x * k; p.z -= m.z * k; h.x = p.x; h.z = p.z; h.lean = p.lean = Math.max(0, p.lean - dt * 2.4); h.wide = Math.min(1, h.wide + dt * 0.1); h.pile += dt * 0.12;
      if (missOf(p).d < 0.05 && p.lean < 0.2) { p.x = p.mx; p.z = p.mz; p.digQ = Math.max(p.digQ || 0, 0.78); line(p); P.fix = ''; } return;
    }
    const want = depthOf(f, p), was = redo; redo += dt / (p.terminal ? 10 : 8); if (redo < 0.3) { h.depth = Math.max(0.05, (P.deep ??= h.depth) * (1 - redo / 0.3)); h.pile = h.depth; return; }
    if (was < 0.3) { f.strays.push({ x: h.x, z: h.z, depth: 0, lean: 0, wide: 0, pile: 0, soil: p.ground.soil, filled: 1 }); p.x = p.mx; p.z = p.mz; p.lean = 0; Object.assign(h, { x: p.x, z: p.z, lean: 0, wide: 0.15 }); line(p); }
    h.depth = want * Math.min(1, (redo - 0.3) / 0.7); h.pile = h.depth; p.depth = h.depth; if (redo >= 1) { redo = 0; P.deep = null; p.digQ = 0.75; P.fix = ''; }
  }

  /**
   * Where he pours from and where he sets from, both with room, and no fence or wall between them, him and the hole. A last post hard against a fence or the house: from the yard side, coming
   * at it from the open end of the line, also when he stood in the gap behind it. The side he is on first, then the other way along the line, then the other side of it.
   */
  function room(st) {
    const p = live?.first?.() || P.post; if (!p || !f.wallTo) return; const was = L.st, wall = f.wallTo, open = (x, z) => !f.freeAt || f.freeAt(x, z);
    for (const easy of [false, true]) for (const [turn, k] of [[false, 1], [true, 1], [false, -1], [true, -1]]) {
      const M = turn ? lane(f, side, !rev) : L, s = (turn ? -was : was) * k, at = M.ofPost(p), A = M.at(at - BEFORE, s * LANE), B = M.at(at - CLOSE[0], s * CLOSE[1]);
      if (wall(st.x, st.z, ...A) || wall(...A, ...B) || wall(...B, p.x, p.z) || (!easy && !(open(...A) && open(...B)))) continue;
      if (turn) { rev = !rev; P.lane = L = M; } L.st = s; return;
    }
  }
  P.enter = (st) => { if (foot) { standOn(f, L, st, LANE); room(st); } return L.at(clamp(live || !P.post ? L.along(st) : L.ofPost(P.post) - BEFORE, 1.3, L.len - 1.3), L.st * LANE); };      // the digging can end anywhere: walk to the first one

  /** Where it ends up if you let go now: a crooked hole pulls it back over. */
  const rests = () => (Math.abs(P.bias) > 3.2 ? P.lean + (P.bias - Math.sign(P.bias) * 3.2) * 0.75 : P.lean);
  /** What it is worth leaning like that and sitting that high. The live word and the pay both come from here. */
  /** The wheelbarrow he works from, for a player on his feet (fence/now/tool.js). fill: PERFECT on the way up is open as long as its level says, however slow it fills. */
  const wheel = () => { TL = toolOf(ctx, 'set'); HD = { spot: TL.wide, jump: TL.shake, fill: TL.through * (1 - 0.4 * TL.shake) }; N.tool = TL.title; }; if (N) wheel();
  /** own: in a company of his own what the concrete is worth is what its bar says, no more. says(): from here on it says to let go: POST.act seconds before the middle of PERFECT, by the clock, so that a hand that answers it is right. */
  const own = () => !!N && TL.own, poured = () => zone(P.fill - 1, full()), says = () => { if (!own()) return 0.97; const [lo, hi] = full(); return 1 + (hi[0] - lo[0]) / 2 - POST.act * (P.rate || 0); };
  const spot = () => HD.spot * (1 - WEATHER.pour * WX.slick), full = () => (N && (HD.fill ?? 1) !== 1 ? widen(FULL, HD.fill * spot() / HD.spot) : tighten(FULL, spot())), worth = (lean, high) => capped(clamp(0.64 * (1 - ramp(Math.abs(lean), 0.6, 6)) + 0.22 * (own() && poured() === PERFECT ? 1 : P.fill <= 1 ? 1 - ramp(0.96 - P.fill, 0, 0.4) : 1 - ramp(P.fill - 1.09, 0, 0.3)) + 0.14 * (1 - ramp(Math.abs(high), 0.6, 5))), spot() < 1 ? P.fill - 1 : 0, full()), /** The same for one that goes by the string, and for one press: not better than the step that one thing is in. */ now = (lean, high) => { const p = P.post, q = Math.min(own() ? GRADES[poured()].q : 1, P.sight ? GRADES[zone(p.off, inLine())].q : 1, P.one || P.quick ? GRADES[zone(P.fill - 1, full())].q : 1, worth(lean, high)); return P.helped && P.fill > 0 ? Math.min(1, q + VARY.two.bonus) : q; }, inLine = () => tighten(SG.bands, spot());
  const highOf = (p) => { const h = p.hole, want = depthOf(f, p), miss = missOf(p).d; return (miss > 0.6 ? (miss - 0.6) * 6 * (p.id % 2 ? 1 : -0.7) : 0) + clamp((want - h.depth) * 5 + Math.max(0, h.wide - 0.4) * 5, 0, 8) + (P.fill < 0.85 ? -1.2 * (1 - P.fill) * 3 : 0); };
  const finish = () => {
    const p = P.post; P.lean = rests(); setLeanRight(p, Math.abs(P.lean) < 0.25 ? 0 : P.lean, L.ux, L.uz);
    const beside = p.off || 0, line1 = P.sight ? zone(beside, inLine()) : 4; p.high = highOf(p); p.fill = P.fill; p.state = 'set'; p.drop = 0;
    const q = now(P.lean, p.high); if (P.sight) { p.x = Math.round((p.x + side.nx * beside / 12) * 1000) / 1000; p.z = Math.round((p.z + side.nz * beside / 12) * 1000) / 1000; p.off = 0; line(p); } note(line1 < 3 ? 'out of line' : Math.abs(P.lean) > 1.5 ? 'leaning' : P.fill < 0.9 || (own() && P.fill < 1 && poured() < PERFECT) ? 'not enough concrete' : P.fill > 1.16 || (own() && P.fill > 1 && poured() < PERFECT) ? 'too much concrete' : Math.abs(p.high) > 2 ? 'not the right height' : P.helped && stepOf(q) >= GOOD ? 'two on it' : '');
    p.setQ = q; graded(ctx, 'set', q); if (ctx.who !== undefined) p.who = ctx.who; p.q = (0.3 * (p.digQ ?? q) + 0.7 * q) * lerp(0.5, 1, lineQ(p));
    if (lineQ(p) < 0.6 || p.lean > 5) ctx.emit('crooked', { x: p.x, y: 3, z: p.z, q: lineQ(p), lean: p.lean });
    ctx.emit('postSet', { x: p.x, y: 0.1, z: p.z, q, terminal: p.terminal, wood: !hollow, ...(P.helped ? { two: stepOf(q) + 1 } : {}) });
    ctx.hit(q, p.terminal ? 28 : 18, { x: p.x, y: f.spec.height + 0.9, z: p.z });
    if (live) return pick();
    P.phase = 'walk'; k++; P.progress = k / todo.length; P.post = todo[k] || null;
    if (!P.post) P.done = true;
  };

  // The push follows the picture. Seen from behind (the shot the game frames) the post leans left or right and A D push it. Turn the camera
  // round to the side and it leans toward you or away: W S push it. From the far side left is still left. No angle input.yaw: A D, as built.
  let deep = false, face = 1;
  const push = (input) => {
    const y = input.yaw; if (typeof y !== 'number') { deep = false; face = 1; return input.mx || 0; }
    const rx = -L.uz, rz = L.ux, a = Math.cos(y) * rx - Math.sin(y) * rz, b = -Math.sin(y) * rx - Math.cos(y) * rz; if (deep ? Math.abs(a) > 0.8 : Math.abs(a) < 0.6) deep = !deep;
    face = (deep ? b : a) < 0 ? -1 : 1; return (deep ? input.my || 0 : input.mx || 0) * face;
  };
  /** mixed: a wheelbarrow stands near him with the concrete in it, so he brings no second one. The mix rides in the wheelbarrow and goes in by the shovel. Without one it is a bag at a time. The posts lie on the grass by their holes (fence/view.js). */
  const barrow = () => BARROW.here && (ctx.has?.('mixbarrow') ?? true), mixed = !!ctx.mixed?.(), haul = (pl) => { if (mixed) { pl.pose = 'idle'; pl.carry = null; return; } pl.pose = barrow() ? 'barrow' : 'carry'; pl.carry = barrow() ? 'mixbarrow' : 'bag'; };
  /** Somebody else stands at it and holds it: it comes plumb easier, and it is worth a bit more for both. */
  const helps = (dt, p) => { const h = clamp(ctx.help?.() || 0); if (!h || !vary.on || isTall(p)) return; heldT += dt; P.helped = heldT > 0.4; P.bias -= P.bias * h * 1.8 * dt; };
  P.update = (dt, { input, player }) => {
    if (P.done) return;
    P.t += dt;
    const s = L.along(player), act = !!input.act?.down, mx = push(input), p = P.post;
    player.mode = 'walk'; at = s;
    if (P.first) { P.first = false; pick(); return; }
    if (P.phase === 'wait') { pick(); if (P.phase === 'wait' && !P.done) { haul(player); player.path = L.path(-4, L.len + 3, L.st * LANE, brake((rev ? L.len - live.limit() : live.limit()) - s, 8)); } return; }
    if (P.phase === 'walk') {
      if (live && p.state !== 'hole' && p.state !== 'post') { pick(); return; }                     // somebody filled it in again
      const d = L.ofPost(p) - BEFORE - s; P.near = d; P.fix = redo > 0 ? 'redig' : P.fix === 'ream' && input.alt?.down ? 'ream' : Math.abs(d) < 2.6 && p.state === 'hole' && !(p.fill > 0.02) ? wrong(p) : '';
      if (P.fix && input.alt?.down) { player.pose = 'dig'; player.carry = 'shovel'; player.path = L.path(-4, L.len + 3, L.st * LANE, 0); mend(dt, p); return; } if (redo > 0) { player.pose = 'idle'; player.path = L.path(-4, L.len + 3, L.st * LANE, 0); return; }
      haul(player);
      player.path = L.path(-4, L.len + 3, L.st * LANE, brake(d + 0.2, (8.5 + 3 * ctx.flow()) * (0.5 + 0.5 * (ctx.pace?.('set') ?? 1))));      // a barrow that drags, or bags on his shoulder
      if (d < -1.2) { player.path.max = -8; player.path.auto = true; }                       // the open one is behind you
      if (foot) player.path = d >= 0 ? { ...L.path(-4, L.len + 3, L.st * LANE, brake(d + 0.05, 8)), auto: true } : { ...L.path(L.len + 4, -4, -L.st * LANE, brake(0.05 - d, 8)), auto: true };      // he walked here himself: the last couple of feet, either way
      if (foot ? Math.abs(d) < 0.35 && (act || !P.fix) : act && d > -3 && (d < 0.3 || (input.act.pressed && d < 2.2))) {
        start(p, p.state === 'post');
      }
      return;
    }
    if (P.phase === 'pour') player.path = L.path(-4, L.len + 3, L.st * LANE, 0); else { const d = L.ofPost(p) - CLOSE[0] - s; player.path = { ...L.path(-4, L.len + 3, L.st * CLOSE[1], abs(d) < 0.12 ? 0 : clamp(d * 5, -5, 5)), auto: true }; }      // in close, both hands on the post (play/toolview.js)
    player.carry = null; player.pose = 'set';
    if (P.phase === 'drop') {
      dropT -= dt; helps(dt, p); p.drop = clamp(dropT / (hollow ? STAND.hollow : STAND.solid)) ** 0.6;
      if (dropT <= 0) { P.phase = P.fill < ENOUGH && !P.short ? 'pour' : 'plumb'; P.short = false; p.drop = 0; P.leanV = P.one || P.sight ? 0 : P.lean > 0 ? 14 : -14; ctx.emit('postDrop', { x: p.x, y: 0, z: p.z, q: 1, terminal: p.terminal, wood: !hollow }); ctx.kick(p.terminal ? 0.55 : 0.4); if (P.fill > 0.3) { ctx.emit('splash', { x: p.x, y: 0.3, z: p.z, q: 0.8 }); ctx.emit('pour', { x: p.x, y: 0.2, z: p.z, q: 1, over: true }); } }
      return;
    }
    if (P.phase === 'plumb' && !(input.my > 0.3)) off = true;      // still leaning on W from the walk up is not walking on
    away = !act && !deep && input.my > 0.3 && (off || P.phase === 'pour') ? away + dt : 0;      // walking on leaves it as it stands. Seen from the side W is a push, not a walk
    if (live && p.state !== 'hole' && p.state !== 'post') { pick(); return; }      // it is not there any more
    if (P.phase === 'heavy') { if (ctx.lifter?.(p)) stand(p); return; }
    if (P.phase === 'brace') {
      if (act) { brT += dt; player.pose = 'dig'; player.carry = 'hammer'; if ((knock -= dt) <= 0) { knock = 0.45; ctx.emit('knockNail', { x: p.x, y: 0.4, z: p.z, q: 0.7 }); ctx.kick(0.15); } } P.brace = clamp(brT / BIG.hold); p.brT = 0;
      if (brT >= BIG.hold) { p.brace = 1; finish(); } else if (away > 0.5) P.quit = foot; return;
    }
    if (P.phase === 'pour') {
      if (N) { wheel(); if (act) TL.spent(); } else HD = handOn(ctx, 'set'); if (act && P.fill < 1.36) {
        player.pose = barrow() ? (L.st > 0 ? 'scoopL' : 'scoopR') : 'pour'; player.carry = barrow() ? 'shovel' : 'bag'; const r = (0.6 + 0.12 * ctx.flow()) * (F.flow || 1) * (N ? TL.pace : ctx.pace?.('set') ?? 1) * (1 - 0.4 * HD.jump) / (1 + p.hole.wide * 0.5) / (p.terminal ? 1.3 : 1) / (0.5 + 0.5 * mixOf(p)); P.rate = P.pail ? r / (1 + r * PAIL) : r; if (P.quick) { const [lo, hi] = full(); P.rate *= P.quick = quickOf(ctx, 'set', (lo[0] + hi[0]) / 2 / P.rate * 1000); } P.fill += dt * P.rate; if (HD.jump && (slop -= dt) <= 0 && !(N && P.fill > CALM)) { slop = EVERY * (1 + 0.5 * wob(p.id + 9, P.t * 3)); P.fill = Math.min(1.36, P.fill + SLOP * HD.jump * (barrow() || mixed ? 1 : Math.min(1, (ctx.pace?.('set') ?? 1) * 4))); ctx.emit('splash', { x: p.x, y: 0.3, z: p.z, q: 0.3 + 0.4 * HD.jump }); }
        splash -= dt; if (splash <= 0) { splash = 0.12; ctx.emit('pour', { x: p.x, y: 0.2, z: p.z, q: clamp(P.fill), over: P.fill > 1.1 }); }
      }
      p.fill = P.fill; if (P.fill >= 1.36 || (!act && P.fill >= ENOUGH) || (away > 0.5 && P.fill > 0.3)) { away = 0; if (p.state === 'post') { P.phase = 'plumb'; P.leanV = P.lean > 0 ? 10 : -10; } else { P.short = P.fill < ENOUGH; raise(p); } }
      return;
    }
    helps(dt, p); if (P.one) { finish(); return; } if (P.quick && !P.sight) dt *= Math.min(P.quick, GROOVE.steer);      // in the groove: the pour was all of it, or it goes on faster
    // ── levelling ── the grip comes on as the concrete goes off
    if (N && P.sight) { if (abs(mx) > 0.35) nudged = true; if (nudged) P.cure = Math.min(1, P.cure + dt / POST.cure); } else P.cure = Math.min(1, P.cure + dt / CURE); P.grip = ramp(P.cure, ...(F.grip || [0.34, 0.93]));
    if (P.sight) {      // by the string: every press moves it an inch or so, a held key goes on
      const way = abs(mx) > 0.35 ? Math.sign(mx) : 0; again1 = way && way === late ? again1 - dt : 0; if (way && again1 <= 0) { again1 = SG.again * (way === late ? 1 : 1.6); to = clamp(to + way * L.inR * step * (1 - 0.35 * P.grip), -9, 9); ctx.emit('step', { surface: 'concrete', x: p.x, y: 0.2, z: p.z, q: 0.4 }); } late = way;
      p.off += (to - p.off) * (1 - Math.exp(-dt * 16)); setLeanRight(p, 0, L.ux, L.uz); calm = !way && abs(to - p.off) < 0.15 && abs(to) <= inLine()[0] ? calm + dt : 0; P.plumb = abs(p.off) <= inLine()[0];
      if (N) { if (P.cure >= 1 || input.act?.pressed || away > 0.4) { p.off = to; finish(); } return; }      // Space locks it that instant, however little he did. It never does it by itself while he looks
      if (calm > SG.hold || P.cure >= 1 || (input.act?.pressed && P.cure > 0.12) || away > 0.4) { p.off = to; finish(); } return;
    }
    const free = 1 - 0.965 * P.grip;
    const heavy = p.terminal ? 0.82 : 1, rest = P.bias * (f.perk?.pull ?? 1) + (F.bob ? Math.sin(P.t * 3.1) * F.bob : 0); if (F.drift) P.bias += Math.sin(P.t * 0.9 + p.id * 2.3) * F.drift * free * dt;
    if (F.jolts && jolt < F.jolts.length && P.cure > F.jolts[jolt]) { jolt++; P.leanV += way * F.kick * (jolt % 2 ? 1 : -1); ctx.emit('rock', { x: p.x, y: 0.2, z: p.z, q: 0.5 }); ctx.kick(0.4); }
    P.leanV += (mx * 74 * (F.push || 1) * heavy * free - (P.lean - rest) * 13 * free) * dt;
    P.leanV -= P.leanV * (3.6 + 26 * P.grip) * dt; P.lean = clamp(P.lean + P.leanV * dt, -12, 12);
    setLeanRight(p, P.lean, L.ux, L.uz);
    if (Math.abs(P.lean) < 0.8 && Math.abs(P.leanV) < 5) { calm += dt; } else calm = 0;
    P.plumb = calm > 0.1;
    if (calm > HOLD && P.cure > 0.3 && Math.abs(P.bias) < 3.2 || P.cure >= 1 || (input.act?.pressed && P.cure > 0.12) || away > 0.4) { if (isTall(p)) toBrace(p); else finish(); }
  };
  /** Which way it has to go, as he sees it. */
  const toward = (p) => { const o = p.off * L.inR * face; return deep ? (o > 0 ? 'toward you' : 'away from you') : o > 0 ? 'left' : 'right'; };
  /** Will this one go by the string? The very test start() makes, for the plate, while he is still on his way to it. */
  const byString = (p) => { if (p.state === 'post') return abs(p.off || 0) > 0.01; const F = FEEL[p.ground.soil] || FEEL.loam, bias = leanRight(p, L.ux, L.uz) * 1.15 + (p.ground.tilt < 0 ? -1 : 1) * (F.back || 0); return !isTall(p) && !(isShort(ctx, 'set') && !uneasy(F, bias)) && abs(bias) < 3 && sighted(f, p, side); };
  /** What there is to read, after every step. */
  function signs() {
    clear(N); const p = P.post, ph = P.phase, on = !!p && !P.done && !P.fix && (ph === 'walk' ? byString(p) : P.sight && (ph === 'pour' || ph === 'drop' || ph === 'plumb')); P.now = on ? N : null; if (!on) return; N.name = 'Set the post';
    N.say = ph !== 'plumb' ? 'Line it up with the string' : P.plumb ? 'In line. <b>Space</b> locks it' : `Line it up with the string: <b>${deep ? 'W S' : 'A D'}</b> nudge it ${toward(p)}, <b>Space</b> locks it`;
    if (ph === 'plumb' && P.sight && nudged) N.hold = P.cure;
  }
  if (N) { const step = P.update; P.update = (dt, w) => { P.fresh = false; step(dt, w); signs(); }; }
  P.guide = () => { const G = guide(); if (N && P.phase === 'plumb' && P.sight && P.post) { G.y = ARC; G.now = N; G.or = ['Space', 'lock it']; } return G; };
  const guide = () => {
    const p = P.post; if (!p) return { x: 0, z: 0, label: P.phase === 'wait' ? 'Next hole is coming' : '' };
    if (P.phase === 'pour') return { x: p.x, z: p.z, label: P.fill > says() ? 'Let go!' : P.one ? 'In the groove. Pour, let go when it is full' : P.pail ? 'Pour. Water by the pail, the hose is too far away' : 'Pour', fill: P.fill, on: true, live: [row('Concrete', P.fill - 1, full(), { fill: true })] };
    if (P.phase === 'plumb' && P.sight) { const o = p.off * L.inR * face, d = deep ? (o > 0 ? 'toward you' : 'away from you') : o > 0 ? 'left' : 'right'; return { x: p.x, z: p.z, key: [deep ? 'W S' : 'A D', P.plumb ? 'in line, leave it there' : `sight down the string, nudge it ${d}`], fill: P.fill, on: true, plumb: zone(p.off, inLine()), or: ['Space', 'leave it like that'], live: [row('In line', o, inLine()), row('Concrete', P.fill - 1, full(), { fill: true })], sofar: now(0, highOf(p)) }; }
    if (P.phase === 'plumb') return { x: p.x, z: p.z, key: [deep ? 'W S' : 'A D', !P.plumb && P.grip < 0.9 ? (deep ? (P.lean * face > 0 ? 'pull it toward you' : 'push it away') : P.lean * face > 0 ? 'push it left' : 'push it right') : 'plumb, hold it there'], lean: P.lean, fill: P.fill, on: true, or: ['Space', 'leave it like that'], live: [row('Plumb', P.lean * face, PLUMB), row('Concrete', P.fill - 1, full(), { fill: true })], sofar: now(rests(), highOf(p)) };
    if (P.phase === 'heavy') return { x: p.x, z: p.z, label: 'It takes a machine or somebody else' };
    if (P.phase === 'brace') return { x: p.x, z: p.z, label: '', key: ['Space', `hold to brace it, ${Math.round((P.brace || 0) * 100)}%`], on: true };
    if (P.fix) return { x: p.x, z: p.z, label: '', key: ['Q', redo > 0 ? `keep digging. ${Math.round(redo * 100)}%` : P.fix === 'ream' ? `hold to ream it over, ${missOf(p).d > 0.3 ? `${inches(missOf(p).d)} off` : 'it is crooked'}` : `hold to fill it and dig a new one, ${inches(missOf(p).d)} off`], or: redo > 0 ? null : ['Space', 'good enough'] };
    return { x: p.x, z: p.z, label: P.near < 3 ? !hollow || p.fill >= ENOUGH || p.state === 'post' ? 'Hold to set the post' : 'Hold to pour the concrete' : 'To the next hole' };
  };
  P.cam = () => (P.phase === 'walk' || !P.post ? { dist: 12, height: 6.4, yaw: -0.3 * L.st, look: null, k: 2.4 } : P.sight && P.phase !== 'pour' ? { dist: 8.5, height: 4.6, yaw: 0, look: { x: P.post.x + L.ux * 3 - L.rx * 0.58 * L.st, y: 2.2, z: P.post.z + L.uz * 3 - L.rz * 0.58 * L.st }, k: 5 } : { dist: 9.5, height: 5, yaw: -0.42 * L.st, look: { x: P.post.x, y: 2.7, z: P.post.z }, k: 3.2 });      // by the string: right behind the post, looking down the line
  P.lane = L;
  return P;
}

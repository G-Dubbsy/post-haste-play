// fence/passes/dig.js — you drive the auger. No three.js.
//
// The machine is yours: tracks, weight and all. Bring the bit over a paint mark, any mark, and hold ACT: it brakes, plants
// and bores right where the bit is, plumb or not. While it bores, left / right keep it plumb. Every soil does it differently:
//   loam digs easy · clay loads the bit up, so let off before it grabs · sand falls in if you dawdle
//   rock kicks · roots pull one way · wet ground won't listen · fill has bricks in it
// A machine may bring its own drill: { feed, grab, help }. The skid steer's is faster, jams less, and is harder to get onto the paint.
// Off the mark is where the post will stand. More than CATCH feet off and it's just a hole in the lawn.
// ALT over a bad hole fills it in, and you can dig it again.
// A player's machine is his alone, on every level: nothing steers it, stops it or pulls the bit to the paint, and a spotter only calls and claps. The pretend players still get the old help.
import { clamp, lerp, near, ramp, wob, lane } from './common.js';
import { setLeanRight, missOf, nearestMark, refit, isTall, depthOf, slowOf } from '../model.js';
import { strong, TOO_SMALL } from '../tall.js';
import { GRADES, PERFECT, GOOD, beatBands, fallBands, note, row, zone } from '../grade.js';
import { VARY, groundOf, GROUND_SAY, isShort, graded } from '../vary.js';
import { inWay, IN_WAY_SAY } from '../old.js';
import { LEAN } from '../look.js';
import { handy, gradeAt, quickOf } from '../now/grammar.js'; import { groove, GROOVE, share } from '../../play/groove.js'; import { POST } from '../now/dials.js'; import { postNow, groundSay, ring, clear, answer, older, stands } from '../now/postsigns.js';

export const CATCH = 2, BAD = 0.9;
/** A half dug hole gone on with from beside its middle gets this much wider for every foot. */
const REAM = 0.5;
const { hypot, abs, min, max, sin, cos } = Math;

/** How much help there is to the mark: Calm all of it, Some a little, Full nothing. For a player that is words, rings and a finer throttle. Only the pretend players' machine is steered by it, and only theirs gets more from a spotter. */
export const helpOf = (f, spotter = 0) => clamp((f.hard <= 0 ? 1 : f.hard < 0.9 ? 0.4 : 0) + (spotter ? 0.4 : 0));
/** Feet as somebody on site would shout it. */
export const inches = (d) => (d < 1.5 ? `${Math.max(1, Math.round(d * 12))} in.` : `${(Math.round(d * 2) / 2).toString().replace('.5', ' ½')} ft`);
/** What the driver has to do: fwd and right are how far the mark is ahead of the bit and to its right. */
export const wayTo = (a, r) => (hypot(a, r) < 0.17 ? 'Right on it' : abs(r) > abs(a) ? `${r > 0 ? 'Right' : 'Left'} ${inches(abs(r))}` : `${a > 0 ? 'Forward' : 'Back'} ${inches(abs(a))}`);

const PLAIN = { feed: 1, grab: 1, help: 1 };
/** The live scale (fence/grade.js): how hard the bit is working, feet off the paint. */
const LOAD = [0.5, 0.62, 0.75, 0.9], SPOT = fallBands(0.25, 1.45);
/** Inches from the depth, where he has to let go himself. And the ring at a root. PLAINLY: ms PERFECT is open to either side when he lets go of a plain hole, with the slowing near the depth. */
const V = VARY.dig, PLAINLY = (V.soft.early[0] + V.soft.late[0]) / 24 / (1.32 * V.soft.slow[1]) * 1000, DEPTH = [V.soft.early, V.soft.late], ROOT = beatBands(V.root.w);

/** any: any mark on the fence, nearest first, whichever side it is on. any() gives the posts whose marks may be dug now (the old fence is out of there). */
export function makeDig(ctx, side, rev = false, { any = null, taken = () => '', keeps = () => true } = {}) {      // taken(p): who else is in that hole, by name. keeps: both started it at once, and this one goes on
  const f = ctx.fence, L = lane(f, side), mine = any ? f.posts : side.posts.map((i) => f.posts[i]), left = () => (any ? any() : mine.filter((p) => p.state === 'mark')).length, count = left();
  const P = {
    kind: 'dig', side, fence: f, at: { x: 0, z: 0 }, progress: count ? 0 : 1, done: !count, phase: 'drive', post: null, count, spotter: 0, check: false,
    press: 0, load: 0, lean: 0, leanV: 0, depth: 0, target: 0, rpm: 0, spot: 0, bites: 0, stall: 0, band: null, near: 99, fwd: 0, right: 0, t: 0, over: null, note: '',
    /** What the ground is (fence/vary.js): 'soft', 'clay', 'rock', 'roots' or ''. lets: it does not stop by itself, he lets go. short: he is in the groove. grab: a root has the bit, seconds. */
    soil: '', lets: false, short: false, grab: null, cut: false,
    /** In the groove, for a player himself: how much faster than a plain hole it goes, 1 or more. 0: not in it. live: he is in what makes this hole hard (rock, clay, roots, bricks, water), and from there on it kicks, loads and leans as it always does. twice: he let go near the bottom and pressed again: it is worth what it is worth, and the groove is over. */
    quick: 0, live: false, twice: false,
  };
  /** On his own feet or on the machine himself (fence/now/): what the ground is stands on the name plate before the bit goes in, and a root is an arc: let go when it is full. Too late costs him nothing. */
  const N = handy(ctx, { up: mine.some(isTall) }) ? postNow('dig', '', 'hold', POST.rootWin) : null; let late = 0;
  /** A real player drives: no hand on his wheel. */
  const own = () => handy(ctx), call = makeCalls(ctx);
  let held = false, slow = 1, clock = 1, tried = false, hole = null, g = null, wide = 0, meanLean = 0, kickT = 0, liftT = 0, off = 0, dirt = 0, hx = 0, hz = 0, bx = 0, bz = 0, armed = false, fillT = 0, still = 0, hold = 0, tool = PLAIN, told = -9, ux = 0, uz = -1;

  /** An open hole under the bit that could be filled in: a post hole nobody has stood a post in or poured, or a mistake in the lawn. */
  const under = (b, r = 1.4) => {
    let best = null, bd = r; for (const p of f.posts) if (p.hole && p.hole.depth > 0.2 && !(p.fill > 0.02) && (p.state === 'hole' || p.state === 'mark')) { const d = hypot(p.hole.x - b.x, p.hole.z - b.z); if (d < bd) { bd = d; best = { post: p, hole: p.hole, d }; } }
    for (const s of f.strays) if (s.depth > 0.2) { const d = hypot(s.x - b.x, s.z - b.z); if (d < bd) { bd = d; best = { post: null, hole: s, d }; } } return best;
  };
  /** With the string on the ground there is nothing to line up on, so nobody helps you but your eyes. Calm doesn't mind. */
  const helping = () => (f.hard > 0 && P.post && f.sides[P.post.sd ?? P.side.i].down > 0 ? 0 : aid());
  const aid = () => { const h = helpOf(f, own() ? 0 : P.spotter); return h >= 1 ? 1 : h * tool.help; };
  /** Is there something to read on the way to the mark: from the level, or because somebody stands there and waves him in. */
  const guided = () => helping() || (P.spotter && own() && !(f.hard > 0 && P.post && f.sides[P.post.sd ?? P.side.i].down > 0) ? 1 : 0);
  const tell = (text) => { if (P.t - told > 2) { told = P.t; ctx.emit('digNote', { text }); } };
  const badOnes = () => mine.filter((p) => p.state === 'hole' && !(p.fill > 0.02) && (missOf(p).d > BAD || p.lean > 7));

  const plant = (auger, player) => {
    const b = auger.bit, o = under(b, 0.95), help = own() ? 0 : aid(), hd = auger.face ? auger.face() : player.heading; [ux, uz] = [-sin(hd), -cos(hd)];
    if (o && o.hole.part) { const h = hole = o.hole, p = P.post = o.post; g = p ? p.ground : f.under(h.x, h.z); [hx, hz] = [h.x, h.z]; P.depth = h.depth; P.lean = h.pl || 0; meanLean = h.ml || 0; wide = h.wide || 0; P.bites = h.bites || 0; P.spot = h.spot || 0; h.part = false; if (own()) { [bx, bz] = [b.x, b.z]; wide = min(1.2, wide + o.d * REAM); } else [bx, bz] = [hx, hz]; }      // half dug: carry on down. The bit stays where he brought it, and beside the middle it cuts the hole wider
    else {
      if (o) return tell('There is a hole here already');
      if (f.posts.some((p) => (p.state === 'hole' || p.state === 'byhole') && p.fill > 0.02 && hypot(p.hole.x - b.x, p.hole.z - b.z) < 1.1)) return tell('There is concrete in that one already');
      if (f.posts.some((p) => (p.state === 'post' || p.state === 'set') && hypot(p.x - b.x, p.z - b.z) < 1.1)) { ctx.emit('clang', { x: b.x, y: 1, z: b.z, q: 0.5 }); return tell('That spot is taken. By a post'); }
      const s = auger.surfaceAt?.(b.x, b.z); if (s && /concrete|road|asphalt|wood|brick|water/.test(s)) { ctx.emit('rock', { x: b.x, y: 0.2, z: b.z, q: 1 }); ctx.kick(0.4); return tell(s === 'wood' ? 'That is the deck' : s === 'water' ? 'Not in there' : 'That is concrete'); }
      const [p, d] = nearestMark(f, b); if (any && p && d < CATCH && !any().includes(p)) return tell(IN_WAY_SAY[inWay(f.old, p.mx, p.mz)] || 'Not here yet'); if (p && d < CATCH && taken(p)) return tell(`${taken(p)} has that one`); if (p && d < CATCH && isTall(p) && !strong(auger.kind)) return tell(TOO_SMALL); hx = b.x; hz = b.z; let post = p && d < CATCH ? p : null;
      if (post) { const pull = min(d, help >= 1 ? 1.2 : help * 0.7), k = d > 0.001 ? pull / d : 0; hx += (post.mx - hx) * k; hz += (post.mz - hz) * k; P.spot = hypot(post.mx - hx, post.mz - hz); }      // for a pretend player the arms give a little, on Calm a lot. A player digs where his bit is
      [bx, bz] = [hx, hz];
      P.post = post; g = post ? post.ground : f.under(hx, hz); P.depth = 0; P.lean = g.tilt * 1.1; P.bites = 0; wide = meanLean = 0; if (!post) P.spot = 9;
      hole = { x: hx, z: hz, depth: 0, lean: 0, wide: 0, pile: 0, open: false }; if (post) { if (post.hole?.depth > 0.2) f.strays.push(Object.assign(post.hole, { soil: g.soil })); post.hole = hole; } else { hole.soil = g.soil; f.strays.push(hole); }
    }
    P.target = depthOf(f, P.post); P.leanV = g.tilt * 3; P.load = 0.1; P.stall = 0; P.band = null; P.t = 0; told = -9; off = dirt = 0; P.phase = 'drill'; P.soil = groundOf(P.post)?.kind || ''; P.short = !!P.post && isShort(ctx, 'dig'); P.quick = P.short && own() ? quickOf(ctx, 'dig', PLAINLY / tool.feed) : 0; P.live = !!P.quick && P.soil === 'clay'; P.twice = held = false; P.lets = P.short || P.soil === 'soft'; P.grab = null; P.cut = tried = P.rough = false; if (P.short) P.lean = P.leanV = 0; ctx.emit('step', { surface: 'dirt', x: hx, y: 0, z: hz });
  };
  const lift = () => { P.phase = 'lift'; liftT = 0.42; armed = false; P.progress = 1 - left() / count; };
  /** What the hole is worth. The average lean of the whole hole gives the grade, by the very limits the upright line changes colour at (LEAN): white PERFECT, green GOOD, yellow OKAY, orange BAD, red REALLY BAD.
   *  Off the paint and every time the bit grabbed only take away from that, and so does a hole that is too shallow. The live word and the pay both come from here. */
  const inch = () => (P.depth - P.target) * 12, worth = (deep = 1) => min(P.lets ? GRADES[zone(P.quick ? inch() : max(0, inch()), DEPTH)].q : 1, clamp((GRADES[zone(meanLean, LEAN)].q - 0.3 * ramp(P.spot, 0.25, 1.7) - 0.2 * min(1, P.bites * 0.2)) * lerp(0.5, 1, deep)));
  const finish = () => {
    const p = P.post, h = hole, deep = ramp(P.depth / P.target, 0.6, 0.97); h.depth = P.depth; h.wide = clamp(wide, 0, 1); h.pile = P.depth * (1 + wide); h.open = true;
    if (!p) { ctx.emit('hole', { x: hx, y: 0, z: hz, q: 0.1, soil: g.soil, stray: 1 }); ctx.miss(0.35, 'wrong spot'); ctx.emit('digNote', { text: 'Nobody asked for a hole there' }); return lift(); }
    setLeanRight(p, meanLean, ux, uz); h.lean = p.lean; h.leanDir = p.leanDir;        // the crooked hole: the post starts out leaning this way
    p.depth = P.depth; p.off = 0; p.state = 'hole'; p.x = Math.round(hx * 1000) / 1000; p.z = Math.round(hz * 1000) / 1000; for (const r of f.runs) if (r.posts.includes(p.id)) refit(f, r);
    const q = worth(deep); note(P.twice ? 'two goes at it' : deep < 0.9 ? 'too shallow' : P.lets && inch() > DEPTH[1][0] ? 'too deep' : abs(meanLean) > LEAN[1] ? 'crooked' : P.spot > 0.65 ? 'off the paint' : P.bites > 1 ? 'the bit grabbed' : ''); p.digQ = h.q = q; p.q = q; graded(ctx, 'dig', q); if (P.twice) groove.end(ctx.me, 'dig');
    ctx.emit('hole', { x: hx, y: 0, z: hz, q, soil: g.soil, terminal: p.terminal }); ctx.hit(q, p.filled ? 6 : p.terminal ? 30 : 20, { x: hx, y: 2.2, z: hz }); lift();
  };
  /** Leave it half dug. */
  const leave = () => Object.assign(hole, { part: true, pl: P.lean, ml: meanLean, bites: P.bites, spot: P.spot });
  const filled = (o) => {
    const h = o.hole, p = o.post; ctx.emit('dirt', { x: h.x, y: 0.3, z: h.z, q: 1, soil: 'dust', color: '#8a7458' }); ctx.emit('step', { surface: 'dirt', x: h.x, y: 0, z: h.z });
    if (p) { f.strays.push({ x: h.x, z: h.z, depth: 0, lean: 0, wide: 0, pile: 0, soil: p.ground.soil, filled: 1 }); p.hole = null; p.fill = 0; p.state = 'mark'; p.x = p.mx; p.z = p.mz; p.lean = p.depth = p.q = 0; p.digQ = 0; p.filled = (p.filled || 0) + 1; for (const r of f.runs) if (r.posts.includes(p.id)) refit(f, r); } else Object.assign(h, { depth: 0, wide: 0, pile: 0, filled: 1 });
  };
  const over = (auger) => { P.done = true; P.progress = 1; auger.aim = null; };

  P.update = (dt, { input, player, auger }) => {
    if (P.done) return; P.t += dt; tool = auger.drill || PLAIN;
    const act = !!input.act?.down, mx = input.mx || 0, my = input.my || 0, bit = auger.bit; P.at.x = bit.x; P.at.z = bit.z; player.mode = auger.kind || 'auger'; player.pose = 'drive'; player.carry = null; player.path = null; auger.aim = null;
    if (!act) armed = true;
    if (P.phase !== 'drill') {
      P.press = near(P.press, 0, dt * 6); P.rpm = near(P.rpm, P.phase === 'lift' ? 1 : 0.22, dt * 3); P.load = near(P.load, 0, dt * 4);
      bit.depth = P.phase === 'lift' ? P.depth : -0.6; bit.lean = P.phase === 'lift' ? P.lean : 0; bit.load = 0; bit.spin = P.rpm;
      if (P.phase === 'lift') { liftT -= dt; P.depth = max(0, P.depth - dt * 11); P.lean *= 1 - dt * 6; if (liftT <= 0) { P.phase = 'drive'; P.depth = 0; P.near = 99; P.post = null; P.check = !left(); if (P.check && !badOnes().length) return over(auger); } return; }
      let [p, d] = nearestMark({ posts: (any ? any() : f.posts).filter((q) => !taken(q)) }, bit), was = P.post; if (any) { if (was && was !== p && was.state === 'mark' && !taken(was) && hypot(was.mx - bit.x, was.mz - bit.z) < d + 2.5) { p = was; d = hypot(was.mx - bit.x, was.mz - bit.z); } } else if (d > CATCH + 1 && left()) [p, d] = nearestMark({ posts: mine.filter((q) => !taken(q)) }, bit);      // any mark will do. The pretend players take a side at a time
      const help = helping(), hd = auger.face ? auger.face() : player.heading, fx = -sin(hd), fz = -cos(hd); P.post = p; P.near = d; P.over = under(bit);
      if (p) { const ex = p.mx - bit.x, ez = p.mz - bit.z; P.fwd = ex * fx + ez * fz; P.right = ex * -fz + ez * fx; }
      // close to the paint the throttle gets finer. That is all a player gets: it never stops by itself and never turns
      const close = p ? 1 - ramp(d, 1.2, 7) : 0; auger.fine = 1 - close * lerp(0.42, 0.76, help); auger.nudge = 0;
      if (!own()) {      // the pretend players: steered to the paint, and stopped on it
      if (p && d < 3.4 && help > 0 && abs(mx) < 0.1) auger.nudge = clamp(-P.right * 1.3, -1, 1) * 0.8 * help * (help >= 1 || abs(player.speed) > 0.4 ? 1 : 0);
      if (p && help >= 1 && d < 2.6 && my > 0 && abs(P.right) < 0.9) { if (P.fwd > 0.02 && P.fwd < 2) auger.fine = min(auger.fine, max(0.04, P.fwd * 0.34)); else if (P.fwd <= 0.02 && hold < 0.9) { hold += dt; auger.fine = 0; } } else if (d > 2.6 || my < 0) hold = 0;        // Calm stops on the paint for them. Keep pushing and it lets go
      } else call(dt, !!P.spotter && !!p && P.phase === 'drive' && !P.check, bit, p, d);
      if (P.phase === 'fill') { auger.fine = 0; fillT += dt; dirt -= dt; const o = P.over; if (!o || !input.alt?.down) { P.phase = 'drive'; fillT = 0; return; } if (dirt <= 0) { dirt = 0.22; ctx.emit('dirt', { x: o.hole.x, y: 0.4, z: o.hole.z, q: 0.6, soil: 'loam', color: '#6b4a2c' }); } if (fillT > 1.7) { filled(o); fillT = 0; P.phase = 'drive'; P.check = !left(); } return; }
      if (input.alt?.down && P.over && abs(player.speed) < 3) { P.phase = 'fill'; fillT = 0; return; }
      if (P.check) { still = mx || my || act ? 0 : still + dt; if (input.use?.pressed || still > 12 || !badOnes().length) return over(auger); }
      if (act && armed) { auger.fine = 0; if (abs(player.speed) < 1.2 && abs(auger.state?.swingV || 0) < 0.4) { armed = false; plant(auger, player); } }
      return;
    }
    // ── boring ──
    const real = dt; if (P.quick) { ({ slow, clock } = share(P.live ? min(P.quick, GROOVE.steer) : P.quick, V.soft.slow[1])); dt *= clock; }      // in the groove all of it goes faster
    if (P.quick && P.grab === null) { if (held && !act && (!P.live || P.load < 0.5)) { const up = P.target - V.soft.early[0] / 12 - P.depth; if (up > 0 && up < GROOVE.once.dig) P.twice = true; } } held = act;      // easing off because the bit loads up is no second go
    if (P.post && (P.post.state !== 'mark' || (taken(P.post) && !keeps()))) { tell(`${taken(P.post) || 'Somebody else'} has that one`); return lift(); }      // two of them went for the same mark: one keeps it
    if (!f.snag && f.wraps && P.depth > 0.12 && P.depth < 2.6) { const w = f.wraps(bit, auger); if (w) { f.snag = w; ctx.kick(1); ctx.miss(0.35, null); } }
    if (f.snag) {                                               // something wound itself round the bit (play/wrap.js): nothing turns till it is torn off
      const sn = f.snag; P.press = 0; P.load = 0; P.rpm = near(P.rpm, 0, dt * 9); bit.x = bx; bit.z = bz; bit.depth = max(0.06, P.depth); bit.spin = P.rpm; bit.load = 0; off = 0;
      if (input.act?.pressed) { sn.taps--; ctx.kick(0.35); ctx.emit('wrapTug', { x: hx, y: 1.5, z: hz, q: 0.5 }); if (sn.taps <= 0) { f.snag = null; ctx.emit('wrapOff', { m: auger.kind || 'auger', x: hx, z: hz }); } }
      return;
    }
    const p = P.post, flow = ctx.flow();
    P.press = near(P.press, act ? 1 : 0, dt * (act ? 7 : 12));
    let hard = g.hard, grab = g.grab, wander = g.wander, ctrl = 62, pull = 0; const id = p ? p.id : 90 + f.strays.length;
    if (P.grab !== null && !rooted(dt, act)) { bit.x = bx; bit.z = bz; bit.depth = max(0.06, P.depth); bit.spin = P.rpm; bit.lean = P.lean; bit.load = P.load; return; }
    const band = ((!P.short || P.quick) && !P.cut && g.bands.find((b) => P.depth >= b.d0 && P.depth < b.d1)) || null;
    if (band !== P.band) {
      P.band = band;
      if (band?.kind === 'brick') { P.leanV += band.dir * 16; ctx.emit('rock', { x: hx, y: 0.2, z: hz, q: 0.5 }); ctx.kick(0.35); }
      if (band?.kind === 'rock') { P.leanV += band.dir * 12; ctx.emit('rock', { x: hx, y: 0.2, z: hz, q: 1 }); ctx.kick(0.5); }
      if (band?.kind === 'root') { ctx.emit('root', { x: hx, y: 0.2, z: hz }); if (P.soil === 'roots' && !tried) { P.grab = 0; tried = true; ctx.kick(0.2); return; } }
      if (band?.kind === 'water') ctx.emit('hole', { x: hx, y: 0, z: hz, splash: true });
    }
    if (band?.kind === 'rock') { hard = 2.6; grab = 1.5; kickT -= dt * P.press; if (kickT <= 0) { kickT = 0.2; P.leanV += band.dir * (6 + 7 * abs(wob(id, P.t * 9))) * (wob(id + 50, P.t * 3) > -0.5 ? 1 : -1); ctx.emit('rock', { x: hx, y: 0.1, z: hz, q: 0.4 }); ctx.kick(0.12); } }
    if (band?.kind === 'root') { pull = band.dir * 62; grab = 1.3; hard = 1.5; }
    if (band?.kind === 'brick') { hard = 2.2; grab = 1; } P.rough = band?.kind === 'rock' || band?.kind === 'brick'; if (P.rough && P.soil === 'rock') hard /= abs(P.lean) < LEAN[1] ? V.rock.steady : V.rock.shaky;
    if (band?.kind === 'water') { ctrl = 40; wander *= 1.35; }
    if (band?.kind === 'stiff') { grab = 1.9; hard = 1.5; }
    if (P.bites && band) { const k = 1 / (1 + 0.45 * P.bites); hard = max(1, hard * k); grab *= k; }      // every jam breaks it up some: no hole takes all day
    if (band && P.quick) P.live = true; const easy = P.short && !P.live; if (P.quick ? easy : P.short) { hard = P.quick ? min(1, hard) : 1 / VARY.short.dig; grab = 0; } if (P.cut) hard = max(0.6, hard / V.root.clean); if (P.soil === 'soft') { hard = min(hard, 1) / V.soft.feed; grab = min(grab, 0.1); } if (P.lets) hard /= lerp(P.quick ? slow : V.soft.slow[1], 1, clamp((P.target - P.depth) / V.soft.slow[0]));      // near the depth it slows down, so he can stop on it
    if (P.stall > 0) { P.stall -= dt; P.rpm = near(P.rpm, 0.05, dt * 6); } else P.rpm = near(P.rpm, 0.35 + 0.65 * P.press * (1 - 0.62 * clamp(P.load) ** 1.6), dt * 7);
    const feed = P.stall > 0 ? 0 : (P.press * (1.32 + 0.25 * flow)) * tool.feed / hard * (p?.terminal ? 0.92 : 1) / slowOf(p);
    P.load = clamp(P.load + (P.press * grab * tool.grab * (0.75 + (isTall(p) ? min(P.depth, 3) : P.depth) * 0.22) - (1 - P.press) * 3.4 - 0.06) * dt, 0, 2);
    if (P.load >= 1 && P.stall <= 0) bite();
    const grip = 1 / (1 + P.depth * 0.22);                      // the deeper it is, the more the hole holds the bit
    P.leanV += (mx * ctrl + (g.tilt * 5 + wob(id + 9, P.t * 1.9) * 20 * wander + pull) * (0.25 + 0.75 * P.press) + P.lean * 1.6) * grip * dt;
    P.leanV -= P.leanV * 4.6 * dt; P.lean = easy ? 0 : clamp(P.lean + P.leanV * dt, -13, 13); if (easy) P.leanV = 0;
    P.depth += feed * dt;
    if (feed > 0.02) meanLean += (P.lean - meanLean) * min(1, feed * dt / max(0.25, P.depth) * 1.5);
    wide += (max(0, abs(P.lean) - 1.5) * 0.028 + (g.soil === 'sand' ? (act ? 0.05 : 0.3) : 0)) * dt;
    wide = min(1.2, wide); hole.depth = P.depth; hole.wide = clamp(wide); hole.pile = P.depth * (1 + wide); hole.lean = abs(P.lean);
    dirt -= feed * dt; if (dirt <= 0 && feed > 0.1) { dirt = 0.16; ctx.emit('dirt', { x: hx, y: 0.1, z: hz, q: P.press, soil: g.soil, color: g.dirt }); }
    if (P.load > 0.72 && P.press > 0.5) ctx.kick(0.05);
    bit.x = bx; bit.z = bz; bit.depth = max(0.06, P.depth); bit.spin = P.rpm; bit.lean = P.lean; bit.load = P.load;
    off = act || !my ? 0 : off + real;
    if (P.lets ? (P.depth >= P.target - V.soft.early[0] / 12 && !act) || P.depth >= P.target + V.soft.most : P.depth >= P.target) finish(); else if ((off > 1.1 && P.depth > 1.2)) finish();       // drive off early and the hole is shallow
    else if (off > 0.8) { leave(); lift(); }                    // barely started and he wants out: it keeps
  };
  /** It bit. */
  function bite() { P.stall = 0.42; P.load = 0.35; P.bites++; P.leanV += (P.lean >= 0 ? 1 : -1) * 24; wide += 0.1; ctx.emit('bite', { x: hx, y: 0, z: hz, q: 0 }); ctx.kick(0.9); ctx.miss(0.35, 'the bit grabbed'); }
  /** A root has hold of the bit, and nothing goes down till he backs out. Letting go as the ring closes tears it loose. Too soon: it is still there. Too late: it grabs. True when it is over. */
  function rooted(dt, act) {
    if (N) return root1(dt, act);
    P.grab += dt; P.rpm = near(P.rpm, 0.25, dt * 5); P.load = near(P.load, 0.6, dt * 1.5); const err = P.err = P.grab - V.root.wait; if (act && err <= ROOT[3]) return false;
    P.grab = P.err = null; if (act) { bite(); return true; } if (zone(err, ROOT) >= GOOD) { P.cut = true; P.load = 0.1; ctx.emit('root', { x: hx, y: 0.4, z: hz }); ctx.emit('dirt', { x: hx, y: 0.3, z: hz, q: 1, soil: g.soil, color: g.dirt }); if (zone(err, ROOT) === PERFECT) ctx.kick(0.15); } return true;
  }
  /** The same for him: an arc that fills. He holds on too long: a jolt and some dust, and the bit goes on. No money, no waiting. */
  function root1(dt, act) {
    P.grab += dt; P.rpm = near(P.rpm, 0.25, dt * 5); P.load = near(P.load, 0.6, dt * 1.5); const err = P.err = P.grab - POST.root; if (act && err * 1000 <= POST.rootWin[3]) return false;
    const k = act ? { step: 0, side: 1 } : gradeAt(err * 1000, N.bands, late), won = k.step >= GOOD; answer(N, k.step, k.side, -err, POST.root, hx, 2.6, hz, P.grab / POST.root); P.grab = P.err = null; P.load = 0.1; if (won) P.cut = true;
    if (won || err > 0) { ctx.kick(won ? (k.step === PERFECT ? 0.15 : 0) : 0.3); ctx.emit('root', { x: hx, y: 0.4, z: hz }); ctx.emit('dirt', { x: hx, y: 0.3, z: hz, q: 1, soil: g.soil, color: g.dirt }); } return true;
  }
  /** What there is to read, after every step. */
  function signs() {
    clear(N); const p = P.post, drill = P.phase === 'drill' && !f.snag; N.name = N.say = '';
    if (drill && P.grab !== null) { N.name = 'Let go'; N.say = 'when it is full'; N.hold = P.grab / POST.root; ring(N, POST.root - P.grab, POST.root, hx, 2.6, hz); }
    else if (p && (drill ? !P.short && P.t < 1.2 : P.phase === 'drive' && P.near < 16 && !P.check && !P.over && !P.done && !isShort(ctx, 'dig'))) { N.say = groundSay(p); if (N.say) N.name = 'Dig the hole'; }
    P.now = N.name || drill && stands(N) ? N : null;
  }
  if (N) { const step = P.update; P.update = (dt, w) => { P.fresh = false; older(N, dt); late = w.input.late || 0; step(dt, w); signs(); }; }
  /** Step off. The bit comes up, and the hole keeps its depth for whoever comes back. False: not this instant. */
  P.pause = () => {
    if (P.phase === 'lift' || P.check) return false;
    if (P.phase === 'drill') { leave(); P.phase = 'drive'; P.press = P.load = P.lean = P.stall = 0; P.grab = null; off = 0; armed = false; } if (P.phase === 'fill') P.phase = 'drive';
    return true;
  };
  P.guide = () => { const G = guide(); if (N && P.phase === 'drill' && !f.snag && (N.hold !== null || stands(N))) { G.y = 2.6; G.now = N; } return G; };
  const guide = () => {
    if (P.phase === 'drill' && f.snag) return { x: hx, z: hz, label: '', key: ['Space', `tap to tear the ${f.snag.what} off the bit (${f.snag.taps})`], lean: 0, load: 0, on: true };
    if (P.phase === 'drill' && P.grab !== null) return N ? { x: hx, y: 2.6, z: hz, label: 'Roots! Let go when it is full', lean: P.lean, load: P.load, on: true, plumb: zone(P.lean, LEAN) } : { x: hx, y: 2.6, z: hz, ring: true, err: P.err ?? -V.root.wait, bands: ROOT, label: 'Roots! Let go on the ring', on: true, plumb: zone(P.lean, LEAN) };
    if (P.phase === 'drill' && P.lets) { const d = inch(), k = zone(d, DEPTH); return { x: hx, z: hz, label: d > -V.soft.early[0] ? 'Let go!' : P.live && P.load > 0.62 ? 'Let off!' : abs(P.lean) > LEAN[2] ? (P.lean > 0 ? 'Steer left' : 'Steer right') : P.live && P.rough && P.soil ? 'It chatters. Hold it steady' : P.short ? 'In the groove. Hold, let go at the depth' : GROUND_SAY.soft, lean: P.lean, load: P.load, on: true, plumb: zone(P.lean, LEAN), live: P.live ? [row('Depth', d, DEPTH, { fill: true }), row('Bit load', P.load, LOAD, { one: true })] : [row('Depth', d, DEPTH, { fill: true })], sofar: k === PERFECT && abs(P.lean) <= LEAN[2] ? worth() : null }; }
    if (P.phase === 'drill') return { x: hx, z: hz, label: P.load > 0.62 ? 'Let off!' : abs(P.lean) > LEAN[2] ? (P.lean > 0 ? 'Steer left' : 'Steer right') : P.rough && P.soil ? 'It chatters. Hold it steady' : P.t < 2 && GROUND_SAY[P.soil] || 'Hold', lean: P.lean, load: P.load, on: true, plumb: zone(P.lean, LEAN), live: [row('Bit load', P.load, LOAD, { one: true })], sofar: P.depth > P.target * 0.3 && abs(P.lean) <= LEAN[2] ? worth() : null };      // no bar for the lean: the upright line has the colour of it (fence/look.js, LOOK.lean). Nothing to say about a hole that is hardly begun, or while it leans badly
    if (P.phase === 'fill') return { x: hx, z: hz, label: 'Filling it in' };
    const p = P.post, help = guided(), u = P.over, o = u && (u.hole.part || !u.post || P.check || missOf(u.post).d > 0.5 || u.post.lean > 4 || u.hole.q < 0.5) ? u : null, n = P.check ? badOnes().length : 0;
    const gd = p && groundOf(p), label = o || !p ? '' : P.near > 7 ? 'Drive to any paint mark' : help ? wayTo(P.fwd, P.right) : '';
    return { x: p?.mx ?? hx, z: p?.mz ?? hz, label, ground: gd && !o && P.near < 16 ? { ...gd, x: p.mx, z: p.mz } : null, key: o ? (o.hole.part ? ['Space', 'carry on with this hole'] : ['Q', P.check ? 'hold to fill it in and dig it again' : 'hold to fill this hole in']) : P.check ? ['E', `done. ${n} hole${n === 1 ? ' is' : 's are'} way off. Fill ${n === 1 ? 'it' : 'them'}, or call it good`] : P.near < 0.35 && help ? ['Space', `hold to dig${gd ? `, ${gd.word.toLowerCase()} ground` : p?.ground?.word ? `, ${p.ground.word}` : ''}`] : null, aim: p && P.near < 12 ? { x: p.mx, z: p.mz, d: P.near, plain: !help } : null, landing: { ...P.at, d: p ? P.near : 9, plain: !help, step: zone(P.near, SPOT) }, live: p && help && P.near < 5 && !o && !P.check ? [row('On the paint', P.near, SPOT, { one: true, calm: true })] : null };
  };
  // Over his shoulder and looking at where the bit comes down, closer in while boring so you can read the lean.
  P.cam = () => (P.phase === 'drill' ? { dist: 12.5, height: 6.2, yaw: -0.36, look: { x: hx, y: 2.6, z: hz }, k: 3 } : { dist: lerp(13.5, 11.5, 1 - ramp(P.near, 3, 9)), height: lerp(8, 9.5, 1 - ramp(P.near, 3, 12)), yaw: lerp(-0.25, -0.62, 1 - ramp(P.near, 2.5, 9)), k: 2.6 });
  void rev; P.side0 = L; return P;
}

/** The spotter's claps: feet from the mark where they start, seconds between two out there and right beside it, the bit has to have come this far since the last one, and how near is on it. */
export const CALLS = { far: 12, slow: 1.05, fast: 0.24, moved: 0.12, on: 0.25 };
/** Somebody stands at the mark and claps him in: quicker the nearer the bit or the mast is, two quick ones when it is on the mark, quiet while it stands still. It is only a sound: it never touches the machine.
 *    const call = makeCalls(ctx);   call(dt, on, at, mark, d)     every step he drives. on: is there a spotter. at: { x, z } of the bit. mark: { mx, mz }. d: feet between the two */
export function makeCalls(ctx) {
  let t = 0, lx = 0, lz = 0, was = null, twice = 0, home = false; const clap = (m, q, rate) => ctx.emit('slap', { x: m.mx, y: 4, z: m.mz, q, rate, spot: 1 });
  return (dt, on, at, mark, d) => {
    if (!on || !mark || d > CALLS.far) { was = null; twice = 0; home = false; t = 0; return; } if (was !== mark) { was = mark; lx = at.x; lz = at.z; home = false; twice = 0; t = 0; } t -= dt;
    if (twice > 0) { twice -= dt; if (twice <= 0) clap(mark, 1, 1.12); return; } if (d > CALLS.on * 1.5) home = false;
    if (d <= CALLS.on) { if (!home) { home = true; clap(mark, 1, 1.12); twice = 0.14; lx = at.x; lz = at.z; } return; }
    if (t > 0 || hypot(at.x - lx, at.z - lz) < CALLS.moved) return; lx = at.x; lz = at.z; clap(mark, 0.7, 1); t = lerp(CALLS.fast, CALLS.slow, clamp((d - CALLS.on) / (CALLS.far - CALLS.on)));
  };
}

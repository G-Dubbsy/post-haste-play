// fence/passes/now/cut.js: the last rail cut to length, for a player on his own feet (plans/NEXT-fun.md 3.4, and round 31: he rocks the saw himself). He stands at the end post. Left and right rock the saw, E or Space (Cross) presses it
// down. It cuts only while it moves AND is pressed, and he eases off as the end drops. Part of the rail (rail.js beside this makes one when he gets there): it knows nothing of the run, it only says how the cut came out.
// No three.js. How it goes through steel, how long and which bands: fence/now/cutmath.js. Every number: CUT in fence/now/dials.js. The picture of it: view/shots/cut.js, which draws `shot` and decides nothing.
//
//   const C = makeCutNow({ ctx, at: [x, y, z], end: 'plain' | 'loop' | 'swivel' });
//   const out = C.step(dt, input)      once a step. null, or once, in the step it is off: { q, step, stop, line, side, ms, off, word }: the quality, its grade, the grade of easing off and of the line, how many ms from right through, how far off level, what to say
//                                      input: mx (keys, or a stick when input.device is 'pad' or 'touch'), pad (the d-pad), both (A and D are down together: the side he pressed last), act.down (pressing), late
//   C.name     what the saw in his hands is called      C.say(device)     the line under it on the name plate
//   C.fallen   the piece is off (from here on the rail is as long as it should be)       C.over   the show is over, he may go
//   C.shot     for the window (NEXT-fun.md 4.3)      C.going  the blade has been in the steel      C.lit  letting go now drops the end      C.quiet()  the saw stops here      C.drop()  leaned on too long and the piece has let go: what it is worth, for when he leaves just then. null: it still hangs on
//
// LEVEL. shot.x is how far off level the cut is: to the right above 0, to the left below. It goes to the side the saw spends its strokes on, and to the side it is out on when he leans on it standing still. As far one way as the other brings it
// back by itself. There is no dice in it anywhere: the same hands, the same cut.
// With keys and the d-pad the strokes settle round the middle of the pipe by themselves (CUT.home), so short even taps are as straight as long ones. Longer one way than the other still puts the saw out to that side.
import { steelAt, depthAt, secsOf, stopBands, lineBands } from '../../now/cutmath.js'; import { CUT, RAIL } from '../../now/dials.js'; import { gradeAt, quickOf, feetOf, presses } from '../../now/grammar.js';
import { handOn } from '../common.js'; import { GRADES, PERFECT, zone } from '../../grade.js'; import { LEVELS, TOP } from '../../../play/toolrules.js'; import { lookOf } from '../../../shared/rust.js';

/** The saw in the window is the one in his hands: the company's own level of it, and where nobody has levels the plain red one, which this finish is nearest to (shared/skins.js). */
const PLAIN = 3;
const { abs, min, max, sign, round, floor } = Math, clamp = (v, a, b) => max(a, min(b, v)), near = (v, to, by) => (v < to ? min(to, v + by) : max(to, v - by)), mix = (a, b, k) => a + (b - a) * k;
/** KEY: how far a stick has to go to be a push. DROP: seconds from the last steel to the piece being off, LAND: and to the ground (fence/offcut.js). DEEP: points in the path. CLEAN: how much of his wander is left in the end that lies there, by the grade of the line: a straight cut looks straight, a crooked one stays as he made it. It settles in CALM seconds, while the piece drops. SPIN: seconds the motor runs on between two presses. */
const KEY = 0.3, DROP = 0.1, LAND = 0.5, DEEP = 64, CLEAN = [1, 1, 1, 0.4, 0.08], CALM = 0.15, SPIN = 0.6;
/** What to press, by what he holds. A and D side by side are one stick on a controller (play/keys.js), Space is Cross there. */
const HOW = (key) => `Rock <b>A</b> <b>D</b>, press <b>${key}</b> and ease off as it drops`;

export function makeCutNow({ ctx, at: [x0, y0, z0], end = 'plain' }) {
  const f = ctx.fence, H = handOn(ctx, 'rail'), hack = ctx.has?.('bandsaw') === false, level = LEVELS.findIndex((l) => l.spot === H.spot), lv = level < 0 ? TOP : level, own = lookOf('bandsaw'), secs = secsOf(lv, hack) / feetOf(quickOf(ctx, 'cut', RAIL.win[0])), bands = stopBands(hack ? CUT.hackSpot : H.spot), line = lineBands(hack ? CUT.hackSpot : H.spot), V = hack ? CUT.speed.hack : CUT.speed.band, deep = Math.sqrt(max(1, CUT.secs[0] / secs));      // deep: a quick saw takes more in a stroke, so each one counts for more. In the groove (play/groove.js) the saw cuts as much faster as his feet went, and the bands are what they always are
  /** rock: where the saw is on its stroke, -1 all the way left (toward him) to 1 right. press: how hard he is on it, 0..1. bite: how fast it cuts now, 1 as fast as it can. bind: how stuck it is, 0..1. line: the bands of `x`, level or not. */
  const shot = { tool: { name: hack ? 'hacksaw' : 'bandsaw', lv: own ?? PLAIN }, d: 0, over: null, x: 0, lean: 0, path: new Float32Array(DEEP), sag: 0, fell: -1, end, od: f.spec.od.rail, black: f.spec.colour === 'black', rock: 0, press: 0, bite: 0, bind: 0, bands, line, secs };
  // turnAt, mid: where it last turned, and the middle of that stroke. off: seconds his weight has been off. line1, shown: what the plate says and for how long. t: how much of the cut is done, in seconds of a saw that never slows. v: how fast it is rocked, a second. trip: how far since it last turned. go: how well the band saw runs. armed: E and Space have been up since he got here. sum, norm: the mean of how far off level, the last part of the cut counting most
  let t = 0, v = 0, way = 0, turned = false, trip = 0, go = 0, armed = false, was = false, sum = 0, norm = 0, at63 = 0, hum = 0, runs = false, spin = 0, still = 0, turnAt = 0, mid = 0, off = 0, line1 = 'how', shown = 0, out = null, since = 0, landed = false; const place = { x: x0, y: y0, z: z0 };

  const C = { shot, secs, bands, line, name: hack ? 'Hacksaw' : own === null ? 'Band saw' : `${LEVELS[own].name} band saw`, get going() { return t > 0; }, get out() { return out; }, get off() { return norm > 0 ? sum / norm : 0; }, get t() { return t; }, get fallen() { return shot.fell >= DROP; }, /** He leaves with the end off already and nothing said about it yet: graded as it is. */ drop: () => (!out && shot.fell >= 0 ? graded(shot.over ?? 0, 0) : null), get over() { return !!out && shot.fell >= CUT.show && since >= 0.5; },
    /** From here on letting go drops the end, and it stays so until he does. Never sooner: he would stand there with his weight off and nothing would fall. */ get lit() { return t > 0 && !out && (shot.over ?? (t - secs) * 1000) >= -bands[0][0]; }, say, quiet, step };
  function say(device) {
    if (out) return out.word ? out.word[0].toUpperCase() + out.word.slice(1) : 'Clean cut'; return line1 === 'how' ? HOW(device === 'pad' || device === 'touch' ? 'Space' : 'E') : line1;
  }
  /** What the plate says. Each line stands long enough to be read, but the one that must be on time comes at once. */
  function word(dt) {
    shown += dt; const near1 = t > 0 && t < secs && (secs - t) * 1000 <= CUT.light, to = C.lit ? 'Ease off!' : near1 && off > CUT.idle ? 'Nearly off. A little more' : still > CUT.stuck && t > 0 ? 'It binds. Keep it rocking' : t > 0 && abs(shot.x) > line[1] ? `Rock more to the ${shot.x > 0 ? 'left' : 'right'}` : 'how';
    if (to !== line1 && (C.lit || shown >= CUT.read)) { line1 = to; shown = 0; }
  }
  function quiet() { if (runs) { runs = false; ctx.emit('sawRun', { ...place, stop: 1 }); } }

  function step(dt, input) {
    let done = null; if (!out) done = saw(dt, input || {}); else { since += dt; quiet(); still = 0; shot.press = near(shot.press, 0, dt / CUT.push); shot.bite = shot.bind = 0; if (since <= CALM + dt / 2) { const k = CLEAN[out.line] ** (dt / CALM); shot.x *= k; for (let i = 0; i < DEEP; i++) shot.path[i] *= k; } }
    if (!out) word(dt); shot.lean = CUT.lean * shot.x;
    if (shot.fell >= 0 && !(done && shot.fell === 0)) shot.fell += dt; if (!landed && shot.fell >= LAND) { landed = true; ctx.emit('clang', { x: x0, y: 0.2, z: z0, q: 0.7, cut: 1 }); } return done;
  }
  /** Where his hands have the saw. A stick: the saw goes where the stick is, as fast as he can saw. A key or the d-pad: it goes that way until it is all the way out. */
  function rock(dt, input) {
    const mx = input.mx || 0, stick = (input.device === 'pad' || input.device === 'touch') && !input.pad, dir = input.pad || (abs(mx) > KEY ? sign(mx) : input.both || 0);
    v = near(v, stick ? clamp((clamp(mx * CUT.reach, -1, 1) - shot.rock) / CUT.follow, -V, V) : dir * V, V / CUT.turn * dt); const p = clamp(shot.rock + (v - (dir && !stick ? CUT.home * mid * abs(v) / V : 0)) * dt, -1, 1), moved = abs(p - shot.rock); if (p === shot.rock) v = 0;
    const d = sign(p - shot.rock); if (d && d !== way) { mid = (turnAt + shot.rock) / 2; turnAt = shot.rock; turned = !!way; way = d; trip = 0; } trip += moved; shot.rock = p; return moved;
  }
  function saw(dt, input) {
    const act = !!input.act?.down; if (!act) armed = true; const on = act && armed; off = on ? 0 : off + dt; const moved = rock(dt, input), speed = moved / dt / V, slow = max(0, 1 - speed / CUT.slow), full = min(1, trip / CUT.short); shot.press = near(shot.press, on ? 1 : 0, dt / CUT.push);
    // a band saw keeps going over the turn of a stroke and dies when it is left standing. A hacksaw cuts by the foot
    const goes = speed > CUT.slow && full > 0.5; if (on || !goes) go = near(go, on && goes ? 1 : 0, dt / (goes ? CUT.wake : CUT.dies)); const rate = on && t < secs ? shot.press * (hack ? min(1, speed) * full : go) : 0; shot.bite = rate; still = on && t < secs && speed < CUT.slow ? still + dt : 0; shot.bind = on && t < secs ? near(shot.bind, t > 0 && slow > 0.5 ? 1 : 0, dt / CUT.dies) : near(shot.bind, 0, dt / 0.1);
    if (rate > 0) {
      const k = min(secs - t, rate * dt); t = secs - t - k < 1e-9 ? secs : t + k; shot.d = t >= secs ? 1 : max(shot.d, min(0.9995, depthAt(t / secs))); shot.x += (CUT.pull * shot.rock - CUT.back * shot.x) * deep * moved * shot.press;
      const w = k / secs / CUT.mind; sum += (abs(shot.x) - sum) * min(1, w); norm += (1 - norm) * min(1, w);
    }
    if (turned) { turned = false; if (on && t > 0 && t < secs && shot.press > 0.7) shot.x += CUT.dig * deep * abs(shot.rock) * (abs(shot.x) > 0.03 ? sign(shot.x) : -way); }      // turned round with his weight on it: it digs in, and what is off gets more off
    if (on && t > 0 && t < secs) shot.x += CUT.tip * slow * shot.press * (sign(shot.rock) || way || 1) * max(0.3, abs(shot.rock)) * dt; shot.x = clamp(shot.x, -CUT.edge, CUT.edge); if (rate > 0) for (const to = floor(shot.d * (DEEP - 1)); at63 <= to; at63++) shot.path[at63] = shot.x;
    if (t >= secs && on) shot.over = shot.over === null ? 0 : shot.over + dt * 1000; const [a, b, c] = CUT.sag, L = bands[1]; shot.sag = shot.over !== null ? b + (c - b) * min(1, shot.over / L[0]) : b * max(0, (shot.d - a) / (1 - a)); noise(dt, on, rate, speed);
    if (shot.over !== null && shot.over >= L[0] && shot.fell < 0) shot.fell = 0;      // its last bit of steel lets go by itself
    if (shot.over !== null && shot.over >= L[3] - 1e-6) return graded(L[3], 0);
    // he eases off. Through, or as good as: it drops. Anywhere before that it hangs on, and he goes on with the next stroke
    const eased = was && !on; was = on; if (!eased || !t) return null; const ms = shot.over ?? (t - secs) * 1000; return ms >= -bands[0][0] ? graded(ms, input.late) : null;
  }
  /** The saw going, for his own ears, and what his friends hear and see of it. */
  function noise(dt, on, rate, speed) {
    spin = on ? SPIN : spin - dt; const L = bands[1], steel = shot.d < 1 ? steelAt(shot.d) : shot.fell >= 0 && shot.over > L[1] ? 0.35 : 0.06;
    if (hack ? speed > 0.05 && (on || t > 0) : spin > 0) { runs = true; ctx.emit('sawRun', { ...place, load: hack ? (on ? steel : 0.03) : on && t > 0 ? mix(steel, 1, shot.bind) : on ? 0.06 : 0, ...(hack ? { hand: 1, gain: min(1, speed) * (on ? 1 : 0.2) } : null) }); } else quiet();
    if ((hum -= dt) <= 0 && rate > 0.25) { hum = hack ? 0.42 : 0.3; ctx.emit(hack ? 'hackSaw' : 'bandSaw', { ...place, y: y0 + 0.09 - 0.19 * shot.d, q: 0.7 }); ctx.kick(0.05); }
  }
  function graded(ms, late) {
    const g = gradeAt(ms, bands, late), m = C.off, k = zone(m, line), step1 = min(g.step, k); presses.push({ job: 'cut', ms: round(ms), step: g.step }); quiet(); if (shot.fell < 0) shot.fell = 0; if (g.step === PERFECT) { shot.d = 1; for (; at63 < DEEP; at63++) shot.path[at63] = shot.x; }      // right on time: the last bit of steel goes with it, and nothing is left sticking out
    return out = { q: GRADES[step1].q, step: step1, stop: g.step, line: k, side: step1 === PERFECT ? 0 : g.side, ms, off: m, word: k < g.step ? 'crooked cut' : g.step === PERFECT ? '' : 'leaned on it too long' };
  }
  return C;
}

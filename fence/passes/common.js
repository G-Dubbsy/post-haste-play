// fence/passes/common.js — bits every pass shares. No three.js.
import { rightOf } from '../model.js';

export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const near = (v, to, step) => (v < to ? Math.min(to, v + step) : Math.max(to, v - step));
export const ramp = (v, a, b) => clamp((v - a) / (b - a));

/** Smooth noise, -1..1, from a number line. Same spot, same answer. */
export function wob(seed, t) {
  const i = Math.floor(t), f = t - i, h = (n) => { let x = Math.imul((n + seed * 7919) | 0, 1597334677); x = Math.imul(x ^ (x >>> 15), 2246822519); return (((x ^ (x >>> 13)) >>> 0) / 2147483648) - 1; };
  const k = f * f * (3 - 2 * f); return h(i) * (1 - k) + h(i + 1) * k;
}

/** How the tool lies in his hands (play/toolrules.js LEVELS): spot, how wide PERFECT is, and jump, how much the marker jumps about. */
const STEADY = { spot: 1, jump: 0 };
export const handOn = (ctx, kind) => ctx.hand?.(kind) || STEADY;
/** The jumping itself, about -1..1. */
export const jumps = (seed, t) => wob(seed, t * 2.6) * 0.75 + wob(seed + 5, t * 6.1) * 0.35;
/** The same for a tap on a ring, in the units of its window w. */
export const shaky = (H, seed, t, w) => (H.jump ? H.jump * 0.7 * w * jumps(seed, t) : 0);
/**
 * A pull. len: feet of fence on it. A short one comes up fast and has a small sweet spot, a long one takes its time and has a wide one. EVEN feet is as it always was.
 * good: how much the reading jumps with a good tool, rusty: how much a rusty one adds (1 = pulled just right).
 */
export const STRETCH = { even: 70, fast: 3, slow: 0.5, small: 0.55, wide: 1.5, least: 0.3, good: 0.018, rusty: 0.037 };
export const stretch = (len, even = STRETCH.even) => ({ rate: clamp(even / len, STRETCH.slow, STRETCH.fast), room: clamp(Math.sqrt(len / even), STRETCH.small, STRETCH.wide) });
/**
 * Tapping something tight (the mesh, farm wire by hand, a temp fence clamp). Every tap pulls it up a bit, and between taps it runs back: the slower he taps, the more he loses.
 * pace: taps a second at which it comes up as fast as the scale says. lose: how many taps' worth run back every second, rusty: how many more with a rusty tool. most: near the top a tap never moves
 * it further than this part of the PERFECT spot is wide, and lower down never more than 40% of what is left. H.tap: the same for a player on his feet, by the level of his come-along (fence/now/dials.js). stop: seconds without a tap and it is locked where it is, if it is tight enough.
 */
export const TAP = { pace: 4, lose: 0.4, rusty: 1.6, most: 0.9, stop: 0.7, up: 0.08 };
export function makeCrank() {
  let gain = 0, size = 0; const C = { since: 0, t: 0, get on() { return C.since < 0.3; }, get still() { return C.since > TAP.stop; }, reset() { gain = size = 0; C.since = 0; },
    /** How far it moves this step. rate: how fast it would come up here, a second. bands: its scale. T: where it is. */
    step(dt, tap, rate, H, bands, T) {
      const lose = TAP.lose + TAP.rusty * H.jump; if (tap) { size = Math.min(rate / (TAP.pace - TAP.lose), Math.max((H.tap ?? TAP.most) * (bands[0][0] + bands[1][0]), (1 - T) * 0.4)); gain += size; C.since = 0; } else C.since += dt; if (C.since < 0.25) C.t += dt;
      const up = Math.min(gain, size / TAP.up * dt); gain -= up; return up > 0 ? up : -size * lose * dt;
    } };
  return C;
}
/** A worn tool pulls less with every tap, but not as much less as it is slow: the running back does the rest. */
export const tapPace = (pace) => Math.sqrt(pace);
export const pullJump = (H, seed, t, T) => (STRETCH.good + STRETCH.rusty * H.jump) * jumps(seed, t) * ramp(T, 0.1, 0.4);

/**
 * A straight stretch to work along, in feet from where you start.
 * `rev` works it backwards. `from`/`to` limit it to a run. inR is +1 when the inside is on your right.
 * st is the side he works from, the same way round: the inside, until fence/route.js standOn() says the outside.
 */
export function lane(f, side, rev = false, from = 0, to = side.len) {
  const d = rev ? -1 : 1, s0 = rev ? to : from, ux = side.ux * d, uz = side.uz * d, [rx, rz] = rightOf(ux, uz);
  const ox = side.ax + side.ux * s0, oz = side.az + side.uz * s0;
  return {
    ox, oz, ux, uz, rx, rz, len: to - from, rev, inR: rx * side.nx + rz * side.nz > 0 ? 1 : -1, st: rx * side.nx + rz * side.nz > 0 ? 1 : -1,
    at: (s, r = 0) => [ox + ux * s + rx * r, oz + uz * s + rz * r],
    along: (p) => (p.x - ox) * ux + (p.z - oz) * uz,
    ofPost: (p) => (p.x - ox) * ux + (p.z - oz) * uz,
    path: (a, b, right, max) => ({ ax: ox + ux * a, az: oz + uz * a, bx: ox + ux * b, bz: oz + uz * b, side: right, max }),
  };
}
/** Is this the one he has hold of? He walks from one to the next himself and Space takes hold of one (duo/points.js), so ctx.aim says which. No aim: all of them. */
export const mine = (ctx, o) => !ctx.aim || ctx.aim.post === o || ctx.aim.bay === o || ctx.aim.brace === o;
/** Top speed that still lets you stop dead in `d` feet. */
export const brake = (d, vmax, dec = 13) => Math.min(vmax, d <= 0 ? 0 : Math.sqrt(2 * dec * d));

/** How far off the line, or past the next thing on it, he can wander before the work lets go of him. */
export const AWAY = 7;
/** The first one of a stretch (P.waits): from this far, roughly facing it, his hands are on it. Closer than BY it doesn't matter where he looks. CALM: seconds after it in which a second press is nothing. */
export const CATCH = 6.6, BY = 2.6, CALM = 0.3, TWICE = 0.1;
/** A ring that closes by itself: a tap in its first moment is the end of the last one. Later than this it counts, however far off it is. */
export const EARLY = 0.3;
/** The first one again: its ring stands still until he presses. Then it closes by itself: LEAD seconds until it is there, at SWEEP windows a second, and round again for nothing if he lets it go by. */
const LEAD = 0.9, SWEEP = 4;
/**
 * A stretch he walks himself: nobody moves him and nothing is missed by walking past it. Free to go where he likes, at the pace of the work close to
 * the next thing on the line (next, feet along the lane) and quicker on the way there. Walk off and it lets go: P.quit, duo/work.js.
 * Returns where his hands are along the lane. They reach out in front of him, whichever way he faces.
 */
export function stride(P, L, player, v, hand, next, last = next) {
  const s = L.along(player), r = (player.x - L.ox) * L.rx + (player.z - L.oz) * L.rz, k = clamp((-Math.sin(player.heading) * L.ux - Math.cos(player.heading) * L.uz) * 1.5, -1, 1), h = s + hand * k, gap = Math.abs(next - h), off = Math.abs(k) < 0.9;      // off: he has turned away from the line, so nothing holds him back
  player.path = null; player.facing = 0; player.top = off ? 12 : gap < 1.6 ? v : Math.min(12, v + (gap - 1.6) * 2.4); P.walks = true; P.reach = Math.abs(r) < 5; if (Math.abs(r) > 0.5) L.st = r < 0 ? -1 : 1;
  P.want = () => { const [x, z] = L.at(next - hand, L.st * 1.9); return { x, z, h: Math.atan2(-L.ux, -L.uz) }; };
  const far = P.waits ? AWAY + 4 : AWAY; if (Math.abs(r) > AWAY || s < Math.min(last, next) - far || s > Math.max(last, next) + far) P.quit = true;
  // the first one: nothing moves until he presses (starting the stretch is a press). Then the ring closes on him by itself, and his tap is graded like any other
  const d = Math.hypot(next - s, r), to = -((next - s) * (Math.sin(player.heading) * L.ux + Math.cos(player.heading) * L.uz) - r * (Math.sin(player.heading) * L.rx + Math.cos(player.heading) * L.rz)); P.easy = !!P.waits && d < CATCH && (d < BY || to > d * 0.3); P.lead = 0; if (!P.easy || !P.begun) { P.from = null; return P.easy ? next : h; } const w = P.beat?.w || P.w || 0.6; P.from ??= P.t; P.lead = (P.t - P.from - LEAD) * SWEEP * w; if (P.lead > w * 1.2) { P.from = P.t; P.lead = -LEAD * SWEEP * w; } return next + P.lead;
}
/** Where the order doesn't matter: the one nearest to his hands. It stays the one it was until another is clearly closer. */
export function nextTo(list, h, cur = null) { let b = null, bd = 1e9; for (const o of list) { if (o.q >= 0) continue; const d = Math.abs(o.s - h) - (o === cur ? 0.35 : 0); if (d < bd) { bd = d; b = o; } } return b; }
/** He tapped: is it on the next thing? A tap nowhere near it is just a tap. The press that starts the work is free. A tap close to it, but off, goes on badly and he carries on (near: how much further out that reaches, feet). */
export function tapped(ctx, P, input, err, w, near = 0.9) {
  if (P.easy) { if (!input.act?.pressed) return false; if (!P.begun) { P.begun = true; return false; } if (P.from === null || P.t - P.from < EARLY || err < -w * 1.3) return false; P.easy = false; P.from = null; P.took = P.last = P.t; return true; }      // the first one: before the ring is near, a press is nothing
  if (!input.act?.pressed) return false; const e = Math.abs(err), first = !P.begun || P.waits || P.t - P.took < CALM; P.begun = true; if (P.waits || P.t - P.took < CALM || P.t - P.last < TWICE) return false; if (!P.reach || !(e <= w * 1.3 || (!first && e < w * 1.3 + near))) return false; P.last = P.t; return true;
}
/** He went by one without a tap and tapped at the next: the one he went by is left off, and his tap is for the one he is at. */
export const wentBy = (P, input, w) => { const n = P.beats[P.i + 1]; return !!(input.act?.pressed && P.begun && !P.waits && P.reach && n && P.hand - P.beat.s > w * 1.3 && Math.abs(P.hand - n.s) < P.hand - P.beat.s); };
/** The last couple of feet, by itself: true when he is there. */
export function pullTo(P, player, x, z, dt, v = 9) {
  const dx = x - player.x, dz = z - player.z, d = Math.hypot(dx, dz); P.slid = (P.slid || 0) + dt; if (d < 0.35 || P.slid > 1.3) { P.slid = 0; return true; }
  player.path = { ax: player.x - dx / d, az: player.z - dz / d, bx: x + dx / d * 0.02, bz: z + dz / d * 0.02, side: 0, max: brake(d + 0.05, v), auto: true }; player.facing = 1; return false;
}

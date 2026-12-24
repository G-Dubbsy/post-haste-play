// actors/poses.js — what the body does in each pose. A pose fills a list of numbers: where the hands,
// trunk and eyes want to be. person.js blends the lists and bends the bones to suit.
// Hands are in standing-straight feet (5.9 ft person, -z ahead) and ride on the chest, so a bow or twist carries them.
import { ARM, ANKLE } from './body.js';
import { FENCE, stool } from './reach.js';
export { FENCE, stool };

const { PI, sin, cos, abs, hypot } = Math;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, frac = (v) => v - Math.floor(v);

// drop: hips lower. back, shift: hips back, hips right. hp hy hr: hips bow / turn left / lean left; sp.. spine, cp.. chest, np.. head.
// legs: 1 = feet come from the pose (seated) instead of the ground. wide: stand with feet apart and one ahead.
const CH = ['drop', 'back', 'shift', 'hp', 'hy', 'hr', 'sp', 'sy', 'sr', 'cp', 'cy', 'cr', 'np', 'ny', 'nr', 'legs', 'wide'];
for (const s of 'lr') for (const k of ['x', 'y', 'z', 'px', 'py', 'pz', 'bx', 'by', 'bz', 'bw', 'curl', 'fx', 'fy', 'fz', 'fp', 'kx']) CH.push(s + k);
export const K = Object.fromEntries(CH.map((c, i) => [c, i])), NCH = CH.length, SIDES = [['l', -1], ['r', 1]];

const hand = (P, s, x, y, z, o = {}) => {
  const p = o.pole || [(s === 'l' ? -1 : 1) * 0.5, -0.5, 1], b = o.bar;      // pole: which way the elbow points. bar: the line in the fist, toward the thumb
  P[K[s + 'x']] = x; P[K[s + 'y']] = y; P[K[s + 'z']] = z; P[K[s + 'px']] = p[0]; P[K[s + 'py']] = p[1]; P[K[s + 'pz']] = p[2];
  if (b) { P[K[s + 'bx']] = b[0]; P[K[s + 'by']] = b[1]; P[K[s + 'bz']] = b[2]; } P[K[s + 'bw']] = b ? 1 : 0; P[K[s + 'curl']] = o.curl ?? 1.5;
};
const foot = (P, s, x, y, z, pitch = 0, knee = 0) => { P[K[s + 'fx']] = x; P[K[s + 'fy']] = y; P[K[s + 'fz']] = z; P[K[s + 'fp']] = pitch; P[K[s + 'kx']] = knee; };
const set = (P, o) => { for (const k in o) P[K[k]] = o[k]; }, addTo = (P, o) => { for (const k in o) P[K[k]] += o[k]; };
/** Both hands on one pole: right hand at a, left hand at b. The right thumb points at the left hand. */
function grip2(P, a, b, poleR, poleL, flipL = 1) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = hypot(...d), n = d.map((v) => v / l);
  hand(P, 'r', ...a, { bar: n, curl: 1.75, pole: poleR }); hand(P, 'l', ...b, { bar: n.map((v) => v * flipL), curl: 1.75, pole: poleL });
}

/** Standing, walking and running: everything above the feet. */
export function locomotion(P, m) {
  const { v, gait, run, phase, duty, lean, bank, turn, clock, seed, glance } = m, a = 2 * PI * (phase - duty / 2), g = gait * Math.min(1, 0.35 + v / 6), sw = cos(a + PI * duty * 0.55), idle = 1 - gait, br = sin(clock * 1.9), hang = sin(clock * 0.43 + seed);
  P.fill(0);
  set(P, {
    drop: g * lerp(0.07, 0.2, run) - g * cos(2 * a) * lerp(0.045, -0.12, run) + idle * 0.035, shift: -cos(a) * g * lerp(0.085, 0.03, run) + idle * hang * 0.07,
    hp: lean * 0.45 + g * 0.02, hy: -sw * g * lerp(0.1, 0.16, run), hr: cos(a) * g * 0.045 - idle * hang * 0.03 + bank * 0.6,
    sp: lean * 0.35 + 0.02, sy: sw * g * 0.08, sr: -cos(a) * g * 0.04 + idle * hang * 0.025 + bank * 0.3,
    cp: lean * 0.2 + 0.03 + br * 0.008 * idle, cy: sw * g * lerp(0.14, 0.28, run), cr: -cos(a) * g * 0.02 + idle * hang * 0.015 + bank * 0.1,
    np: -lean * 0.55 - 0.02 + br * 0.006, ny: -sw * g * lerp(0.1, 0.2, run) + glance * idle + clamp(turn * 0.07, -0.4, 0.4), nr: -bank * 0.5,
  });
  const amp = g * lerp(0.46, 0.85, run), elbow = lerp(lerp(0.24, 0.5, gait), 1.62, run);
  for (const [s, k] of SIDES) {                                              // arms swing against the legs, elbows fold as he speeds up
    const w = -k * sw, th = w * amp + lerp(0.04, -0.12, run), e = elbow + Math.max(0, w) * g * 0.28 + idle * 0.02 * br, out = 0.11 + run * 0.1 + idle * 0.03, ux = k * sin(out), inn = -k * lerp(0.05, 0.34, run) * g;
    hand(P, s, k * 0.64 + ux * ARM[0] + (ux * 0.55 + inn) * ARM[1], 4.58 - cos(th) * ARM[0] - cos(th + e) * ARM[1], 0.03 - sin(th) * ARM[0] - sin(th + e) * ARM[1], { pole: [k * (0.25 + run * 0.2), -0.35, 1], curl: lerp(0.55, 1.45, run) });
  }
}

/** Going up a ladder: how far a foot or a hand is over the step he is at, h feet up. Each one waits on its step, then goes two up. k: 0 or 1, which of the pair. */
export const rungs = (h, k) => { const f = frac((h + k) / 2); return 2 * (smooth(0, 0.5, f) - f); };

export const POSES = {
  climb(P, c) {                                                              // gas: how high he is, feet. The hands are led to the ladder in play/driveview.js
    for (const [s, k] of SIDES) { const i = k > 0 ? 1 : 0, up = rungs(c.gas, i), go = sin(PI * clamp(frac((c.gas + i) / 2) / 0.5, 0, 1)); foot(P, s, k * 0.3, ANKLE + up, -0.5 - up * 0.08 + go * 0.16, go * 0.3, k * 0.55); hand(P, s, k * 0.6, 4.6 + rungs(c.gas, 1 - i) * 0.8, -1, { bar: [0, 1, 0], pole: [k, -0.6, 0.5], curl: 1.6 }); }
    const sway = sin(PI * c.gas); set(P, { legs: 1, drop: 0.16, back: 0.02, shift: sway * 0.06, hp: 0.1, hy: 0, hr: sway * 0.05, sp: 0.06, sy: 0, sr: -sway * 0.04, cp: 0.02, cy: sway * 0.06, cr: 0, np: -0.14, ny: 0, nr: 0, wide: 0 });
  },
  mount(P, c) {                                                              // one step up or down onto something (actors/aboard.js). f: how far along, r: how high it is, d: how far ahead, k: the foot that goes first
    const { f, r, d, k: lead, low } = c.mount, up = smooth(0.2, 0.9, f), on = lerp(f, smooth(0, 1, f), 0.6);
    for (const [s, k] of SIDES) {
      const first = k === lead, g = first ? smooth(0, 0.5, f) : smooth(0.5, 1, f), air = sin(PI * clamp(first ? f / 0.5 : (f - 0.5) / 0.5, 0, 1));
      foot(P, s, k * 0.3, ANKLE + (g - up) * r + air * 0.24, -(g - on) * d, air * 0.35, k * 0.3); hand(P, s, k * 0.62, (first ? 4.5 : 4.95) - low * 0.9, -0.95 - low * 0.2, { bar: [0, 1, 0], pole: [k, -0.6, 0.5], curl: 1.5 });
    }
    set(P, { legs: 1, drop: 0.2 + low * 0.75, back: low * 0.25, shift: (f - 0.5) * lead * -0.12, hp: 0.12 + low * 0.4, hy: 0, hr: 0, sp: 0.1 + low * 0.3, sy: 0, sr: 0, cp: 0.05 + low * 0.2, cy: lead * 0.08, cr: 0, np: -0.08 - low * 0.35, ny: 0, nr: 0, wide: 0 });
  },
  carry(P, c) {
    const k = c.carry;
    if (k === 'bag' || k === 'tbag' || k === 'tfeet') { hand(P, 'r', 0.38, 3.5, -0.66, { bar: [-1, 0, 0.1], pole: [1, -0.4, 0.5], curl: 0.8 }); hand(P, 'l', -0.38, 3.5, -0.66, { bar: [1, 0, 0.1], pole: [-1, -0.4, 0.5], curl: 0.8 }); addTo(P, { cp: -0.16, sp: -0.04, np: 0.12 }); return; }
    if (k === 'bucket' || k === 'tbucket') { hand(P, 'r', 0.78, 2.9, c.bob * 0.04, { bar: [0, 0, -1], curl: 1.9 }); addTo(P, { cr: 0.1, sr: 0.07, nr: -0.1 }); return; }
    if (k === 'shovel') { hand(P, 'r', 0.72, 3.1, -0.4, { bar: [0, 0.35, -1], curl: 1.8 }); return; }
    if (k === 'stick') { hand(P, 'r', 0.7, 3.3, -0.65, { bar: [0, 0.6, -0.8], curl: 1.75 }); return; }
    if (k === 'pliers' || k === 'ties' || k === 'twister' || k === 'hogrings' || k === 'ratchet' || k === 'tape' || k === 'paint' || k === 'hammer' || k === 'twiststick') { P[K.rcurl] = 1.5; return; }
    if (k === 'impact' || k === 'nailer' || k === 'saw' || k === 'bandsaw' || k === 'drill') { hand(P, 'r', 0.74, 3.12, -0.12 + c.bob * 0.05, { bar: [0, 0.35, -1], pole: [0.6, -0.4, 1], curl: 1.7 }); return; }
    if (k === 'pounder' || k === 'driver') { const w = k === 'driver' ? 0.38 : 0.72; for (const [s, x] of [['r', w], ['l', -w]]) hand(P, s, x, 3.15 + c.bob * 0.04, -0.72, { bar: [0, 1, 0], pole: [x > 0 ? 1 : -1, -0.2, 0.7], curl: 1.7 }); addTo(P, { sp: -0.06, hp: -0.04, drop: 0.08 }); return; }      // the post pounder: a handle in each hand, out in front
    if (k === 'bar' || k === 'clamshell') { hand(P, 'r', 0.6, 4.75, -0.7, { bar: k === 'bar' ? [0, 0.1, 1] : [0, 0.2, 1], pole: [0.8, -1, 0.1], curl: 1.5 }); return; }
    const heavy = k === 'mesh' || k === 'posts' || k === 'sticks' || k === 'fmesh' || k === 'fposts' || k === 'tposts' || k === 'frails';                             // on the right shoulder, one hand steadying it, the other swinging
    if (k === 'mesh' || k === 'fmesh') hand(P, 'r', 0.62, 5.1, -0.85, { bar: [-1, 0.1, 0], pole: [0.9, -1, 0.1], curl: 0.7 });
    else hand(P, 'r', 0.60, 4.86, -1.02, { bar: [0, 0.06, -1], pole: [0.8, -1, 0.1], curl: 1.45 });
    if (k === 'rail' || k === 'sticks') hand(P, 'l', 0.28, 4.5, -0.98, { bar: [-0.2, 0.1, 1], pole: [-0.7, -1, 0.1], curl: 1.2 });
    addTo(P, { cr: heavy ? 0.1 : 0.05, sr: heavy ? 0.06 : 0.03, sp: heavy ? 0.1 : 0.04, nr: -0.1, ny: 0.06, drop: heavy ? 0.06 : 0.02 });
  },
  dig(P, c) {                                                                // stab, lean on it, pry, lift, throw
    const u = frac(c.pt / 1.75), stab = smooth(0.02, 0.16, u) * (1 - smooth(0.34, 0.5, u)), pry = smooth(0.26, 0.42, u) * (1 - smooth(0.46, 0.58, u)), lift = smooth(0.42, 0.62, u) * (1 - smooth(0.84, 1, u)), toss = smooth(0.6, 0.74, u) * (1 - smooth(0.84, 1, u));
    grip2(P, [0.36 + toss * 0.1, 4.0 - stab * 0.42 - pry * 0.3 + lift * 0.02, -0.4 + pry * 0.22 - lift * 0.1], [-0.08 + toss * 0.25, 3.12 - stab * 0.45 + lift * 0.45 + toss * 0.2, -1.16 + pry * 0.14 - lift * 0.18], [1, 0.1, 0.8], [-1, -0.5, 0.4], -1);
    addTo(P, { sp: 0.28 + stab * 0.14 - lift * 0.1, cp: 0.2 + stab * 0.1 - lift * 0.1, hp: 0.12, cy: -toss * 0.55, sy: -toss * 0.3, hy: -toss * 0.12, np: 0.12, drop: 0.16 + stab * 0.12 + pry * 0.05, back: 0.12, wide: 0.14 });
  },
  set(P, c) {                                                                // both hands on the post, eyeing it for plumb
    const q = sin(c.pt * 1.7) * 0.03, w = sin(c.pt * 0.9);
    const hi = Math.min(4.62, FENCE.top - 0.05); grip2(P, [0.1 + q, hi - 0.87, -1.12], [0.1 + q * 1.6, hi, -1.1], [1, -0.6, 0.5], [-1, -0.7, 0.5]);
    addTo(P, { sp: 0.06, cp: 0.06, nr: 0.16 * w, np: -0.05 + 0.1 * sin(c.pt * 0.53), drop: 0.05, wide: 0.1 });
  },
  pour(P, c) {                                                               // bag held out, shaken as it empties
    const s = sin(c.pt * 13) * 0.03 * smooth(0.3, 0.8, c.pt);
    hand(P, 'r', 0.42, 3.9 + s, -0.92, { bar: [-0.75, 0.2, -0.5], pole: [1, -0.2, 0.4], curl: 1.1 }); hand(P, 'l', -0.3, 3.4 + s, -1.1, { bar: [0.8, 0.2, -0.4], pole: [-1, -0.5, 0.3], curl: 0.9 });
    addTo(P, { sp: 0.2, cp: 0.16, hp: 0.06, np: 0.26, drop: 0.12, wide: 0.12, cr: 0.06 });
  },
  rail(P, c) {                                                               // pipe held at head height, fed through the caps
    const f = c.speed > 0.5 ? 0 : sin(c.pt * 2.2) * 0.1, b = c.bob * 0.04, bar = [-0.06, 0.02, -1], y = topY() - 0.14, low = smooth(4.9, 3.8, y);      // at 4 ft he stoops to it
    hand(P, 'r', 0.46, y + b, -0.72 + f, { bar, pole: [1, -0.9, 0.2], curl: 1.7 }); hand(P, 'l', 0.36, y + 0.09 + b, -1.42 + f, { bar, pole: [-0.6, -1, 0], curl: 1.7 });
    addTo(P, { np: -0.14 + low * 0.3, sp: -0.03 + low * 0.18, cy: -0.2, drop: low * 0.12 });
  },
  pull(P, c) {                                                               // a rope or puller: reach, dig in, heave
    const u = frac(c.pt / 1.25), h = smooth(0.12, 0.6, u) * (1 - smooth(0.78, 1, u)), z = lerp(-1.38, -0.62, h);
    hand(P, 'r', 0.14, 3.72 - h * 0.1, z, { bar: [-0.2, 0.15, -1], pole: [1, -0.4, 0.8], curl: 1.8 }); hand(P, 'l', -0.06, 3.78 - h * 0.1, z - 0.36, { bar: [0.2, 0.15, -1], pole: [-1, -0.4, 0.8], curl: 1.8 });
    addTo(P, { hp: lerp(0.16, -0.24, h), sp: lerp(0.18, -0.1, h), cp: lerp(0.12, -0.06, h), np: lerp(-0.2, 0.16, h), back: lerp(0.05, 0.5, h), drop: lerp(0.14, 0.34, h), wide: 0.12, cy: 0.1 * h });
  },
  tie(P, c) {                                                                // close work: one hand holds, one twists
    if (GUN.has(c.carry)) return POSES.gun(P, c);
    const tw = c.pt * 9, q = cos(tw) * 0.045, r = sin(tw) * 0.045, n = smooth(0.8, 1, frac(c.pt / 1.1));
    const y = Math.min(5.3, topY() - 0.75), low = smooth(3.9, 3.1, y);      // the tie at the top rail: higher on a tall fence, bent over a low one
    if (low) addTo(P, { sp: low * 0.25, cp: low * 0.15, drop: low * 0.18 });
    hand(P, 'l', -0.16, y + 0.06, -1.02, { bar: [0.5, 0.75, -0.2], pole: [-1, -0.9, 0.4], curl: 1.1 }); hand(P, 'r', 0.14 + q + n * 0.12, y + r - n * 0.1, -0.98 + n * 0.14, { bar: [-0.3 + r * 6, 0.5 + q * 6, -0.7], pole: [1, -0.9, 0.4], curl: 1.6 });
    addTo(P, { sp: 0.1, cp: 0.1, np: 0.14, cy: 0.04 });
  },
  gun(P, c) {                                                                // a driver, a nailer or a saw held out at the work, the other hand steadying it
    const y = clamp(topY() - 1.0, 3.2, 4.9), low = smooth(3.9, 3.1, y); if (low) addTo(P, { sp: low * 0.22, cp: low * 0.12, drop: low * 0.16 });
    if (c.carry === 'bandsaw') { hand(P, 'r', 0.55, y - 0.25, -0.35, { bar: [0, 1, 0.1], pole: [1, -0.4, 0.6], curl: 1.7 }); hand(P, 'l', -0.05, y + 0.15, -1.4, { bar: [1, 0, 0], pole: [-1, -0.6, 0.3], curl: 1.7 }); addTo(P, { sp: 0.08, cp: 0.08, np: 0.06, wide: 0.16, drop: 0.08 }); return; }
    hand(P, 'r', 0.3, y - 0.1, -1.0, { bar: [0, 1, -0.08], pole: [1, -0.8, 0.4], curl: 1.65 }); hand(P, 'l', -0.35, y + 0.1, -1.1, { bar: [0.3, 0.9, -0.2], pole: [-1, -0.9, 0.4], curl: 0.9 }); addTo(P, { sp: 0.08, cp: 0.08, np: 0.1 });
  },
  stoop(P, c) {                                                              // down on his haunches over something on the ground
    hand(P, 'r', 0.3, 2.9, -1.2, { bar: [0, 0.5, 1], pole: [1, -0.2, 0.6], curl: 1.65 }); hand(P, 'l', -0.3, 2.8, -1.35, { bar: [0.6, 0.6, 0.2], pole: [-1, -0.2, 0.6], curl: 1.1 });
    addTo(P, { drop: 0.95, back: 0.42, hp: 0.5, sp: 0.34, cp: 0.2, np: -0.12, wide: 0.2 });
  },
  spray(P, c) {                                                              // marking paint: bent over, the can upside down by the grass
    const q = sin(c.pt * 5) * 0.16; hand(P, 'r', 0.35 + q, 2.35, -1.05, { bar: [0, 1, 0], pole: [1, -0.1, 0.7], curl: 1.4 }); hand(P, 'l', -0.5, 3.0, -0.55, { bar: [0.3, 0.2, -1], pole: [-1, -0.2, 0.7], curl: 1 });
    addTo(P, { drop: 0.42, back: 0.35, hp: 0.6, sp: 0.4, cp: 0.22, np: -0.1, wide: 0.12 });
  },
  scoopL(P, c) { scoop(P, c, 1); }, scoopR(P, c) { scoop(P, c, -1); },       // out of the wheelbarrow in front, into the hole on his left or right
  clam(P, c) {                                                               // clamshell: drop it in, spread the handles, lift, swing it aside. gas: how deep the hole is, 0..1
    const u = frac(c.pt / 1.7), dn = smooth(0.02, 0.12, u) * (1 - smooth(0.42, 0.6, u)), sp = smooth(0.18, 0.34, u) * (1 - smooth(0.72, 0.82, u)), aside = smooth(0.56, 0.7, u) * (1 - smooth(0.84, 1, u)), y = 4.75 - dn * (0.6 + 1.5 * clamp(c.gas, 0, 1)), w = 0.13 + sp * 0.62;
    hand(P, 'r', w + aside * 0.2, y, -1.05, { bar: [sp * 0.22, 1, 0], pole: [1, -0.3, 0.5], curl: 1.75 }); hand(P, 'l', -w + aside * 0.2, y, -1.05, { bar: [-sp * 0.22, 1, 0], pole: [-1, -0.3, 0.5], curl: 1.75 });
    addTo(P, { sp: 0.06 + dn * 0.3, cp: 0.05 + dn * 0.2, hp: dn * 0.22, drop: 0.06 + dn * 0.4, back: dn * 0.2, cy: -aside * 0.6, sy: -aside * 0.3, wide: 0.2, np: 0.1 });
  },
  pry(P, c) {                                                                // digging bar: up, and down hard
    const u = frac(c.pt / 0.95), up = smooth(0.1, 0.55, u) * (1 - smooth(0.62, 0.72, u)), y = 3.7 + up * 0.95; hand(P, 'r', 0.16, y, -1.0, { bar: [0, -1, 0.05], pole: [1, -0.3, 0.6], curl: 1.8 }); hand(P, 'l', 0.12, y + 0.95, -0.98, { bar: [0, 1, 0], pole: [-1, -0.3, 0.6], curl: 1.8 });
    addTo(P, { sp: 0.18 - up * 0.16, cp: 0.12 - up * 0.1, drop: 0.2 - up * 0.14, wide: 0.18, np: 0.14 });
  },
  wave(P, c) {
    const up = smooth(0, 0.22, c.pt), q = sin(c.pt * 8.5);
    hand(P, 'r', lerp(0.74, 0.98 + q * 0.24, up), lerp(3.2, 5.95 - abs(q) * 0.05, up), -0.28, { bar: [-1, q * -0.25, -0.1], pole: [1, -0.6, 0.1], curl: 0.12 });
    addTo(P, { cr: -0.07, nr: 0.06, cy: 0.05, np: -0.06 });
  },
  drive(P, c) {                                                              // seated; obj sits on the cab floor under him
    const st = c.steer, a = st * 1.1, r = 0.56, pt = (th) => [cos(th) * r, 3.62 + sin(th) * r * 0.82, -1.22 - sin(th) * r * 0.42];
    hand(P, 'r', ...pt(0.35 - a), { bar: [-0.3, 0.9, -0.3], pole: [1, -1, 0.3], curl: 1.7 }); hand(P, 'l', ...pt(PI - 0.35 - a), { bar: [0.3, 0.9, -0.3], pole: [-1, -1, 0.3], curl: 1.7 });
    set(P, { drop: 1.62, legs: 1, hp: -0.1, hy: 0, hr: 0, sp: -0.04, sy: 0, sr: 0, cp: 0.04, cy: 0, cr: 0, np: 0.08, ny: -st * 0.35, nr: 0, back: 0, shift: 0 });
    foot(P, 'r', 0.3, ANKLE + 0.06, -1.55, -0.35, 0.1); foot(P, 'l', -0.34, ANKLE, -1.38, -0.1, -0.15);
  },
  operate(P, c) {                                                            // standing on the back of a machine, hands on the levers
    const l = c.steer, f = c.gas, b = c.shake;
    hand(P, 'r', 0.42, 3.62 + b, -0.98 - (f - l) * 0.12, { bar: [-1, 0.1, 0], pole: [1, -0.8, 0.6], curl: 1.75 }); hand(P, 'l', -0.42, 3.62 + b, -0.98 - (f + l) * 0.12, { bar: [1, 0.1, 0], pole: [-1, -0.8, 0.6], curl: 1.75 });
    set(P, { drop: 0.14 - b, legs: 1, hp: 0.06 + f * 0.05, hr: l * 0.05, hy: 0, sp: 0.06, sr: l * 0.04, sy: 0, cp: 0.02, cr: 0, cy: 0, np: 0.18, ny: -l * 0.3, nr: 0, back: 0.04, shift: 0 });
    foot(P, 'r', 0.36, ANKLE, -0.06, 0, 0.12); foot(P, 'l', -0.36, ANKLE, 0.06, 0, -0.12);
  },
  bike(P, c) {                                                               // crank middle at (0, 0.98, -0.12), 0.54 ft arms, grips at (±0.62, 3.72, -1.12)
    const a = c.crank, st = c.steer;
    for (const [s, k] of SIDES) { const th = a + (k > 0 ? PI : 0); foot(P, s, k * 0.26, 0.96 + cos(th) * 0.54 + ANKLE, 0.08 - sin(th) * 0.54, 0.28 - 0.22 * sin(th), k * 0.04); hand(P, s, k * 0.62, 3.72, -1.12 - k * st * 0.25, { bar: [-k, 0.05, 0], pole: [k, -0.6, 0.5], curl: 1.7 }); }
    set(P, { drop: -0.06, legs: 1, back: 0.35, hp: 0.28, hy: 0, hr: sin(a) * 0.03, sp: 0.2, sy: 0, sr: 0, cp: 0.06, cy: 0, cr: 0, np: -0.42, ny: 0, nr: 0, shift: 0 });
  },
  mow(P, c) {                                                                // push bar 2.4 ft wide, 3.4 ft up, 1.2 ft ahead
    for (const [s, k] of SIDES) hand(P, s, k * 0.36, 3.42 + c.bob * 0.02, -1.22, { bar: [-k, 0, 0], pole: [k, -0.8, 0.6], curl: 1.8 });
    addTo(P, { hp: 0.08, sp: 0.1, cp: 0.04, np: -0.02, drop: 0.05 });
  },
};
const GUN = new Set(['impact', 'nailer', 'saw', 'bandsaw', 'drill']);
/** One shovelful of mix: into the tray, up, round, tipped in. */
function scoop(P, c, k) {
  const u = frac(c.pt / 0.95), stab = smooth(0, 0.2, u) * (1 - smooth(0.3, 0.45, u)), turn = smooth(0.38, 0.6, u) * (1 - smooth(0.82, 1, u)), tip = smooth(0.58, 0.72, u) * (1 - smooth(0.8, 0.95, u));
  grip2(P, [0.34, 3.75 + stab * 0.12 + tip * 0.25, -0.45 - stab * 0.3], [-0.05, 3.25 - stab * 0.28 + turn * 0.12 - tip * 0.3, -1.25 - stab * 0.34], [1, 0.1, 0.8], [-1, -0.5, 0.4], -1);
  addTo(P, { sp: 0.22 + stab * 0.1, cp: 0.14 + stab * 0.08, hp: 0.1, hy: k * turn * 0.22, sy: k * turn * 0.42, cy: k * turn * 0.62, ny: k * turn * 0.2, np: 0.14, drop: 0.14 + stab * 0.05, back: 0.1, wide: 0.16 });
}
const topY = () => (FENCE.top > 7 ? FENCE.top - 1.1 : FENCE.top);
export const PROP_FOR = { dig: 'shovel', tie: 'pliers', pour: 'bag' };
export const PERSON_POSES = ['idle', 'walk', 'run', 'carry', 'dig', 'set', 'pour', 'rail', 'pull', 'tie', 'wave', 'drive', 'operate', 'bike', 'mow', 'gun', 'stoop', 'spray', 'scoopL', 'scoopR', 'clam', 'pry', 'climb', 'mount'];

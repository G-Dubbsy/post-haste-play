// actors/trucks.js: every truck there is, what it is made of and how it drives. A new one is a new line here, its model in models/ and its line in
// play/prices.js (TRUCKS). Anything that needs a place on the truck (the bed, the rack, the door) reads it off truck.spec, never a number of its own.
//
// crew is the clean one of Quick Build. old, half, dually, rack and rigpig are the ones in the Career shop.
//
//   truckOf(id)          the numbers for that truck; an id nobody drew yet looks and drives like crew
//   WORDS, words(n)      the jokes for the Rig Pig's back window, and one of them as a picture
//
// The numbers, in feet, on the truck's own measures (nose toward -z):
//   model    models/<name>.glb (dev/blender/truck.py, fleet.py, rigpig.py)        decal   the logo's two inks on the doors, or 'words': the back window's joke
//   front rear r wx     the axles, the wheel's radius, how far out the wheels stand        hx hz top   how big it is to bump into
//   seat door           the driver's seat, and [out, along] where he stands to get in      step        [out, up, along, how low he ducks] on the way in
//   bed bags rack       the top of the box floor, where along it the bags stand, and the top of the rack's bars
//   ride                where the company's big tools lie on it, when that is not where the first truck has them (play/tools.js)
//   ball twin           how far back the tow ball is; how far out the second wheel at the back stands, on a truck with four there
//   floor rails         where he can stand (actors/leap.js): [front, back, half the width] of the free box floor, and of the rack
//   gate                a liftgate at the back, which comes down flat for whoever loads (truck.openBack)
//   shut                the box is closed: the tailgate and the glass over it open for whoever comes to the back
//   drive    top [walking the pedal, flat out] ft/s; pull; lock: how far the front wheels turn; off: how much of the road's speed is left on grass and
//            dirt; grip: the least it ever has; rough: how much of a rut, a curb or a lawn comes through; lean: how far it rolls in a turn;
//            quick: how fast the wheel goes round; hold: how hard it can turn at speed (both 1 when not said)
import * as THREE from 'three';

const FIRST = {
  id: 'crew', model: 'truck', decal: ['#e2581c', '#25313a'], front: -6.3, rear: 5.9, r: 1.36, wx: 2.86, hx: 3.35, hz: 10.1, top: 7, seat: [-1.5, 2.45, -0.85], door: [4.7, -1.2], step: [[3.45, 1.3, -1.05, 0.25]],
  bed: 3.03, bags: 7.3, rack: 7.72, mud: [1.6, 3.75], plate: [1.7, 2.3, 10.5], blob: [9.4, 23], ball: 10.85, twin: 0, shut: false, floor: [4.6, 9.9, 2.75], rails: [-3.1, 9.9, 2.9],
  drive: { top: [47, 64], pull: 19, lock: 0.64, off: 0.72, grip: 0, rough: 1, lean: 1 },
};
export const TRUCKS = {
  crew: FIRST,
  old: {
    ...FIRST, id: 'old', model: 'truck-old', floor: [2.6, 9.9, 2.75], decal: ['#b5714e', '#6a6c69'], ride: { bandsaw: [-1.3, 5.42, 1.75], nailer: [-0.6, 5.42, 1.75], saw: [0.15, 5.42, 1.75], pounder: [0.85, 5.42, 1.75, 0, Math.PI / 2] },
    drive: { top: [42, 57], pull: 13, lock: 0.62, off: 0.7, grip: 0, rough: 1.35, lean: 1.3, quick: 0.8 },
  },
  half: {
    ...FIRST, id: 'half', model: 'truck-half', decal: ['#ffffff', '#cfe0ee'], front: -5.63, rear: 6.12, r: 1.27, hz: 9.3, top: 6.9, seat: [-1.5, 2.33, -0.18], door: [4.7, -0.53], step: [[3.45, 1.18, -0.38, 0.25]],
    bed: 2.91, bags: 6.85, rack: 7.6, floor: [5.5, 8.7, 2.75], rails: [-2.45, 8.8, 2.9], mud: [1.5, 3.6], plate: [1.58, 2.18, 9.42], blob: [9.4, 21.4], ball: 9.77,
    ride: { mixbarrow: [0, 5.28, 6.95, 0, 0, Math.PI], bandsaw: [-1.3, 5.3, 4.72], nailer: [-0.6, 5.3, 4.72], saw: [0.15, 5.3, 4.72], pounder: [0.85, 5.3, 4.72, 0, Math.PI / 2], winch: [-2.35, 3.68, 6.4, 0, Math.PI / 2, Math.PI / 2] },
    drive: { top: [52, 70], pull: 23, lock: 0.7, off: 0.74, grip: 0, rough: 0.9, lean: 0.75, quick: 1.4, hold: 1.12 },
  },
  dually: {
    ...FIRST, id: 'dually', model: 'truck-dually', front: -7.3, rear: 5.65, r: 1.42, hx: 3.7, hz: 11, top: 7.1, seat: [-1.5, 2.55, -1.85], door: [4.9, -2.2], step: [[3.45, 1.4, -2.05, 0.25]],
    bed: 3.13, bags: 7.05, rack: 7.82, floor: [4.1, 10.3, 2.85], rails: [-4.1, 10.5, 2.9], mud: [1.7, 3.85], plate: [1.8, 2.4, 11.1], blob: [10, 24.8], ball: 11.45, twin: 3.72,
    ride: { mixbarrow: [0, 5.5, 7.05, 0, 0, Math.PI], bandsaw: [-1.3, 5.52, 3.05], nailer: [-0.6, 5.52, 3.05], saw: [0.15, 5.52, 3.05], pounder: [0.85, 5.52, 3.05, 0, Math.PI / 2], winch: [-2.35, 3.9, 5.8, 0, Math.PI / 2, Math.PI / 2] },
    drive: { top: [50, 66], pull: 20, lock: 0.58, off: 0.84, grip: 0.82, rough: 0.55, lean: 0.8, quick: 0.9, hold: 1.1 },
  },
  rack: {
    ...FIRST, id: 'rack', model: 'truck-rack', decal: ['#fff6e6', '#4a1d0c'], front: -6.88, rear: 6.07, r: 1.42, hx: 3.95, hz: 10.6, top: 7.1, seat: [-1.5, 2.57, -1.43], door: [5.1, -1.78], step: [[3.45, 1.42, -1.63, 0.25]],
    bed: 3.65, gate: true, bags: 7.2, rack: 7.84, floor: [3.7, 10.2, 3.6], rails: [-3.7, 10.05, 3.65], mud: [1.7, 3.6], plate: [1.82, 2.42, 10.67], blob: [10.4, 24], ball: 11.02, twin: 3.72,
    ride: { mixbarrow: [0, 6.02, 7.2, 0, 0, Math.PI], bandsaw: [-1.6, 3.67, 4.3], nailer: [-0.8, 3.67, 4.3], saw: [0.1, 3.67, 4.3], pounder: [1, 3.67, 4.3, 0, Math.PI / 2], winch: [-3.35, 3.67, 7.4, 0, Math.PI / 2, Math.PI / 2] },
    drive: { top: [46, 62], pull: 17, lock: 0.6, off: 0.74, grip: 0, rough: 0.75, lean: 1.2, quick: 0.8 },
  },
  rigpig: {
    ...FIRST, id: 'rigpig', model: 'rigpig', decal: 'words', front: -7.6, rear: 6.4, r: 1.55, wx: 3.0, hx: 3.6, hz: 10.7, top: 8.4, seat: [-1.5, 3.55, -1.55], door: [4.9, -1.9], step: [[3.6, 2.24, -1.9, 0.1], [3.2, 2.45, -1.75, 0.5]],
    bed: 3.81, bags: 6.9, rack: 8.5, rails: [-2.95, 9.6, 2.6], mud: [2.3, 4.5], plate: [2.7, 3.35, 10.6], blob: [9.8, 24], shut: true,
    ride: { mixbarrow: [0, 5.6, 7.1, 0, 0, Math.PI], bandsaw: [-1.6, 3.83, 3.7], nailer: [-0.8, 3.83, 3.7], saw: [0.1, 3.83, 3.7], pounder: [1.0, 3.83, 3.7, 0, Math.PI / 2], winch: [-2.35, 4.6, 6.4, 0, Math.PI / 2, Math.PI / 2] },
    drive: { top: [54, 74], pull: 24, lock: 0.56, off: 0.92, grip: 0.9, rough: 0.35, lean: 1.55 },
  },
};
export const truckOf = (id) => TRUCKS[id] || FIRST;
/** The models that have to be there for these trucks. */
export const modelsOf = (ids = Object.keys(TRUCKS)) => [...new Set(ids.map((id) => truckOf(id).model))];

/** The third sticker on the Rig Pig's back window. For the public page only: false BEFORE a copy is packed for GWx, and the other two take the whole window. */
export const TRUDEAU_STICKER = true;
/** Which joke is on the back window: 0, 1 or 2. ?says=1 shows another one. */
export const SAYS = Number(new URLSearchParams(globalThis.location?.search || '').get('says')) || 0;
export const WORDS = [
  { big: 'ALBERTA STRONG*', small: '*84 months at 7.99%', art: 'jack' },
  { big: 'ALBERTA BROKE', small: 'but look at this truck', art: 'jack' },
  { big: 'ALBERTA STRONG', small: '14 days on.  7 days broke.', art: 'pig' },
];
const INK = '#f3f2ec';
/** A pump jack on the left, the hills behind it. */
function jack(g) {
  g.lineCap = 'round'; g.lineJoin = 'round'; g.lineWidth = 11; const L = (...p) => { g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); };
  L([66, 226], [98, 96], [130, 226]); L([80, 172], [116, 172]); g.lineWidth = 15; L([34, 122], [168, 66]); g.lineWidth = 13; g.beginPath(); g.arc(98, 96, 86, -0.86, 0.12); g.stroke(); g.lineWidth = 6; L([183, 106], [183, 226]);
  g.beginPath(); g.arc(38, 178, 23, 0, 7); g.fill(); g.lineWidth = 8; L([38, 176], [36, 122]); g.fillRect(16, 226, 190, 11);
}
/** A pig's head in a hard hat, looking pleased with itself. */
function pig(g) {
  const E = (x, y, a, b, r = 0) => { g.beginPath(); g.ellipse(x, y, a, b, r, 0, 7); g.fill(); }, cut = (f) => { g.globalCompositeOperation = 'destination-out'; f(); g.globalCompositeOperation = 'source-over'; };
  E(44, 122, 17, 32, 0.7); E(176, 122, 17, 32, -0.7); E(110, 162, 74, 76); cut(() => { E(110, 184, 36, 26); g.fillRect(26, 104, 168, 9); }); E(110, 184, 30, 20);
  cut(() => { E(99, 184, 5, 9); E(121, 184, 5, 9); E(82, 143, 8, 10); E(138, 143, 8, 10); g.lineWidth = 7; g.beginPath(); g.arc(110, 186, 38, 0.55, 2.59); g.stroke(); });
  g.beginPath(); g.arc(110, 100, 60, Math.PI, 0); g.fill(); g.fillRect(34, 92, 152, 13); cut(() => { g.fillRect(101, 44, 4, 46); g.fillRect(115, 44, 4, 46); });
}
/** The big one: the art, the joke, a line under it and what the star says. 1024 x 280. */
function joke(g, w) {
  g.fillStyle = g.strokeStyle = INK; (w.art === 'pig' ? pig : jack)(g);
  g.textAlign = 'center'; g.textBaseline = 'alphabetic'; const x = 622, wide = 770; let s = 150; do { s -= 2; g.letterSpacing = '5px'; g.font = `${s}px Impact, "Arial Black", sans-serif`; } while (g.measureText(w.big).width > wide); g.fillText(w.big, x, 176);
  g.fillRect(x - wide / 2, 194, wide, 7); g.letterSpacing = '0px'; let q = 68; do { q -= 2; g.font = `italic 700 ${q}px Arial, sans-serif`; } while (g.measureText(w.small).width > wide * 0.92); g.fillText(w.small, x, 264);
}
/** A white bumper sticker, 340 x 128 round the middle: a rainbow out of two clouds, and the words. */
function pride(g) {
  g.fillStyle = INK; g.beginPath(); g.roundRect(-170, -64, 340, 128, 13); g.fill(); g.lineCap = 'butt'; g.lineWidth = 7.6;
  ['#e02b2f', '#f58a1f', '#f7d21e', '#2fa84a', '#2a6fd6', '#7b3fb5'].forEach((c, i) => { g.strokeStyle = c; g.beginPath(); g.arc(-101, 26, 56 - i * 7.2, Math.PI, 0); g.stroke(); });
  g.fillStyle = '#b9cbd8'; for (const x of [-139, -63]) for (const [a, b, r] of [[-13, 3, 11], [0, -3, 15], [14, 3, 11]]) { g.beginPath(); g.arc(x + a, 30 + b, r, 0, 7); g.fill(); }
  g.fillStyle = '#17324a'; g.textAlign = 'center'; g.letterSpacing = '0px'; g.font = '900 53px "Arial Black", Arial, sans-serif'; g.fillText('Alberta', 60, -6, 196); g.fillText('Pride', 60, 46, 196);
}
/** A maple leaf, h high, its middle at x, y: half its outline, and the same mirrored. */
const LEAF = [[0, -2000], [332, -1348], [423, -1321], [750, -1510], [546, -458], [657, -401], [1080, -855], [1185, -608], [1258, -570], [1800, -685], [1614, -113], [1648, -34], [1860, 65], [919, 827], [899, 900], [1015, 1220], [156, 1069], [45, 1167], [90, 2030]];
function leaf(g, x, y, h) {
  const k = h / 4030; g.beginPath(); for (const [a, b] of LEAF) g.lineTo(x + a * k, y + b * k); for (const [a, b] of [...LEAF].reverse()) g.lineTo(x - a * k, y + b * k); g.closePath(); g.lineJoin = 'round'; g.lineWidth = 7; g.strokeStyle = INK; g.stroke(); g.fillStyle = '#e3222c'; g.fill();
}
/** White block letters round the middle, the leaf for one of them. */
function leafLine(g, wide) {
  const L = 'I F', R = 'CKED TRUDEAU'; g.textAlign = 'left'; g.letterSpacing = '4px'; let s = 132, l, r, m; do { s -= 2; g.font = `${s}px Impact, "Arial Black", sans-serif`; l = g.measureText(L).width; r = g.measureText(R).width; m = s * 0.96; } while (l + m + r > wide);
  const x = -(l + m + r) / 2; g.fillStyle = INK; g.fillText(L, x, s * 0.4); g.fillText(R, x + l + m, s * 0.4); leaf(g, x + l + m / 2 - 2, 0, s * 0.92);
}
/** The whole back window: three stickers, put on by hand. Drawn at twice the size so it can be read from the truck behind. */
export function words(n = SAYS, third = TRUDEAU_STICKER) {
  const c = document.createElement('canvas'); c.width = 2048; c.height = 640; const g = c.getContext('2d'); g.scale(2, 2); const put = (x, y, turn, k, fn) => { g.save(); g.translate(x, y); g.rotate(turn); g.scale(k, k); fn(); g.restore(); }, w = WORDS[n] || WORDS[0];
  if (third) { put(6, 6, -0.008, 0.665, () => joke(g, w)); put(853, 92, 0.075, 0.95, () => pride(g)); put(508, 252, -0.02, 1, () => leafLine(g, 900)); }
  else { put(4, 52, -0.008, 0.69, () => joke(g, w)); put(862, 150, 0.06, 0.88, () => pride(g)); }
  return c;
}

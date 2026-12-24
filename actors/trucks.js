// actors/trucks.js: every truck there is, what it is made of and how it drives. A new one is a new line here, its model in models/ and its line in
// play/prices.js (TRUCKS). Anything that needs a place on the truck (the bed, the rack, the door) reads it off truck.spec, never a number of its own.
//
//   truckOf(id)          the numbers for that truck; an id nobody drew yet (half, dually, rack) looks and drives like the first
//   WORDS, words(n)      the jokes for the Rig Pig's back window, and one of them as a picture
//
// The numbers, in feet, on the truck's own measures (nose toward -z):
//   model    models/<name>.glb        decal   'logo' on the doors, or 'words': the back window's joke
//   front rear r wx     the axles, the wheel's radius, how far out the wheels stand        hx hz top   how big it is to bump into
//   seat door           the driver's seat, and [out, along] where he stands to get in      step        [out, up, along, how low he ducks] on the way in
//   bed bags rack       the top of the box floor, where along it the bags stand, and the top of the rack's bars
//   ride                where the company's big tools lie on it, when that is not where the first truck has them (play/tools.js)
//   shut                the box is closed: the tailgate and the glass over it open for whoever comes to the back
//   drive    top [walking the pedal, flat out] ft/s; pull; lock: how far the front wheels turn; off: how much of the road's speed is left on grass and
//            dirt; grip: the least it ever has; rough: how much of a rut, a curb or a lawn comes through; lean: how far it rolls in a turn
import * as THREE from 'three';

const FIRST = {
  id: 'old', model: 'truck', decal: 'logo', front: -6.3, rear: 5.9, r: 1.36, wx: 2.86, hx: 3.35, hz: 10.1, top: 7, seat: [-1.5, 2.45, -0.85], door: [4.7, -1.2], step: [[3.45, 1.3, -1.05, 0.25]],
  bed: 3.03, bags: 7.3, rack: 7.72, mud: [1.6, 3.75], plate: [1.7, 2.3, 10.5], blob: [9.4, 23], shut: false,
  drive: { top: [47, 64], pull: 19, lock: 0.64, off: 0.72, grip: 0, rough: 1, lean: 1 },
};
export const TRUCKS = {
  old: FIRST,
  rigpig: {
    ...FIRST, id: 'rigpig', model: 'rigpig', decal: 'words', front: -7.6, rear: 6.4, r: 1.55, wx: 3.0, hx: 3.6, hz: 10.7, top: 8.4, seat: [-1.5, 3.55, -1.55], door: [4.9, -1.9], step: [[3.6, 2.24, -1.9, 0.1], [3.2, 2.45, -1.75, 0.5]],
    bed: 3.81, bags: 6.9, rack: 8.5, mud: [2.3, 4.5], plate: [2.7, 3.35, 10.6], blob: [9.8, 24], shut: true,
    ride: { mixbarrow: [0, 5.6, 7.1, 0, 0, Math.PI], bandsaw: [-1.6, 3.83, 3.7], nailer: [-0.8, 3.83, 3.7], saw: [0.1, 3.83, 3.7], pounder: [1.0, 3.83, 3.7, 0, Math.PI / 2], winch: [-2.35, 3.83, 6.4, 0, Math.PI / 2, Math.PI / 2] },
    drive: { top: [54, 74], pull: 24, lock: 0.56, off: 0.92, grip: 0.9, rough: 0.35, lean: 1.55 },
  },
};
export const truckOf = (id) => TRUCKS[id] || FIRST;
/** The models that have to be there for these trucks. */
export const modelsOf = (ids = Object.keys(TRUCKS)) => [...new Set(ids.map((id) => truckOf(id).model))];

/** Which joke is on the back window: 0, 1 or 2. ?says=1 shows another one. */
export const SAYS = Number(new URLSearchParams(globalThis.location?.search || '').get('says')) || 0;
export const WORDS = [
  { big: 'ALBERTA STRONG*', small: '*84 months at 9.9%', art: 'jack' },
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
export function words(n = SAYS) {
  const w = WORDS[n] || WORDS[0], c = document.createElement('canvas'); c.width = 1024; c.height = 320; const g = c.getContext('2d'); g.fillStyle = g.strokeStyle = INK; (w.art === 'pig' ? pig : jack)(g);
  g.textAlign = 'center'; g.textBaseline = 'alphabetic'; const x = 622, wide = 770; let s = 150; do { s -= 2; g.letterSpacing = '5px'; g.font = `${s}px Impact, "Arial Black", sans-serif`; } while (g.measureText(w.big).width > wide); g.fillText(w.big, x, 176);
  g.fillRect(x - wide / 2, 194, wide, 7); g.letterSpacing = '0px'; let q = 58; do { q -= 2; g.font = `italic 700 ${q}px Arial, sans-serif`; } while (g.measureText(w.small).width > wide * 0.92); g.fillText(w.small, x, 258); return c;
}

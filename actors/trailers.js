// actors/trailers.js: every trailer the company can have: how it looks, how big it is, how it follows. actors/trailer.js draws and tows them.
// The ids are the ones of TRAILERS in play/prices.js. crew is the clean one of Quick Build.
//
//   trailerOf(id)        its numbers; an id nobody drew yet is crew          trailerModels()     the model files all of them need (Career: he may buy one in the middle of a game)
//
// Feet, z back from the middle of the two axles:
//   model     models/<name>.glb (dev/blender/trailer.py, trailers.py)
//   deck      how high the boards are      front back half     the ends of the deck and half its width       wide    half of all of it, fenders too
//   tongue    from the ball to the middle of the axles: a short one swings round quickly, a long one is slow to turn and easier to back up
//   ramp      how long the ramps are, rampX: how far out they still carry him       axles wx twin r     where the wheels are; twin: the second one beside it; r: how big
//   jack      degrees it folds round before it stops with a clunk      sway from       how much it wags behind the truck, and from what speed (ft/s)
//   weight    what it takes off how quickly the truck gets going       rattle          how much it hops about on rough ground
//   shift     how much further forward the load lies than on crew: everything that rides on a trailer is placed on that one's measures
const FIRST = {
  id: 'crew', model: 'trailer', deck: 2, front: -8.6, back: 7.4, half: 3.25, wide: 4.2, tongue: 12.6, ramp: 5.5, rampX: 2.6, axles: [-1.45, 1.45], wx: 3.62, twin: 0, r: 1.12,
  jack: 70, sway: 1, from: 38, weight: 0, rattle: 0.4, shift: 0, mud: [0.9, 2.15], blob: [9.5, 19],
};
export const TRAILERS = {
  crew: FIRST,
  small: { ...FIRST, id: 'small', model: 'trailer-small', tongue: 11.2, jack: 66, sway: 1.7, from: 32, rattle: 1 },
  big: { ...FIRST, id: 'big', model: 'trailer-big', deck: 2.75, front: -11.4, back: 8.6, half: 4, wide: 4.25, tongue: 15.9, ramp: 7, rampX: 3, axles: [-1.6, 1.6], wx: 3.5, twin: 2.68, jack: 74, sway: 0.4, from: 50, weight: 0.14, rattle: 0.25, shift: -2.8, mud: [1.1, 2.8], blob: [10.2, 23] },
};
for (const S of Object.values(TRAILERS)) { S.down = Math.asin(S.deck / S.ramp); S.end = S.back + Math.cos(S.down) * S.ramp; }      // down: how far the ramps lean to touch the ground, end: where they do
export const trailerOf = (id) => TRAILERS[id] || FIRST, trailerModels = () => [...new Set(Object.values(TRAILERS).map((t) => t.model))];

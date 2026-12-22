// shared/skins.js: what every level of a big tool looks and sounds like. The same models in another finish: no files of their own. No three.js.
//   0 is the old rusty one. The wheelbarrow and the come-along have models for that. 5 is gold. Names, speeds and prices: play/toolrules.js LEVELS.
//
//   mat      the finish (actors/mats.js): cloth is dull, satin, gloss, chrome, gold
//   paint    whatever is painted      steel    bare metal      frame    dark metal      rubber    grips, cords and tires
//   rough    how much it squeals and drags, 1 = all of it, 0 = not at all (the come-along only slips a tooth at 1)
//   tone     how it sounds at work: under 1 lower and duller, over 1 higher and crisper
export const SKINS = [
  { rough: 1, tone: 0.86 },
  { mat: 'cloth', paint: '#8b8d88', steel: '#75787a', frame: '#4b4e50', rubber: '#2a2b2c', rough: 0.45, tone: 0.9 },
  { mat: 'satin', paint: '#1f63c4', steel: '#a3abb1', frame: '#35404c', rubber: '#1f2225', rough: 0.18, tone: 0.95 },
  { mat: 'gloss', paint: '#e0261b', steel: '#d3d8db', frame: '#1b1d20', rubber: '#141517', rough: 0, tone: 1 },
  { mat: 'chrome', paint: '#1c1f26', steel: '#ffffff', frame: '#f2f6fa', rubber: '#0b0c0e', rough: 0, tone: 1.03 },
  { mat: 'gold', paint: '#ffb914', steel: '#ffd76a', frame: '#e89200', rubber: '#0f0d09', rough: 0, tone: 1.06 },
];
/** Models that have next to no paint on them: these parts of theirs are painted too. */
export const PAINTED = { 'come-along': ['body', 'handle', 'pull'], 'post-pounder': ['body'] };

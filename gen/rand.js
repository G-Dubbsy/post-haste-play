// gen/rand.js — named random streams off one seed, so adding a tree to one part of
// the street never reshuffles the houses. The generator itself is the game's own.
import { makeRng, newSeed } from '../shared/rng.js';

export { newSeed };

function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15;
  return h >>> 0;
}
export const stream = (seed, name) => makeRng(hash(`${seed}/${name}`));
/** A dealt deck: goes through every item before any comes round again. */
export function deck(R, items) {
  let left = [];
  return () => { if (!left.length) left = R.shuffle([...items]); return left.pop(); };
}

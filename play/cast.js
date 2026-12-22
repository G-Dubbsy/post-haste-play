// play/cast.js — who turns up on this Project. Not everybody, every time: some yards are quiet. No three.js.
//   castFor(seed, level, tight) -> { trouble: ['goose', 'dog', ...] in the order they come, third: is there a man with a pipe, clutter 0..1 }
import { stream } from '../gen/rand.js';

export function castFor(seed, level, tight) {
  const R = stream(seed, 'cast'), full = level >= 0.8, others = R.shuffle(['groundhog', 'sprinkler', 'dog']), trouble = [];
  const goose = R.chance(tight ? 0.4 : 0.5), n = tight ? (goose ? 0 : R.chance(full ? 0.8 : 0.5) ? 1 : 0) : full ? (R.chance(0.45) ? 2 : 1) : R.chance(0.7) ? 1 : 0;
  trouble.push(...others.slice(0, n)); if (goose) { trouble.splice(R.int(0, trouble.length), 0, 'goose'); if (!tight && full && R.chance(0.3)) trouble.push('goose'); }
  if (typeof location !== 'undefined') { const q = new URLSearchParams(location.search).get('cast'); if (q !== null) return { trouble: q.split(',').filter(Boolean), third: full && !tight, clutter: tight ? 0.35 : 1 }; }
  return { trouble, third: full && !tight && R.chance(0.6), clutter: tight ? 0.35 : 0.75 };
}

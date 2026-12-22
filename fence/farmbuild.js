// fence/farmbuild.js: farm fence, the order one person does a side in. No three.js. fence/build.js asks for it.
// The dug posts first (the hole, then the post and the dirt back), then the line posts, the braces, and each run's wire, staples and hot wire, gates on the way.
import { makeDig } from './passes/dig.js';
import { makeDrive } from './passes/drive.js';
import { byMachine } from './driven.js';
import { FARM_MAKERS as FM } from './passes/farm.js';

/** near(make): false or true, whichever end of the run is the shorter walk from where he is. */
export function farmOrder(fence, side, near) {
  const out = [(c) => makeDig(c, side, false), (c) => FM.fset(c, side), ...[false, true].filter((m) => side.posts.some((i) => fence.posts[i].driven && byMachine(fence, fence.posts[i]) === m)).map((m) => (c) => makeDrive(c, side, false, m)), (c) => FM.fbrace(c, side)];
  for (const r of side.runs.map((i) => fence.runs[i])) { if (r.gate) { out.push((c) => FM.gate(c, r)); continue; } const hot = fence.spec.hot ? [(c) => FM.fhot(c, r, near((v) => FM.fhot(c, r, v)))] : []; out.push((c) => FM.fwire(c, r, near((v) => FM.fwire(c, r, v))), (c) => FM.fclip(c, r, near((v) => FM.fclip(c, r, v))), ...hot); }
  if (fence.spec.hot && side === fence.sides.at(-1)) out.push((c) => FM.fplug(c, side));      // and at the very end somebody plugs it in
  return out;
}

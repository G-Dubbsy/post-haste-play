// fence/woodbuild.js — the running order of one side of a wood fence (fence/build.js asks). No three.js.
// Dig out, set back, stringers out, boards back, the gate, then the post tops out to the corner where the next side starts.
import { makeDig } from './passes/dig.js';
import { makeSet } from './passes/set.js';
import { makeGate } from './passes/gate.js';
import { makeStringer } from './passes/stringer.js';
import { makeBoard } from './passes/board.js';
import { makeTops } from './passes/tops.js';

export function woodOrder(fence, sd) {
  const rs = sd.runs.map((i) => fence.runs[i]), work = rs.filter((r) => !r.gate), out = [(c) => makeDig(c, sd, false), (c) => makeSet(c, sd, true)];
  for (const r of work) out.push((c) => makeStringer(c, r, false));
  for (const r of [...work].reverse()) out.push((c) => makeBoard(c, r, true));
  for (const r of rs) if (r.gate) out.push((c) => makeGate(c, r, false));
  out.push((c) => makeTops(c, sd, false));
  return out;
}

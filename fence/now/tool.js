// fence/now/tool.js: what the level of the tool in his hands does to a job he does on his own feet: how fast it goes and how wide PERFECT and GOOD are. The numbers are TOOLS in dials.js. No three.js.
//
//   const T = toolOf(ctx, 'ties');      { lv, pace, wide, shake, title }
//     lv      0 rusty to 5 gold, null when it has none (Quick Build, a check without tools), -1 when he works without one
//     pace    how fast, 1 = the numbers in dials.js. Without the tool: the game's own rule for bare hands (paceOf in play/toolrules.js), or hand in TOOL_OF if that is faster. Ties go faster with the power tie twister (powered(), below)
//     wide    how wide PERFECT and GOOD are. Without the tool: as with a rusty one
//     title   "Rusty tie twister", for the plate, '' for a job with no tool
//     tap     how far one tap on the come-along moves it near the top, in parts of how wide PERFECT is
//     own     true in a company of his own, where tools have levels: what a job is worth goes by the very windows of his level. false: Quick Build, as it always was
//     through how wide a window is that the work itself goes through (how full, how deep), in its own measure, so that it is open for wide times as long. Slow work takes longer to go through it: without this a rusty tool had the longest
//   T.win(list)     a list of four windows, or [early, late], with that done to it       T.least(list)   the least they may be
//   T.spent()       every step the work is going: what a slow tool costs is on the day sheet (kit.late in play/tools.js)
// ctx.tool(id) (duo/work.js): { lv, has, theirs }, of the player whose pass it is. So each of them has his own hands, however many there are.
import { TOOLS, TOOL_OF, TIES, POWER } from './dials.js';
import { LEVELS, paceOf } from '../../play/toolrules.js';

const { max, min } = Math, up = (s) => s[0].toUpperCase() + s.slice(1), KIND = { staple: 'fclip', clip: 'fclip', cut: 'rail' };
/** PERFECT and GOOD times k. OKAY and BAD where they were, but not before GOOD is over. */
export const widen = (win, k) => (k === 1 ? win : Array.isArray(win[0]) ? win.map((w) => widen(w, k)) : win.map((v, i) => (i < 2 ? v * k : max(v, win[1] * k))));

/** Seconds between two ties at pace 1 where they are closest: on the stretch he takes hold of (ctx.aim, duo/points.js: its id begins with the task's, 'ties' and the number of the run). Not known which one: the closest on the whole fence. */
function between(ctx) {
  const f = ctx.fence, one = f.runs?.[/^ties(\d+):/.exec(ctx.aim?.id || '')?.[1]]; let least = Infinity;
  for (const r of one ? [one] : f.runs || []) if (!r.gate && !r.up) for (let j = 1; j < r.at.length; j++) { const len = r.at[j] - r.at[j - 1]; least = min(least, len / max(1, Math.round(len / f.spec.tie))); }      // as tieList() in fence/passes/ties.js spaces them
  return least / TIES.pace;
}
/** The pace of the ties with the power tie twister, if the company has one. */
const powered = (ctx, pace) => (ctx.fence?.perk?.ties > 1 ? min(pace * POWER.faster, between(ctx) / POWER.gap) : pace);

export function toolOf(ctx, job) {
  const o = TOOL_OF[job], T = { lv: null, pace: 1, wide: 1, shake: 0, tap: undefined, own: false, through: 1, title: '', win: (w) => widen(w, T.wide), least: (l) => l && l.map((v) => v * T.wide), spent() {} }; if (!o?.big) return T;
  const has = ctx?.tool?.(o.big) || null, row = TOOLS[o.row] || null, lv = has?.lv ?? null; T.own = lv !== null; T.title = up(o.name); if (!has) return T;
  if (!has.has) { T.lv = -1; T.title = o.bare; T.pace = max(o.hand || 0, paceOf(KIND[job] || job, false, lv, has.theirs)) * (has.more || 1); if (lv !== null && row) { const k = has.theirs && lv > 0 ? min(lv, 5) : 0; T.wide = row.wide[k]; T.shake = row.shake?.[k] || 0; } }
  else if (lv !== null && lv >= 0) { T.lv = lv; T.title = `${LEVELS[lv].name} ${o.name}`; if (row) { T.pace = row.pace[lv] * (has.more || 1); T.wide = row.wide[lv]; T.shake = row.shake?.[lv] || 0; T.tap = row.tap?.[lv]; } } else T.pace *= has.more || 1; if (job === 'ties') T.pace = powered(ctx, T.pace);
  T.through = T.lv === -1 && !T.own ? T.wide : T.wide * T.pace;
  T.spent = () => ctx.slow?.(o.big, T.pace); return T;
}

// duo/tempwork.js: temp fence panels for two people. The list of work for one side, when a piece is done or may start, where
// it starts, the pass for it, and the second pair of hands: walk beside your friend while a panel is carried or stood up, or
// hold it upright while the clamp goes on. duo/work.js asks this file first when the fence is temp. No three.js.
import { TEMP_MAKERS as TM } from '../fence/passes/temp.js';
import { tempDone, tempReady, pileFor, TEMP_WORDS, TEMP_THE, TEMP_DOING } from '../fence/temp.js';

const { hypot } = Math, HANDS = 3.2, CALL = 28;
export const TEMP_KIND = new Set(['base', 'tpanel', 'clamp', 'bag', 'tgate']);
export { TEMP_WORDS, TEMP_THE, TEMP_DOING };

/** The temp work of one side, in the order a crew does it: bases, then each run's panels, clamps, bags and braces, the gate. */
export function tempTasks(f, sd, add) { const rs = sd.runs.map((i) => f.runs[i]); add('base'); for (const r of rs) if (!r.gate) add('tpanel', r); add('clamp'); add('bag'); for (const r of rs) if (r.gate) add('tgate', r); }
export const tDone = (f, q) => tempDone(f, q);
export const tReady = (f, q, done) => !done(q) && tempReady(f, q, done);
/** Every piece starts at the orange box of its side. */
export const tempSpot = (f, q) => pileFor(f, q.side);
export function tempBegin(ctx, q) { const k = q.kind; return k === 'base' ? TM.base(ctx, q.side) : k === 'tpanel' ? TM.panel(ctx, q.run) : k === 'clamp' ? TM.clamp(ctx, q.side) : k === 'bag' ? TM.bag(ctx, q.side) : TM.gate(ctx, q.run); }
/** Has anything moved on this piece: so a friend who is busy at it keeps it. */
export function tempMoved(f, q) { const ps = q.side.posts.map((i) => f.posts[i]); return ps.map((p) => `${p.state[0]}${p.cl || 0}${p.clT || 0}${p.bag || 0}${p.br || 0}`).join() + (q.run ? q.run.bays.map((i) => f.bays[i].pan).join('') + (q.run.leaf?.tg || 0) : ''); }

/** What your friend is doing that a second pair of hands is for: carrying or standing up a panel, clamping, hanging the gate. */
const wants = (pal) => pal.on && pal.w && /^(tpanel|clamp|tgate)/.test(pal.c || '') && /carry|lift|sit|turn|hinge|wheel/.test(pal.ph || '');
/** For the one at work (P: your pass): 1 while your friend stands at you with nothing of their own on, and two hands help this. */
export function tempHelp(pal, st, P) { return pal.on && !pal.w && P && /^(tpanel|clamp|tgate)$/.test(P.kind) && /carry|lift|sit|turn|hinge|wheel/.test(P.phase || '') && hypot(pal.x - st.x, pal.z - st.z) < HANDS ? 1 : 0; }
/** The line that says so. close: you are already at it, so it comes before a start prompt at your feet. */
export function tempTell(pal, st, N) {
  if (!wants(pal)) return null; const d = hypot(pal.x - st.x, pal.z - st.z); if (d > CALL) return null; const c = pal.c || '', at = [pal.x, 6.5, pal.z];
  if (d < HANDS) return { close: true, text: c.startsWith('clamp') ? `You are holding the panel up for ${N}. Stay close` : c.startsWith('tgate') ? `You are holding the gate for ${N}. Stay close` : `You have the other end. Walk with ${N}` };
  return { text: c.startsWith('clamp') ? `Hold the panel for ${N} while they clamp it` : c.startsWith('tgate') ? `Hold the gate up for ${N}` : `Grab the other end of ${N}'s panel. Two carry it quick`, mark: [...at, 'Help here'] };
}

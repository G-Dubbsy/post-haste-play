// play/story.js: Career K5, the cast's stories: Bernie, Dot, Agnes and Biscuit, Picketly and Ray, a few beats each, that move on as the days go by and the company grows. No three.js, no page.
// Every word and when it comes: STORY in play/castwords.js. Here is only the counting.
//   on the morning card and today's board   one line on the morning it happens (storyLine)
//   when you meet them that day or the days after   they say it themselves, the first time (freshWords, from play/locals.js)
//   on the board, when it is their fence   who they are now (noteOf)
// It lives in the company's book: co.story = { bernie: { n: how many beats have been, d: the day of the last one, f: 'happy' | 'cross' | '' how they thought of you that morning } }. So a reload and a friend's page say the same.
//
//   nextBeat(co)       a new morning: at most one of them moves on      tidyStory(v)
import { CAST, STORY } from './castwords.js';

/** Days. gap: the same person at the soonest. talk: how long they still bring it up themselves. */
export const TALE = { gap: 2, talk: 4 };
const num = (v, d = 0) => (Number.isFinite(v) ? v : d), feel = (co, id) => { const r = (co.stars?.last || []).filter((q) => q.p === id).at(-1); return !r ? '' : r.s >= 4 ? 'happy' : r.s <= 2 ? 'cross' : ''; };
export const tidyStory = (v) => Object.fromEntries(Object.keys(STORY).filter((id) => v?.[id] && typeof v[id] === 'object').map((id) => { const q = v[id]; return [id, { n: Math.max(0, Math.min(STORY[id].length, num(q.n) | 0)), d: num(q.d), f: q.f === 'happy' || q.f === 'cross' ? q.f : '' }]; }));
/** Is the company that far? day, built, top (the level, 0 to 4), crew: at least that much. */
const ready = (co, b) => num(co.day, 1) >= (b.day || 0) && num(co.built) >= (b.built || 0) && num(co.top) >= (b.top || 0) && (co.crew?.length || 0) >= (b.crew || 0);
export function nextBeat(co) {
  const T = (co.story ||= {}); if (!Object.keys(T).length && co.day > 1) for (const id of Object.keys(STORY)) { let k = 0; while (STORY[id][k] && ready(co, STORY[id][k])) k++; if (k > 1) T[id] = { n: k - 1, d: co.day - TALE.talk - 1, f: '' }; }      // a company from before there were stories: what is long past is past
  /** Which one comes next: one that waits for somebody to be hired never holds up the rest. */
  const at = (id) => { let i = T[id]?.n || 0; const L = STORY[id]; while (L[i]?.crew && !ready(co, L[i]) && L[i + 1] && ready(co, L[i + 1])) i++; return i; };
  const due = Object.keys(STORY).filter((id) => { const q = T[id], b = STORY[id][at(id)]; return b && ready(co, b) && (!q || co.day - q.d >= TALE.gap); }); if (!due.length) return null;
  const id = due.reduce((a, b) => ((T[b]?.d ?? 0) < (T[a]?.d ?? 0) ? b : a)); T[id] = { n: at(id) + 1, d: co.day, f: feel(co, id) }; return id;      // whoever waited longest; at the same time the order in the words file
}
const beat = (co, id) => { const q = co?.story?.[id]; return q?.n ? STORY[id]?.[q.n - 1] : null; }, pick = (b, k, f) => (f && b[`${k}_${f}`]) || b[k] || null;
/** What happened this morning, or null: { id, name, t }. */
export function newsOf(co) { for (const id of Object.keys(STORY)) { const b = co?.story?.[id]?.d === co?.day && beat(co, id); if (b) return { id, name: CAST[id].name, t: pick(b, 'card', co.story[id].f) }; } return null; }
export const storyLine = (co) => { const q = newsOf(co); return q ? `<p class="story"><b>In town.</b> ${q.t}</p>` : ''; };
/** What they have to say about it themselves, for a few days: their lines, or null. */
export function freshWords(co, id) { const b = beat(co, id), q = co?.story?.[id]; return b && co.day - q.d <= TALE.talk ? pick(b, 'say', q.f) : null; }
/** Who they are by now. */
export const noteOf = (co, id) => { for (let i = (co?.story?.[id]?.n || 0) - 1; i >= 0; i--) if (STORY[id][i]?.note) return STORY[id][i].note; return CAST[id].note; };

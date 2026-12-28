// play/presslog.js: how early or late his presses are, job by job, for the panel F opens (plans/NEXT-fun.md, risk R4). If every job says the same few ms late, it is his screen or his sound and one number moves it (fence/now/dials.js).
// Reads the list the rules keep (presses, fence/now/grammar.js), changes nothing.
import { presses } from '../fence/now/grammar.js';
import { NOW_NAMES } from '../fence/vary.js';

/** The list as { job: [{ ms, step }] }, whichever way it is kept: one long list, or one for each job. */
const byJob = (L) => { const out = {}, add = (o, j) => { const k = o?.job || j; if (k && Number.isFinite(o?.ms)) (out[k] ||= []).push(o); }; if (!L) return out; if (Array.isArray(L)) L.forEach((o) => add(o)); else for (const [k, v] of L instanceof Map ? L : Object.entries(L)) for (const o of v || []) add(o, k); return out; };
const side = (ms) => (Math.abs(ms) < 1 ? 'on time' : `${Math.abs(ms).toFixed(0)} ms ${ms < 0 ? 'early' : 'late'}`);

/** list: for a check. */
export function makePressLog(list = presses) {
  return {
    /** The lines for the panel, one for each job he has pressed at. '' when there is nothing yet. */
    text() {
      return Object.entries(byJob(list)).map(([job, L]) => {
        const n = L.length, mean = L.reduce((a, o) => a + o.ms, 0) / n, off = Math.sqrt(L.reduce((a, o) => a + (o.ms - mean) ** 2, 0) / n), of = (k) => Math.round(L.filter((o) => o.step === k).length / n * 100);
        return `${NOW_NAMES[job] || job}: ${n} ${n === 1 ? 'press' : 'presses'}, ${side(mean)}, give or take ${off.toFixed(0)}. ${of(4)}% perfect, ${of(3)}% good`;
      }).join('\n');
    },
  };
}

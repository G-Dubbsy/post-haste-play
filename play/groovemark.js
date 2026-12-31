// play/groovemark.js: the small mark that says you are in the groove (play/groove.js) and how many PERFECTs in a row that makes, and one line the first time it happens. Reads, changes nothing.
import { groove } from './groove.js';

const CSS = `.groove{position:fixed;left:50%;bottom:calc(11vh - 40px);transform:translateX(-50%);pointer-events:none;transition:opacity .25s;padding:3px 13px 4px;border-radius:99px;background:rgba(18,22,26,.62);color:#7dff9a;font-weight:700;font-size:15px;letter-spacing:.02em;white-space:nowrap;text-shadow:0 1px 3px rgba(8,12,16,.7)}
.groove i{display:inline-block;width:8px;height:8px;margin:0 3px 1px 0;border-radius:9px;background:#7dff9a;box-shadow:0 0 7px 1px #7dff9a99} .groove i:last-of-type{margin-right:9px} .groove b{display:inline-block;margin-left:7px;color:#fff;font-size:17px;font-weight:800;min-width:1.3em;font-variant-numeric:tabular-nums} .groove b.up{animation:groove-up .28s ease-out} @keyframes groove-up{0%{transform:scale(1.7)}100%{transform:scale(1)}} @media (max-width:700px){.groove{transform:translateX(-50%) scale(.85)}}`;
const KEY = 'ph3d.groove', LINE = 'In the groove! One press does it. It goes faster every time, till you miss one', KEY2 = 'ph3d.groove.now', LINE2 = 'In the groove! It goes faster every time, till you miss one';      // the second pair: the jobs he walks (guide().now), where the groove changes no button

/** What the groove calls the work he is at (build.pass). Work that is not in here has no groove, so no mark. */
const JOB = { dig: 'dig', set: 'set', drive: 'drive', drivem: 'drive', ties: 'tie', rings: 'ring', rail: 'rail', mesh: 'mesh', board: 'board', fwire: 'wire', fclip: 'staple' }, jobAt = (P) => (P.kind === 'fwire' && /^tie/.test(P.phase) ? 'staple' : JOB[P.kind]);
/** who: the player at this page. say(text, seconds): the line at the top. */
export function makeGrooveMark({ who = 0, say = () => {}, parent = document.body }) {
  const style = document.createElement('style'); style.textContent = CSS; document.head.append(style); const el = document.createElement('div'); el.className = 'groove off'; el.innerHTML = '<i></i><i></i><i></i>In the groove<b></b>'; parent.append(el); const count = el.lastElementChild; let n = 0;
  let on = false; const told = {}; try { for (const k of [KEY, KEY2]) told[k] = localStorage.getItem(k) === '1'; } catch { /* no room to remember: he hears it again next time */ }
  return {
    el, get on() { return on; },
    /** busy: is he at some work now. The mark is only there while he is. walks: it is one of the jobs with a now. pass: what he is at, so the mark is the one of that job and not of the job before it. None: between two pieces, the job he did last. */
    update(busy, walks = false, pass = null) {
      const at = pass && jobAt(pass), job = busy && (at || !pass) ? groove.on(who, at || undefined) : null, now = !!job, k1 = now ? groove.streak(who, job) : n; if (k1 !== n) { n = k1; count.textContent = `×${n}`; count.classList.remove('up'); void count.offsetWidth; count.classList.add('up'); } if (now === on) return; on = now; el.classList.toggle('off', !on);
      const k = walks ? KEY2 : KEY; if (on && !told[k]) { told[k] = true; say(walks ? LINE2 : LINE, 5); try { localStorage.setItem(k, '1'); } catch { /* fine */ } }
    },
    dispose() { el.remove(); style.remove(); },
  };
}

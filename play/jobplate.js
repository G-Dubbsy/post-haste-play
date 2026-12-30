// play/jobplate.js: the name plate of the job he is on (plans/NEXT-fun.md 2.9 and 2.6). What it is called, one line of help for the first two goes at it, a dot for every piece of the bay he
// is in, and at the end how it went. Reads the pass's now, changes nothing.
//
//   const plate = makePlate({ host: document.body, dress });
//   plate.sample()                    a copy of it with the two bars on, for drawAhead() in view/closeup.js: drawn while the game loads, so the first cut without its window has no slow picture
//   plate.update(dt, now, rect);      each picture. now: his own pass's now, or null. rect: where the close-up window is, { x, y, w, h } on the page, or null when there is none
// The cut with its window turned off: two slim bars on the plate, so it can still be done. On the upper one how level the cut is, on the lower one how deep it is and when to ease off, each with its five colours.
//
// now.name, when a pass gives one, is the name it shows. now.say, when a pass gives one, is a line it wants read at once ("Hold till it clicks"), whatever go it is. now.tool: the tool in his hands with its level ("Rusty tie twister"), a small line under the name while he works.
import { WORD_TONE, TONE } from '../fence/look.js';
import { NOW_NAMES, NOW_TIPS } from '../fence/vary.js';
import { stopsOf, handAt, stopBands, lineBands, GRADE_AT } from '../fence/now/cutmath.js';
import { LOOK } from '../fence/now/dials.js';

/** goes: how often a job gets its line of help. done, left: seconds the end of it stays. low: px up from the bottom of the page without a window. over: px it lies over the lower rim of a small window, under: px below the rim of the cut's, where the dial is. */
export const PLATE = { wide: 260, goes: 2, done: 1.6, left: 1.2, over: 14, under: 18, side: 8, bars: 226, mid: 130 };      // bars: with a now that keeps the live scale up (now.bars, the posts), the plate stands beside it: px from the middle. No room for that: over it. mid: the plate of the cut's window begins at least this far right of the middle, clear of the line at the bottom
/** The jobs that let go of him with work still open: the plate says so. Every other job is over when it is over. */
const RUNS = new Set(['ties', 'rings', 'rail']);
/** The jobs that never have a window: their plate goes where it is under the window of the others, clear of him and of the fence. */
const ASIDE = new Set(['rail', 'board', 'staple', 'clip']);
const CSS = `.jobplate{position:fixed;z-index:3;left:0;top:0;box-sizing:border-box;width:${PLATE.wide}px;padding:6px 12px 8px;border-radius:12px;background:rgba(18,22,26,.78);color:#fff;text-align:center;pointer-events:none;transition:opacity .15s;text-shadow:0 1px 3px rgba(8,12,16,.7);display:flex;flex-direction:column}
.jobplate>*{order:2} .jobplate .jn{order:0;font-size:22px;font-weight:700;line-height:1.25} .jobplate .jt{order:1;font-size:14px;font-weight:600;line-height:1.3;color:#ffd58a} .jobplate .jh{font-size:14px;font-weight:500;line-height:1.45;text-wrap:balance} .jobplate .jt:empty,.jobplate .jh:empty,.jobplate .jd:empty{display:none}
.jobplate .jh b{display:inline-block;padding:0 6px;border-radius:5px;background:#ffb02e;color:#221;text-shadow:none} .jobplate .jd{display:flex;flex-wrap:wrap;justify-content:center;gap:5px;padding-top:5px} .jobplate .jd i{width:8px;height:8px;border-radius:9px;background:rgba(255,255,255,.3)} .jobplate .jd i.on{box-shadow:0 0 0 1px rgba(8,12,16,.55)}
.jobplate .jg{padding-top:3px} .jobplate .jg>div{position:relative;height:14px;border-radius:7px;margin-top:8px;box-shadow:0 0 0 1.5px rgba(8,12,16,.7)} .jobplate .jg b{position:absolute;left:0;top:-4px;width:6px;height:22px;margin-left:-3px;border-radius:3px;background:#fff;box-shadow:0 0 0 2px #14181c}`;
/** OFF: the ends of the upper bar, x off level. NOTYET: the lower one up to where he may ease off. */
const OFF = 1.3, NOTYET = '#5b646c', LEVELS = [0, 1, 2, 3, 4, 3, 2, 1, 0], pc = (v) => `${(v * 100).toFixed(1)}%`;

/** What the end of a job says: [the big line, the small one]. */
export function endWords(now) {
  const S = now?.sum, left = !!(S?.left || now?.left); if (left || (now?.state !== 'done' && RUNS.has(now?.job))) return ['Left off here', '']; if (now?.state !== 'done') return null; if (!S) return ['Done', ''];
  const small = []; if (S.missed > 0 && S.clean > 0) small.push(`${S.clean} ${S.clean === 1 ? 'bay' : 'bays'} with no miss`); if (S.best) small.push('Your best side today'); return [S.missed > 0 ? `Done, ${S.missed} missed` : 'Done, all clean', small.join('. ')];
}
/** Where it goes: { x, y }, its upper left corner, in px of the page. tall: how tall it is. low: how far up from the bottom its lower edge is when there is no window. */
export function placeAt(rect, tall, vw, vh, low, job = '', way = 1) {
  const has = rect && rect.w > 0 && rect.h > 0, mid = has ? rect.x + rect.w / 2 : vw / 2, x0 = mid - PLATE.wide / 2, y = has ? rect.y + rect.h + (job === 'cut' ? PLATE.under : -PLATE.over) : vh - low - tall, most = (v, m) => Math.max(PLATE.side, Math.min(m - PLATE.side, v));
  // the cut's: not over the line at the bottom (E Stop and leave it). Hog rings without their window: the signs are down by the bottom wire, just where the plate stands, so it goes beside them, behind his back (way: 1 he walks to the right)
  const x = has && job === 'cut' && mid > vw / 2 ? Math.max(x0, vw / 2 + PLATE.mid) : !has && job === 'rings' && vw / 2 - PLATE.bars - PLATE.wide > PLATE.side ? vw / 2 + (way === -1 ? PLATE.bars : -PLATE.bars - PLATE.wide) : x0;
  const x1 = vw * LOOK.at[0] - PLATE.wide / 2; if (!has && ASIDE.has(job) && x1 > vw / 2 + PLATE.mid / 2) return { x: most(x1, vw - PLATE.wide), y: most(Math.min(y, vh * LOOK.at[1] + Math.max(LOOK.least, vh * LOOK.small) / 2 - PLATE.over), vh - tall) };
  return { x: most(x, vw - PLATE.wide), y: most(y, vh - tall) };
}

export function makePlate({ host = document.body, dress = () => {} } = {}) {
  const style = document.createElement('style'); style.textContent = CSS; document.head.append(style); const el = document.createElement('div'), part = (c) => { const e = document.createElement('div'); e.className = c; el.append(e); return e; }; el.className = 'jobplate off'; const N = part('jn'), H = part('jh'), D = part('jd'), J = part('jg'), T = part('jt'); J.style.display = 'none'; host.append(el);
  const bar = () => { const e = document.createElement('div'), b = document.createElement('b'); e.append(b); J.append(e); return [e, b]; }, [X, xb] = bar(), [Z, zb] = bar();
  const goes = {}; let cur = null, job = '', first = false, ending = 0, nameWas = '', toolWas = '', helpWas = '', dotsWas = '', tall = 0, at = null, shown = false;
  const name = (t) => { if (t !== nameWas) { nameWas = t; N.textContent = t; tall = 0; } }, tool = (t) => { if (t !== toolWas) { toolWas = t; T.textContent = t; tall = 0; } }, help = (t) => { if (t !== helpWas) { helpWas = t; H.innerHTML = t; dress(H); tall = 0; } };
  const dots = (L) => { const key = L ? L.join() : ''; if (key === dotsWas) return; dotsWas = key; while (D.children.length > (L?.length || 0)) D.lastElementChild.remove(); while (D.children.length < (L?.length || 0)) D.append(document.createElement('i')); (L || []).forEach((k, i) => { const e = D.children[i]; e.className = k >= 0 ? 'on' : ''; e.style.background = k >= 0 ? WORD_TONE[k] : ''; }); tall = 0; };
  /** The cut without its window. s: its shot (NEXT-fun.md 4.3), or null. */
  let gaugeOn = false, stopsWas = null; const gauge = (s) => {
    if (!!s !== gaugeOn) { gaugeOn = !!s; J.style.display = s ? '' : 'none'; tall = 0; } if (!s) return;
    if (stopsWas !== s.bands) { stopsWas = s.bands; const at = stopsOf(s.bands, s.secs); const row = (L, c) => `linear-gradient(90deg,${L.map((k, i) => `${TONE[k] || NOTYET} ${pc(c[i])},${TONE[k] || NOTYET} ${pc(c[i + 1])}`).join(',')})`, o = s.line.map((v) => Math.min(1, v / OFF) / 2);
      Z.style.background = row(GRADE_AT, at); X.style.background = row(LEVELS, [0, ...o.map((v) => 0.5 - v).reverse(), ...o.map((v) => 0.5 + v), 1]); }
    xb.style.left = pc(0.5 + Math.max(-1, Math.min(1, s.x / OFF)) / 2); xb.style.transform = `rotate(${(s.lean * 3).toFixed(1)}deg)`; zb.style.left = pc(handAt(s.d, s.over));
  };
  const show = (v) => { if (v !== shown) { shown = v; el.classList.toggle('off', !v); } };
  /** The line at the bottom of the screen ends 11% up, and the line of help (#tip) stands over it: the plate goes in that place, or over it while something is said there. */
  const lowest = () => { const e = document.getElementById('tip'), r = e && !e.classList.contains('off') ? e.getBoundingClientRect() : null; return r?.height ? innerHeight - r.top + 8 : Math.max(96, innerHeight * 0.11 + 46); };
  const place = (rect) => { tall ||= el.offsetHeight || 74; const p = placeAt(rect, tall, innerWidth, innerHeight, rect ? 0 : lowest(), job, cur?.shot?.way); if (cur?.bars) { const x = innerWidth / 2 + PLATE.bars; if (x + PLATE.wide < innerWidth - PLATE.side) p.x = x; else p.y -= 84; } if (!at || Math.abs(at.x - p.x) > 0.5 || Math.abs(at.y - p.y) > 0.5) { at = p; el.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px)`; } };
  /** It is over, or he left. */
  const end = (now) => { const W = endWords(now); gauge(null); if (!W) { ending = 0; show(false); return; } ending = W[0].startsWith('Left') ? PLATE.left : PLATE.done; name(W[0]); tool(''); help(W[1]); if (now.dots) dots(now.dots); show(true); };
  return {
    el, get name() { return nameWas; }, get tool() { return toolWas; }, get help() { return helpWas; }, get on() { return shown; },
    update(dt, now, rect = null) {
      if (!now || now.state === 'done') {      // the pass is gone the moment its work is, so the end is read off the now it had
        if (cur) { const was = cur; cur = null; end(was); } if (ending > 0 && (ending -= dt) <= 0) { ending = 0; show(false); } return;
      }
      if (now !== cur || now.job !== job) { cur = now; job = now.job; ending = 0; first = (goes[job] = (goes[job] || 0) + 1) <= PLATE.goes; at = null; }
      name(now.name || NOW_NAMES[job] || ''); tool(now.tool || ''); help(now.say || (first ? NOW_TIPS[job] || '' : '')); dots(now.dots); gauge(job === 'cut' && !rect && now.shot?.bands && now.shot.line ? now.shot : null); show(!!nameWas); place(rect);
    },
    sample() { gauge({ bands: stopBands(), line: lineBands(), secs: 3, x: 0, lean: 0, d: 0, over: null }); const c = el.cloneNode(true); gauge(null); c.className = 'jobplate'; return c; },
    dispose() { el.remove(); style.remove(); },
  };
}

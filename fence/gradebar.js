// fence/gradebar.js — the live scale on screen while you dig, plumb, level, roll or pull: a bar in the five colours of fence/look.js, the steps of
// fence/grade.js with a marker on it, and the word for where the marker is. Reads the pass, changes nothing.
//   const bar = makeGradeBar(); bar.update(dt, pass?.guide?.()) every frame
// guide().live: up to three rows from grade.js row() or rowQ(). guide().sofar: what the whole thing would be worth if it ended now.
import { GRADES, PERFECT, stepOf } from './grade.js';
import { TONE, WORD_TONE, GLOW, LOOK } from './look.js';

// The colours and every size: fence/look.js.
const M = LOOK.meter, C = TONE, cut = [11.1, 33.3, 55.5, 77.7, 100], one = cut.map((e, i) => `${C[4 - i]} ${i ? cut[i - 1] : 0}% ${e}%`).join(','), ends = [0, 11.1, 22.2, 33.3, 44.4, 55.6, 66.7, 77.8, 88.9, 100], both = [0, 1, 2, 3, 4, 3, 2, 1, 0].map((k, i) => `${C[k]} ${ends[i]}% ${ends[i + 1]}%`).join(',');
const CSS = `.gbar{position:fixed;left:50%;bottom:calc(11vh + 92px);transform:translateX(-50%);pointer-events:none;transition:opacity .2s;display:grid;gap:4px;padding:6px 12px 7px;border-radius:9px;background:rgba(18,22,26,${M.panel});font-weight:600;text-shadow:0 1px 3px rgba(8,12,16,.7)}
.gbar .r{display:grid;grid-template-columns:84px ${M.wide}px 92px;align-items:center;gap:10px;font-size:${M.small}px;line-height:1.35;white-space:nowrap} .gbar .r>span:first-child{text-align:right;opacity:.92} .gbar .r.main{font-size:${M.text}px}
.gbar .t{position:relative;height:${M.thin}px;border-radius:9px} .gbar .r.main .t{height:${M.main}px} .gbar .t.two{background:linear-gradient(90deg,${both})} .gbar .t.one{background:linear-gradient(90deg,${one})}
#tip:not(.off)~.gbar{bottom:calc(11vh + 116px)}.gbar u{position:absolute;top:-1px;bottom:-1px;width:11.2%;left:44.4%;border-radius:2px;background:${C[4]};box-shadow:0 0 7px 1px ${GLOW}99} .gbar .one u{left:0;border-radius:9px 2px 2px 9px} .gbar .hot u{box-shadow:0 0 12px 3px ${GLOW}}
.gbar i{position:absolute;top:-${M.over}px;bottom:-${M.over}px;width:${M.pin}px;margin-left:-${M.pin / 2}px;border-radius:2px;background:#fff;box-shadow:0 0 0 1.5px #14181c}
.gbar .so{text-align:center;font-size:${M.small}px} .gbar .so b{font-weight:700;margin-left:6px}
.gbar.bad{animation:gshake .28s linear infinite} @keyframes gshake{0%,100%{margin-left:0}25%{margin-left:-${M.shake}px}75%{margin-left:${M.shake}px}} @media (max-width:700px){.gbar{transform:translateX(-50%) scale(.85);transform-origin:50% 100%}}`;

export function makeGradeBar(parent = document.body) {
  const style = document.createElement('style'); style.textContent = CSS; document.head.append(style);
  const el = document.createElement('div'); el.className = 'gbar off'; const so = document.createElement('div'); so.className = 'so'; so.append('So far', document.createElement('b')); so.style.display = 'none'; el.append(so); parent.append(el);
  const rows = [0, 1, 2].map((i) => { const r = document.createElement('div'); r.className = i ? 'r' : 'r main'; r.innerHTML = '<span></span><div class="t"><u></u><i></i></div><span></span>'; el.append(r); return { r, name: r.children[0], bar: r.children[1], pin: r.querySelector('i'), word: r.children[2], text: '', step: -1, at: 9, kind: '' }; });
  let on = false, soStep = -1, worst = 0, t = 0, calm = 0;
  return {
    el, get on() { return on; },
    /** What it says now, for the checks: ['Plumb GOOD', ...]. */
    get text() { return on ? rows.filter((o) => !o.r.hidden).map((o) => `${o.name.textContent} ${o.word.textContent}`) : []; },
    update(dt, G) {
      const L = G?.live, now = !!L?.length; if (now !== on) { on = now; el.classList.toggle('off', !on); if (!on) { el.classList.remove('bad'); worst = 0; } } if (!on) return;
      rows.forEach((o, i) => {
        const v = L[i]; if (o.r.hidden === !!v) o.r.hidden = !v; if (!v) return; const kind = v.one ? 't one' : 't two'; if (kind !== o.kind) { o.kind = kind; o.bar.className = kind; o.at = 9; }
        if (v.name !== o.text) { o.text = v.name; o.name.textContent = v.name; } const s = v.fill && v.at < 0 && v.step < 2 ? -2 : v.step; if (s !== o.step) { o.step = s; o.word.textContent = s < 0 ? 'Keep going' : GRADES[s].word; o.word.style.color = s < 0 ? '#ffffff' : WORD_TONE[s]; o.r.classList.toggle('hot', s === PERFECT); }      // filling up or pulling tight: not wrong yet, only not there yet
        const at = o.at === 9 ? v.at : o.at + (v.at - o.at) * Math.min(1, dt * 22); if (Math.abs(at - o.at) > 0.002) { o.at = at; o.pin.style.left = `${(v.one ? at : 0.5 + at / 2) * 100}%`; }
      });
      calm = L.some((v) => v.step >= 0 && v.step <= 1 && !v.calm && !(v.fill && v.at < 0)) ? 0.4 : calm - dt; const s = G.sofar == null || calm > 0 ? -1 : stepOf(G.sofar);      // while a bar reads BAD, the bar is what you look at: no word that says otherwise
 if (s !== soStep) { soStep = s; so.style.display = s < 0 ? 'none' : ''; if (s >= 0) { so.lastChild.textContent = GRADES[s].word; so.lastChild.style.color = WORD_TONE[s]; } }
      t = L[0].step <= 1 && !L[0].calm && rows[0].step >= 0 ? t + dt : 0; const w = t > 0.15 ? 1 : 0; if (w !== worst) { worst = w; el.classList.toggle('bad', !!w); }      // it shakes while the main thing is going wrong
    },
    dispose() { el.remove(); style.remove(); },
  };
}

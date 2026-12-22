// fence/gradebar.js — the live scale on screen while you dig, plumb, level, roll or pull: a bar in the five colours of
// fence/grade.js with a marker on it, and the word for where the marker is. Reads the pass, changes nothing.
//   const bar = makeGradeBar(); bar.update(dt, pass?.guide?.()) every frame
// guide().live: up to three rows from grade.js row() or rowQ(). guide().sofar: what the whole thing would be worth if it ended now.
import { GRADES, stepOf } from './grade.js';

const C = GRADES.map((g) => g.color), cut = [11.1, 33.3, 55.5, 77.7, 100], one = cut.map((e, i) => `${C[4 - i]} ${i ? cut[i - 1] : 0}% ${e}%`).join(','), ends = [0, 11.1, 22.2, 33.3, 44.4, 55.6, 66.7, 77.8, 88.9, 100], both = [0, 1, 2, 3, 4, 3, 2, 1, 0].map((k, i) => `${C[k]} ${ends[i]}% ${ends[i + 1]}%`).join(',');
const CSS = `.gbar{position:fixed;left:50%;bottom:calc(11vh + 92px);transform:translateX(-50%);pointer-events:none;transition:opacity .2s;display:grid;gap:5px;padding:8px 14px 9px;border-radius:13px;background:rgba(18,22,26,.62);font-weight:800}
.gbar .r{display:grid;grid-template-columns:104px 250px 128px;align-items:center;gap:12px;font-size:16px;white-space:nowrap} .gbar .r>span:first-child{text-align:right;font-weight:700}
.gbar .t{position:relative;height:13px;border-radius:7px} .gbar .r.main .t{height:20px;border-radius:10px} .gbar .r.main{font-size:19px} .gbar .t.two{background:linear-gradient(90deg,${both})} .gbar .t.one{background:linear-gradient(90deg,${one})}
.gbar i{position:absolute;top:-5px;bottom:-5px;width:6px;margin-left:-3px;border-radius:3px;background:#fff;box-shadow:0 0 0 2.5px #14181c}
.gbar .so{text-align:center;font-size:15px;font-weight:700;margin-bottom:1px} .gbar .so b{font-weight:900;font-size:17px;margin-left:7px}
.gbar.bad{animation:gshake .28s linear infinite} @keyframes gshake{0%,100%{margin-left:0}25%{margin-left:-3px}75%{margin-left:3px}} @media (max-width:700px){.gbar{transform:translateX(-50%) scale(.72);transform-origin:50% 100%}}`;

export function makeGradeBar(parent = document.body) {
  const style = document.createElement('style'); style.textContent = CSS; document.head.append(style);
  const el = document.createElement('div'); el.className = 'gbar off'; const so = document.createElement('div'); so.className = 'so'; so.append('So far', document.createElement('b')); so.style.display = 'none'; el.append(so); parent.append(el);
  const rows = [0, 1, 2].map((i) => { const r = document.createElement('div'); r.className = i ? 'r' : 'r main'; r.innerHTML = '<span></span><div class="t"><i></i></div><span></span>'; el.append(r); return { r, name: r.children[0], bar: r.children[1], pin: r.querySelector('i'), word: r.children[2], text: '', step: -1, at: 9, kind: '' }; });
  let on = false, soStep = -1, worst = 0, t = 0, calm = 0;
  return {
    el, get on() { return on; },
    /** What it says now, for the checks: ['Plumb GOOD', ...]. */
    get text() { return on ? rows.filter((o) => !o.r.hidden).map((o) => `${o.name.textContent} ${o.word.textContent}`) : []; },
    update(dt, G) {
      const L = G?.live, now = !!L?.length; if (now !== on) { on = now; el.classList.toggle('off', !on); if (!on) { el.classList.remove('bad'); worst = 0; } } if (!on) return;
      rows.forEach((o, i) => {
        const v = L[i]; if (o.r.hidden === !!v) o.r.hidden = !v; if (!v) return; const kind = v.one ? 't one' : 't two'; if (kind !== o.kind) { o.kind = kind; o.bar.className = kind; o.at = 9; }
        if (v.name !== o.text) { o.text = v.name; o.name.textContent = v.name; } const s = v.fill && v.at < 0 && v.step < 2 ? -2 : v.step; if (s !== o.step) { o.step = s; o.word.textContent = s < 0 ? 'Keep going' : GRADES[s].word; o.word.style.color = s < 0 ? '#ffffff' : GRADES[s].color; }      // filling up or pulling tight: not wrong yet, only not there yet
        const at = o.at === 9 ? v.at : o.at + (v.at - o.at) * Math.min(1, dt * 22); if (Math.abs(at - o.at) > 0.002) { o.at = at; o.pin.style.left = `${(v.one ? at : 0.5 + at / 2) * 100}%`; }
      });
      calm = L.some((v) => v.step >= 0 && v.step <= 1 && !v.calm && !(v.fill && v.at < 0)) ? 0.4 : calm - dt; const s = G.sofar == null || calm > 0 ? -1 : stepOf(G.sofar);      // while a bar reads BAD, the bar is what you look at: no word that says otherwise
 if (s !== soStep) { soStep = s; so.style.display = s < 0 ? 'none' : ''; if (s >= 0) { so.lastChild.textContent = GRADES[s].word; so.lastChild.style.color = GRADES[s].color; } }
      t = L[0].step <= 1 && !L[0].calm && rows[0].step >= 0 ? t + dt : 0; const w = t > 0.15 ? 1 : 0; if (w !== worst) { worst = w; el.classList.toggle('bad', !!w); }      // it shakes while the main thing is going wrong
    },
    dispose() { el.remove(); style.remove(); },
  };
}

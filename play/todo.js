// play/todo.js — what to do next: a short quiet list, the next thing first. The line at the bottom of the screen is then free for what is going on
// right now and what the keys in his hands do.
//
//   const todo = makeTodo({ yard }); document.body.append(todo.el);  const { now, next } = split(h) takes a line of help apart
//   todo.update(dt, { next, loud, first, pass, on }) every frame.   next: the sentence that split() took out of the bottom line, '' for none.
//   list: these lines instead of the work (loading at the shop, play/shopload.js).
//   first: what has to happen before any fence work ("Take the skid steer off the trailer").   on: show it at all.   todo.retarget(yard): Career
// It only suggests. Under the next thing stands what else can be done now, on which side, and then what comes after that.
// Everybody has a list of his own: what somebody else is already at is not on it, however many of them there are.
import { COL } from '../duo/order.js';

// It hangs under the money and the clock (#purse, index.html). The messages (#say) keep clear of it: between it and the plan of the fence where there is room, under both of them on a narrow tall screen.
const MOST = 3, CSS = `#todo{position:fixed;right:24px;top:80px;padding:6px 11px 7px;border-radius:12px;background:rgba(18,22,26,.74);width:max-content;max-width:min(305px,max(192px,calc(50vw - 240px)));box-sizing:border-box;font-size:13px;font-weight:600;line-height:1.3;text-shadow:none;transition:opacity .3s;pointer-events:none}
#todo div{color:rgba(255,255,255,.72);padding:1.5px 0} #todo div:first-child{color:#fff;font-size:14px;font-weight:700} #todo div.loud:first-child{color:#ffd84a}
@media (max-width:700px),(max-height:520px){#todo{max-width:192px;padding:4px 9px 5px;font-size:12px} #todo div:first-child{font-size:12.5px} #todo div:nth-child(n+3){display:none}}
@media (max-width:900px) and (min-height:521px){#say{top:37vh}} @media (max-width:460px){#todo{right:14px;max-width:calc(100vw - 236px)}}
@media (max-height:520px){#say{font-size:20px;line-height:1.25;max-width:calc(100vw - 448px)}} @media (max-height:350px){#todo{right:104px}} @media (max-height:350px),(max-width:640px) and (max-height:520px){#say{top:204px;font-size:16px;max-width:330px}}`;
const up = (w) => w && w[0].toUpperCase() + w.slice(1), key = (s) => /<b>|<i><|<u></.test(s);
/** These say what is going on, not what to do: they stay at the bottom. */
const NOW = /^(You are |You have |Riding |Hang on|Hold on|Skipping|Pull!|Hold it |It takes |This box |None of |No more |Nothing to dig|Last bit|Piled high|Put that down)|on the forks|is bringing|took over|has the last spot|^\S+ (is|are) \w+ing(?!.*Meet)/;
/** The same thing in the words of a list: short, and it begins with what to do. */
const plain = (s) => up(s.replace(/^Next(, if you like)?: /, '').replace(/^You could dig next\. The (.+) is over there/, 'Get on the $1 and dig the holes').replace(/^You need (?=the )/, 'Get ').replace(/^(.+?) next: grab some /i, (_, w) => `Grab some ${w.toLowerCase()} `).replace(/^(.+?) next: grab it /i, (_, w) => `Grab the ${w.toLowerCase()} `)
  .replace(/^(Posts|Concrete|Pipe|Mesh|Panels|Gate|The gate): (to|into) the /i, (_, w, t) => `Take the ${w.toLowerCase().replace('the ', '')} ${t} the `).replace(/^(?=(\d+ \w+|A \w+|The \w+) to )/, 'Take ').replace(/^Take (A|The) /, (w) => `Take ${w.slice(5).toLowerCase()}`).replace(/^(To|Into) the /, (w) => `Take it ${w.toLowerCase()}`).trim());

/** One line of help, taken apart. now: what is going on and every part with a key in it. next: what to do, '' when it says nothing about that. */
export function split(h) {
  const now = [], next = []; for (let s of (h || '').split(' &nbsp; ')) { if (!s.trim()) continue; const pile = /^Piled high! (?=\S)/.exec(s); if (pile) { now.push('Piled high!'); s = s.slice(pile[0].length); } (key(s) || NOW.test(s) ? now : next).push(s); }
  return { now: now.join(' &nbsp; '), next: plain(next.join('. ')) };
}

/** The work itself, in the order it goes: [{ kind, name, text }]. pass: what he is doing already. */
export function steps(yard, pass = null) {
  if (yard.up) { const w = yard.hand?.line(); return w ? [{ kind: 'told', name: w, text: w }] : []; }      // all of it is up: one line is left, and it stays while he has a tool or a piece in his hands (play/handover.js)
  const B = yard.build, bd = B.bd; if (!bd || !B.tasks) return []; const name = (q) => (q.kind === 'dig' && !B.hands ? 'Dig the holes' : q.kind === 'bag' ? 'Put the sandbags and braces on' : B.sayOf?.(q) || COL[q.kind]), seen = new Set(), now = new Map(), later = [];
  for (const q of B.tasks) {
    if (q.kind === 'scrap') continue; const c = COL[q.kind], C = bd.rows[q.side.i]?.cells[c]; if (!C || C.s === 'done' || C.s === 'his' || B.done1?.(q)) continue; const at = `${c} ${q.side.i}`; if (seen.has(at)) continue; seen.add(at);      // where one box stands for a few steps, the first of them that is left
    if (pass && pass.kind === q.kind && pass.side === q.side && q.kind !== 'dig') continue; const n = name(q);
    if (C.s === 'now') { if (!now.has(n)) now.set(n, { kind: q.kind, all: 0, on: [] }); now.get(n).on.push(q.side.i + 1); } else if (!later.some((o) => o.text === n)) later.push({ kind: q.kind, name: n, text: n });
  }
  const plan = B.plan && name(B.plan), out = [...now].map(([n, o]) => { const s = [...new Set(o.on)]; return { kind: o.kind, name: n, text: `${n}, ${s.length > 1 && s.length === yard.fence.sides.length ? 'any side' : s.length > 5 ? `${s.length} sides` : `side ${s.join(', ').replace(/, (\d+)$/, ' or $1')}`}` }; });
  out.sort((a, b) => (b.name === plan) - (a.name === plan)); return [...out, ...later.filter((o) => !now.has(o.text))];
}

export function makeTodo({ yard }) {
  if (!document.getElementById('todocss')) { const s = document.createElement('style'); s.id = 'todocss'; s.textContent = CSS; document.head.append(s); }
  const el = document.createElement('div'); el.id = 'todo'; el.className = 'off'; let t = 0, was = '', html = '', L = [];
  return {
    el, retarget(Y) { yard = Y; was = html = ''; t = 0; }, get lines() { return L; },
    update(dt, { next = '', loud = false, first = '', pass = null, on = true, list = null }) {
      const k = `${on}|${next}|${loud}|${first}|${list || ''}`; if ((t -= dt) > 0 && k === was) return; t = 0.25; was = k;      // a new sentence at once, the rest four times a second
      if (first && /dig the holes/i.test(next)) next = '';      // it has to be off the trailer before that
      L = []; const add = (s) => { const w = s && s.split(/[,.]/)[0]; if (s && L.length < MOST && !L.some((o) => o.split(/[,.]/)[0] === w)) L.push(s); };
      if (list) L = list; else if (on) { const lead = first && /post|hole/i.test(next); add(lead ? first : next); add(lead ? next : first); /* the machine comes off the trailer before it drives a post */ for (const o of steps(yard, pass)) if (!next.toLowerCase().includes(o.name.toLowerCase())) add(o.text); if (yard.up) add(yard.hand?.extra?.()); }
      const h = L.map((s, i) => `<div${loud && next && !i ? ' class="loud"' : ''}>${s}</div>`).join(''); if (h && h !== html) el.innerHTML = html = h; el.classList.toggle('off', !h);
    },
  };
}

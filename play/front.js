// play/front.js: the front menu. One question on a screen, big buttons, and Back on every one of them: exactly one screen back, with everything still as he left it.
// It lives in friend.html (duo/shell.js), which is the front door of the game: index.html without anything asked for goes there. No three.js here, so it is up at once.
//
//   const M = makeScreens({ card, out, hide });      card(html): puts a sheet up. out(): what the way back is called on the first screen, '' when there is none. hide(): that way.
//   M.set([a, b, c])   the screens he came through, the last one is up.  M.go(f)  the next one.  M.swap(f)  another one in its place.  M.back()  M.draw()  M.to(f)  back to that one, or it takes this one's place
//   A screen is a function that draws itself with M.sheet({ step, h, help, body, small, go }): one line of help at the most.
//   makeSolo({ M, ... })   Play alone, and Controls and settings. The screens for friends are in duo/shell.js.
const $ = (id) => document.getElementById(id), store = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* private window */ } return null; };

export function makeScreens({ card, out = () => '', hide = () => {} }) {
  let S = [];
  const M = {
    get top() { return S.at(-1) || null; }, get deep() { return S.length; }, has: (f) => S.includes(f), clear() { S = []; },
    draw() { M.top?.(); }, set(L) { S = [...L]; M.draw(); }, go(f) { S.push(f); M.draw(); }, swap(f) { S.pop(); S.push(f); M.draw(); }, to(f) { const i = S.lastIndexOf(f); if (i < 0) return M.swap(f); S.length = i + 1; M.draw(); },
    back() { if (S.length > 1) { S.pop(); M.draw(); } else if (out()) hide(); },
    /** go: { say, id, do, quiet }, the big button at the bottom; quiet: not the orange one, something else on the screen comes first. body: whatever is between. at: the id of what is lit first. */
    sheet({ step = '', h = '', title = false, help = '', body = '', go = null, at = '', back = 'Back' }) {
      const way = S.length > 1 ? `<button class="back" id="back1" data-back>${back}</button>` : out() ? `<button class="back" id="close" data-back>${out()}</button>` : '';
      card(`${title ? '<h1 class="name">POST HASTE</h1>' : ''}${step ? `<span class="step">${step}</span>` : ''}${h ? `<h2>${h}</h2>` : ''}${help ? `<p class="help">${help}</p>` : ''}${body}${way || go ? `<div class="nav">${way || '<span></span>'}${go ? `<button class="${go.quiet ? 'on' : 'go'}" id="${go.id || 'go1'}">${go.say}</button>` : ''}</div>` : ''}`);
      if ($('back1')) $('back1').onclick = M.back; if (way && $('close')) $('close').onclick = hide; if (go) $(go.id || 'go1').onclick = go.do; const e = $(at) || (go && $(go.id || 'go1')) || $('c0'); e?.focus({ preventScroll: true });
    },
    /** Big buttons to choose from: [{ say, note, do, on }]. The one that was chosen before is blue, and lit when he comes back. */
    picks: (L, cls = '') => `<div class="picks ${cls}">${L.map((q, i) => `<button class="big${q.on ? ' on' : ''}" id="c${i}">${q.say}${q.note ? `<small>${q.note}</small>` : ''}</button>`).join('')}</div>`,
    wire(L) { L.forEach((q, i) => { $(`c${i}`).onclick = q.do; }); }, lit: (L) => `c${Math.max(0, L.findIndex((q) => q.on))}`,
    /** A question with only big buttons under it. */
    ask(o, L, cls) { M.sheet({ ...o, body: M.picks(L, cls) + (o.body || ''), at: o.at || M.lit(L) }); M.wire(L); },
  };
  return M;
}

/** What ?kind=, ?shape= and ?old= can ask for (gen/project.js). The first one leaves it to the game. */
export const FENCES = [['Surprise me', 'Whatever the next yard needs', {}], ['Chain link', 'Posts, pipe and mesh', { kind: 'chain' }], ['Wood', 'Privacy or picket', { kind: 'wood' }], ['Pool fence', 'Black metal panels', { shape: 'pool' }], ['Farm fence', 'Wire round a field', { shape: 'farm' }], ['Temp fence', 'Panels on feet', { shape: 'temp' }], ['Big slide gate', 'A works yard, barbed wire', { shape: 'slidegate' }], ['Tall backstop', 'A ball diamond, 24 ft high', { shape: 'tallstop' }], ['Tear out and replace', 'The old fence goes first', { old: 'chain' }]];
/** The same three as in play/crew.js, which this page does not load. */
export const WILD = [['calm', 'Calm', 'Nobody falls over'], ['some', 'Some', 'People trip and tumble now and then'], ['full', 'Full Mayhem', 'Pipes swing, people fly']];
const KEYS = ['kind', 'shape', 'old'], CO = 'ph3d.career';
/** The saved company in a few words, or null. */
export function company() { try { const c = JSON.parse(store(CO) || 'null'); return c && Number.isInteger(c.seed) ? { day: Math.max(1, c.day | 0), money: Math.round(Number(c.money) || 0) } : null; } catch { return null; } }

export function makeSolo({ M, Q, leave = (url) => { location.href = url; } }) {
  const had = new URLSearchParams(Q), given = Object.fromEntries(KEYS.filter((k) => had.get(k)).map((k) => [k, had.get(k)])); for (const k of ['four', 'long', 'lag', 'late', 'career', 'with']) had.delete(k);
  let kind = Math.max(0, FENCES.findIndex(([, , w]) => Object.keys(w).length && Object.entries(w).every(([k, v]) => given[k] === v))), told = false;
  const go = (more) => { const q = new URLSearchParams(had); for (const [k, v] of Object.entries(more)) if (v === null) q.delete(k); else q.set(k, v); leave(`index.html?${q}`); };
  const wild = () => WILD.find(([id]) => id === (Q.get('mayhem') || store('ph3d.mayhem'))) || WILD[1];
  const build = () => go({ ...(told ? { kind: null, shape: null, old: null, ...FENCES[kind][2] } : {}), mayhem: Q.get('mayhem'), go: 1 }), career = () => go({ career: 1, seed: null, at: null, kind: null, shape: null, old: null });
  const solo = () => M.ask({ h: 'Play alone' }, [{ say: 'Quick Build', note: 'Build one fence, right now', do: () => M.go(fence) }, { say: 'Career', note: 'Run your own fence company, day after day', do: () => (company() ? M.go(carry) : career()) }]);
  const fence = () => M.ask({ step: 'Step 1 of 2', h: 'Which fence?' }, FENCES.map(([say, note], i) => ({ say, note, on: i === kind, do: () => { kind = i; told = true; M.go(level); } })), 'three');
  const level = () => M.ask({ step: 'Step 2 of 2', h: 'How wild should it get?', at: 'go1', go: { say: 'Start', do: build } }, WILD.map(([id, say, note]) => ({ say, note, on: id === wild()[0], do: () => { store('ph3d.mayhem', id); Q.delete('mayhem'); M.draw(); } })), 'three');
  const carry = () => { const c = company(); if (!c) return career(); M.ask({ h: 'Career' }, [{ say: 'Carry on', note: `Day ${c.day}, $${c.money.toLocaleString('en-CA')} in the company`, do: career }, { say: 'New company', note: 'Start again on day 1, with nothing', do: () => M.go(sure) }]); };
  const sure = () => { const c = company(); M.sheet({ h: 'Start a new company?', help: `Your company on day ${c?.day || 1} is replaced.`, at: 'back1', go: { say: 'Yes, start again', do: () => { store(`${CO}.old`, store(CO) || ''); store(CO, null); career(); } } }); };
  /** Sound and picture, and what the keys and buttons do. */
  const set = () => {
    const quiet = store('ph3d.mute') === '1', low = store('ph3d.gfx') === 'low', L = [{ say: `Sound: ${quiet ? 'off' : 'on'}`, do: () => { store('ph3d.mute', quiet ? '0' : '1'); M.draw(); $('c0').focus(); } }, { say: `Graphics: ${low ? 'low' : 'high'}`, note: 'Low if the game is slow', do: () => { store('ph3d.gfx', low ? 'high' : 'low'); M.draw(); $('c1').focus(); } }];
    M.ask({ h: 'Controls and settings', body: `<table class="keys"><tr><th></th><th>Keyboard</th><th>PS4</th></tr>${[['Walk, drive', 'W A S D', 'Left stick'], ['Look round', 'Mouse', 'Right stick'], ['Work', 'Space', 'Cross'], ['Pick up, get in, get out', 'E', 'Triangle'], ['Run', 'Shift', 'Circle'], ['Jump, climb', 'V', 'R2'], ['Honk, wave', 'H', 'D-pad up'], ['Menu, skip the drive', 'Esc, hold Enter', 'Options']].map((r) => `<tr>${r.map((t) => `<td>${t}</td>`).join('')}</tr>`).join('')}</table>` }, L, 'two');
  };
  return { solo, set, fence, level, carry };
}

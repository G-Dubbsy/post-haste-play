// play/keys.js — what a key is called on the screen. Everything in the game names the key of the keyboard (<b>E</b>, <b>hold Space</b>, "Press Space to ..."). While a
// controller is in use, this turns each of those into the button that does the same thing, drawn as it looks on that controller. A key or the mouse, and the keys are back.
//
//   watchKeys(input);      once for a page. From then on every new word on the page is looked at, so nothing else has to know about controllers.
//   dress(el);             right now, for a label that is measured straight after it is filled in (play/pick.js, play/aim.js)
//   padName('E');          in words, for a test: 'Triangle', 'Y', or '' when no button does it
//
// KEYS says which button does what a key does. It only says it: what the buttons really do is in actors/input.js and play/drive.js. A key that no button does stays a key
// ("N key"). Every player looks at a page of his own, with a device of his own, so this holds for any number of them.

const PS = ['Cross', 'Circle', 'Square', 'Triangle', 'L1', 'R1', 'L2', 'R2', 'Share', 'Options', 'L3', 'R3', 'D-pad up', 'D-pad down', 'D-pad left', 'D-pad right'];
const XB = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'Back', 'Start', 'LS', 'RS', ...PS.slice(12)];
/** The number of the button, or a stick (l, r) and the ways it is pushed, or two buttons one after the other (b). */
const KEYS = { Space: 0, E: 3, Q: 2, R: 4, V: 7, Shift: 1, Enter: 9, H: 12, C: 11, B: 8, N: 8, M: 9, G: 9, wheel: 15, WASD: 'l:udlr', mouse: 'r:udlr', 'A D': 'l:lr', 'A/D': 'l:lr', 'A, D': 'b:45', 'W S': 'l:ud', A: 'l:l', D: 'l:r', W: 'l:u', S: 'l:d' };
/** No button does these: they stay a key, and say so. Esc lets go of the mouse, and nobody with a controller holds one. M and G are on the small menu of Options (play/padcard.js). */
const ONLY = { Esc: 'Esc key' };
/** Keys that stand in the middle of a sentence. $: the words round them stay. In a list you go through, Q and R are the two buttons on top. */
const SAID = [[/\bQ and R choose\b/, [4, ' and ', 5, ' choose']], [/\bE takes one\b/, [3, ' takes one']], [/\bClick the picture to look around with the mouse\b/, ['Look around with ', 'r:udlr']], [/\b(Press|press|Hold|hold|Tap|tap) (Space|Enter|Shift|E|Q|R|V|H|C|B|N|M|G)\b/, null], [/\bG sets it back\b/, [9, ' sets it back']], [/\bSpace sets\b/, [0, ' sets']], [/\b(with|board,|her!|high:|low:) (Space|E|S|W|B)\b/, null]];
const MAY = /\b(Space|Enter|Shift|the picture|(?:[Pp]ress|[Hh]old|[Tt]ap) [A-Z]|Q and R|E takes|G sets|(?:with|board,|her!|high:|low:) [ESWB])\b/;

const CSS = `.pb{display:inline-block!important;min-width:0!important;padding:0!important;background:none!important;color:inherit!important;text-shadow:none;white-space:nowrap;vertical-align:baseline} .pb svg{display:inline-block;height:1.3em;width:auto;vertical-align:-.3em;overflow:visible}
.pb u{display:inline-block;text-decoration:none;font-weight:800;font-size:.8em;line-height:1.35;padding:0 .5em;border-radius:.45em;background:#1c2126;color:#fff;box-shadow:0 0 0 1.5px rgba(255,255,255,.75);vertical-align:.08em} .pb s{text-decoration:none;margin-right:.35em}`;
const DARK = '#1c2126', RIM = 'stroke="#fff" stroke-opacity=".75" stroke-width="1.4"', svg = (w, s) => `<svg viewBox="0 0 ${w} 24">${s}</svg>`, disc = (s) => svg(24, `<circle cx="12" cy="12" r="11" fill="${DARK}" ${RIM}/>${s}`);
const line = (color, d) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>`, letter = (t, color, x = 12, size = 15) => `<text x="${x}" y="12.4" fill="${color}" font-size="${size}" font-weight="800" text-anchor="middle" dominant-baseline="central">${t}</text>`;
const FACE = [line('#8fb4ff', 'M7.5 7.5l9 9M16.5 7.5l-9 9'), line('#ff7d78', 'M12 6.6a5.4 5.4 0 1 0 .01 0z'), line('#f59bd3', 'M7.3 7.3h9.4v9.4h-9.4z'), line('#5fdcae', 'M12 5.8l5.9 10.1H6.1z')], ABXY = [['A', '#7fe07a'], ['B', '#ff7d78'], ['X', '#8fb4ff'], ['Y', '#ffd75e']];
/** The arrows beside a stick, or the arms of the d-pad: the ones that count are lit. */
const WAY = { u: 'M18-1.5l4.2 4.7h-8.4z', d: 'M18 25.5l4.2-4.7h-8.4z', l: 'M.5 12l6.5-5.5v11z', r: 'M35.5 12L29 6.5v11z' }, ARM = { u: 'M9 1.5h6V9H9z', d: 'M9 15h6v7.5H9z', l: 'M1.5 9H9v6H1.5z', r: 'M15 9h7.5v6H15z' }, LIT = '#ffc04a';
const stick = (side, ways) => svg(36, `<circle cx="18" cy="12" r="${/[ud]/.test(ways) ? 7.4 : 9.4}" fill="${DARK}" ${RIM}/>${letter(side.toUpperCase(), '#fff', 18, 11)}${[...ways].map((w) => `<path d="${WAY[w]}" fill="${LIT}" stroke="${DARK}" stroke-width="1.1" stroke-linejoin="round"/>`).join('')}`);
const cross = (way) => svg(24, `<path d="M8 1h8v7h7v8h-7v7H8v-7H1V8h7z" fill="${DARK}" ${RIM} stroke-linejoin="round"/><path d="${ARM[way]}" fill="${LIT}"/>`);
const WAYS = { u: 'up', d: 'down', l: 'left', r: 'right' };

let IN = null, now = '', eye = null;      // now: 'ps', 'xb', or '' for the keys
/** Which names go with this controller: by what the browser calls it. */
export const padKind = (id = '') => (/054c|DualShock|DualSense|Wireless Controller/i.test(id) && !/xbox/i.test(id) ? 'ps' : 'xb');
const nameOf = (b, k) => (b[0] === 'b' ? [...b.slice(2)].map((n) => nameOf(+n, k)).join(' then ') : typeof b === 'number' ? (k === 'ps' ? PS : XB)[b] : `${b[0] === 'l' ? 'Left' : 'Right'} stick${b.length > 5 ? '' : ` ${[...b.slice(2)].map((w) => WAYS[w]).join(' or ')}`}`);
const draw = (b, k) => (b[0] === 'b' ? [...b.slice(2)].map((n) => draw(+n, k)).join(' ') : typeof b === 'string' ? stick(b[0], b.slice(2)) : b < 4 ? disc(k === 'ps' ? FACE[b] : letter(...ABXY[b])) : b > 11 ? cross('udlr'[b - 12]) : `<u>${nameOf(b, k)}</u>`);
/** One button by its number, drawn as it looks on a ps or an xb controller, inside a <b class="pb">. padStyle(): its looks, on a page that has no watchKeys. */
export const padGlyph = (b, k) => draw(b, k);
let styled = false; export function padStyle() { if (styled) return; styled = true; const s = document.createElement('style'); s.textContent = CSS; document.head.append(s); }
export const padName = (key, k = now || 'ps') => (key in KEYS ? nameOf(KEYS[key], k) : '');

const button = (b) => { const e = document.createElement('b'); e.className = 'pb'; paint(e, b); return e; };
function paint(e, b, hold = '') { e.classList.add('pb'); e.dataset.pad = hold + nameOf(b, now); e.setAttribute('aria-label', e.dataset.pad); e.innerHTML = (hold ? '<s>hold</s>' : '') + draw(b, now); }
/** <b>E</b>, <b>hold Space</b>: the name of a key and nothing else in it. A and D side by side are one stick, left and right. */
function cap(e) {
  if (e.dataset.key !== undefined) return; const n = e.nextSibling?.nodeType === 3 && !e.nextSibling.data.trim() ? e.nextSibling.nextSibling : e.nextSibling, two = n?.nodeName === 'B' && `${e.textContent} ${n.textContent}`;
  if (two === 'A D' || two === 'W S') { e.dataset.key = e.textContent; n.dataset.key = n.textContent; n.hidden = true; paint(e, KEYS[two]); return; }
  const was = e.dataset.key ?? e.textContent, [, hold = '', k] = /^(hold )?(.+)$/.exec(was) || []; if (!k || !(Object.hasOwn(KEYS, k) || Object.hasOwn(ONLY, k))) return;
  e.dataset.key = was; if (Object.hasOwn(KEYS, k)) paint(e, KEYS[k], hold); else { bare(e); e.textContent = hold + ONLY[k]; }
}
const bare = (e) => { e.classList.remove('pb'); if (!e.classList.length) e.removeAttribute('class'); delete e.dataset.pad; e.removeAttribute('aria-label'); };
/** A sentence with a key in it: that part goes into a <span> that remembers the words. */
function said(t) {
  const s = t.data; if (!MAY.test(s)) return; const out = []; let i = 0;
  for (;;) { let m = null, to = null; for (const [re, w] of SAID) { const q = re.exec(s.slice(i)); if (q && (!m || q.index < m.index)) { m = q; to = w; } } if (!m) break; const e = document.createElement('span'); e.dataset.said = m[0]; for (const p of to || [`${m[1]} `, KEYS[m[2]]]) e.append(typeof p === 'number' || /^[lr]:/.test(p) ? button(p) : p); out.push(s.slice(i, i + m.index), e); i += m.index + m[0].length; }
  if (out.length) t.replaceWith(...out, s.slice(i));
}
/** What was written on the page before this call and not looked at yet comes first: else the last line would throw it away, and the key in it stayed a key (the line at the bottom, when a job's plate opens in the same picture). */
export function dress(root) {
  if (!now || !root) return; for (const m of eye?.takeRecords() || []) for (const n of m.addedNodes) if (n.isConnected) one(n); one(root); eye?.takeRecords();
}
function one(root) {
  if (root.nodeType === 3) { if (root.parentElement && !root.parentElement.closest('.pb,[data-key],[data-said],style,script,textarea')) said(root); return; } if (root.nodeType !== 1 || root.closest('.pb,[data-key],[data-said],style,script,svg')) return;
  if (root.tagName === 'B') cap(root); for (const e of root.querySelectorAll('b:not(.pb):not([data-key])')) cap(e);
  if (MAY.test(root.textContent)) { const W = document.createTreeWalker(root, 4), L = []; while (W.nextNode()) if (!W.currentNode.parentElement.closest('.pb,[data-key],[data-said],style,script,textarea')) L.push(W.currentNode); L.forEach(said); }
}
/** The keys back, every one of them, as they were written. */
function undress() { for (const e of document.querySelectorAll('b[data-key]')) { e.textContent = e.dataset.key; delete e.dataset.key; e.hidden = false; bare(e); } for (const e of document.querySelectorAll('[data-said]')) { const p = e.parentNode; e.replaceWith(e.dataset.said); p.normalize(); } eye?.takeRecords(); }
function turn() { const k = IN?.device === 'pad' ? padKind(IN.padId) : ''; if (k === now) return; if (now) undress(); now = k; dress(document.body); }

export function watchKeys(input) {
  IN = input; input.onDevice = turn; if (!eye) { padStyle(); eye = new MutationObserver((L) => { if (now) for (const m of L) for (const n of m.addedNodes) if (n.isConnected) dress(n); }); eye.observe(document.body, { childList: true, subtree: true }); } turn();
}

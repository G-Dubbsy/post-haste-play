// play/padcard.js: any card on the page, worked with a controller. No card has to know about it: it looks for the buttons that are on the card right now.
//
//   const P = makePadCard({ up, other });      up(): the element that holds the card, or null when none is up.      other(): is a card up that somebody else works (the page round the game)?
//   P(pad, dt)          every step, with the controller itself. True while a card is up: then nothing the controller does may reach the game (actors/input.js, api.card)
//   padMenu({ ... })    the small card on Options: sound, graphics, a friend
//
// Left stick or d-pad: to the next button that way. Cross: choose. Circle or Share: Back or Close. L1 and R1: the tabs of the shop, on every other card the button before and after.
// Right stick: a long card up and down. A button that is still held down when a card comes up does nothing on it. A page has one controller and one player, however many play.
import { padGlyph, padKind, padStyle } from './keys.js';

const ALL = 'button,a[href],input,textarea,select,[data-pin]', FIRST = 0.36, NEXT = 0.13, { abs, max, min, hypot } = Math;
const seen = (e) => !e.disabled && e.offsetParent !== null, listOf = (c) => [...c.querySelectorAll(ALL)].filter(seen);
/** A pin of the map (play/townmap.js) is a part of a picture, and those have no click() of their own. */
const press = (e) => (e.click ? e.click() : e.dispatchEvent(new MouseEvent('click', { bubbles: true })));
/** The way out of a card, wherever it is on it. */
const backOf = (c) => [...c.querySelectorAll('.stay,#close,[data-back]')].find(seen) || null;
/** The nearest one that way: straight on counts more than off to the side. dx, dy: -1, 0 or 1. */
export function nextOf(from, L, dx, dy) {
  const mid = (r) => [(r.left + r.right) / 2, (r.top + r.bottom) / 2], [x, y] = mid(from), gap = (a0, a1, b0, b1) => max(0, b0 - a1, a0 - b1); let best = null, bd = 1e9;
  for (const o of L) { const r = o.r, [u, v] = mid(r), on = dx ? (u - x) * dx : (v - y) * dy; if (on < 6 || (dx ? gap(from.top, from.bottom, r.top, r.bottom) > 0 : r.top < from.bottom - 4 && r.bottom > from.top + 4)) continue; const off = dx ? abs(v - y) : gap(from.left, from.right, r.left, r.right) * 2 + abs(u - x) * 0.25, d = on + off; if (d < bd) { bd = d; best = o; } }
  return best;
}

export function makePadCard({ up, other = () => false }) {
  let was = null, at = null, box = null, prev = [], way = '', wait = 0, mine = false, kind = '', bar = null, said = '';
  const lit = (e) => { if (at && at !== e) at.classList.remove('padon'); at = e; if (e) { e.classList.add('padon'); e.focus({ focusVisible: true, preventScroll: true }); e.scrollIntoView({ block: 'nearest' }); box = e.getBoundingClientRect(); if (e.dataset.pin) press(e); } };
  const off = () => { mine = false; at?.classList.remove('padon'); show(''); }; addEventListener('keydown', off, true); addEventListener('mousedown', off, true);
  function show(html) { if (html === said) return; said = html; if (!bar) { padStyle(); const s = document.createElement('style'); s.textContent = '#padbar{position:fixed;right:14px;bottom:12px;z-index:60;display:flex;gap:16px;padding:7px 16px;border-radius:12px;background:rgba(16,20,24,.82);color:#fff;font:600 15px/1.4 "Segoe UI",system-ui,sans-serif;pointer-events:none;white-space:nowrap} #padbar:empty{display:none} .padon{outline:4px solid #ffb02e!important;outline-offset:2px} g.padon{outline:none!important} g.padon rect{stroke:#ffb02e!important;stroke-width:5!important}'; document.head.append(s); bar = document.createElement('div'); bar.id = 'padbar'; document.body.append(bar); } bar.innerHTML = html; }
  /** What is lit: what he chose, or after the card was drawn again the same one or whatever is in its place. Nothing yet: the big button. */
  function current(c, L) {
    const a = document.activeElement; if (a && a !== at && L.includes(a)) lit(a); if (at && L.includes(at)) return at; if (!L.length) return null; let e = null;
    if (at && box) { const same = (o) => o.tagName === at.tagName && (o.id ? o.id === at.id : !at.id && Object.keys(at.dataset).length > 0 && JSON.stringify(o.dataset) === JSON.stringify(at.dataset)); e = L.find(same); if (!e && was === c) e = L.map((o) => { const r = o.getBoundingClientRect(); return [hypot(r.left - box.left, r.top - box.top), o]; }).sort((p, q) => p[0] - q[0])[0][1]; }
    lit(e || L.find((o) => o.matches('.go')) || L.find((o) => o.matches('.on')) || L[0]); return at;
  }
  const scroll = (c, v) => { for (let e = c.querySelector('.sheet') || c; e; e = e === c ? null : e.parentElement) if (e.scrollHeight > e.clientHeight + 2) { e.scrollTop += v; return; } };
  return function step(pad, dt) {
    const now = pad.buttons.map((b) => !!b.pressed), hit = (i) => now[i] && !prev[i], any = now.some((v, i) => v && !prev[i]), ax = (i) => pad.axes[i] || 0, done = (v) => { prev = now; return v; };
    const big = document.getElementById('levelup'); if (big && (hit(0) || hit(1))) big.click();
    if (other()) { was = null; show(''); return done(true); } const c = up(); if (!c) { if (was) { was = null; at?.classList.remove('padon'); at = null; show(''); } return done(false); }
    if (was !== c) { was = c; at = null; way = ''; prev = now; if (mine) current(c, listOf(c)); }      // just up: what is held down now was meant for the game
    else if (any || max(abs(ax(0)), abs(ax(1)), abs(ax(3))) > 0.5) { mine = true; kind = padKind(pad.id); }
    if (!mine) return done(true); const L = listOf(c), e = current(c, L), tabs = [...c.querySelectorAll('[data-tab]')].filter(seen), out = backOf(c);
    const dx = now[15] || ax(0) > 0.55 ? 1 : now[14] || ax(0) < -0.55 ? -1 : 0, dy = dx && abs(ax(0)) >= abs(ax(1)) ? 0 : now[13] || ax(1) > 0.55 ? 1 : now[12] || ax(1) < -0.55 ? -1 : 0, w = dy ? `0,${dy}` : dx ? `${dx},0` : ''; let go = false;
    if (w !== way) { way = w; wait = FIRST; go = !!w; } else if (w && (wait -= dt) <= 0) { wait = NEXT; go = true; }
    if (go && e) { const n = nextOf(e.getBoundingClientRect(), L.filter((o) => o !== e).map((o) => ({ o, r: o.getBoundingClientRect() })), dy ? 0 : dx, dy); if (n) lit(n.o); else if (dy) scroll(c, dy * 90); }
    if (abs(ax(3)) > 0.2) scroll(c, ax(3) * 900 * dt);
    const by = hit(5) ? 1 : hit(4) ? -1 : 0; if (by) { const T = tabs.length ? tabs : L, i = T.indexOf(tabs.length ? T.find((t) => t.classList.contains('on')) : e), t = T[(i + by + T.length) % T.length]; if (t) { lit(t); if (tabs.length) t.click(); } }
    else if (hit(0)) { if (e && !e.matches('input,textarea')) { box = e.getBoundingClientRect(); press(e); } } else if (hit(1) || hit(8)) out?.click();
    const g = (b) => `<b class="pb">${padGlyph(b, kind)}</b>`; show(up() === c ? `<span>${g(0)} Choose</span>${out ? `<span>${g(1)} ${out.textContent.trim().length < 14 ? out.textContent.trim() : 'Close'}</span>` : ''}${tabs.length ? `<span>${g(4)} ${g(5)} Tabs</span>` : ''}` : ''); return done(true);
  };
}

/** The small card on Options. The game goes on behind it: with a friend in the yard nothing can stand still. rows(): [{ say, go }], asked again after every press. */
export function padMenu(rows) {
  let el = null; const close = () => { el?.remove(); el = null; };
  const draw = () => { el.innerHTML = `<div class="sheet"><h2>Menu</h2>${rows().map((r, i) => `<div class="row"><button class="pick" data-row="${i}">${r.say}</button></div>`).join('')}<div class="row"><button class="stay">Close</button></div><p class="keys"><b>WASD</b> move &nbsp; <b>mouse</b> look &nbsp; <b>Space</b> work &nbsp; <b>E</b> get in and out &nbsp; <b>Shift</b> run &nbsp; <b>V</b> jump, climb &nbsp; <b>H</b> honk, wave, call</p></div>`; el.querySelector('.stay').onclick = close; rows().forEach((r, i) => { el.querySelector(`[data-row="${i}"]`).onclick = () => { r.go(); if (r.close) close(); else if (el) draw(); }; }); };
  return { open() { if (el) return close(); el = document.createElement('div'); el.id = 'padmenu'; el.style.cssText = 'position:fixed;inset:0;display:grid;place-items:center;background:rgba(16,26,36,.35);z-index:31'; document.body.append(el); draw(); }, close, get el() { return el; } };
}

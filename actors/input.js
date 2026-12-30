// actors/input.js — keyboard + mouse, gamepad and touch become one plain object.
//
//   const input = createInput(canvasOrDiv);
//   each fixed step:  input.step(dt);   then read input.state
//   each drawn frame: const l = input.takeLook();   // { x, y } for the camera only, never lost, never doubled
//
// state = { mx, my, lookX, lookY, run, act, alt, use, honk, swap, device }
//   mx  -1..1, right is +        my  -1..1, forward is +
//   lookX, lookY  radians turned this step, right and up are +
//   act, alt, use, honk  { down, pressed, released, held }   held = seconds (stays readable on the release step)
// Keys: WASD / arrows, mouse to look (click the picture to grab it, Esc lets go), Space or left click = act,
// right click or Shift+Space = alt, E = use, Shift = run, H = honk.
//   choose  -1, 0 or 1: one step to the left or right in a list, once for each press. Q and R, on a pad LB and RB or the d-pad. Whoever has a list open reads it and then
//           takes alt and swap away, and runOnly (run without RB) for run. Never the walking keys: he walks with those, list or no list.
//   pad  -1, 0 or 1: the d-pad's left or right is down now (choose is the same press, once). For work he does standing still (the cut).
//   both  -1, 0 or 1: a key for left and one for right are down together, and this is the side pressed last (mx is 0 then). Only the cut reads it.
//   input.eye: C (pad: the right stick pressed in) is held: looking round is for the camera only, even where it steers something (the boom).
//   input.device: keys, pad or touch, whichever he touched last. input.padId: what the browser calls the controller. input.onDevice: called when either changes (play/keys.js).
//   input.card(pad, dt): set by play/main.js. True while a card is up: then the controller works the card (play/padcard.js) and none of it gets here, and a button that
//           is still down when the card goes does nothing until it was let go.  input.tap(button): Share went down, or Options was pressed and let go (held is "skip the drive").
//   leap: jump or climb (V, on a pad RT while he is on foot: input.foot, set by play/main.js, says so. Driving, RT is the gas).
// Pad: left stick, right stick, A act, X alt, Y use, B or L3 or RB run, RT gas, LT brake, d-pad up honk.

import { thePad } from '../shared/pads.js';      // the controller he uses, wherever it is in the browser's list

const BTN = ['act', 'alt', 'use', 'honk', 'swap', 'leap'];
const MOVE = { KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
const typing = (e) => { const t = e.target; return !!t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName || '') || t.isContentEditable); };

export function createInput(el, opts = {}) {
  const button = () => ({ down: false, pressed: false, released: false, held: 0 });
  const state = { mx: 0, my: 0, lookX: 0, lookY: 0, run: false, act: button(), alt: button(), use: button(), honk: button(), swap: button(), leap: button(), pad: 0, both: 0 };
  const raw = Object.fromEntries(BTN.map((b) => [b, { src: new Set(), taps: 0 }]));
  const keys = new Set(), tapped = new Set(), look = { x: 0, y: 0 }, stepLook = { x: 0, y: 0 };
  let chose = 0, padWas = 0; const stick = { x: 0, y: 0, run: false }; let device = 'keys', clean = [], padEye = false, padId = '', padDown = '', mute = false, optT = 0, told = 'keys', moved = 0, movedAt = 0, rtWas = false, side = 0;
  const api = { state, step, takeLook, turn, dispose, press, release, sens: 1, onDevice: null, foot: null, card: null, tap: null, get device() { return device; }, get padId() { return padId; }, get eye() { return keys.has('KeyC') || padEye; }, get locked() { return document.pointerLockElement === el; } };

  function press(b, src = 'code') { const r = raw[b]; if (!r.src.has(src)) { r.src.add(src); if (r.src.size === 1) r.taps++; } }
  function release(b, src = 'code') { raw[b].src.delete(src); }
  function turn(x, y) { look.x += x; look.y += y; stepLook.x += x; stepLook.y += y; }
  function takeLook() { const l = { x: look.x, y: look.y }; look.x = look.y = 0; return l; }
  const listen = (t, type, fn, o) => { t.addEventListener(type, fn, o); clean.push(() => t.removeEventListener(type, fn, o)); };

  // ── Keys ──
  listen(window, 'keydown', (e) => {
    if (typing(e) || e.ctrlKey || e.metaKey) return;
    if (MOVE[e.code] || e.code === 'Space') e.preventDefault();
    if (e.repeat) return;
    device = 'keys'; keys.add(e.code); tapped.add(e.code); side = MOVE[e.code]?.[0] || side;
    if (e.code === 'Space') press(e.shiftKey ? 'alt' : 'act', 'space');
    if (e.code === 'KeyQ') chose--; if (e.code === 'KeyR') chose++; if (e.code === 'KeyQ') press('alt', 'q'); if (e.code === 'KeyE') press('use', 'key'); if (e.code === 'KeyH') press('honk', 'key'); if (e.code === 'KeyR') press('swap', 'key'); if (e.code === 'KeyV') press('leap', 'key');
  });
  listen(window, 'keyup', (e) => {
    keys.delete(e.code);
    if (e.code === 'Space') { release('act', 'space'); release('alt', 'space'); }
    if (e.code === 'KeyQ') release('alt', 'q'); if (e.code === 'KeyE') release('use', 'key'); if (e.code === 'KeyH') release('honk', 'key'); if (e.code === 'KeyR') release('swap', 'key'); if (e.code === 'KeyV') release('leap', 'key');
  });
  const letGo = () => { keys.clear(); tapped.clear(); for (const b of BTN) raw[b].src.clear(); stick.x = stick.y = 0; stick.run = false; };
  listen(window, 'blur', letGo); listen(document, 'visibilitychange', () => { if (document.hidden) letGo(); });

  // ── Mouse ── the first click grabs the mouse; where that isn't allowed, drag to look instead
  let canLock = !!el.requestPointerLock && opts.lock !== false, dragging = false;
  listen(el, 'mousedown', (e) => {
    device = 'keys';
    if (canLock && !api.locked) { try { const p = el.requestPointerLock(); p?.catch?.(() => { canLock = false; }); } catch { canLock = false; } if (e.button === 0) { dragging = true; return; } }
    dragging = true; press(e.button === 2 ? 'alt' : 'act', 'mouse' + e.button);
  });
  listen(window, 'mouseup', (e) => { dragging = false; release('act', 'mouse' + e.button); release('alt', 'mouse' + e.button); });
  listen(window, 'mousemove', (e) => {
    if (device === 'pad') { const n = performance.now(); moved = (n - movedAt < 300 ? moved : 0) + Math.abs(e.movementX || 0) + Math.abs(e.movementY || 0); movedAt = n; if (moved > 24) { moved = 0; device = 'keys'; } }      // a real move of the mouse, not a desk that shakes
    if (!api.locked && !dragging) return;
    const dx = Math.max(-160, Math.min(160, e.movementX || 0)), dy = Math.max(-160, Math.min(160, e.movementY || 0)); // some browsers spike once on grab
    turn(dx * 0.0024 * api.sens, -dy * 0.0021 * api.sens);
  });
  listen(window, 'wheel', () => { if (device === 'pad') device = 'keys'; }, { passive: true });
  listen(el, 'contextmenu', (e) => e.preventDefault());

  // ── Touch ── left half: a stick wherever the thumb lands. Right half: drag to look. Buttons on top.
  let pad = null;
  function touchPad() {
    if (pad) return pad;
    const host = opts.host || el.parentElement || document.body, root = document.createElement('div');
    root.className = 'ph-touch';
    root.innerHTML = `<style>
      .ph-touch{position:absolute;inset:0;pointer-events:none;z-index:20;font:600 13px system-ui,sans-serif;color:#fff;user-select:none;-webkit-user-select:none;touch-action:none}
      .ph-touch .base{position:absolute;width:116px;height:116px;margin:-58px;border-radius:50%;background:rgba(20,24,28,.22);border:2px solid rgba(255,255,255,.35);opacity:0;transition:opacity .15s}
      .ph-touch .nub{position:absolute;left:50%;top:50%;width:50px;height:50px;margin:-25px;border-radius:50%;background:rgba(255,255,255,.75);box-shadow:0 2px 8px rgba(0,0,0,.3)}
      .ph-touch button{position:absolute;pointer-events:auto;border:2px solid rgba(255,255,255,.6);border-radius:50%;background:rgba(20,24,28,.38);color:#fff;font:inherit;padding:0;touch-action:none;-webkit-tap-highlight-color:transparent}
      .ph-touch button.on{background:rgba(255,160,40,.85)}
      .ph-touch .act{width:84px;height:84px;right:calc(22px + env(safe-area-inset-right));bottom:calc(30px + env(safe-area-inset-bottom));font-size:15px}
      .ph-touch .alt{width:58px;height:58px;right:calc(116px + env(safe-area-inset-right));bottom:calc(24px + env(safe-area-inset-bottom))}
      .ph-touch .use{width:58px;height:58px;right:calc(34px + env(safe-area-inset-right));bottom:calc(126px + env(safe-area-inset-bottom))}
      .ph-touch .leap{width:58px;height:58px;right:calc(104px + env(safe-area-inset-right));bottom:calc(98px + env(safe-area-inset-bottom))}
    </style><div class="base"><div class="nub"></div></div><button class="act" data-b="act">Work</button><button class="alt" data-b="alt">Alt</button><button class="use" data-b="use">In/Out</button><button class="leap" data-b="leap">Jump</button>`;
    host.appendChild(root); clean.push(() => root.remove());
    const base = root.querySelector('.base'), nub = root.querySelector('.nub');
    base.style.left = '84px'; base.style.bottom = '84px';
    for (const b of root.querySelectorAll('button')) {
      const name = b.dataset.b;
      listen(b, 'pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); device = 'touch'; b.setPointerCapture?.(e.pointerId); b.classList.add('on'); press(name, 'touch'); });
      for (const t of ['pointerup', 'pointercancel']) listen(b, t, () => { b.classList.remove('on'); release(name, 'touch'); });
    }
    return (pad = { root, base, nub, label(b, text, show = true, dim = false) { const x = root.querySelector('.' + b); x.textContent = text; x.style.display = show ? '' : 'none'; x.style.opacity = dim ? 0.35 : ''; } });
  }
  api.touchPad = touchPad;
  if (opts.touch ?? matchMedia?.('(pointer: coarse)').matches) { device = 'touch'; touchPad(); }
  let moveId = null, lookId = null, ox = 0, oy = 0, lx = 0, ly = 0;
  el.style.touchAction = 'none';
  listen(el, 'pointerdown', (e) => {
    if (e.pointerType === 'mouse') return; e.preventDefault(); device = 'touch'; const t = touchPad(), r = el.getBoundingClientRect();
    el.setPointerCapture?.(e.pointerId);
    if (moveId === null && e.clientX - r.left < r.width * 0.45) { moveId = e.pointerId; ox = e.clientX; oy = e.clientY; t.base.style.bottom = 'auto'; t.base.style.left = ox - r.left + 'px'; t.base.style.top = oy - r.top + 'px'; t.base.style.opacity = 1; t.nub.style.transform = ''; }
    else if (lookId === null) { lookId = e.pointerId; lx = e.clientX; ly = e.clientY; }
  });
  listen(el, 'pointermove', (e) => {
    if (e.pointerId === moveId) {
      let dx = e.clientX - ox, dy = e.clientY - oy; const R = 50, d = Math.hypot(dx, dy);
      if (d > R * 1.35) { const k = 1 - R * 1.35 / d; ox += dx * k; oy += dy * k; const r = el.getBoundingClientRect(); pad.base.style.left = ox - r.left + 'px'; pad.base.style.top = oy - r.top + 'px'; } // the stick follows a thumb that wanders
      const m = Math.min(1, d / R), dead = 0.14, g = m < dead ? 0 : (m - dead) / (1 - dead); dx /= d || 1; dy /= d || 1;
      stick.x = dx * g; stick.y = -dy * g; stick.run = d > R * 1.25; pad.nub.style.transform = `translate(${dx * m * R}px,${dy * m * R}px)`;
    } else if (e.pointerId === lookId) { turn((e.clientX - lx) * 0.0062 * api.sens, -(e.clientY - ly) * 0.005 * api.sens); lx = e.clientX; ly = e.clientY; }
  });
  const up = (e) => { if (e.pointerId === moveId) { moveId = null; stick.x = stick.y = 0; stick.run = false; pad.base.style.opacity = 0; } if (e.pointerId === lookId) lookId = null; };
  listen(el, 'pointerup', up); listen(el, 'pointercancel', up);

  // ── Gamepad ──
  const PADB = { 0: 'act', 2: 'alt', 3: 'use', 4: 'swap', 12: 'honk' }, curve = (v) => { const a = Math.abs(v); return a < 0.14 ? 0 : Math.sign(v) * ((a - 0.14) / 0.86) ** 1.5; };
  function readPad(dt) {
    const g = thePad(); if (!g) { padEye = false; return null; }
    const isDown = (i) => !!g.buttons[i]?.pressed, some = () => g.buttons.some((b, i) => b.pressed && i !== 6 && i !== 7);
    const x = curve(g.axes[0] || 0), y = -curve(g.axes[1] || 0), rx = curve(g.axes[2] || 0), ry = -curve(g.axes[3] || 0);
    const foot = !!api.foot?.(), rt = Math.max(g.buttons[7]?.value || 0, isDown(7) ? 1 : 0), gas = (foot ? 0 : g.buttons[7]?.value || 0) - (g.buttons[6]?.value || 0), leapt = rt > 0.45 && !rtWas; rtWas = rt > (rtWas ? 0.25 : 0.45);
    // a button that goes down, or a stick or trigger well off its rest: one that is a little worn never takes the screen away from the keyboard
    const down = g.buttons.map((b) => (b.pressed ? 1 : 0)).join(''), was = padDown, fresh = [...down].some((d, i) => d === '1' && was[i] !== '1'); padDown = down; if (fresh || Math.max(...[0, 1, 2, 3].map((i) => Math.abs(g.axes[i] || 0))) > 0.35 || Math.abs(gas) > 0.15) { device = 'pad'; padId = g.id || ''; }
    const card = !!api.card?.(g, dt), old = mute; mute = card || (mute && some()); if (mute || old) { for (const b of Object.values(PADB)) release(b, 'pad'); release('leap', 'pad'); padEye = false; optT = 0; padWas = 0; if (rx || ry) { if (!card) turn(rx * 3.1 * dt, ry * 2 * dt); } return card ? { x: 0, y: 0, gas: 0, run: false, rb: false } : { x, y, gas, run: false, rb: false }; }
    for (const [i, b] of Object.entries(PADB)) isDown(i) ? press(b, 'pad') : release(b, 'pad');
    if (foot && leapt) press('leap', 'pad'); else if (!rtWas || !foot) release('leap', 'pad');
    if (fresh && isDown(8) && was[8] !== '1') api.tap?.(8); if (isDown(9)) optT += dt; else { if (optT > 0 && optT < 0.45) api.tap?.(9); optT = 0; }
    const c = (g.buttons[5]?.pressed || g.buttons[15]?.pressed ? 1 : 0) - (g.buttons[4]?.pressed || g.buttons[14]?.pressed ? 1 : 0); if (c && c !== padWas) chose += c; padWas = c;
    padEye = !!g.buttons[11]?.pressed; if (rx || ry) turn(rx * 3.1 * dt, ry * 2 * dt);
    return { x, y, gas, run: !!(g.buttons[1]?.pressed || g.buttons[10]?.pressed), rb: !!g.buttons[5]?.pressed, side: (g.buttons[15]?.pressed ? 1 : 0) - (g.buttons[14]?.pressed ? 1 : 0) };
  }

  /** Call once at the top of every fixed step. */
  function step(dt) {
    let x = 0, y = 0; for (const k of new Set([...keys, ...tapped])) if (MOVE[k]) { x += MOVE[k][0]; y += MOVE[k][1]; }
    tapped.clear(); x = Math.sign(x); y = Math.sign(y); if (x && y) { x *= Math.SQRT1_2; y *= Math.SQRT1_2; }
    const p = readPad(dt); x += stick.x + (p?.x || 0); y += stick.y + (p ? p.y + p.gas : 0);
    const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
    state.device = device; if (told !== device + padId) { told = device + padId; api.onDevice?.(device); } state.mx = x; state.my = y; state.runOnly = keys.has('ShiftLeft') || keys.has('ShiftRight') || stick.run || !!p?.run; state.run = state.runOnly || !!p?.rb; state.choose = Math.sign(chose); chose = 0; state.pad = p?.side || 0; state.both = (keys.has('KeyA') || keys.has('ArrowLeft')) && (keys.has('KeyD') || keys.has('ArrowRight')) ? side : 0;
    state.lookX = api.eye ? 0 : stepLook.x; state.lookY = api.eye ? 0 : stepLook.y; stepLook.x = stepLook.y = 0;
    for (const b of BTN) {
      const s = state[b], r = raw[b], was = s.down, down = r.src.size > 0 || r.taps > 0;   // a tap shorter than a step still counts
      s.pressed = !was && down; s.released = was && !down; if (s.pressed) s.held = 0; else if (was) s.held += dt; else if (!s.released) s.held = 0;
      s.down = down; r.taps = 0;
    }
    return state;
  }
  function dispose() { for (const f of clean) f(); clean = []; if (api.locked) document.exitPointerLock(); }
  return api;
}

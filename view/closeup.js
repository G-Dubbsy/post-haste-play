// view/closeup.js: the round close-up. A small canvas of its own with its own renderer and its own light, laid over the game's picture. Whatever goes wrong in it, the game never notices.
//
//   const cu = makeCloseup({ host: document.body, onFault, cam })      cam: the game's camera, to see whether the ring on the fence lies under the window. Without it the window never changes sides
//   cu.warm()                 once, after the kit is in: the renderer, the light, then a stage at a time when nothing else is going on. A Promise that never fails
//   cu.update(dt, now, fps)   every picture, before the main one is drawn. now: the pass's own `now` (fence/now/grammar.js) or null. It opens when now.shot is there and shuts when it goes
//   cu.draw()                 every picture, right after the main one. Shut: it does nothing
//   cu.open  cu.rect          is any of it on the screen; { x, y, w, h } of the circle in page px, null while shut
//   cu.mode  cu.setMode(m)    'all' | 'cut' | 'off'. ?closeup=0 and ?closeup=cut win over the saved one (ph3d.closeup)
//   cu.shed  cu.info()        how far it has stepped back on a slow machine, 0..3; { calls, triangles } of the last picture
//   cu.dispose()
//   cu.sample()               a copy of its frame as the cut has it, for drawAhead(), or null when the window is off
//   drawAhead([copy, ...])    once, while the game loads: the browser draws each of them, too faint to see, and they are gone again (below)
//
// For checks and the viewer (dev/closeup.html): make(canvas) hands in a renderer; stages: other stages than view/shots/index.js; size: a fixed size in px, in the middle of the page.
//
// A STAGE (view/shots/<job>.js, view/shots/test.js is the smallest one): export function make({ parts, mats }), parts and mats as at the top of view/closeparts.js. null: no window for this job for now.
//   { scene, cam,          its own. Leave scene.background alone (the dark behind the work is put there), put parts.light() in it
//     set(shot),           once each time the window opens
//     step(dt, now),       every picture while it is open; now.shot is there. Read the state, never count time for anything that is scored
//     rim(now),            may be left out. null, or the gauge round the edge: { arcs: [{ from, to, colour }], hand: 0..1, glow: 0..1 }. 0 is the top, 1 is all the way round, clockwise. hand2: a second hand, may be left out
//     ahead(),             may be left out. Once, while nothing is open: what would take long in set() the first time
//     side: 'left',        may be left out: starts on the other side
//     dispose() }          frees every shape it made
import * as THREE from 'three';
import { makeMats, partsWith, studio, backdrop } from './closeparts.js';
import { SHOTS } from './shots/index.js';
import { LOOK } from '../fence/now/dials.js';
import { lift } from '../shared/rise.js';
import { kitHere } from '../shared/kit.js';

const KEY = 'ph3d.closeup', MODES = ['all', 'cut', 'off'], STAGE = { rail: 'cut', mesh: 'pull', fwire: 'pull' }, { min, max, round, hypot } = Math;
/** px outside the circle that belong to the rim and its gauge; px the ring on the fence may come near it; seconds it may lie under it before the window goes to the other side. */
const EDGE = 16, NEAR = 34, UNDER = 0.25, LONG = { position: 'absolute', top: `-${EDGE + 9}px`, height: `${EDGE + 24}px`, display: 'none', willChange: 'transform' };
/** When it gets slow: ms worse than before it opened, and over `mean` ms a picture (under 50 a second: a game that still runs well has no need of it), for this many seconds. A job that ran well gives one step back, so that a few slow seconds here and there never add up to no window. before: seconds remembered. opening: seconds after it opens that count for nothing (the first cut after a page load had one slow picture there: see drawAhead). */
const SLOW = { ms: 3, mean: 20, secs: 1, before: 2, opening: 1.2 };

/** The frame round the window, its gauge and the bars on the name plate are drawn by the browser, not by three.js, and the first time it meets a gauge of so many colours it makes the shaders for that: about 0.4 s in which nothing on the
 *  page moves. It did so as the first cut opened. So it draws them once while the game loads, over everything and next to invisible (quite invisible is not drawn at all). */
export function drawAhead(list) {
  const L = list.filter(Boolean); for (const e of L) { css(e, { opacity: '0.01', zIndex: '2147483647', pointerEvents: 'none' }); document.body.append(e); }
  let n = 0; const step = () => { if (++n < 4) requestAnimationFrame(step); else setTimeout(() => { for (const e of L) e.remove(); }, 1000); }; if (L.length) requestAnimationFrame(step);
}

const kept = () => { try { return globalThis.localStorage?.getItem(KEY); } catch { return null; } };
const asked = () => { const q = new URLSearchParams(globalThis.location?.search || '').get('closeup'); return q === '0' || q === 'off' ? 'off' : q === 'cut' ? 'cut' : q === '1' || q === 'all' ? 'all' : null; };
const css = (o, s) => Object.assign(o.style, s);

export function makeCloseup({ host = document.body, onFault = null, make = null, cam: main = null, stages = SHOTS, size = 0 } = {}) {
  let mode = asked() || (MODES.includes(kept()) ? kept() : 'all'), dead = false, gl = null, mats = null, parts = null, env = null, back = null, warming = null;
  const built = new Map(), v = new THREE.Vector3(), rect = { x: 0, y: 0, w: 0, h: 0 };
  let cur = null, name = '', of = null, k = 0, other = false, moved = false, turning = false, under = 0, px = 0, ratio = 0, shed = 0, lx = -1, ly = -1, looked = '', wrap = null, canvas = null, rim = null, gauge = null, hand = null, hand2 = null, glow = null;

  // ── on the page ──
  function page() {
    const el = () => document.createElement('div'); wrap = el(); canvas = document.createElement('canvas'); glow = el(); rim = el(); gauge = el(); hand = el(); hand2 = el(); wrap.className = 'closeup';
    css(wrap, { position: 'fixed', left: '0', top: '0', opacity: '0', willChange: 'transform, opacity', pointerEvents: 'none', transformOrigin: '50% 50%' });      // always on the page, only not to be seen: put there at the moment a job opens it cost a slow picture
    css(canvas, { position: 'absolute', inset: '0', width: '100%', height: '100%', display: 'block', borderRadius: '50%', pointerEvents: 'none' });
    css(glow, { position: 'absolute', inset: '-3px', borderRadius: '50%', boxShadow: '0 0 26px 7px #a8ff9e', opacity: '0' });
    css(rim, { position: 'absolute', inset: '-3px', borderRadius: '50%', boxSizing: 'border-box', border: '5px solid #e9eef0', boxShadow: '0 0 0 2px rgba(10,14,18,.75), inset 0 0 0 1.5px rgba(10,14,18,.8), 0 10px 30px rgba(8,12,16,.45)' });
    const ringed = `radial-gradient(closest-side, transparent calc(100% - ${EDGE}px), #000 calc(100% - ${EDGE - 1}px), #000 calc(100% - 1px), transparent 100%)`;
    css(gauge, { position: 'absolute', inset: `-${EDGE - 1}px`, borderRadius: '50%', display: 'none', mask: ringed, webkitMask: ringed });
    css(hand, { position: 'absolute', left: '50%', top: `-${EDGE + 5}px`, width: '8px', height: `${EDGE + 16}px`, marginLeft: '-4px', borderRadius: '4px', background: '#fff', boxShadow: '0 0 0 2.5px rgba(10,14,18,.95), 0 2px 6px rgba(0,0,0,.6)', display: 'none', willChange: 'transform' });      // will-change: then turning it only moves it. Without, the browser draws the frame under it again each time, and somewhere on the first way round that wanted a new shader: 0.16 s, just before he has to let go
    css(hand2, { ...LONG, left: '50%', width: '12px', marginLeft: '-6px', borderRadius: '6px', background: '#fff', boxShadow: '0 0 0 3px rgba(10,14,18,.95), 0 2px 6px rgba(0,0,0,.6)' });
    wrap.append(glow, canvas, rim, gauge, hand, hand2); canvas.addEventListener?.('webglcontextlost', () => { if (gl) fault('the picture of the window was lost'); });
    const under = host.querySelector?.('#view'); if (under?.after) under.after(wrap); else host.append(wrap);      // over the game's picture, under the words of the page
  }
  function point(e, at, out) { if (at == null) e.style.display = 'none'; else { e.style.display = 'block'; e.style.transformOrigin = `50% ${px / 2 + EDGE + out}px`; e.style.transform = `rotate(${(at * 360).toFixed(2)}deg)`; } }
  function rimmed(r) {
    if (!r?.arcs?.length) { if (looked) { looked = ''; gauge.style.display = hand.style.display = hand2.style.display = 'none'; rim.style.borderColor = '#e9eef0'; } glow.style.opacity = String(max(0, min(1, +r?.glow || 0))); return; }      // no gauge: the light rim, with or without its glow. The cut's is put away here
    let t = ''; for (const a of r.arcs) t += `,${a.colour} ${(a.from * 100).toFixed(2)}% ${(a.to * 100).toFixed(2)}%`;
    if (t !== looked) { if (!looked) { gauge.style.display = 'block'; rim.style.borderColor = 'rgba(10,14,18,.9)'; } looked = t; let end = 0, g = ''; for (const a of r.arcs) { if (a.from > end + 1e-4) g += `,rgba(10,14,18,.7) ${(end * 100).toFixed(2)}% ${(a.from * 100).toFixed(2)}%`; g += `,${a.colour} ${(a.from * 100).toFixed(2)}% ${(a.to * 100).toFixed(2)}%`; end = a.to; } if (end < 1 - 1e-4) g += `,rgba(10,14,18,.7) ${(end * 100).toFixed(2)}% 100%`; gauge.style.background = `conic-gradient(${g.slice(1)})`; }
    point(hand, r.hand, 5); point(hand2, r.hand2, 9); glow.style.opacity = String(max(0, min(1, +r.glow || 0)));
  }

  /** See drawAhead: as many colours as in the cut (view/shots/cut.js) and both hands. How many there are is what counts, not which. */
  function sample() {
    if (dead || mode === 'off') return null; if (!wrap) page(); rimmed({ arcs: Array.from({ length: 16 }, (_, i) => ({ from: (i + (i > 4) + (i > 10)) / 18, to: (i + 1 + (i > 4) + (i > 10)) / 18, colour: i % 2 ? '#3c9a5b' : '#f3ffe6' })), hand: 0.5, hand2: 0.1, glow: 1 });
    const c = wrap.cloneNode(true), s = `${round((globalThis.innerHeight || 720) * LOOK.big)}px`; css(c, { left: '30%', top: '20%', width: s, height: s }); rimmed(null); return c;
  }

  // ── anything wrong: gone for good, once, and the game goes on ──
  function fault(e) {
    if (dead) return; dead = true; const text = `close-up off: ${e?.message || e}`; console.warn(text); hide(); free(); try { onFault?.(text); } catch { /* theirs */ }
  }
  function hide() { k = 0; cur = null; name = ''; of = null; turning = false; if (wrap) wrap.style.opacity = '0'; }
  function free() {
    for (const s of built.values()) try { s.stage?.dispose?.(); } catch { /* it is going anyway */ } built.clear(); const g = gl; gl = null;
    for (const o of [mats, env, back]) try { o?.dispose(); } catch { /* same */ } mats = parts = env = back = null; try { g?.dispose?.(); } catch { /* same */ } wrap?.remove?.();
  }

  // ── the renderer and the stages ──
  function start() {
    if (gl) return; if (!wrap) page(); gl = make ? make(canvas) : new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); gl.toneMapping = THREE.AgXToneMapping; gl.toneMappingExposure = 1.25;
    env = gl.isWebGLRenderer ? studio(gl) : null; mats = makeMats(env?.texture || null); parts = partsWith(mats); back = backdrop();
  }
  /** The stage of a job, made the first time. null: it has none, or its kit models are not in yet (asked again once they are). */
  function stageOf(n) {
    const had = built.get(n); if (had && (had.stage || had.kit === kitHere())) return had.stage; const fn = stages[n]; if (!fn) return null; const stage = fn({ parts, mats }) || null; built.set(n, { stage, kit: kitHere(), ready: false });
    if (stage) { stage.scene.background ||= back; stage.cam.aspect = 1; stage.cam.updateProjectionMatrix(); } return stage;
  }
  /** Its shaders, before it is first seen. Until then the window stays shut, so a job never starts with a hitch. */
  function ready(n) {
    const b = built.get(n); if (!b?.stage) return false; if (b.ready || !gl.compileAsync) return b.ready = true;
    b.going ||= Promise.resolve(gl.compileAsync(b.stage.scene, b.stage.cam)).then(() => { b.ready = true; }, fault); return false;
  }
  const idle = () => new Promise((r) => (globalThis.requestIdleCallback ? requestIdleCallback(() => r(), { timeout: 1500 }) : setTimeout(r, 30)));
  function warm() {
    if (mode === 'off') return Promise.resolve();      // ?closeup=0 is the way out for a bad graphics card: then nothing is made at all. Switched on again, update() warms it
    return warming ||= (async () => {
      try {
        if (dead) return; await idle(); if (dead) return; start(); if (!cur) { name = 'ties'; place(); name = ''; }      // as large as the walking jobs have it
        for (const n of Object.keys(stages)) {
          if ((n === 'test' && stages === SHOTS) || !stages[n]) continue; await idle(); if (dead) return; if (stageOf(n)?.ahead) { await idle(); if (dead) return; if (!cur) built.get(n).stage.ahead(); } if (stageOf(n) && !ready(n)) await built.get(n).going; if (dead) return;
          const b = built.get(n); if (b?.ready && !cur) gl.render(b.stage.scene, b.stage.cam);      // drawn once out of sight: the first picture of a stage puts its shapes on the graphics card, and that took 14 ms of the moment the job opens
        }
      } catch (e) { fault(e); }
    })();
  }

  // ── size and place ──
  function place() {
    const W = globalThis.innerWidth || 1280, H = globalThis.innerHeight || 720, big = name === 'cut'; let s = size || (shed >= 2 ? LOOK.least : max(LOOK.least, H * (big ? LOOK.big : LOOK.small))); if (!size) s = min(s, W * LOOK.wide); s = round(s);
    const at = size ? [0.5, 0.5] : big ? LOOK.cut : LOOK.at, cx = W * (other ? LOOK.other : at[0]), cy = H * at[1], x = round(max(EDGE, min(W - s - EDGE, cx - s / 2))), y = round(max(EDGE, min(H - s - EDGE, cy - s / 2)));
    const r = shed >= 1 ? 1 : min(globalThis.devicePixelRatio || 1, LOOK.ratio); if (r !== ratio) { ratio = r; gl.setPixelRatio(r); px = 0; } if (s !== px) { px = s; gl.setSize(s, s, false); wrap.style.width = wrap.style.height = `${s}px`; } if (x !== lx || y !== ly) { lx = x; ly = y; wrap.style.left = `${x}px`; wrap.style.top = `${y}px`; }
    rect.x = x; rect.y = y; rect.w = rect.h = s;
  }
  /** Does the ring on the fence lie under the window? */
  function covered(now) {
    const m = main && now.marks?.[0]; if (!m || m.x == null) return false; lift(v.set(m.x, m.y || 0, m.z)).project(main); if (v.z > 1 || v.z < -1 || !(v.x === v.x)) return false;
    return hypot((v.x + 1) / 2 * (globalThis.innerWidth || 1280) - rect.x - rect.w / 2, (1 - v.y) / 2 * (globalThis.innerHeight || 720) - rect.y - rect.h / 2) < rect.w / 2 + NEAR;
  }

  // ── is it too much for this machine ──
  const ring = new Float32Array(SLOW.before * 4), lens = new Float32Array(SLOW.before * 4); let ri = 0, rt = 0, rn = 0, base = 0, st = 0, sn = 0, been = 0, well = 0;      // well: seconds of this job that were looked at and not slow, or -1: a step was taken in it
  function watch(dt, fps) {
    if (!(dt > 0) || dt > 0.25) return; const ms = fps > 0 ? 1000 / fps : dt * 1000;
    if (!cur) { rt += dt; rn += ms * dt; if (rt >= 0.25) { ring[ri] = rn; lens[ri] = rt; ri = (ri + 1) % ring.length; rt = rn = 0; } st = sn = been = 0; return; }
    if ((been += dt) < SLOW.opening || !base) return; st += dt; sn += ms * dt; if (st < SLOW.secs) return; const worse = sn / st - base > SLOW.ms && sn / st > SLOW.mean; if (!worse && well >= 0) well += st; st = sn = 0; if (!worse) return;
    well = -1; shed++; if (shed >= 3) { console.warn('close-up off for now: this machine is short of time'); hide(); }
  }
  const remember = () => { let a = rn, b = rt; for (let i = 0; i < ring.length; i++) { a += ring[i]; b += lens[i]; } if (b >= 0.5) base = a / b; };

  function update(dt, now, fps) {
    if (dead) return;
    try {
      watch(dt, fps); const job = now?.shot && shed < 3 && mode !== 'off' ? (stages[now.job] ? now.job : STAGE[now.job]) : null, want = job && stages[job] && (mode === 'all' || job === 'cut') ? job : null;
      if (want && !cur) {
        if (!gl) { if (make) start(); else return void warm(); } const s = stageOf(want); if (s && ready(want)) { remember(); if (well > 0 && shed > 0) shed--; well = 0; name = want; of = now; cur = s; k = 0; under = 0; moved = turning = false; other = s.side === 'left'; s.set?.(now.shot); place(); if (covered(now)) { other = !other; moved = true; place(); } }
      }
      if (!cur) return; const stay = want === name;
      if (stay && of !== now) { of = now; moved = false; cur.set?.(now.shot); }      // the next one of the same kind, with no gap between
      if (stay && !moved) { under = covered(now) ? under + dt : 0; if (under > UNDER) moved = turning = true; }
      if (stay && !turning) k = min(1, k + dt / (name === 'cut' ? LOOK.openCut : LOOK.open)); else { k -= dt / LOOK.shut; if (k <= 0) { k = 0; if (!turning || !stay) return hide(); turning = false; other = !other; } }
      place(); if (stay) { cur.step(min(dt, 0.1), now); rimmed(cur.rim ? cur.rim(now) : null); }      // on its way out the last picture stands
      const e = 1 - (1 - k) * (1 - k); wrap.style.opacity = e.toFixed(3); wrap.style.transform = k < 1 ? `scale(${(0.85 + 0.15 * e).toFixed(4)})` : 'none';
    } catch (e) { fault(e); }
  }
  function draw() { if (dead || !cur || k <= 0) return; try { gl.render(cur.scene, cur.cam); } catch (e) { fault(e); } }

  return {
    warm, update, draw, sample, get mode() { return mode; }, setMode(m) { if (!MODES.includes(m)) return; mode = m; try { globalThis.localStorage?.setItem(KEY, m); } catch { /* private window */ } },
    get open() { return !!cur && k > 0; }, get rect() { return cur && k > 0 ? rect : null; }, get shed() { return shed; }, get off() { return dead || shed >= 3; }, info: () => ({ calls: gl?.info?.render.calls || 0, triangles: gl?.info?.render.triangles || 0 }), get stage() { return cur; },
    dispose() { if (dead) return; dead = true; hide(); free(); },
  };
}

// play/toolglow.js: the one tool he needs, shown. play/tools.js says which (kit.need): what the work he points at waits for, or else what the next thing on his
// list takes. A thin edge in gold breathes round it. Until he points at it a small pin hangs over it, also when it is behind something; is it out of the picture, the same pin sits at
// the edge and points the way. It stops when he has it. Space at the work without it: the edge flashes once, with a low buzz and faint words (kit.missed).
//
//   const tg = makeToolGlow({ scene, cam, me, y, kit: () => kit, pick: () => pick });    tg.draw(dt, on) once a frame, after kit.draw.   on: show it at all
// Everybody's page has its own, so it is always his own tool. Colour: AIM.color.need in fence/look.js.
import * as THREE from 'three';
import { AIM } from '../fence/look.js';
import { emit } from '../shared/bus.js';
import { makeGlow } from './glow.js';
import { makeKeepOff } from './keepoff.js';
import { lift } from '../shared/rise.js';

const { hypot, min, max, atan2, tan, abs, PI } = Math, FLASH = 0.7, WORDS = 1.6;

export function makeToolGlow({ scene, cam, me, y = () => 0, kit, pick = () => null, parent = document.body }) {
  const st = me.state, glow = makeGlow(scene, true), V = new THREE.Vector3(), keepOff = makeKeepOff(['left', 'todo', 'pick', 'pickjob']), css = document.createElement('style');
  css.textContent = `#needpin{position:fixed;left:0;top:0;z-index:3;pointer-events:none;display:flex;flex-direction:column;align-items:center;gap:1px;opacity:0;font-size:15px;font-weight:700;line-height:1.25;white-space:nowrap;color:#fff;text-shadow:0 1px 4px rgba(0,0,0,.85)} #needpin span{padding:2px 9px 3px;border-radius:8px;background:rgba(16,20,24,.66);text-shadow:none} #needpin svg{display:block;width:30px;height:30px} #needwords{position:fixed;left:0;top:0;z-index:4;pointer-events:none;opacity:0;font-size:16px;font-weight:700;color:#fff;white-space:nowrap;text-shadow:0 1px 4px rgba(0,0,0,.8)}`; document.head.append(css);
  const pin = document.createElement('div'), words = document.createElement('div'); pin.id = 'needpin'; words.id = 'needwords';
  pin.innerHTML = `<span></span><svg viewBox="0 0 22 22" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7l7 8 7-8" stroke="rgba(0,0,0,.55)" stroke-width="6"/><path d="M4 7l7 8 7-8" stroke="${AIM.color.need}" stroke-width="3"/></svg>`; parent.append(pin, words);
  const name = pin.firstElementChild, svg = pin.lastElementChild; let seen = 0, hit = 99, k = 0, was = '', text = '', w = 60, h = 40, px = 0, py = 0;
  /** Where a spot is in the picture, -1 to 1 both ways, and whether it is in it at all. */
  function screen(x, Y, z) {
    lift(V.set(x, Y, z)).applyMatrix4(cam.matrixWorldInverse); const f = 1 / tan(cam.fov * PI / 360), back = V.z > -0.5, d = max(0.5, -V.z); let u = V.x * f / cam.aspect / d, v = V.y * f / d; if (back) { u = V.x < 0 ? -2 : 2; v = 0; } return [u, v, !back && abs(u) < 0.95 && v < 0.95 && v > -0.95];
  }
  return {
    /** For the checks. */ get state() { return { id: was, pin: k > 0.5, flash: hit < FLASH }; },
    draw(dt, on = true) {
      const K = kit(), id = (on && K?.need) || '', t = id && K.list.get(id), c = !!t && t.s === 'c', o = t && (c || t.o?.visible) ? t.o || true : null, m = K?.missed || 0; hit += dt; if (m !== seen) { seen = m; if (m) { hit = 0; words.textContent = `You need ${K.nameOf(K.need || id)}`; emit('handsFull', { x: st.x, y: 4, z: st.z, q: 0.3 }); } }
      const lit = o && !c && pick()?.now?.key === `tool:${id}`, fl = hit < FLASH ? 1 - hit / FLASH : 0; if (id !== was) { was = id; k = 0; }
      glow.set(dt, o && !c && (!lit || fl) ? { obj: o, sort: 'need', beat: true, flash: fl } : null, y);      // the circle is on it: then it has the blue edge that says E takes it
      let show = false; if (o) {
        if (c) V.set(t.x, y(t.x, t.z) + 5.4, t.z); else V.setFromMatrixPosition(o.matrixWorld);      /* c: the helper is bringing it (play/bring.js) */ const [x, z] = t.s === 'd' ? K.midOf(t) : [V.x, V.z], low = t.s === 'd' ? y(x, z) : V.y, d = hypot(x - st.x, z - st.z), [u, v, inside] = screen(x, low + (id === 'mixbarrow' ? 3.6 : 2), z); 
        show = !lit;
        if (show || k > 0.02) {
          const s = `${K.nameOf(id).replace(/^the ./, (q) => q[4].toUpperCase())}${c ? ' on its way' : ''}, ${Math.round(d)} ft`; if (s !== text) { text = name.textContent = s; w = pin.offsetWidth; h = pin.offsetHeight; }
          const W = innerWidth, H = innerHeight, X = (u + 1) / 2 * W, Y = (1 - v) / 2 * H, [tx, ty] = keepOff(max(w / 2 + 14, min(W - w / 2 - 14, X)), max(H * 0.14, min(H * 0.74, Y)) - (inside ? h : h / 2), w, h), e = k < 0.05 ? 1 : min(1, dt * 14); px += (tx - px) * e; py += (ty - py) * e;
          pin.style.transform = `translate(${(px - w / 2).toFixed(1)}px,${py.toFixed(1)}px)`; svg.style.transform = inside ? '' : `rotate(${(atan2(Y - H / 2, X - W / 2) - PI / 2).toFixed(2)}rad)`;
        }
      }
      k += ((show ? 1 : 0) - k) * min(1, dt * 8); pin.style.opacity = o ? (0.9 * k).toFixed(2) : 0;
      const f = hit < WORDS ? AIM.full.opacity * min(1, (WORDS - hit) / 0.35) : 0; words.style.opacity = f; if (f) { const [u, v] = screen(st.x, y(st.x, st.z) + 6.6, st.z); words.style.transform = `translate(calc(${((u + 1) / 2 * innerWidth).toFixed(1)}px - 50%),${((1 - v) / 2 * innerHeight - 18).toFixed(1)}px)`; }
    },
  };
}

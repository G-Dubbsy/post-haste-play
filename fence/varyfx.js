// fence/varyfx.js: the small picture at his hands for the varieties (fence/vary.js). A pass says what in guide().vary, this draws it on a card that faces the camera. Reads, changes nothing.
//   { k: 'twist', side, n, of, near }    two arrows round the tie: the one to press next is lit. The dots are the twists, done and to do
//   { k: 'dial', v, bands, on, near }    a dial that fills while he holds. The bright part is where to let go
//   { k: 'cut', v, x, line, bands }      the pipe on end with the cut line across it, how deep the blade is, and how far it is off the line
//   { k: 'lock', v, best }               a ring that fills while he holds the tension
//   { k: 'creep', v, bands, on, near }   the gun: a dot in the ring that runs out from the middle, a board at a time
import * as THREE from 'three';
import { WORD_TONE, GLOW } from './look.js';
import { lift, riseAt } from '../shared/rise.js';

const PX = 256, C = PX / 2, INK = 'rgba(14,18,22,.62)', clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), TAU = Math.PI * 2;
/** How big: feet across at ten feet away. It is the same size on the screen from any distance. x, low, high: how far from the middle of the screen it may be (1 is the edge). Work that is further off, or by his boots, shows it at that edge. */
export const VARYFX = { size: 2.1, x: 0.8, low: -0.24, high: 0.62 };

export function makeVaryFx(root, stepAt = null) {
  const cv = document.createElement('canvas'); cv.width = cv.height = PX; const g = cv.getContext('2d'), tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.generateMipmaps = false; tex.minFilter = THREE.LinearFilter;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, fog: false })), at = new THREE.Vector3(); s.renderOrder = 19; s.visible = false; root.add(s); let was = '';
  const arc = (r, a, b, w, c, cap = 'butt') => { g.beginPath(); g.arc(C, C, r, a, b); g.lineWidth = w; g.strokeStyle = c; g.lineCap = cap; g.stroke(); }, dot = (x, y, r, c) => { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fillStyle = c; g.fill(); };
  const DRAW = {
    twist(V) {
      dot(C, C, 116, INK); const next = V.side ? -V.side : 0;
      for (const d of [-1, 1]) { const lit = !next || next === d; g.save(); g.translate(C, C); g.scale(d, 1); g.beginPath(); g.arc(0, 0, 78, -0.85, 0.85); g.lineWidth = lit ? 20 : 12; g.lineCap = 'round'; g.strokeStyle = lit ? GLOW : 'rgba(255,255,255,.4)'; g.stroke(); const x = 78 * Math.cos(0.85), y = 78 * Math.sin(0.85); g.beginPath(); g.moveTo(x - 34, y + 20); g.lineTo(x + 24, y + 16); g.lineTo(x - 4, y - 24); g.closePath(); g.fillStyle = g.strokeStyle; g.fill(); g.restore(); }
      for (let i = 0; i < V.of; i++) dot(C + (i - (V.of - 1) / 2) * 24, C, 9, i < V.n ? GLOW : 'rgba(255,255,255,.35)');
    },
    dial(V) {
      const A = -Math.PI * 1.25, full = Math.PI * 1.5, most = 1 + V.bands[1][3], a = (k) => A + full * clamp(k / most); dot(C, C, 116, INK); arc(88, a(0), a(most), 24, WORD_TONE[0]);
      for (let i = 3; i >= 0; i--) arc(88, a(1 - V.bands[0][i]), a(1 + V.bands[1][i]), i ? 24 : 34, WORD_TONE[4 - i]);
      const n = a(V.v), x = Math.cos(n), y = Math.sin(n); g.beginPath(); g.moveTo(C + x * 22, C + y * 22); g.lineTo(C + x * 108, C + y * 108); g.lineWidth = 11; g.lineCap = 'round'; g.strokeStyle = '#14181c'; g.stroke(); g.lineWidth = 6; g.strokeStyle = '#fff'; g.stroke(); dot(C, C, 15, V.on ? GLOW : '#fff');
    },
    cut(V) {
      const R = 84, deep = clamp(V.v, 0, 1.35), y = C - R + deep * 2 * R, off = V.line ? clamp(V.x, -1.3, 1.3) * 52 : 0, ok = Math.abs(V.x) < 0.3 || !V.line; dot(C, C, 116, INK); dot(C, C, R, '#c3cbd0'); dot(C, C, R - 13, '#5b656c');
      // the line to follow, straight down, and where to stop at the bottom of the pipe
      g.fillStyle = 'rgba(168,255,158,.32)'; if (V.line) g.fillRect(C - 16, C - R - 16, 32, 2 * R + 32); g.setLineDash([12, 9]); g.beginPath(); g.moveTo(C, C - R - 18); g.lineTo(C, C + R + 18); g.lineWidth = 5; g.strokeStyle = '#fff'; g.stroke(); g.setLineDash([]); g.fillStyle = V.v > 1 - V.bands[0][0] ? GLOW : '#fff'; g.fillRect(C - 66, C + R + 2, 132, 10);
      g.fillStyle = '#14181c'; g.fillRect(C + off - 4, C - R - 10, 8, Math.max(0, y - C + R + 10)); g.fillStyle = V.v > 1 + V.bands[1][2] ? WORD_TONE[0] : ok ? GLOW : WORD_TONE[1]; g.fillRect(C + off - 46, y - 7, 92, 14);
    },
    lock(V) { dot(C, C, 116, INK); arc(88, 0, TAU, 22, 'rgba(255,255,255,.28)'); arc(88, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(V.v), 26, GLOW, 'round'); g.beginPath(); g.rect(C - 30, C - 8, 60, 46); g.fillStyle = V.v > 0 ? GLOW : '#fff'; g.fill(); g.beginPath(); g.arc(C, C - 10, 20, Math.PI, 0); g.lineWidth = 10; g.strokeStyle = g.fillStyle; g.stroke(); },
    creep(V) { const E = V.bands[3], r = (k) => 100 * clamp(k / E); dot(C, C, 116, INK); for (let i = 3; i >= 0; i--) { dot(C, C, r(V.bands[i]), WORD_TONE[4 - i]); } dot(C + r(Math.min(E * 1.1, V.v)), C, 15, '#14181c'); dot(C + r(Math.min(E * 1.1, V.v)), C, 10, V.on ? '#fff' : '#d5dbe0'); },
  };
  const n2 = (v) => (typeof v === 'number' ? Math.round(v * 60) / 60 : v);
  return {
    update(G, camera) {
      const V = G?.vary; s.visible = !!(V && DRAW[V.k]); if (!s.visible) return; const key = Object.values(V).map((v) => (Array.isArray(v) ? v.flat().map(n2).join() : n2(v))).join('|');
      if (key !== was) { was = key; g.clearRect(0, 0, PX, PX); DRAW[V.k](V); tex.needsUpdate = true; }
      const F = VARYFX, t = Math.tan(camera.fov * Math.PI / 360); lift(at.set(G.x, G.y + 0.02 + (stepAt?.(G.x, G.z) || 0), G.z)).applyMatrix4(camera.matrixWorldInverse); const back = at.z > -0.4, d = Math.max(2, -at.z), w = d * t * camera.aspect, h = d * t;
      at.set(back ? Math.sign(at.x || 1) * F.x * w : clamp(at.x * d / -at.z, -F.x * w, F.x * w), back ? F.low * h : clamp(at.y * d / -at.z, F.low * h, F.high * h), -d); at.applyMatrix4(camera.matrixWorld); s.position.set(at.x, at.y - riseAt(at.x, at.z), at.z); s.scale.setScalar(F.size * d / 10); s.material.opacity = V.near === false ? 0.45 : 1;
    },
    dispose() { root.remove(s); tex.dispose(); s.material.dispose(); },
  };
}

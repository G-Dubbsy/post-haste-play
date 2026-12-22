// play/toolpics.js: small pictures of the big tools in the finish of their level, for the shop (play/careerplay.js). Drawn once each, with the game's own
// models and materials, off the screen. No picture files.
//   const pics = makePics(gl);   pics.fill(el)   every <img data-pic="bandsaw:3"> in el gets its picture, one at a time, after the card is up
import * as THREE from 'three';
import { mats } from '../actors/mats.js';
import { kitHere, whenKit, whole } from '../shared/kit.js';
import { SKINS } from '../shared/skins.js';

const MODEL = { mixbarrow: 'wheelbarrow', winch: 'come-along', bandsaw: 'band-saw', nailer: 'framing-nailer', saw: 'circular-saw', pounder: 'post-pounder' }, FROM = { mixbarrow: [-1, 0.62, -0.75], winch: [0.35, 0.25, 1], pounder: [0.5, 0.35, 1] }, W = 240, H = 160;
export function makePics(gl) {
  const got = new Map(); let set = null;
  const studio = () => { const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(24, W / H, 0.1, 100), key = new THREE.DirectionalLight('#fff4e0', 2.6); key.position.set(3, 6, 4); scene.add(key, new THREE.HemisphereLight('#dcecff', '#8d8a78', 1.5)); return { scene, cam, rt: new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: 4 }), px: new Uint16Array(W * H * 4) }; };
  function draw(id, lv) {
    const old = !lv && whole(`${MODEL[id]}-rusty`), g = old || whole(MODEL[id], { skin: lv || null }); if (!g) return ''; const { scene, cam, rt, px } = set ||= studio(), m = new THREE.Mesh(g, mats[SKINS[lv].mat || 'cloth']), S = g.boundingSphere, d = new THREE.Vector3(...(FROM[id] || [1, 0.4, 0.5])).normalize();
    scene.add(m); cam.position.copy(S.center).addScaledVector(d, S.radius / Math.sin(cam.fov * Math.PI / 360) * 0.86); cam.lookAt(S.center); const was = gl.getRenderTarget(), c = gl.getClearColor(new THREE.Color()), a = gl.getClearAlpha();
    gl.setRenderTarget(rt); gl.setClearColor('#000000', 0); gl.clear(); gl.render(scene, cam); gl.readRenderTargetPixels(rt, 0, 0, W, H, px); gl.setRenderTarget(was); gl.setClearColor(c, a); m.removeFromParent();
    const k = document.createElement('canvas'), x = k.getContext('2d'); k.width = W; k.height = H; const im = x.createImageData(W, H), f = THREE.DataUtils.fromHalfFloat, tone = (v) => { const q = 1 - Math.exp(-1.5 * v); return 255 * (q <= 0.0031308 ? 12.92 * q : 1.055 * q ** (1 / 2.4) - 0.055); };
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const p = ((H - 1 - j) * W + i) * 4, o = (j * W + i) * 4, al = f(px[p + 3]); if (al <= 0) continue; for (let n = 0; n < 3; n++) im.data[o + n] = tone(f(px[p + n]) / al); im.data[o + 3] = 255 * Math.min(1, al); }
    x.putImageData(im, 0, 0); return k.toDataURL();
  }
  const of = (id, lv) => { const k = `${id}:${lv}`; if (!got.has(k)) { const u = draw(id, lv); if (!u) return ''; got.set(k, u); } return got.get(k); };
  return {
    of, fill(el) { const list = [...el.querySelectorAll('img[data-pic]')], go = () => { const m = list.shift(); if (!m) return; const [id, lv] = m.dataset.pic.split(':'), u = m.isConnected && kitHere() && of(id, +lv); if (u) m.src = u; setTimeout(go, 0); }; for (const m of list) { const u = got.get(m.dataset.pic); if (u) m.src = u; } if (list.some((m) => !m.src)) whenKit(() => setTimeout(go, 30)); },
  };
}

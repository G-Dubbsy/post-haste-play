// view/words.js — every sign with writing on it, drawn onto one picture and one mesh.
import * as THREE from 'three';
import { dress } from './paint.js';

const W = 512, H = 64, STYLE = { shop: ['#1d3557', '#f3f0e8'], green: ['#1f5a3c', '#ffffff'], orange: ['#ee7a1c', '#161616'], white: ['#f3f0e8', '#1a1a1a'], red: ['#b3201c', '#ffffff'], hull: ['', '#f3f0e8'] };

export class Words {
  constructor() { this.keys = new Map(); this.q = []; }
  row(text, style) { const k = `${style}/${text}`; if (!this.keys.has(k)) this.keys.set(k, this.keys.size); return this.keys.get(k); }
  /** A plate centred at (x, y, z), w by h feet, facing the way `rot` says (0 faces +z). both = writing on the back too. */
  plate(x, y, z, w, h, rot, text, style, both = true) {
    const r = this.row(text, style), c = Math.cos(rot), s = Math.sin(rot);
    for (const d of both ? [1, -1] : [1]) { const ax = c * d, az = -s * d, nx = s * d, nz = c * d; this.q.push({ r, n: [nx, 0, nz], p: [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [x + ax * a * w / 2 + nx * 0.06, y + b * h / 2, z + az * a * w / 2 + nz * 0.06]) }); }
  }
  mesh() {
    const n = this.keys.size, rows = Math.min(32, Math.max(1, Math.ceil(n / 2))), hh = Math.pow(2, Math.ceil(Math.log2(rows * H))), cv = document.createElement('canvas'); cv.width = W * 2; cv.height = hh; const g = cv.getContext('2d');
    for (const [k, i] of this.keys) {
      const cut = k.indexOf('/'), [bg, fg] = STYLE[k.slice(0, cut)], text = k.slice(cut + 1), x = (i % 2) * W, y = Math.floor(i / 2) * H; if (bg) { g.fillStyle = bg; g.fillRect(x, y, W, H); } g.strokeStyle = fg; g.lineWidth = 3; const red = bg === STYLE.red[0]; if (bg && !red) g.strokeRect(x + 5, y + 5, W - 10, H - 10);
      g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 46px Arial, sans-serif'; g.save(); g.translate(x + W / 2, y + H / 2 + 3); if (red) g.scale((W - 20) / g.measureText(text).width, 1.1); g.fillText(text, 0, 0, red ? undefined : W - 36); g.restore();
    }
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
    const p = [], nr = [], uv = [], ix = []; this.q.forEach((q, k) => { const u0 = (q.r % 2) * 0.5, v1 = 1 - Math.floor(q.r / 2) * H / hh, v0 = v1 - H / hh, e = 0.002; q.p.forEach((v) => { p.push(...v); nr.push(...q.n); }); uv.push(u0 + e, v0 + e, u0 + 0.5 - e, v0 + e, u0 + 0.5 - e, v1 - e, u0 + e, v1 - e); ix.push(k * 4, k * 4 + 1, k * 4 + 2, k * 4, k * 4 + 2, k * 4 + 3); });
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nr, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(ix);
    this.mat = dress(new THREE.MeshLambertMaterial({ map: t, alphaTest: 0.4 })); this.tex = t; const m = new THREE.Mesh(geo, this.mat); m.matrixAutoUpdate = false; m.frustumCulled = false; return m;
  }
}

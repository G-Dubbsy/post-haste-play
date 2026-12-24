// play/rivalview.js: what Picketly (play/rivaltown.js) puts up, drawn: the white picket fences, and the sign on both sides of the pink van.
//   const D = makeRivalView({ scene, life, rival })      D.draw(cam)      once a frame
import * as THREE from 'three';
import { dress } from '../view/paint.js';
import { lotToWorld } from '../gen/street.js';
import { RIVAL } from './prices.js';
import { PINK } from './rivaltown.js';

const FAR = 520, COL = { post: '#e4e0d6', rail: '#d9d4c8', board: '#f4f1ea' };
export function makeRivalView({ scene, life, rival }) {
  const T = life.T, box = new THREE.BoxGeometry(2, 2, 2), mat = dress(new THREE.MeshLambertMaterial({ color: '#ffffff' })) || new THREE.MeshLambertMaterial({ color: '#ffffff' }), all = new Map(); let n = -1, sign = null;
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color();
  function build(l) {
    let a = all.get(l.key); if (a && a.most < l.pieces.length) { scene.remove(a.mesh); a.mesh.dispose(); a = null; } if (!a) { const most = l.bays * 16 + 2, mesh = new THREE.InstancedMesh(box, mat, most); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = true; scene.add(mesh); all.set(l.key, a = { mesh, most }); }
    const M = a.mesh; [a.x, a.z] = lotToWorld(l.lot, l.run.x0 + l.bays * 4, l.run.z); M.position.set(a.x, 0, a.z); M.rotation.y = l.lot.rot; const mid = l.run.x0 + l.bays * 4;
    l.pieces.forEach(([k, x, y, z, w, h, d, along, out, turn = 0], i) => { const [wx, wz] = lotToWorld(l.lot, x, z + l.run.z); e.set(out, -turn, along, 'YXZ'); M.setMatrixAt(i, m.compose(p.set(x - mid, y + T.ground(wx, wz) - (k === 'post' ? 0.1 : 0), z), q.setFromEuler(e), s.set(w, h, d))); M.setColorAt(i, c.set(COL[k])); });
    M.count = l.pieces.length; M.instanceMatrix.needsUpdate = true; if (M.instanceColor) M.instanceColor.needsUpdate = true; M.computeBoundingSphere(); a.on = true;
  }
  function board() {
    const v = document.createElement('canvas'); v.width = 512; v.height = 128; const x = v.getContext('2d'); x.fillStyle = '#fff8fb'; x.fillRect(0, 0, 512, 128); x.fillStyle = PINK; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = 'italic 900 70px Arial, sans-serif'; x.fillText(RIVAL.name, 256, 48); x.font = '700 28px Arial, sans-serif'; x.fillText('Fences in one tap', 256, 102);
    const t = new THREE.CanvasTexture(v); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; const mt = new THREE.MeshLambertMaterial({ map: t }), g = new THREE.Group(); dress(mt); for (const k of [-1, 1]) { const o = new THREE.Mesh(new THREE.PlaneGeometry(9.6, 2.4), mt); o.position.set(k * 3.5, 5.75, 3.4); o.rotation.y = k * Math.PI / 2; g.add(o); } g.rotation.order = 'YXZ'; scene.add(g); return g;
  }
  return {
    get sign() { return sign; }, all,
    draw(cam) {
      if (n !== rival.n) { n = rival.n; for (const a of all.values()) a.on = false; for (const l of rival.lots) build(l); }
      for (const a of all.values()) a.mesh.visible = a.on && a.mesh.count > 0 && Math.hypot(cam.position.x - a.x, cam.position.z - a.z) < FAR;
      const van = life.cars.cars.find((k) => k.kind === 'courier' && k.col === PINK && !k.gone); if (van) { sign ||= board(); sign.position.set(van.x, van.y, van.z); sign.rotation.set(van.tilt || 0, van.h, 0); } if (sign) sign.visible = !!van;
    },
  };
}

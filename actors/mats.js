// actors/mats.js — the few materials every actor shares, so the street can swap or dress them in one place.
import * as THREE from 'three';

export const mats = {
  cloth: new THREE.MeshLambertMaterial({ vertexColors: true }),                                         // people, tyres, dirt
  paint: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.05 }),      // trucks and machines
  metal: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.55 }),      // pipe, rack, rims
  wire: new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }),                 // chain link and welded wire of the kit: flat strips, seen from both sides
  // the finishes of the tool levels (shared/skins.js). The same kind of material as paint and metal, so there is nothing new to compile (but for gold: it glows a little, so it is gold in the shade too)
  satin: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.12 }),
  gloss: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.15, metalness: 0.12 }),
  chrome: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.12, metalness: 0.92 }),
  gold: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.24, metalness: 0.95 }),
  glass: new THREE.MeshStandardMaterial({ color: '#1d2a30', roughness: 0.08, metalness: 0.2, transparent: true, opacity: 0.62, depthWrite: false }),
};

export const FINISH = ['satin', 'gloss', 'chrome', 'gold'];

// A little light bounced off the ground, so a face under a hat brim still reads.
mats.cloth.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight += diffuseColor.rgb * 0.17;\n#include <opaque_fragment>'); };

/** Give shiny things a sky to reflect. Colours are the sky above, the horizon and the ground. */
export function setSky(renderer, { top = '#5b8fc9', horizon = '#ffe3bd', ground = '#6d7a48', sun = '#fff1d0', sunDir = [0.5, 0.45, 0.4], strength = 0.75 } = {}) {
  const s = new THREE.Scene(), g = new THREE.SphereGeometry(50, 32, 24), P = g.attributes.position, c = [];
  const T = new THREE.Color(top), H = new THREE.Color(horizon), G = new THREE.Color(ground), k = new THREE.Color();
  for (let i = 0; i < P.count; i++) {
    const y = P.getY(i) / 50;
    if (y >= 0) k.copy(H).lerp(T, 1 - Math.exp(-y * 4)); else k.copy(H).multiplyScalar(0.8).lerp(G, Math.min(1, -y * 12));
    c.push(k.r, k.g, k.b);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  s.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  const b = new THREE.Mesh(new THREE.SphereGeometry(4, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(sun).multiplyScalar(14) }));
  b.position.set(...sunDir).normalize().multiplyScalar(40); s.add(b);
  const gen = new THREE.PMREMGenerator(renderer), rt = gen.fromScene(s, 0.02); gen.dispose();
  for (const m of [mats.paint, mats.metal, mats.glass, ...FINISH.map((k) => mats[k])]) { m.envMap = rt.texture; m.envMapIntensity = strength; m.needsUpdate = true; }
  return rt.texture;
}

// ── Soft contact shadow, for under anything that moves ──
let blobTex = null;
function blobTexture() {
  if (blobTex) return blobTex;
  const N = 64, d = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = Math.abs((x + 0.5) / N * 2 - 1), v = Math.abs((y + 0.5) / N * 2 - 1), r = Math.min(1, (u ** 2.6 + v ** 2.6) ** (1 / 2.6));
    d[(y * N + x) * 4 + 3] = (1 - r) ** 1.5 * 255;
  }
  blobTex = new THREE.DataTexture(d, N, N, THREE.RGBAFormat); blobTex.magFilter = blobTex.minFilter = THREE.LinearFilter; blobTex.needsUpdate = true;
  return blobTex;
}
const flat = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), blobMat = {};
export function blob(w, d, strength = 0.5) {
  const m = new THREE.Mesh(flat, blobMat[strength] ||= new THREE.MeshBasicMaterial({ map: blobTexture(), color: '#0c0f08', transparent: true, opacity: strength, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, toneMapped: false }));
  m.scale.set(w, 1, d); m.position.y = 0.035; m.renderOrder = 1; return m;
}

// view/riseshader.js: puts the hill of shared/rise.js into every shader. setRise(S.land.rise) once, before anything is drawn. In a town without such a hill it does nothing at all.
import * as THREE from 'three';
import { putRise, riseGL } from '../shared/rise.js';

const VEC = 'vec4\\s*\\((?:[^()]|\\((?:[^()]|\\([^()]*\\))*\\))*\\)', MV = new RegExp(`modelViewMatrix\\s*\\*\\s*(${VEC})`, 'g'), V = new RegExp(`\\bviewMatrix\\s*\\*\\s*((?:modelMatrix\\s*\\*\\s*)?(?:instanceMatrix\\s*\\*\\s*)?${VEC})`, 'g'), W = new RegExp(`=\\s*(modelMatrix\\s*\\*\\s*instanceMatrix\\s*\\*\\s*${VEC})`, 'g');
/** A shader somebody wrote whole: where it works out a spot in the world, the spot goes up with the hill. Rain and snow fall round the camera, which is up there already. */
export function hilly(src) { if (src.includes('uEye')) return src; const out = src.replace(W, '= riseUp($1)').replace(MV, 'viewMatrix*riseUp(modelMatrix*$1)').replace(V, 'viewMatrix*riseUp($1)'); return out === src ? src : `vec4 riseUp(vec4 w){ w.y += ${riseGL('w.xz')}; return w; }\n${out}`; }

export function setRise(r) {
  putRise(r); if (!r) return; const C = THREE.ShaderChunk, swap = (o, k, a, b) => { const now = o[k].replace(a, b); if (now === o[k]) console.warn(`the hill is missing in ${k}`); o[k] = now; };
  swap(C, 'project_vertex', 'mvPosition = modelViewMatrix * mvPosition;', `{ vec4 riseW = modelMatrix * mvPosition; riseW.y += ${riseGL('riseW.xz')}; mvPosition = viewMatrix * riseW; }`);
  swap(C, 'worldpos_vertex', 'worldPosition = modelMatrix * worldPosition;', `worldPosition = modelMatrix * worldPosition; worldPosition.y += ${riseGL('worldPosition.xz')};`);
  swap(THREE.ShaderLib.sprite, 'vertexShader', 'vec4 mvPosition = modelViewMatrix[ 3 ];', `vec4 riseW = modelMatrix[ 3 ]; riseW.y += ${riseGL('riseW.xz')}; vec4 mvPosition = viewMatrix * riseW;`);
  THREE.ShaderMaterial.prototype.onBeforeCompile = function (sh) { sh.vertexShader = hilly(sh.vertexShader); };
  const F = THREE.Frustum.prototype, was = F.intersectsSphere, S = new THREE.Sphere(); F.intersectsSphere = function (s) { S.center.copy(s.center); S.radius = s.radius + r.h; return was.call(this, S); };      // what is drawn higher than it stands is still in the picture
}

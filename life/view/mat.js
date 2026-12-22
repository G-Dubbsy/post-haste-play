// life/view/mat.js — one paint for everything alive: cloth, fur, car paint and glass by a shine
// number. Hand it the street's own dress() and it gets the same haze, clouds and sky colour.
// Without one it uses the plain copy here, so the test page stands alone.
import * as THREE from 'three';

export const U = { uTime: { value: 0 }, uSunDir: { value: new THREE.Vector3(0.4, 0.8, 0.3).normalize() }, uSunCol: { value: new THREE.Color(1, 1, 1) }, uTop: { value: new THREE.Color('#4788cf') }, uHor: { value: new THREE.Color('#e0dfd2') }, uHaze: { value: 1 / 4300 } };
export const SKY = /* glsl */`uniform vec3 uSunDir, uTop, uHor, uSunCol; uniform float uHaze, uTime; vec3 skyColor(vec3 d){ return mix(uHor, uTop, 1.-exp(-max(d.y,0.)*3.6)); }`;
/** Same shape as the street's dress(mat, hooks). */
export function plainDress(mat, { vertPars = '', vert = '', vertNormal = '', pars = '', color = '', light = '', alpha = '' } = {}) {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vRay;\n${vertPars}`).replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${vertNormal}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${vert}`).replace('#include <fog_vertex>', 'vRay = transpose(mat3(viewMatrix)) * mvPosition.xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vRay;\n${SKY}\n${pars}`).replace('#include <color_fragment>', `#include <color_fragment>\n${color}`).replace('#include <opaque_fragment>', `${light}\n#include <opaque_fragment>\n${alpha}`)
      .replace('#include <fog_fragment>', '{ float dist = length(vRay), k = dist*uHaze; gl_FragColor.rgb = mix(gl_FragColor.rgb, skyColor(vRay/max(dist,.001)), 1.-exp(-k*k*1.15-k*.16)); }');
  };
  return mat;
}
const GLOSS = { vertPars: 'attribute float aGloss; varying float vGloss;', vert: 'vGloss = aGloss;', pars: 'varying float vGloss;',
  light: /* glsl */`if (vGloss > .01) { vec3 Vw = normalize(vRay), Nw = inverseTransformDirection(normal, viewMatrix), Rw = reflect(Vw, Nw); float f0 = vGloss > 1.5 ? .16 : .045*vGloss; float fr = f0 + (vGloss > 1.5 ? .7 : .5*vGloss)*pow(1.-max(dot(-Vw,Nw),0.), 4.);
    vec3 sk = pow(max(skyColor(normalize(vec3(Rw.x, abs(Rw.y), Rw.z))), vec3(0.)), vec3(2.2)); sk = mix(vec3(.07,.08,.06), sk, smoothstep(-.02,.16,Rw.y)); outgoingLight += sk*fr + uSunCol*pow(max(dot(Rw,uSunDir),0.), vGloss > 1.5 ? 220. : 70.)*.8*min(vGloss,1.); }` };

export function makeMats(dress = plainDress) {
  const solid = dress(new THREE.MeshLambertMaterial({ vertexColors: true }), GLOSS);
  const wing = dress(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), GLOSS);
  const glow = new THREE.MeshBasicMaterial({ toneMapped: false });
  return { solid, wing, glow, dress };
}

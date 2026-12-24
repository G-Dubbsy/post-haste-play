// view/sky.js — sky, sun, clouds and the colour of the light from morning to evening.
import * as THREE from 'three';
import { SunLight } from 'three/addons/lights/SunLight.js';
import { SKY_FN, U } from './paint.js';

// hour, sky overhead, horizon, glow round the sun (screen colours); sun colour and strength,
// fill from sky and ground, strength; exposure; how many lamps are on.
const KEYS = [
  [5.8, '#3f5f8f', '#e8b9a0', '#ffb070', '#ff9d5c', 1.3, '#8fa6cc', '#6d6254', 1.5, 1.12, 0.75],
  [7.0, '#5b8fca', '#f1d5b4', '#ffc98a', '#ffc489', 2.9, '#a9c1e4', '#85775f', 1.7, 1.06, 0.15],
  [9.5, '#4c8fd6', '#d5e4ea', '#ffe6bd', '#ffe6c2', 3.9, '#b9d2f2', '#8d8768', 1.75, 1.0, 0],
  [13.0, '#3f86d4', '#cbe0ee', '#fff3d8', '#fff3de', 4.3, '#bdd6f5', '#8f8c6c', 1.8, 0.98, 0],
  [16.5, '#4788cf', '#e0dfd2', '#ffe0ac', '#ffe0ae', 4.0, '#b7cdea', '#93876a', 1.7, 1.0, 0],
  [18.6, '#5f85bd', '#f3c998', '#ffb766', '#ffb469', 3.3, '#a9b4d6', '#8b7358', 1.6, 1.05, 0.15],
  [19.8, '#4d6196', '#f0a274', '#ff8a45', '#ff8a4a', 2.1, '#8f97c6', '#75605a', 1.5, 1.15, 0.7],
  [20.6, '#2d3f6e', '#c9837a', '#ff7a50', '#ff7d55', 0.7, '#7482b8', '#544c55', 1.5, 1.3, 1],
];
const A = new THREE.Color(), B = new THREE.Color();

export class Sky {
  constructor(scene, S) {
    this.S = S;
    this.sun = new SunLight('#ffffff', 4); this.sun.castShadow = true; scene.add(this.sun);
    this.hemi = new THREE.HemisphereLight('#ffffff', '#888888', 1.7); scene.add(this.hemi);
    const mat = new THREE.ShaderMaterial({
      uniforms: { ...U, uOct: { value: 1 } }, side: THREE.BackSide, depthTest: false, depthWrite: false, toneMapped: false,
      vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position = p; }',
      fragmentShader: /* glsl */`varying vec3 vD; uniform float uGrey; ${SKY_FN}
        float dens(vec2 p){ float n = texture2D(uNoise, p).r*.62 + texture2D(uNoise, p*2.7+.31).g*.26 + texture2D(uNoise, p*8.3+.7).g*.12; return n; }
        void main(){
          vec3 d = normalize(vD); vec3 c = skyColor(d);
          float s = max(dot(d, uSunDir), 0.); c += uGlowCol*(pow(s, 60.)*.35 + pow(s, 700.)*.6) + vec3(1.,.97,.88)*smoothstep(.99945,.99975,s);
          if (d.y > .0) {
            vec2 p = d.xz/(d.y+.10)*.105 + uTime*vec2(.00085,.00035);
            float cov = mix(.58,.44,uCloud) - uGrey*.62; float n = dens(p); float a = smoothstep(cov, cov+.17, n);
            vec2 toS = normalize(uSunDir.xz+.0001)*.018; float lit = clamp((n-dens(p+toS))*4.5+.62, 0., 1.);
            vec3 warm = mix(vec3(1.), uGlowCol, .35)*1.02; vec3 shade = mix(uTop, uHor, .62)*.93;
            if (uGrey > 0.) { warm = mix(warm, uHor*1.03, uGrey); shade = mix(shade, mix(uTop, uHor, .35), uGrey); }
            vec3 cl = mix(shade, warm, lit*(1.-.35*smoothstep(cov+.12,cov+.34,n))); cl = mix(cl, cl+uGlowCol*.35, pow(s,5.)*.8);
            a *= smoothstep(.015,.17,d.y)*.94; c = mix(c, cl, a);
          }
          gl_FragColor = vec4(c, 1.); }`,
    });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(10, 40, 24), mat); this.dome.frustumCulled = false; this.dome.renderOrder = -10; scene.add(this.dome);
  }
  shadows(size, far, on = true) {
    const s = this.sun.shadow; this.sun.castShadow = on; s.mapSize.set(size, size); s.camera.near = 1; s.camera.far = far; s.radius = 2.4; s.bias = -0.0006; s.normalBias = 0.22; s.intensity = 1;
    if (s.map) { s.map.dispose(); s.map = null; }
  }
  /** wx: the weather (play/weather.js), { grey, rain, snow, lying }. */
  setHour(h, renderer, wx = null) {
    let i = 0; while (i < KEYS.length - 2 && KEYS[i + 1][0] < h) i++;
    const a = KEYS[i], b = KEYS[i + 1], t = Math.min(1, Math.max(0, (h - a[0]) / (b[0] - a[0]))), N = (k) => a[k] + (b[k] - a[k]) * t;
    const srgb = (k, out) => { A.set(a[k]).convertLinearToSRGB(); B.set(b[k]).convertLinearToSRGB(); out.copy(A).lerp(B, t); };   // screen-space colours for sky and haze
    const lin = (k, out) => out.copy(A.set(a[k])).lerp(B.set(b[k]), t);
    srgb(1, U.uTop.value); srgb(2, U.uHor.value); srgb(3, U.uGlowCol.value); U.uGlowCol.value.multiplyScalar(0.85).sub(A.setRGB(0.2, 0.2, 0.2)); for (const k of ['r', 'g', 'b']) U.uGlowCol.value[k] = Math.max(0, U.uGlowCol.value[k]);
    lin(4, this.sun.color); this.sun.intensity = N(5); lin(6, this.hemi.color); lin(7, this.hemi.groundColor); this.hemi.intensity = N(8) * 1.5; renderer.toneMappingExposure = N(9) * 1.34; U.uGlow.value = N(10);
    const g = wx?.grey || 0, low = 1 - 0.2 * (wx?.rain || 0), lie = wx?.lying || 0; U.uGrey.value = g; U.uCloud.value = 0.5 * (1 - g); U.uHaze.value = (1 + (wx?.rain || 0) * 1.5 + (wx?.snow || 0) * 2.6) / 4300;
    if (g > 0) {                                       // a shut sky: no colour in it, hardly a shadow, and the light comes from everywhere
      const grey = (c, k, r, gr, b) => { const l = (c.r * 0.3 + c.g * 0.59 + c.b * 0.11) * k; c.lerp(A.setRGB(l * r, l * gr, l * b), g); }, hor = U.uHor.value, L = hor.r * 0.3 + hor.g * 0.59 + hor.b * 0.11;
      grey(hor, 0.93 * low, 0.985, 1, 1.03); A.setRGB(L * 0.66 * low, L * 0.7 * low, L * 0.76 * low); U.uTop.value.lerp(A, g); U.uGlowCol.value.multiplyScalar(1 - g * 0.93); U.uGlow.value = Math.max(U.uGlow.value, g * 0.3);
      this.sun.intensity *= 1 - g * 0.86; grey(this.sun.color, 1, 1, 1, 1); grey(this.hemi.color, 1.05, 0.97, 1, 1.05); grey(this.hemi.groundColor, 1.05, 1, 1, 0.98); this.hemi.intensity *= (1 + g * 0.42) * low;
    }
    if (lie) { this.hemi.groundColor.lerp(A.setRGB(0.62, 0.68, 0.78), lie * 0.7); renderer.toneMappingExposure *= 1 - 0.13 * lie; }      // snow throws the light back up
    U.uSunCol.value.copy(this.sun.color).multiplyScalar(Math.min(1.2, this.sun.intensity / 3));
    // Up in the east end of the street, over the south side, down in the west end.
    const day = (h - 5.5) / 15.2, el = Math.sin(Math.PI * Math.min(0.99, Math.max(0.012, day))) * 1.0, az = this.S.land.sunYaw + (0.5 - day) * Math.PI * 1.12;
    const d = U.uSunDir.value.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).normalize();
    this.sun.position.copy(d).multiplyScalar(100); this.sun.updateMatrixWorld();
  }
}

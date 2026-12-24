// view/mountain.js: draws the mountain of gen/mountain.js: forest up to the tree line, bare rock, snow on top. One mesh, one draw, no shadows and no lamps:
// its colours are worked out from the same dials as the sky (view/paint.js U), so it goes with the time of day, and in rain and snow the cloud comes down over it.
import * as THREE from 'three';
import { SKY_FN, U } from './paint.js';

const ACROSS = 210, DEEP = 94;
export function drawMountain(M) {
  const n = ACROSS + 1, P = new Float32Array(n * (DEEP + 1) * 3), Nn = new Float32Array(P.length), ix = [], rowAt = (j) => { const t = j / DEEP; return M.back + (M.front - M.back) * t; };
  for (let j = 0; j <= DEEP; j++) for (let i = 0; i < n; i++) { const r = rowAt(j), b = (i / ACROSS * 2 - 1) * M.wide * (1 + r / M.d * 0.6), x = M.x + M.ux * r - M.uz * b, z = M.z + M.uz * r + M.ux * b, e = Math.min(1, Math.min(i, ACROSS - i) / 14) * Math.min(1, Math.min(j + 6, DEEP - j) / 10); P.set([x, M.height(x, z) * e - 90 * (1 - e), z], (j * n + i) * 3); }
  // far rows first: where it fades into cloud, what is behind is there already
  for (let j = 0; j < DEEP; j++) for (let i = 0; i < ACROSS; i++) { const a = j * n + i, b = a + 1, c = a + n, d = c + 1; if ((i + j) % 2) ix.push(a, b, c, b, d, c); else ix.push(a, b, d, a, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(Nn, 3)); g.setIndex(ix); g.computeVertexNormals();
  if (g.attributes.normal.getY(n * 50 + 100) < 0) { for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } g.setIndex(ix); g.computeVertexNormals(); }
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: { ...U, uTree: { value: M.tree }, uSnowAt: { value: M.snow }, uTopH: { value: M.h } }, transparent: true, toneMapped: false,
    vertexShader: 'varying vec3 vP, vN; void main(){ vP = position; vN = normal; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); gl_Position.z = min(gl_Position.z, gl_Position.w*.99999); }',      // further off than the camera sees otherwise: it is never cut off
    fragmentShader: /* glsl */`varying vec3 vP, vN; uniform float uTree, uSnowAt, uTopH, uGrey; ${SKY_FN}
      void main(){
        vec3 ray = vP - cameraPosition; float dist = length(ray); vec3 d = ray/dist, N = normalize(vN);
        vec2 q = vP.xz; float a = texture2D(uNoise, q/3100.).r, b = texture2D(uNoise, q/900. + .3).g, c = texture2D(uNoise, vec2(q.x+q.y, vP.y*1.7)/520.).r, f = texture2D(uNoise, q/260.).g;
        N = normalize(N + vec3(b-.5, 0., f-.5)*.55 + vec3(c-.5, 0., .5-c)*.3);
        float y = vP.y + (a-.5)*uTopH*.12 + (b-.5)*uTopH*.07, up = normalize(vN).y;
        vec3 rock = mix(vec3(.45,.43,.42), vec3(.60,.57,.54), c) * (.82+.3*b), wood = mix(vec3(.17,.26,.18), vec3(.27,.36,.22), f*.6+b*.4), high = vec3(.44,.45,.31);
        float tree = 1.-smoothstep(uTree*.9, uTree*1.08, y), grass = (1.-smoothstep(uTree*1.02, uTree*1.4, y))*smoothstep(.5,.72,up);
        vec3 col = mix(rock, high, grass*.8); col = mix(col, wood, tree*smoothstep(.34,.52,up + (f-.5)*.2));
        float line = mix(uSnowAt, uTopH*.02, uSnow), lie = smoothstep(line*.93, line*1.12, y + (up-.62)*uTopH*.2) * smoothstep(.36,.58, up + (c-.5)*.3);
        lie *= mix(1., mix(.42, 1., smoothstep(uTree*.9, uTree*1.15, y)), uSnow); col = mix(col, vec3(.93,.955,.99), lie);
        float sun = max(dot(N, uSunDir), 0.); vec3 warm = sqrt(max(uSunCol, 0.)), fill = mix(uHor, uTop, .55);
        col *= fill*(.50+.18*up) + warm*sun*.80*(1.-.86*uGrey);
        float air = 1.-exp(-dist*uHaze*.16), low = exp(-max(vP.y, 0.)/(uTopH*.13)); air = 1.-(1.-air)*(1.-.80*low); col = mix(col, skyColor(d), clamp(air, 0., 1.));
        float deck = mix(1.2, .20, uGrey)*uTopH + (texture2D(uNoise, q/5200. + uTime*vec2(.0012,.0004)).r-.5)*uTopH*.32;
        float shut = smoothstep(deck, deck + uTopH*.20, vP.y)*smoothstep(0., .5, uGrey), wet = smoothstep(1.6, 3., uHaze*4300.);
        float alpha = (1.-shut)*(1.-wet*.85); if (alpha < .01) discard; gl_FragColor = vec4(col, alpha); }`,
  }));
  m.name = 'mountain'; m.renderOrder = -5; m.matrixAutoUpdate = false; m.castShadow = m.receiveShadow = false; g.computeBoundingSphere();
  // when the cloud comes down over it: how far off its front is, first, so its folds do not show through each other
  const front = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, colorWrite: false, vertexShader: m.material.vertexShader, fragmentShader: 'void main(){ gl_FragColor = vec4(0.); }' })); front.renderOrder = -6; front.matrixAutoUpdate = false; front.visible = false; m.userData.front = front; m.add(front); return m;
}

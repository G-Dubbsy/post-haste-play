// fence/steel.js — materials and small shapes for the fence. Everything made in code.
import * as THREE from 'three';

/** Plain version of the street's dress(): same arguments, no haze. The street passes its own in when joined. */
export const SUN = { uSunDir: { value: new THREE.Vector3(0.5, 0.7, 0.4) }, uSunCol: { value: new THREE.Color(1, 0.95, 0.85) } };
export function plainDress(mat, { vertPars = '', vert = '', vertNormal = '', pars = '', color = '', light = '', alpha = '' } = {}) {
  const key = `plain\n${[vertPars, vert, vertNormal, pars, color, light, alpha].join('\n')}`; mat.customProgramCacheKey = () => key;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, SUN);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vRay;\n${vertPars}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${vertNormal}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${vert}`)
      .replace('#include <fog_vertex>', '#include <fog_vertex>\nvRay = transpose(mat3(viewMatrix)) * mvPosition.xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vRay; uniform vec3 uSunDir, uSunCol;\n${pars}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${color}`).replace('#include <opaque_fragment>', `${light}\n#include <opaque_fragment>\n${alpha}`);
  };
  return mat;
}

/** What galvanized pipe reflects: pale sky, a bright band at the horizon, green-brown below. */
export function steelSky(renderer, { top = '#7fa6cf', hor = '#f3ead6', low = '#5c6645', sunDir = null, sun = 1 } = {}) {
  const s = new THREE.Scene(), g = new THREE.SphereGeometry(50, 32, 24), c = [], p = g.attributes.position, A = new THREE.Color(top), H = new THREE.Color(hor), L = new THREE.Color(low), t = new THREE.Color();
  const S = sunDir ? sunDir.clone().normalize() : null, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) / 50; if (y > 0) t.copy(H).lerp(A, Math.min(1, y * 1.7) ** 0.7); else t.copy(H).lerp(L, Math.min(1, -y * 6));
    if (S) { v.fromBufferAttribute(p, i).normalize(); const d = Math.max(0, v.dot(S)); t.r += (d ** 24 * 5 + d ** 4 * 0.4) * sun; t.g += (d ** 24 * 4.2 + d ** 4 * 0.3) * sun; t.b += (d ** 24 * 3 + d ** 4 * 0.12) * sun; }
    c.push(t.r, t.g, t.b);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })); s.add(m);
  const pm = new THREE.PMREMGenerator(renderer), rt = pm.fromScene(s, 0.02); pm.dispose(); g.dispose(); m.material.dispose();
  return rt.texture;
}

/** The diamonds. Each wire is averaged over the pixel it lands in, so far mesh turns to an even tint and can't shimmer. */
const WIRE = /* glsl */`
  varying vec2 vF;
  float wireInt(float x, float w){ return floor(x + .5)*2.*w + clamp(fract(x + .5) - .5, -w, w) + w; }
  float wire(float x, float w, float f){ f = max(f, .0001); return clamp((wireInt(x + f*.5, w) - wireInt(x - f*.5, w))/f, 0., 1.); }
`;
const DIAMOND = 0.215;                                      // feet across a diamond. A true 2" reads as grey fuzz on a screen, so a hair bigger
const CUT = (w) => /* glsl */`
  vec2 q = vec2(vF.x + vF.y, vF.x - vF.y)/${DIAMOND.toFixed(3)}; vec2 fq = fwidth(q)*1.05;
  float wa = wire(q.x, ${w}, fq.x), wb = wire(q.y, ${w}, fq.y), cover = 1. - (1. - wa)*(1. - wb);`;
export function meshMaterial(dress = plainDress, { black = false, wire = 0.075 } = {}) {
  const m = new THREE.MeshLambertMaterial({ color: black ? '#2a2d2f' : '#9aa2a8', side: THREE.DoubleSide, transparent: true, depthWrite: false });
  return dress(m, {
    vertPars: 'varying vec2 vF;', vert: 'vF = uv;', pars: WIRE,
    color: `${CUT(wire.toFixed(3))}
      float near = 1. - clamp(max(fq.x, fq.y)*1.2 - .1, 0., 1.);
      float round = mix(1., .74 + .52*smoothstep(-.06, .06, wa > wb ? fract(q.x + .5) - .5 : fract(q.y + .5) - .5), near);
      diffuseColor.rgb *= round; diffuseColor.a = min(1., cover*1.12); if (diffuseColor.a < .012) discard;`,
    // A wire shines in a line, the way a hair does: work out which way each one runs and where the sun sits on it.
    light: /* glsl */`
      { vec3 p1 = dFdx(vRay), p2 = dFdy(vRay); vec2 u1 = dFdx(vF), u2 = dFdy(vF); float dt = u1.x*u2.y - u2.x*u1.y; dt = abs(dt) < 1e-9 ? 1e-9 : dt;
        vec3 Tx = (p1*u2.y - p2*u1.y)/dt, Ty = (p2*u1.x - p1*u2.x)/dt; vec3 ta = normalize(Tx - Ty + 1e-6), tb = normalize(Tx + Ty + 1e-6);
        vec3 Hv = normalize(normalize(uSunDir) - normalize(vRay)); float ha = dot(ta, Hv), hb = dot(tb, Hv);
        float s = (wa*pow(max(1. - ha*ha, 0.), 70.) + wb*pow(max(1. - hb*hb, 0.), 70.))/max(wa + wb, .001);
        outgoingLight += uSunCol*s*${black ? '.3' : '.8'} + vec3(${black ? '.008, .009, .01' : '.03, .034, .04'}); }`,
  });
}
/** The shadow the mesh throws on the grass: the same diamonds, laid down along the sun. */
export function meshShadowMaterial(wire = 0.075) {
  const m = new THREE.MeshBasicMaterial({ color: '#10180a', transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uSunDir = SUN.uSunDir;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vF; varying float vH; uniform vec3 uSunDir;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvF = uv; vH = position.y; vec3 sd = normalize(uSunDir); transformed -= sd*(position.y/max(sd.y, .12)); transformed.y = .035;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vH; ${WIRE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${CUT((wire + 0.01).toFixed(3))}\ndiffuseColor.a = cover*.5*(1. - vH*.07);`);
  };
  return m;
}

/** A real-looking hole: each pixel looks down into a cylinder and works out which bit of wall or floor it sees. */
export function holeMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3,
    uniforms: { uSunDir: SUN.uSunDir },
    vertexShader: /* glsl */`attribute vec4 aHole; attribute vec3 aDirt; varying vec2 vP; varying vec3 vV; varying vec4 vHole; varying vec3 vDirt;
      void main(){ vec4 w = modelMatrix*instanceMatrix*vec4(position, 1.); vP = position.xz; vHole = aHole; vDirt = aDirt; vV = w.xyz - cameraPosition; gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: /* glsl */`varying vec2 vP; varying vec3 vV; varying vec4 vHole; varying vec3 vDirt; uniform vec3 uSunDir;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.98, 78.23)))*43758.5); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3. - 2.*f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1)), f.x), f.y); }
      void main(){
        float r = length(vP), ang = atan(vP.y, vP.x), edge = 1. + (n(vec2(ang*3. + vHole.z*9., 1.))*.5 - .25)*.22;
        float R = 1.; if (r > 1.62) discard;
        vec3 d = normalize(vV); vec3 col; float a = 1.;
        if (r > edge) { float k = (r - edge)/.62; a = smoothstep(1., .15, k + (n(vP*7. + vHole.z)*.6 - .3)); col = vDirt*(.5 + .55*n(vP*11.))*(.7 + .5*k); }
        else {
          vec2 q = vP*vHole.x; float rad = vHole.x*1.02; vec2 dd = d.xz; float A = dot(dd, dd), B = dot(q, dd), C = dot(q, q) - rad*rad;
          float t = (-B + sqrt(max(B*B - A*C, 0.)))/max(A, 1e-5), y = t*d.y, D = -vHole.y;
          if (y < D) { t = D/min(d.y, -1e-4); vec2 f = q + dd*t; col = vDirt*(.16 + .10*n(f*9.)); if (vHole.w > 1.5) { float wet = clamp(vHole.w - 2., 0., 1.); col = mix(vec3(.66, .65, .61), vec3(.36, .36, .35), wet)*(.88 + .2*n(f*6.))*mix(1., .72, clamp(-D/3.5, 0., 1.)); } else if (vHole.w > .5) col = vec3(.05, .06, .07) + .05*n(f*4.); }
          else { vec2 f = q + dd*t; float an = atan(f.y, f.x), dep = clamp(y/-4., 0., 1.); vec3 soil = mix(vec3(.17, .115, .07), vDirt, smoothstep(.06, .16, dep + .02*n(vec2(an*5., 2.)))); col = soil*(.72 + .42*n(vec2(an*7., y*7.)))*mix(.82, .10, pow(dep*1.15, .7)); col *= .75 + .5*max(0., -dot(normalize(vec3(f.x, 0., f.y)), normalize(uSunDir)))*(1. - dep); }
        }
        gl_FragColor = vec4(col, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

/** Glue simple shapes into one, so an instanced part is one draw. */
export function glue(list) {
  const P = [], N = [], I = []; let o = 0;
  for (const g of list) { const p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) { P.push(p.getX(i), p.getY(i), p.getZ(i)); N.push(n.getX(i), n.getY(i), n.getZ(i)); } const ix = g.index ? [...g.index.array] : [...Array(p.count).keys()]; for (const k of ix) I.push(k + o); o += p.count; g.dispose(); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I); return g;
}
/** Loop cap: a cup over the post with a ring on top for the rail to run through (ring axis along z). Post radius 1. */
export function loopCap(railR) {
  const cup = new THREE.CylinderGeometry(1.12, 1.16, 2.4, 14); cup.translate(0, -1.2, 0);
  const neck = new THREE.CylinderGeometry(0.72, 1.1, 0.9, 12); neck.translate(0, 0.3, 0);
  const ring = new THREE.TorusGeometry(railR * 1.18, railR * 0.26, 8, 20); ring.translate(0, railR * 1.05 + 0.35, 0);
  return glue([cup, neck, ring]);
}
/** Dome cap on a terminal post. Post radius 1. */
export function domeCap() {
  const skirt = new THREE.CylinderGeometry(1.1, 1.12, 0.8, 16); skirt.translate(0, -0.3, 0);
  const dome = new THREE.SphereGeometry(1.1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2); dome.scale(1, 0.62, 1); dome.translate(0, 0.1, 0);
  return glue([skirt, dome]);
}
/** A heap of clods, base radius 1, about 0.6 high. */
export function heap(R) {
  const parts = [], g = new THREE.SphereGeometry(1, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), r = Math.hypot(x, z), k = 1 + 0.14 * Math.sin(x * 9 + z * 5) + 0.1 * Math.sin(z * 13 - x * 4); p.setXYZ(i, x * k, Math.max(0, 1 - r) ** 0.85 * 0.62 * k + (r > 0.97 ? -0.05 : 0), z * k); }
  g.computeVertexNormals(); parts.push(g);
  for (let i = 0; i < 26; i++) { const a = R.range(0, 6.28), r = Math.sqrt(R.next()) * 1.15, s = R.range(0.05, 0.16), c = new THREE.IcosahedronGeometry(s, 0); c.scale(1, 0.75, 1.1); c.translate(Math.cos(a) * r, Math.max(0.02, (1 - Math.min(1, r)) * 0.62), Math.sin(a) * r); parts.push(c); }
  return glue(parts);
}
/** Cracks in dry clay, drawn once: lines that run out from the middle and join. */
export function cracks(R, size = 256) {
  const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d'), m = size / 2, P = []; x.strokeStyle = '#ffffff'; x.lineCap = 'round';
  for (let ring = 1; ring < 5; ring++) for (let i = 0, n = 3 + ring * 2; i < n; i++) { const a = (i + R.range(-0.3, 0.3)) / n * 6.283, r = ring / 5 * m * R.range(0.8, 1.02); P.push([m + Math.cos(a) * r, m + Math.sin(a) * r, ring]); }
  for (const p of P) { const near = P.filter((q) => q !== p).sort((a, b) => Math.hypot(a[0] - p[0], a[1] - p[1]) - Math.hypot(b[0] - p[0], b[1] - p[1])).slice(0, 3); for (const q of near) { x.globalAlpha = 1 - Math.max(p[2], q[2]) * 0.19; x.lineWidth = R.range(1.2, 3.4); x.beginPath(); x.moveTo(p[0], p[1]); x.quadraticCurveTo((p[0] + q[0]) / 2 + R.range(-7, 7), (p[1] + q[1]) / 2 + R.range(-7, 7), q[0], q[1]); x.stroke(); } }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
/** A soft splat of paint, or a patch of different grass, drawn once. */
export function splat(R, { size = 128, spots = 60, hard = 0.5 } = {}) {
  const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d'), m = size / 2;
  for (let i = 0; i < spots; i++) { const a = R.range(0, 6.28), r = R.next() ** 1.3 * m * 0.74, s = R.range(0.05, 0.22) * size * (1 - r / m * 0.5), g = x.createRadialGradient(m + Math.cos(a) * r, m + Math.sin(a) * r, 0, m + Math.cos(a) * r, m + Math.sin(a) * r, s); g.addColorStop(0, `rgba(255,255,255,${hard})`); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, size, size); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

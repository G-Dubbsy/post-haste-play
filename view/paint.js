// view/paint.js — the materials. One "paint" material covers every hard surface; its
// patterns are worked out per pixel in feet, and fade to a flat tint before they can shimmer.
// The haze and the sky share one colour function, so land always melts into sky.
import * as THREE from 'three';

export const U = {                                    // shared by every material
  uTime: { value: 0 }, uNoise: { value: null }, uGlow: { value: 0 },
  uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color(1, 1, 1) },
  uTop: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uGlowCol: { value: new THREE.Color() },
  uHaze: { value: 1 / 4300 }, uWind: { value: 1 }, uCloud: { value: 0.5 },
  uGrey: { value: 0 }, uWet: { value: 0 }, uSnow: { value: 0 },      // the weather (play/weather.js): how shut the sky is, how wet the ground, how much snow lies
};

/** Tiling soft noise: R and G are cloudy at two scales, B is fine grain, A is per-cell random. */
export function makeNoiseTexture(R) {
  const N = 256, d = new Uint8Array(N * N * 4);
  const layer = (cells) => { const g = new Float32Array(cells * cells).map(() => R.next()); return (x, y) => { const fx = x / N * cells, fy = y / N * cells, xi = Math.floor(fx), yi = Math.floor(fy); let a = fx - xi, b = fy - yi; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); const at = (i, j) => g[((j + cells) % cells) * cells + (i + cells) % cells]; return (at(xi, yi) * (1 - a) + at(xi + 1, yi) * a) * (1 - b) + (at(xi, yi + 1) * (1 - a) + at(xi + 1, yi + 1) * a) * b; }; };
  const fb = (c0, o) => { const L = []; for (let i = 0; i < o; i++) L.push(layer(c0 << i)); return (x, y) => { let s = 0, a = 0.5, t = 0; for (const l of L) { s += l(x, y) * a; t += a; a *= 0.5; } return s / t; }; };
  const A = fb(4, 6), B = fb(8, 5), D = fb(64, 2);
  const st = (v, k) => Math.max(0, Math.min(255, ((v - 0.5) * k + 0.5) * 255));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = (y * N + x) * 4; d[i] = st(A(x, y), 1.9); d[i + 1] = st(B(x, y), 1.9); d[i + 2] = st(D(x, y), 1.5); d[i + 3] = R.next() * 255; }
  const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

export const SKY_FN = /* glsl */`
  uniform vec3 uSunDir, uTop, uHor, uGlowCol, uSunCol; uniform float uHaze, uTime, uGlow, uCloud, uWet, uSnow; uniform sampler2D uNoise;
  vec3 hazeColor(vec3 d){                               // what the air looks like near the horizon, that way
    float s = max(dot(normalize(vec3(d.x, d.y*.35, d.z)), normalize(vec3(uSunDir.x, uSunDir.y*.35, uSunDir.z))), 0.);
    return uHor + uGlowCol * (pow(s, 3.)*.30 + pow(s, 14.)*.45);
  }
  vec3 skyColor(vec3 d){
    float h = max(d.y, 0.);
    return mix(hazeColor(d), uTop, 1. - exp(-h*3.6));
  }`;
const HAZE_PARS = `varying vec3 vRay;\n`;
const HAZE_FRAG = /* glsl */`
  { gl_FragColor.rgb = max(mix(vec3(dot(gl_FragColor.rgb, vec3(.3,.59,.11))), gl_FragColor.rgb, 1.26), 0.); float dist = length(vRay); float k = dist * uHaze; float hz = 1. - exp(-k*k*1.15 - k*.16);
    gl_FragColor.rgb = mix(gl_FragColor.rgb, skyColor(vRay / max(dist, .001)), hz); }`;
const CLOUD_SHADE = /* glsl */`
  { vec2 cp = vRay.xz + cameraPosition.xz; float c = texture2D(uNoise, cp/2600. + uTime*vec2(.0022,.0009)).r;
    outgoingLight *= 1. - smoothstep(.52, .72, c) * .26 * uCloud; }`;

// What lies out in it. All of it is behind one test on two dials that are 0 on a dry day, so clear weather pays nothing. wxK: 0 for what stays as it is (water, glass), wxShine: how much a wet one mirrors the sky, wxLow: snow holds on something steeper.
const WX_PARS = 'float wxK = 1., wxShine = 0., wxLow = 0.;\n';
const WX_FRAG = /* glsl */`
  if (wxK > 0. && uWet + uSnow > .001) {
    vec3 wxN = normalize((vec4(normal, 0.) * viewMatrix).xyz); vec2 wxP = (vRay + cameraPosition).xz; float wxUp = smoothstep(.35, .85, wxN.y);
    if (uWet > 0.) { diffuseColor.rgb *= 1. - uWet*(.08 + .32*wxUp); if (wxShine > 0.) { vec3 V = normalize(vRay), R = reflect(V, vec3(0., 1., 0.)); float fr = pow(1. - max(-V.y, 0.), 3.); totalEmissiveRadiance += pow(skyColor(vec3(R.x, abs(R.y), R.z)), vec3(2.2))*(.04 + .55*fr)*uWet*wxShine*wxUp*(.55 + .6*texture2D(uNoise, wxP/19.).r); } }
    if (uSnow > 0.) { float a = texture2D(uNoise, wxP/29.).r, b = texture2D(uNoise, wxP/4.7).g; float k = uSnow*wxK*smoothstep(.40, .66, wxN.y + wxLow + (a - .5)*.22 + (b - .5)*.24); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.80, .845, .92)*(.93 + .1*b), k*.96); totalEmissiveRadiance *= 1. - k; }
  }`;

/** Add haze, cloud shadows and the shared dials to one of three's materials. out: it stands outside and does not move, so rain and snow lie on it. */
export function dress(mat, { out = false, vertPars = '', vert = '', vertNormal = '', pars = '', color = '', normal = null, light = '', alpha = '' } = {}) {
  const key = [vertPars, vert, vertNormal, pars, color, normal, light, alpha, out].join('\n'); mat.customProgramCacheKey = () => key;   // without this, two dressed materials of one kind share whichever shader was made first
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${HAZE_PARS}${vertPars}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${vertNormal}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${vert}`)
      .replace('#include <fog_vertex>', `vRay = transpose(mat3(viewMatrix)) * mvPosition.xyz;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${HAZE_PARS}${SKY_FN}\n${out ? WX_PARS : ''}${pars}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${color}`)
      .replace('#include <opaque_fragment>', `${light}\n${CLOUD_SHADE}\n#include <opaque_fragment>\n${alpha}`)
      .replace('#include <fog_fragment>', HAZE_FRAG);
    if (out) sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${WX_FRAG}`);
    if (normal) sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', normal);
  };
  return mat;
}

export const LAWN_FN = /* glsl */`
  vec3 lawnColor(vec2 p, vec3 tint, float dist){
    float a = texture2D(uNoise, p/190.).r, b = texture2D(uNoise, p/37.).g, c = texture2D(uNoise, p/6.5).b;
    vec3 g = tint * (.64 + .52*a) * (.80 + .38*b);
    g = mix(g, g*vec3(1.22,1.08,.72), smoothstep(.55,.85,texture2D(uNoise, p/83.+.37).g)*.55);   // drier patches
    float near = 1. - smoothstep(30., 170., dist);
    g *= 1. + (c-.5)*.55*near + (texture2D(uNoise, p/1.7).b-.5)*.5*(1.-smoothstep(8.,60.,dist));
    return g;
  }`;

export function makePaint() {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  return dress(m, {
    out: true, vertPars: 'attribute float aSkin; varying vec2 vF; varying float vS; varying vec3 vWN;',
    vert: 'vF = uv; vS = aSkin; vWN = normal;',
    pars: /* glsl */`varying vec2 vF; varying float vS; varying vec3 vWN;
      ${LAWN_FN}
      float h21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
      float ln(float x, float w, float f){ float d = abs(fract(x-.5)-.5); float k = 1.-smoothstep(max(w-f,0.), w+f, d); return mix(k, 2.*w, clamp(f*2.2-.15,0.,1.)); }`,
    color: /* glsl */`
      int sk = int(vS + .5); vec2 fw = fwidth(vF); vec2 f = vF; vec3 col = diffuseColor.rgb; vec3 wp = vRay + cameraPosition;
      float dist = length(vRay); vec3 V = vRay/dist; vec3 N0 = normalize(vWN);
      vec2 nuv = abs(N0.y) > .7 ? wp.xz : vec2(wp.x+wp.z, wp.y);
      vec4 nz = texture2D(uNoise, nuv/23.), nf = texture2D(uNoise, nuv/3.1);
      if (sk == 0) { col *= .95 + .1*nz.r; }
      else if (sk == 1) { float y = f.y/.46; col *= .97 + .05*fract(y); col *= 1. - .30*ln(y, .07, fw.y/.46); col *= .94 + .12*nz.g; }
      else if (sk == 2) { float ry = f.y/.24, row = floor(ry); float rx = f.x/.70 + mod(row,2.)*.5; float far = clamp(max(fw.x/.7, fw.y/.24)*1.6-.2, 0., 1.);
        float t = h21(vec2(floor(rx), row)); vec3 b = col*mix(.74+.46*t, .97, far); float mort = max(ln(ry, .07, fw.y/.24), ln(rx, .028, fw.x/.7));
        col = mix(b, vec3(.50,.46,.41), mort*.72); col *= .92+.16*nz.r; }
      else if (sk == 3) { float ry = f.y/.46, row = floor(ry); float rx = f.x/.95 + h21(vec2(row,3.))*7.; float far = clamp(max(fw.x/.95, fw.y/.46)*1.5-.15, 0., 1.);
        float t = h21(vec2(floor(rx), row)); col *= mix(.78+.44*t, 1., far); col *= 1. - .34*ln(ry, .09, fw.y/.46); col *= 1. - .18*ln(rx, .04, fw.x/.95)*(1.-far); col *= .84+.32*nz.r; }
      else if (sk == 4) { col *= 1. - .26*ln(f.x/1.3, .055, fw.x/1.3); col *= .95+.1*nz.g; }
      else if (sk == 5) { // window glass: colour carries [lit chance, curtain, grid]
        vec3 R = reflect(V, N0); vec3 sky = R.y > 0. ? skyColor(R) : vec3(.10,.14,.09); sky = pow(sky, vec3(2.2));
        float clump = texture2D(uNoise, (wp.xz+R.xz*60.)/210.).r; if (R.y < .34) sky = mix(sky, vec3(.035,.06,.03), smoothstep(.42,.62,clump+(.2-R.y)*.8));
        float fr = .22 + .7*pow(1.-max(dot(-V,N0),0.), 3.);
        vec3 room = mix(vec3(.020,.022,.026), vec3(.30,.28,.25), col.g*smoothstep(.0,.02,max(abs(f.x-.5)-.30,0.)));
        float lit = step(1.-uGlow*.62, col.r); vec3 warm = vec3(1.,.56,.22)*(.55+.45*f.y)*(1.-.5*col.g*step(.3,abs(f.x-.5)));
        float bars = col.b > .5 ? max(ln(f.x*2., .035, fw.x*2.)*step(.2,abs(f.x-.5)*-1.+.5), ln(f.y*2., .03, fw.y*2.)*step(.1,f.y)*step(f.y,.9)) : ln(f.y*2.,.03,fw.y*2.)*step(.1,f.y)*step(f.y,.9)*step(.2,col.b);
        totalEmissiveRadiance += mix(mix(room*.4, sky, fr)*(1.-.45*smoothstep(.86,1.,f.y)), vec3(0.), bars) + warm*lit*(1.-bars)*1.15*smoothstep(0.,.2,uGlow);
        col = vec3(.75)*bars; }
      else if (sk == 6) { col *= .86+.26*nz.r; col *= .93+.14*nf.b; col *= 1.-.32*ln(f.x/5., .010, fw.x/5.); }
      else if (sk == 7) { col *= .86+.26*nz.r; col *= .90+.20*nf.b; float cr = abs(texture2D(uNoise, nuv/61.).r-.5); col *= 1.-.11*(1.-smoothstep(.003,.010,cr))*(1.-smoothstep(60.,220.,dist)); }
      else if (sk == 8) { float bx = f.x/.48; float far = clamp(fw.x/.48*1.5-.2,0.,1.); float t = h21(vec2(floor(bx), 7.)); col *= mix(.76+.44*t, .97, far); col *= 1.-.55*ln(bx, .045, fw.x/.48);
        col *= .9+.2*texture2D(uNoise, vec2(f.x/1.1, f.y/9.)).b; col = mix(col, vec3(dot(col,vec3(.33)))*1.02, .25*nz.r); }
      else if (sk == 9) { float l = texture2D(uNoise, nuv/2.3).b*.6 + texture2D(uNoise, nuv/5.7).g*.4; col *= .45+1.05*l; }
      else if (sk == 10) { float py = f.y/1.9, px = f.x/2.1; col *= 1.-.34*ln(py,.02,fw.y/1.9); vec2 q = abs(fract(vec2(px,py))-.5); float e = smoothstep(.36,.38,max(q.x,q.y)); col *= mix(.95, 1., e); col *= 1.-.14*(1.-smoothstep(0.,.02+fw.y,abs(max(q.x,q.y)-.37))); }
      else if (sk == 11) { float ry = f.y/.62, row = floor(ry); float rx = f.x/.55 + h21(vec2(row,9.))*5.; float far = clamp(max(fw.x/.55,fw.y/.62)*1.5-.15,0.,1.); col *= mix(.80+.36*h21(vec2(floor(rx),row)),.98,far); col *= 1.-.34*ln(ry,.06,fw.y/.62); col *= 1.-.28*ln(rx,.045,fw.x/.55); }
      else if (sk == 12) { vec2 q = wp.xz; float w1 = texture2D(uNoise, q/9. + uTime*vec2(.018,.011)).g, w2 = texture2D(uNoise, q/6. - uTime*vec2(.013,.02)).g;
        float ca = pow(1.-abs(w1-w2)*2.4, 7.); vec3 N1 = normalize(vec3((w1-.5)*.35, 1., (w2-.5)*.35)); vec3 R = reflect(V, N1); R.y = abs(R.y);
        float fr = .05+.8*pow(1.-max(dot(-V,N1),0.),4.); totalEmissiveRadiance += pow(skyColor(R),vec3(2.2))*fr + uSunCol*pow(max(dot(R,uSunDir),0.),260.)*1.6; col = col*(.82+.75*max(ca,0.))*(1.-fr); }
      else if (sk == 13) { float ry = f.y/.5, row = floor(ry), rx = f.x/.95+mod(row,2.)*.5; float far = clamp(max(fw.x/.95,fw.y/.5)*1.5-.2,0.,1.); col *= mix(.78+.4*h21(vec2(floor(rx),row)),.96,far); col *= 1.-.38*max(ln(ry,.05,fw.y/.5),ln(rx,.03,fw.x/.95)); col *= .9+.2*nz.r; }
      else if (sk == 14) { col *= .58+.75*nf.g; col *= .8+.4*texture2D(uNoise,nuv/1.1).b; }
      else if (sk == 15) { vec2 q = f/vec2(1.5,.75); q.x += h21(vec2(floor(q.y),1.))*3.; vec2 id = floor(q); float far = clamp(max(fw.x/1.5,fw.y/.75)*1.5-.2,0.,1.); float t = h21(id); col *= mix(.68+.55*t,.95,far); col = mix(col, col*vec3(1.1,1.,.86), h21(id+3.)); col *= 1.-.45*max(ln(q.x,.03,fw.x/1.5),ln(q.y,.055,fw.y/.75)); col *= .85+.3*nf.b; }
      else if (sk == 16) { vec3 g = lawnColor(wp.xz, col, dist); if (f.x > -50.) g *= 1.+.16*(smoothstep(-.25,.25,sin(f.x*1.1)))-.08; col = g; }
      else if (sk == 17) { vec3 R = reflect(V, N0); float fr = .05+.55*pow(1.-max(dot(-V,N0),0.),4.); vec3 s = pow(skyColor(vec3(R.x,abs(R.y),R.z)),vec3(2.2)); if (R.y < .05) s = vec3(.09); totalEmissiveRadiance += s*fr*.85 + uSunCol*pow(max(dot(R,uSunDir),0.),90.)*.7; }
      else if (sk == 18) { float bx = f.y/.5; col *= mix(.82+.34*h21(vec2(floor(bx),2.)),.98,clamp(fw.y/.5*1.5-.2,0.,1.)); col *= 1.-.5*ln(bx,.05,fw.y/.5); col *= .9+.2*texture2D(uNoise, vec2(f.x/9.,f.y/1.1)).b; }
      else if (sk == 19) { float s = fract((f.x+f.y)/1.5); float k = smoothstep(.5-fw.x,.5+fw.x,s)*(1.-smoothstep(1.-fw.x,1.,s)); col = mix(vec3(.87), vec3(.85,.22,.02), k); }
      else if (sk == 20) { float a = texture2D(uNoise, wp.xz/1900.).r, b = texture2D(uNoise, wp.xz/320.).g, c = texture2D(uNoise, wp.xz/74.).b; col *= (.72+.5*a)*(.8+.4*b)*(.82+.36*c); }
      else if (sk == 21) { col *= .93+.14*nf.b; col *= .92+.14*nz.r; }
      else if (sk == 22) { vec2 q = f/2.2 + (nz.rg-.5)*.9; vec2 id = floor(q), g = abs(fract(q)-.5); float e = smoothstep(.40,.45,max(g.x,g.y)); col *= .78+.4*h21(id); col = mix(col, vec3(.10,.16,.05), e*(1.-clamp(fw.x-.2,0.,1.))*.85); }
      else if (sk == 23) { vec2 q = wp.xz; float fade = 1./(1.+dist*.004); vec2 w1 = texture2D(uNoise, q/61. + uTime*vec2(.006,.004)).rg - .5, w2 = texture2D(uNoise, q.yx/23. - uTime*vec2(.011,.007)).gr - .5; float nr = 1.-smoothstep(60.,420.,dist); vec2 w3 = (texture2D(uNoise, q/7.3 + uTime*vec2(.03,-.02)).gb - .5)*nr;
        vec3 N1 = normalize(vec3((w1.x+w2.x+w3.x*1.6)*.17*fade, 1., (w1.y+w2.y+w3.y*1.6)*.17*fade)); vec3 R = reflect(V, N1); R.y = abs(R.y)+.02; float fr = .04+.82*pow(1.-max(dot(-V,N1),0.),4.);
        totalEmissiveRadiance += pow(skyColor(normalize(R)),vec3(2.2))*fr*.85 + uSunCol*pow(max(dot(normalize(R),uSunDir),0.),220.)*1.4; col *= (.85+.35*(w1.x+w2.y)+.5*w3.x)*(1.-fr); }
      if (sk == 5 || sk == 12 || sk == 17 || sk == 23) wxK = 0.; else if (sk == 7) { wxShine = 1.; wxK = clamp(-.05 + .75*nz.g + .4*(nf.g - .5), 0., 1.); } else if (sk == 6) { wxShine = .45; wxK = clamp(.25 + .8*nz.g, 0., 1.); }      // roads are driven on: the snow is thinner there
      diffuseColor.rgb = col;`,
  });
}

/** Chain link: the diamonds are cut out per pixel, and turn to a light veil far away. */
export function makeMesh() {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: true, depthWrite: false });
  return dress(m, {
    vertPars: 'varying vec2 vF;', vert: 'vF = uv;', pars: 'varying vec2 vF;',
    color: /* glsl */`
      vec2 q = vec2(vF.x+vF.y, vF.x-vF.y)/.30; vec2 fq = fwidth(q); vec2 g = abs(fract(q)-.5);
      float w = .055; vec2 l = 1.-smoothstep(vec2(max(w-fq.x,0.),max(w-fq.y,0.)), vec2(w)+fq, .5-g);
      float a = max(l.x, l.y); float far = clamp(max(fq.x,fq.y)*1.7-.25, 0., 1.); diffuseColor.a = mix(a, .23, far);
      if (diffuseColor.a < .02) discard;`,
  });
}

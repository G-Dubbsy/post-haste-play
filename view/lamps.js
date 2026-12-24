// view/lamps.js: the light from the lamps once it gets dark or the sky is shut: a glow on every porch and street lamp near him, a patch of light under the street lamps, and in front of the truck when somebody drives it.
//
//   const lamps = makeLamps({ scene, S, y, truck });      lamps.update(eye, glow)      every frame. glow: 0 by day .. 1 (U.uGlow)
// By day none of it is drawn. No real lights: they would cost on every surface in town.
import * as THREE from 'three';
import { lotToWorld } from '../gen/lot.js';

const MAX = 90, FAR = 330;
export function makeLamps({ scene, S, y = () => 0, truck = null }) {
  const all = [], root = new THREE.Group(); root.name = 'lamps'; root.visible = false; scene.add(root);
  for (const l of S.lots) for (const q of l.house?.lamps || []) { const [x, z] = lotToWorld(l, q.x, q.z + 0.75); all.push({ x, z, y: y(x, z) + q.y + 0.4, r: 2.6 }); }
  for (const p of S.poles) if (p.lamp) { const x = p.u, z = p.v - 6.2 * Math.sign(p.v); all.push({ x, z, y: y(x, z) + 26.5, r: 4.2, pool: 17, g: y(x, z) + 0.16 }); }
  const u = { uK: { value: 0 } }, mat = (vertexShader, fragmentShader) => new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, vertexShader, fragmentShader });
  const inst = (geo, m) => { const I = new THREE.InstancedMesh(geo, m, MAX); I.count = 0; I.frustumCulled = false; I.renderOrder = 5; root.add(I); return I; }, quad = new THREE.PlaneGeometry(2, 2);
  const halo = inst(quad, mat('varying vec2 vU; void main(){ vU = position.xy; vec4 c = viewMatrix*modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.); float r = length(instanceMatrix[0].xyz); c.xyz += normalize(-c.xyz)*.6; c.xy += position.xy*r; gl_Position = projectionMatrix*c; }', 'varying vec2 vU; uniform float uK; void main(){ float d = max(0., 1.-length(vU)); gl_FragColor = vec4(vec3(1.,.72,.38)*(d*d*d*.8 + smoothstep(.86,1.,d)*.7)*uK, 1.); }'));
  const pool = inst(quad.clone().rotateX(-Math.PI / 2), mat('varying vec2 vU; void main(){ vU = position.xz; gl_Position = projectionMatrix*viewMatrix*modelMatrix*instanceMatrix*vec4(position,1.); }', 'varying vec2 vU; uniform float uK; void main(){ float d = max(0., 1.-length(vU)); gl_FragColor = vec4(vec3(1.,.78,.48)*d*d*.34*uK, 1.); }'));
  // in front of the truck: as wide as the road at its end, fading out
  const beam = truck && new THREE.Mesh(new THREE.PlaneGeometry(20, 54).rotateX(-Math.PI / 2).translate(0, 0.16, -37), mat('varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }', 'varying vec2 vU; uniform float uK; void main(){ float y = vU.y, x = abs(vU.x-.5)*2., w = mix(.3,.95,y), k = smoothstep(w,w*.2,x)*smoothstep(0.,.1,y)*(1.-smoothstep(.3,1.,y)); gl_FragColor = vec4(vec3(1.,.88,.66)*k*.5*uK, 1.); }'));
  if (beam) { beam.renderOrder = 5; beam.visible = false; truck.obj.add(beam); }
  const m = new THREE.Matrix4(); let ax = 1e9, az = 1e9;
  return { all, update(eye, glow) {
    const k = Math.max(0, Math.min(1, (glow - 0.04) * 1.6)); u.uK.value = k; root.visible = k > 0.01; if (beam) beam.visible = k > 0.01 && truck.state.on; if (!root.visible || Math.hypot(eye.x - ax, eye.z - az) < 25) return; ax = eye.x; az = eye.z;
    let n = 0, p = 0; for (const q of all.map((o) => [Math.hypot(o.x - ax, o.z - az), o]).filter((o) => o[0] < FAR).sort((a, b) => a[0] - b[0]).slice(0, MAX).map((o) => o[1])) { halo.setMatrixAt(n++, m.makeScale(q.r, q.r, q.r).setPosition(q.x, q.y, q.z)); if (q.pool) pool.setMatrixAt(p++, m.makeScale(q.pool, 1, q.pool).setPosition(q.x, q.g, q.z)); }
    halo.count = n; pool.count = p; halo.instanceMatrix.needsUpdate = pool.instanceMatrix.needsUpdate = true;
  } };
}

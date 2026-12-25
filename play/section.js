// play/section.js: the piece of fence you point at, lit as one whole (?point=1): the stretch from one end post to the next, one bay, one post, the gate. A thin line all
// round it and a very soft tint, no light. What a friend points at or works on shows the same way, much fainter, for as many friends as there are (build.picks).
// Sizes and strengths: AIM.section in fence/look.js.
//
//   const S = makeSections({ scene, y });   S.draw({ fence, own: { q, pt } | null, busy, friends: [{ q, pt }], cam })   every frame
//   sectionOf(fence, q, pt) -> { key, pts: [[x, z], ...], h, w } | { key, spot: [x, z] } | null
import * as THREE from 'three';
import { AIM } from '../fence/look.js';
import { plugAt } from '../fence/farm.js';
import { lowOf } from '../fence/model.js';
import { hasRise } from '../shared/rise.js';

const { hypot, atan2, min, max } = Math, MOST = 480;
/** What somebody has hold of, from its number (duo/points.js): a post, a bay by 1000 and its id, a brace by 2000, an old post by 3000. */
export function ptOf(f, cp) { if (!(cp >= 0) || cp >= 10000) return null; if (cp >= 3000) return { post: f.old?.posts[cp - 3000] }; if (cp >= 2000) return { brace: f.braces?.[cp - 2000] }; if (cp >= 1000) return { bay: f.bays[cp - 1000] }; return { post: f.posts[cp] }; }
export function sectionOf(f, q, pt = null) {
  if (!q || q.kind === 'dig' || q.kind === 'drivem' || q.kind === 'scrap') return null; if (q.kind === 'fix') return pt?.bad ? { key: pt.id, spot: [pt.x, pt.z] } : null; const O = q.tear && f.old ? f.old : f, H = O.spec?.height || f.spec.height, sd = q.side, r = q.run;
  if (pt?.brace) { const a = f.posts[pt.brace.a], b = f.posts[pt.brace.b]; return { key: `b${a.id}`, pts: [[a.x, a.z], [b.x, b.z]], h: H }; }
  if (pt?.post && q.kind === 'clamp') { const p = pt.post, L = f.bays.filter((b) => !b.gate && (b.a === p.id || b.b === p.id)).map((b) => f.posts[b.a === p.id ? b.b : b.a]); return { key: `c${p.id}`, pts: [L[0], p, ...L.slice(1, 2)].map((o) => [o.x, o.z]), h: H }; }      // temp fence: the two panels this clamp holds together
  if (pt?.post) { const p = pt.post; return p.state === 'spot' || p.state === 'mark' || p.state === 'hole' || p.state === 'pad' || p.state === 'stub' ? { key: `p${p.id}`, spot: [p.mx ?? p.x, p.mz ?? p.z] } : { key: `p${p.id}`, pts: [[p.x - sd.ux * 0.35, p.z - sd.uz * 0.35], [p.x + sd.ux * 0.35, p.z + sd.uz * 0.35]], h: H + 0.3 }; }
  if (!r || q.kind === 'fplug' || q.kind === 'funplug') { const at = pt?.x !== undefined ? pt : r ? null : plugAt(f); return at ? { key: q.id, spot: [at.x, at.z] } : null; } let A = [...new Set([0, ...(r.at || []), r.len])].sort((a, b) => a - b);
  if (pt?.bay) { const j = r.bays.findIndex((i) => O.bays[i] === pt.bay); if (j >= 0) A = [r.at[j], r.at[j + 1]]; } else if (q.to > 0 && r.at?.length > q.to) A = r.at.slice(q.from || 0, q.to + 1);      // boards: his half of the stretch
  return { key: `r${r.id}:${q.to > 0 && !pt?.bay ? `h${q.from || 0}` : A.length > 2 ? '' : A[0]}`, pts: A.map((s) => [sd.ax + sd.ux * (r.s0 + s), sd.az + sd.uz * (r.s0 + s)]), h: H, low: lowOf(f, r) };
}

export function makeSections({ scene, y = () => 0 }) {
  const root = new THREE.Group(), K = AIM.section, box = new THREE.BoxGeometry(1, 1, 1), d = new THREE.Object3D(); root.name = 'sections'; scene.add(root);
  const layer = (opacity, order) => { const m = new THREE.InstancedMesh(box, new THREE.MeshBasicMaterial({ color: AIM.color.work, transparent: true, opacity, depthWrite: false, toneMapped: false, fog: false }), MOST); m.count = 0; m.frustumCulled = false; m.renderOrder = order; m.castShadow = m.receiveShadow = false; root.add(m); return m; };
  const mine = { line: layer(K.line, 7), tint: layer(K.tint, 6) }, theirs = { line: layer(K.friend, 7), tint: layer(K.friendTint, 6) }, rings = [], lay = (m, x, Y, z, a, b, c, h) => { if (m.count >= MOST) return; d.position.set(x, Y, z); d.rotation.set(0, h, 0); d.scale.set(a, b, c); d.updateMatrix(); m.setMatrixAt(m.count++, d.matrix); };
  /** On a hill a straight line of ten feet cuts through the top of a bump: pieces of 2.5 ft at most, and each end of them goes up with the ground under it. */
  const fine = (P) => { if (!hasRise()) return P; const O = [P[0]]; for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], n = Math.ceil(hypot(b[0] - a[0], b[1] - a[1]) / 2.5); for (let j = 1; j <= n; j++) O.push([a[0] + (b[0] - a[0]) * j / n, a[1] + (b[1] - a[1]) * j / n]); } return O; };
  function put(to, s, cam, tint) {      // as thin as it can be and still be a line from where he looks
    const P = fine(s.pts), n = P.length, w = (x, z) => min(K.most, max(K.least, hypot(cam.position.x - x, cam.position.z - z) * K.far)), low = P.map(([x, z]) => (y(x, z) || 0) + (s.low || 0) + 0.12);
    for (let i = 0; i < n - 1; i++) { const [ax, az] = P[i], [bx, bz] = P[i + 1], L = hypot(bx - ax, bz - az), h = -atan2(bz - az, bx - ax), x = (ax + bx) / 2, z = (az + bz) / 2, g = (low[i] + low[i + 1]) / 2, t = w(x, z); lay(to.line, x, g, z, L, t, t, h); lay(to.line, x, g + s.h, z, L, t, t, h); if (tint) lay(to.tint, x, g + s.h / 2, z, L, s.h, 0.03, h); }
    for (const i of [0, n - 1]) { const [x, z] = P[i], t = w(x, z); lay(to.line, x, low[i] + s.h / 2, z, t, s.h + t, t, 0); }
  }
  const S = {
    /** What shows now, for the checks: [mine, ...theirs]. */ now: [],
    draw({ fence, own = null, busy = false, friends = [], cam }) {
      for (const m of [mine.line, mine.tint, theirs.line, theirs.tint]) m.count = 0; let k = 0; const a = own && sectionOf(fence, own.q, own.pt); S.now = [a?.key || '']; mine.line.material.opacity = busy ? K.busy : K.line; if (a?.pts) put(mine, a, cam, !busy);
      for (const o of friends) { const b = sectionOf(fence, o.q, o.pt); if (!b) continue; S.now.push(b.key); if (a && b.key === a.key) continue; if (b.pts) put(theirs, b, cam, true); else { const m = rings[k] ||= (() => { const q = new THREE.Mesh(new THREE.RingGeometry(0.8, 0.9, 32).rotateX(-Math.PI / 2), theirs.line.material); q.renderOrder = 5; root.add(q); return q; })(); k++; m.position.set(b.spot[0], (y(...b.spot) || 0) + 0.1, b.spot[1]); m.visible = true; } }
      for (; k < rings.length; k++) rings[k].visible = false; for (const m of [mine.line, mine.tint, theirs.line, theirs.tint]) { m.visible = m.count > 0; m.instanceMatrix.needsUpdate = true; }
    },
    dispose() { root.removeFromParent(); for (const m of [mine.line, mine.tint, theirs.line, theirs.tint]) { m.material.dispose(); m.dispose(); } for (const q of rings) q.geometry.dispose(); },
  };
  return S;
}

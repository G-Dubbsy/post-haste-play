// actors/camera.js — close behind and a little over the right shoulder. Looks ahead, backs off when driving,
// swings in behind you when you leave the mouse alone, and never goes through a wall or the ground.
//
//   const view = makeCamera(camera, { world });
//   view.update(dt, me, input.takeLook())       once per drawn frame, after me.draw()
//   view.yaw      which way "forward" on the stick points
//   view.shake(0..1)   a knock
//   view.hint = { dist, height, yaw, look: {x, y, z} | null, k, line }   a pass can frame its own shot: yaw is turned from the
//       line's direction (line: its heading; without it, the way he walks), height is eye height, k how fast it gets there.
//       The mouse still looks around. null to hand it back. It is the same camera all the time: nothing cuts or jumps.
//   view.task = () => ({ work, busy }) and view.rig = () => a machine or null: what is going on at the working end, and the machine with the
//       post pounder while he sits on it. On a machine actors/machineview.js says where the camera wants to be; the numbers are there.
//   While a walking job has hold of him (me.state.lane, actors/player.js) nothing turns the camera but his own hand: no swing in behind him, no framed shot.
//   see: SEE from view/leaves.js. While you are in a machine the leaves between it and the camera go thin.
import * as THREE from 'three';
import { makeMachineView, VIEW } from './machineview.js';
import { riseAt, hasRise } from '../shared/rise.js';

const { sin, cos, abs, min, max, hypot, PI, exp, sqrt } = Math;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, wrap = (a) => Math.atan2(sin(a), cos(a)), ease = (dt, k) => 1 - exp(-dt * k);
const SHOT = {
  walk:  { dist: 11, up: 4.75, side: 1.45, pitch: -0.15, fov: 58, lead: 0.17, follow: 0.8, wait: 0.9 },
  run:   { dist: 12.5, up: 4.7, side: 1.1, pitch: -0.14, fov: 63, lead: 0.2, follow: 0.95, wait: 0.7 },
  truck: { dist: 25, up: 7.2, side: 0, pitch: -0.2, fov: 60, lead: 0.13, follow: 3.1, wait: 1.1 },
  auger: { dist: 15.5, up: 5.8, side: 1.6, pitch: -0.24, fov: 58, lead: 0.1, follow: 2.6, wait: 1.1 },
  loader: { dist: 21, up: 8.2, side: 0.6, pitch: -0.25, fov: 60, lead: 0.12, follow: 2.8, wait: 1.1 },
  ex: { dist: 21, up: 8.2, side: 0.6, pitch: -0.25, fov: 60, lead: 0.12, follow: 2.8, wait: 1.1 },
  lift: { dist: 15.5, up: 5.4, side: 1.6, pitch: -0.2, fov: 58, lead: 0.1, follow: 1.2, wait: 1.8 },      // the scissor lift (actors/lift.js): over his shoulder on the platform, and up with it
  mast: { dist: 21, up: 8.2, side: 0.6, pitch: -0.25, fov: 60, lead: 0.12, follow: 2.8, wait: 1.1 },      // driving a machine only the fov of these counts: actors/machineview.js has the rest. Riding along on one, all of it
  haul: { dist: 46, up: 12, side: 0, pitch: -0.2, fov: 60, lead: 0.13, follow: 3.1, wait: 1.1 },        // Career: the truck with a skid steer or a mini excavator on the trailer, seen from up high over it (HAUL_TILT)
};

/** An old fence this high or lower never pushes the camera up against him: it looks over it. The one he builds never did. */
const SEE_OVER = 5, past = (own) => (s) => s === own || (s.tall <= SEE_OVER && min(s.hx, s.hz) <= 0.25);

export function makeCamera(cam, { world = null, yaw = 0, crowns = [], poles = [], trees = [], see = null } = {}) {
  const mv = makeMachineView(), ms = { x: 0, y: 3, z: 0, dist: 14, pitch: -0.4, low: 0 }, focus = new THREE.Vector3(); let mOn = null, mW = 0, mSolid = null;      // the machine he drives, and how far the camera has gone over to its view
  let duck = 0, lift = 0;                                                                  // how far the camera drops to stay under the leaves
  const now = { ...SHOT.walk }, look = new THREE.Vector3(), eye = new THREE.Vector3(), lead = { x: 0, z: 0 }, at = { x: 0, y: 0, z: 0 }; let pitch = SHOT.walk.pitch, idle = 9, reach = 1, trauma = 0, t = 0, first = true, hintW = 0, haulW = 0, offYaw = 0, offPitch = 0, tall = cam.aspect < 1;
  const api = { yaw, hint: null, update, shake(k) { trauma = min(1, trauma + k); }, get pitch() { return pitch; }, get dist() { return reach; }, snap() { first = true; }, zoom: 1, /** Career: () => true while something tall rides the trailer. */ tall: null, /** Pointing (play/aim.js): () => [x, y, z] of the circle, or null. Squeezed up against a hedge the camera looks down enough to keep it in sight. */ tip: null, rig: null, task: null, get held() { return !!mOn && mv.held; } };
  let nod = 0; let lean = 1, leanT = 0, tight = 1;                                             // which side of the work line a framed shot looks from (the other one when a wall is in the way), and how squeezed it is
  const room = (yaw, d, hgt, x, z, skip) => { if (!world) return 1; const pt = -Math.atan2(hgt - 3.2, d), c = cos(pt); const g = high(x, z); return world.ray(x, g + 3.4, z, x + sin(yaw) * c * d, g + 3.4 - sin(pt) * d, z + cos(yaw) * c * d, 0.55, past(skip)); };
  const last = {}, hs = { on: false, x: 0, y: 3.4, z: 0, d: 12, h: 7 };          // the shot a pass asks for, eased: one shot to the next is a glide too
  /** How far a point in the leaves has to drop to be under them. */
  if (hasRise()) crowns = crowns.map((c) => ({ ...c, y: c.y + riseAt(c.x, c.z), g: (c.g || 0) + riseAt(c.x, c.z) }));
  const high = (x, z) => (world?.hill ? world.hill(x, z) : 0) + riseAt(x, z);      // the ground under a spot: 0 in town, more on a hill
  function leaves(x, y, z) { let low = 0; for (const c of crowns) { const dx = x - c.x, dz = z - c.z, d2 = (dx * dx + dz * dz) / (c.r * c.r); if (d2 < 1 && y < c.y + c.h) low = max(low, y - max(3.2 + (c.g || 0), c.y - c.h * sqrt(1 - d2) - 1)); } return low; }
  api.leaves = leaves;

  // ── The raised view (haul) only: it rides up over whatever stands where it flies, so the truck stays in sight ──
  // domes to clear: tree crowns, spruces, hydro poles (crossarm and can inside) and the street light on its arm. { x, z, r across, top, mid: where the dome starts }
  const domes = crowns.map((c) => ({ x: c.x, z: c.z, r: c.r + 1, mid: c.y, top: c.y + c.h + 2.5 })), LEAD = 8;
  for (const p of poles) { const g = p.y || 0; domes.push({ x: p.u, z: p.v, r: 5, mid: 36 + g, top: 38.5 + g }); if (p.lamp) domes.push({ x: p.u, z: p.v - (p.v > 0 ? 3.7 : -3.7), r: 4.5, mid: 29.5 + g, top: 29.5 + g }); }
  for (const t of trees) if (t.kind === 'spruce') { const s = t.s || 1, g = t.y || 0; domes.push({ x: t.x, z: t.z, r: 6 * s, mid: 30 * s + g, top: 42 * s + 2 + g }, { x: t.x, z: t.z, r: 13 * s, mid: 10 * s + g, top: 26 * s + g }); }
  /** The height that clears everything at x, z. It starts LEAD feet early, so it glides. */
  function over(x, y, z) { let need = y; for (const c of domes) { const dx = x - c.x, dz = z - c.z; if (abs(dx) > c.r + LEAD || abs(dz) > c.r + LEAD) continue; const k = max(0, hypot(dx, dz) - LEAD) / c.r; if (k < 1) need = max(need, c.mid + (c.top - c.mid) * sqrt(1 - k * k)); } return need; }

  function update(dt, me, turn = { x: 0, y: 0 }) {
    dt = clamp(dt, 1e-4, 0.1); t += dt; const st = me.state, seated = api.rig?.() || me.on || (st.mode !== 'walk' && me.machines?.find((m) => m.kind === st.mode)) || null, on = seated || me.ride || null, mode = on ? (on.kind === 'truck' && api.tall?.() ? 'haul' : on.kind) : st.speed > 11.5 ? 'run' : 'walk', S = SHOT[mode], kShot = ease(dt, on ? 3.2 : 3.6);
    for (const k of ['dist', 'up', 'side', 'fov', 'lead', 'follow', 'wait']) now[k] = first ? S[k] : lerp(now[k], S[k], kShot);
    tall = cam.aspect < 0.9; const O = on ? on.obj.position : me.person.obj.position, head0 = on ? on.obj.rotation.y : me.person.obj.rotation.y, M = seated && VIEW[seated.kind] ? seated : null, head = head0, v = M ? M.state.speed : st.speed;
    const held = !on && !!st.lane; if (turn.x || turn.y || held) idle = 0; else idle += dt;      // held: he works along a line, and his key keeps its meaning. The look stays where he put it

    // ── Aim ──
    api.yaw = wrap(api.yaw - turn.x); if (!M) pitch = clamp(pitch + turn.y, -1.15, 0.42);
    const vx = on ? -sin(head0) * v : st.vx, vz = on ? -cos(head0) * v : st.vz, sp = hypot(vx, vz), H = M || held ? null : api.hint;
    if (M) {                                                                   // on a machine: its working end in sight, or the way ahead (actors/machineview.js)
      const m = M.state, sx = O.x - (m.x ?? O.x), sz = O.z - (m.z ?? O.z), e = M.tip?.() || (M.forks ? M.forks.tip() : { x: M.bit.x, y: 1, z: M.bit.z }), J = api.task?.() || {}; if (mOn !== M) { mOn = M; mv.enter(); }
      const s = mv.update(dt, { kind: M.view || M.kind, x: O.x, z: O.z, face: head0 + (m.swing || 0), v, tip: { x: e.x + sx, y: e.y, z: e.z + sz }, work: J.work ?? null, busy: !!J.busy }, { x: turn.hand === false ? 0 : turn.x, y: turn.hand === false ? 0 : turn.y }, api.yaw,
        world && ((a, b, d, x, y, z) => { const c = cos(b); y += riseAt(x, z); return world.ray(x, y, z, x + sin(a) * c * d, y - sin(b) * d, z + cos(a) * c * d, 0.55, past(M.solid)); }));
      api.yaw = wrap(api.yaw + wrap(s.yaw - api.yaw) * (first ? 1 : ease(dt, 5))); ms.x = s.x - O.x; ms.y = s.y; ms.z = s.z - O.z; ms.dist = s.dist; ms.pitch = s.pitch; ms.low = s.low;
    } else if (H) {                                                                   // a pass is framing it: the mouse leans the view and it springs back
      const p = st.path, line = H.line ?? (p ? Math.atan2(-(p.bx - p.ax), -(p.bz - p.az)) : head); offYaw = clamp(offYaw - turn.x, -2.6, 2.6); offPitch = clamp(offPitch + turn.y, -0.7, 0.5); if (idle > 3) { offYaw *= 1 - ease(dt, 1.1); offPitch *= 1 - ease(dt, 1.1); }      // where you turned it, it stays for a while
      leanT -= dt; if (leanT <= 0 && H.yaw) { leanT = 0.5; const sc = (m) => min(1, room(line + H.yaw * m + offYaw, H.dist, H.height || 7, O.x, O.z, on?.solid)) + (m === 1 ? 0.2 : m > 0 ? 0.1 : 0); let best = lean, bs = sc(lean) + 0.15; for (const m of [1, 0.3, -1]) { const s = sc(m); if (s > bs) { bs = s; best = m; } } lean = best; }      // a wall where the shot wants to stand: look from straighter behind, or from the other side
      const k = ease(dt, (H.k || 2.4) * (hypot(turn.x, turn.y) ? 4 : 1)); api.yaw = wrap(api.yaw + wrap(line + (H.yaw || 0) * lean + offYaw - api.yaw) * k);
    } else {
      offYaw = offPitch = 0; lean = 1; leanT = 0;
      if (idle > now.wait && (on ? sp > 1.5 || abs(on.state.turn || 0) > 0.2 : sp > 2)) {  // swing in behind, gently, and not when he walks at the camera
        const back = on && v < -0.5, want = on ? head : Math.atan2(-vx, -vz), d = wrap(want - api.yaw), w = min(1, (idle - now.wait) / 0.6);
        if (on) api.yaw = wrap(api.yaw + d * ease(dt, now.follow * (back ? 0.5 : 1)) * w); else api.yaw = wrap(api.yaw + clamp(sin(d) * now.follow * min(1, sp / WALKISH), -2.2, 2.2) * w * dt);
        pitch += (S.pitch - pitch) * ease(dt, 0.9) * w;
      }
    }
    // ── Where he is, and a little of where he's going ──
    const kl = ease(dt, 3.2), lx = vx * now.lead, lz = vz * now.lead; lead.x += (lx - lead.x) * kl; lead.z += (lz - lead.z) * kl;
    hintW += ((H ? 1 : 0) - hintW) * ease(dt, H?.k || 2.4); if (first) { lead.x = lead.z = 0; hintW = 0; pitch = S.pitch; }
    haulW = first ? +(mode === 'haul') : haulW + (+(mode === 'haul') - haulW) * ease(dt, 3);
    { const up = on ? on.state.floor || 0 : st.fly || 0; lift = first ? up : lerp(lift, up, ease(dt, 9)); }      // up on something, or in the air: it goes up with him (actors/leap.js)
    const p = P2(O, seated, dt), sy = sin(api.yaw), cy = cos(api.yaw), narrow = tall ? 0.35 : 1, side = now.side * narrow * (1 - hintW);
    let px = p.x + lead.x + cy * side, py = now.up + p.y + lift, pz = p.z + lead.z - sy * side, dist = now.dist * api.zoom * (tall ? on ? 1.12 : 1.3 : 1) + (on ? min(5, abs(v) * 0.09) : 0), pit = pitch - HAUL_TILT * haulW;
    if (last.H || H) { const h = H || last.H; if (H) last.H = { ...H }; const L = h.look, kh = hs.on && !first ? ease(dt, h.k || 2.4) : 1, T = { x: L ? (L.x - p.x) * 0.62 * tight : lead.x, y: L ? (L.y ?? 3 + (on ? lift : 0)) + high(L.x, L.z) : 3.4 + p.y + (on ? lift : 0), z: L ? (L.z - p.z) * 0.62 * tight : lead.z, d: h.dist, h: h.height || 7 }; for (const k in T) hs[k] += (T[k] - hs[k]) * kh; hs.on = true;
      const hd = hs.d, hp = -Math.atan2(hs.h - 3.2, hd) + offPitch; dist = lerp(dist, hd * (tall ? 1.15 : 1), hintW); pit = lerp(pit, hp, hintW); px = lerp(px, p.x + hs.x, hintW); pz = lerp(pz, p.z + hs.z, hintW); py = lerp(py, hs.y, hintW); if (!H && hintW < 0.01) { last.H = null; hs.on = false; } }
    if (!M) mOn = null; mW = first ? +!!M : mW + (+!!M - mW) * ease(dt, 2.8);
    if (mW > 0.002) { px = lerp(px, p.x + ms.x, mW); py = lerp(py, p.y + ms.y, mW); pz = lerp(pz, p.z + ms.z, mW); dist = lerp(dist, ms.dist * api.zoom * (tall ? 1.15 : 1), mW); pit = lerp(pit, ms.pitch, mW); }
    // ── Back off until something's in the way, but never the machine he is on or is just getting off ──
    if (M) mSolid = M.solid; const mine = on?.solid || (mW > 0.02 && mSolid) || null, skip = past(mine);
    if (world) { const a = world.ray(p.x, py, p.z, px, py, pz, 0.62, skip); if (a < 1) { px = lerp(p.x, px, a); pz = lerp(p.z, pz, a); } }
    const cp = cos(pit), bx = sy * cp, by = -sin(pit), bz = cy * cp; let want = dist; if (by < 0) want = min(want, (py - p.y - 0.75) / -by); if (world) want = min(want, dist * world.ray(px, py, pz, px + bx * dist, py + by * dist, pz + bz * dist, 0.55 + 1.45 * haulW, skip));
    want = max(want, 0.5); reach = first ? want : want < reach ? lerp(reach, want, ease(dt, 26)) : lerp(reach, want, ease(dt, 4.2)); if (reach > want * 1.02 && want < dist * 0.98) reach = min(reach, want * 1.02 + 0.2);
    tight = first ? 1 : lerp(tight, clamp((reach - 2) / max(1, dist * 0.6 - 2), 0.15, 1), ease(dt, 2.5));      // squeezed against a wall it stays behind him, not past him
    eye.set(px + bx * reach, max(0.7 + high(px + bx * reach, pz + bz * reach), py + by * reach), pz + bz * reach); look.set(px - bx * 10, py - by * 10, pz - bz * 10);
    // on foot and in the machines it ducks under the leaves (low > 0); raised, it goes over them (low < 0) and tips down to keep looking at the truck
    const low = lerp(leaves(eye.x, eye.y, eye.z), haulW > 0.001 ? eye.y - over(eye.x, eye.y, eye.z) : 0, haulW) * (on?.kind === 'lift' ? 1 - clamp((lift - 3) / 5, 0, 1) : 1);
    duck = first ? low : lerp(duck, low, ease(dt, low < 0 || duck < 0 ? low < duck ? 8 : 1.5 : low > duck ? 9 : 2.5)); eye.y -= duck; look.y -= max(0, duck) * 0.35; if (H && H.look) look.set(px, py, pz); if (mW > 0.002) look.lerp(focus.set(px, py - ms.low, pz), mW);
    const T = api.tip && !on && !H ? api.tip() : null; let nd = 0; if (T) { const sq = clamp((dist * 0.75 - reach) / (dist * 0.35), 0, 1), down = Math.atan2(eye.y - T[1] - riseAt(T[0], T[2]), max(0.5, hypot(T[0] - eye.x, T[2] - eye.z))), have = Math.atan2(eye.y - look.y, hypot(look.x - eye.x, look.z - eye.z)); nd = max(0, down - now.fov * PI / 180 * 0.2 - have) * sq; }
    nod = first ? nd : lerp(nod, nd, ease(dt, 7)); if (nod > 0.002) { const have = Math.atan2(eye.y - look.y, hypot(look.x - eye.x, look.z - eye.z)); look.y = eye.y - Math.tan(min(1.3, have + nod)) * hypot(look.x - eye.x, look.z - eye.z); }
    // ── The leaves in front of what you drive go thin, and come back when you climb out ──
    if (see) { const a = see.uSeeAt.value, b = see.uSeeTail.value, k = first ? +!!on : clamp(a.w + (on ? dt : -dt) * 1.6, 0, 1); if (on) { const back = SEE_BACK * haulW; a.set(O.x, 4.5 + p.y, O.z, k); b.set(O.x + sin(head0) * back, 4.5 + high(O.x + sin(head0) * back, O.z + cos(head0) * back), O.z + cos(head0) * back, on.kind === 'truck' ? 9 : 7); } else a.w = k; }
    // ── Knocks and speed ──
    trauma = max(0, trauma - dt * 1.7); const q = trauma * trauma, n = (a, b) => sin(t * a) * sin(t * b + a); cam.position.copy(eye); cam.position.x += n(47, 31) * q * 0.5; cam.position.y += n(53, 37) * q * 0.5; cam.up.set(0, 1, 0); cam.lookAt(look); cam.rotateZ(n(41, 29) * q * 0.03);
    const fov = now.fov + (on?.kind === 'truck' ? clamp((abs(v) - 12) / 50, 0, 1) * 13 : 0) + (tall ? 10 : 0); if (abs(cam.fov - fov) > 0.02) { cam.fov = fov; cam.updateProjectionMatrix(); }
    me.person.mesh.visible = on ? true : reach > 2.1; first = false;
  }
  // Getting in or out, the anchor slides between the person and the machine instead of jumping.
  let blend = 0, from = null, wasOn = null; const A = { x: 0, y: 0, z: 0 };
  function P2(O, on, dt) {
    if (on !== wasOn) { from = { x: at.x - O.x, z: at.z - O.z }; blend = first ? 0 : 1; wasOn = on; } blend = max(0, blend - dt / 0.7); const k = blend * blend * (3 - 2 * blend);
    at.x = O.x + (from ? from.x * k : 0); at.z = O.z + (from ? from.z * k : 0); A.x = at.x; A.y = high(at.x, at.z); A.z = at.z; return A;
  }
  return api;
}
const WALKISH = 8;
// how much further down the camera looks while a machine rides the trailer: eased in and out, the mouse still tilts on top of it
const HAUL_TILT = 0.18;
// feet from the middle of the truck back to the middle of the trailer it tows
const SEE_BACK = 24;

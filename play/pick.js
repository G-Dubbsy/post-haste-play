// play/pick.js — what E will do, said before you press it. Every step, while you are on foot with your hands free, it asks everything
// that listens for E what it could do from here (their choices()), picks one, and lights it up with a label. Only that one hears the press.
//
//   const pick = makePick({ scene, cam, me, sources: () => [[choice, ...], ...], free: () => may E be chosen now ('hush': no, and it does nothing at all), y: (x, z) => ground });
//   pick.step(input, yaw)     first thing in the fixed step, before anybody reads E
//   pick.draw(dt, touch)      once a frame: the label and the light on the thing itself
//   pick.now                  the choice, or null.   pick.others: what R would switch to
//
// A choice: { key, x, z, y, r, say, w, near, obj, frame, at, more, idle }
//   key   what mine() is asked for (shared/press.js)      say   plain words: "Pick up the chop saw"
//   r     how far out from x, z the thing reaches         w     what it is worth against the others, in feet: below 0 comes first
//   soft  something big: less glow, the edge is enough
//   near  walk-up distance that costs nothing             obj   what to light up. frame: [ax, az, bx, bz, height] when there is no one thing
//   idle  only when there is nothing else at all, and only said at the bottom of the screen
//   k     'Space': work to start (duo/work.js). It has a label of its own beside the one for E, and never competes with it
//   dead  not something E can do: what is missing here ("Set the two posts first"). A grey label with no key, and only when nothing else is close
// The nearest thing in front of you wins. Trouble (a goose, your glove, a friend in a hole) and the tool you were sent for beat a pile of
// material that only happens to be there. R, or the second button on a phone, goes to the next one when more than one is close.
import * as THREE from 'three';
import { E } from '../shared/press.js';
import { makeKeepOff } from './keepoff.js';
import { dress } from './keys.js';
import { lift } from '../shared/rise.js';

const { sin, cos, hypot, min, max } = Math, TURN = 4, STICKY = 0.9, WITHIN = 13, SEEN = 0.15, NO = [];

/** What a choice is worth to somebody standing at st and facing fx, fz: the lowest one wins. */
export function rate(c, st, fx, fz) {
  const dx = c.x - st.x, dz = c.z - st.z, d = hypot(dx, dz), out = max(0, d - (c.r || 0) - (c.near || 0)), face = c.near || d < 0.3 ? 0 : (1 - (dx * fx + dz * fz) / d) * TURN * min(1, d / 2); return out * (c.near ? 0.5 : 1) + face + (c.w || 0);
}
export function makePick({ scene, cam, me, sources, free, y = () => 0, parent = document.body }) {
  const st = me.state; let now = null, was = null, list = NO, why = null, job = null, jobs = NO, jheld = null, t = 0, since = 0, held = null, blocked = false, note = null;
  const same = (a, b) => !!a && !!b && a.key === b.key && (a.id ?? 0) === (b.id ?? 0);
  const pick = {
    get now() { return now; }, get others() { return now ? list.filter((c) => c !== now) : NO; }, get list() { return list; }, /** The work Space would start here. */ get job() { return job; }, /** What is missing here, when that is all there is to say. */ get why() { return why; },
    /** Something close by that needs you while your hands are on the work: { x, z, y, say }, a label only. */
    set note(v) { note = v; },
    step(input, yaw = 0) {
      t += 1 / 60; why = null; const go = free(); if (!go || go === 'hush') { E.on = go === 'hush'; E.key = E.at = E.job = null; now = was = held = job = jheld = null; list = jobs = NO; return; }
      const bx = -sin(st.heading) * 0.8 - sin(yaw), bz = -cos(st.heading) * 0.8 - cos(yaw), l = hypot(bx, bz) || 1, fx = bx / l, fz = bz / l, all = [], J = [];
      for (const S of sources()) for (const c of S || NO) if (c?.dead) why = c; else if (c) { const s = c.k === 'Space'; c.score = rate(c, st, fx, fz) - (same(c, s ? job : now) ? STICKY : 0); (s ? J : all).push(c); }
      J.sort((a, b) => a.score - b.score); let j = J[0] || null; if (jheld) { const h = J.find((q) => same(q, jheld)); if (h && hypot(st.x - jheld.fx, st.z - jheld.fz) < 6) j = h; else jheld = null; }
      let L = all.filter((c) => !c.idle).sort((a, b) => a.score - b.score); if (L.length) { const top = L[0].score; L = L.filter((c, i) => !i || c.score < top + WITHIN); } else L = all.slice(0, 1);
      let c = L[0] || null; if (held) { const h = L.find((q) => same(q, held)); if (h && hypot(st.x - held.fx, st.z - held.fz) < 6) c = h; else held = null; }
      if (L.length > 1 && (input.swap?.pressed || (input.device === 'touch' && input.alt?.pressed && !c?.alt))) {      // go round them in the order they lie, so every press shows another one
        const ring = [...L].sort((a, b) => (a.key + (a.id ?? '')).localeCompare(b.key + (b.id ?? ''))), n = ring[(ring.findIndex((q) => same(q, c)) + 1) % ring.length]; c = n; held = { key: n.key, id: n.id, fx: st.x, fz: st.z }; if (input.alt) input.alt.pressed = false;
      }
      else if (J.length > 1 && (input.swap?.pressed || (input.device === 'touch' && input.alt?.pressed && !c?.alt))) { const ring = [...J].sort((a, b) => String(a.id).localeCompare(String(b.id))), n = ring[(ring.findIndex((q) => same(q, j)) + 1) % ring.length]; j = n; jheld = { key: n.key, id: n.id, fx: st.x, fz: st.z }; if (input.alt) input.alt.pressed = false; }
      job = j; jobs = J; E.job = j?.id ?? null;
      if (!same(c, now)) { was = t - since > SEEN ? now : was; since = t; } now = c; list = L;
      // pressed in the very moment it changed: you meant the one you were looking at. If that is gone, nothing happens
      let act = now; blocked = false; if (input.use.pressed && t - since < SEEN) { act = (was && all.find((q) => same(q, was))) || null; blocked = !act; }
      E.on = true; E.key = act ? act.key : null; E.at = act ? act.at ?? act.id ?? null : null; if ((now && !now.idle) || job) why = null; if (blocked) input.use.pressed = false;
    },
    draw(dt, touch) { const c = now && !now.idle ? now : null, n = c || note || why, o = c && pick.others[0], more = o ? [['R', `or: ${o.say}`, list.length - 2]] : null; tagE(n, c, touch, more, null); const p = !c && jobs.length > 1 ? jobs.find((q) => q !== job) : null; tagJ(job, job, touch, p ? [['R', `or: ${p.say}`, jobs.length - 2]] : null, n ? tagE : null); light(dt, c); },
    dispose() { tagE.tag.remove(); tagJ.tag.remove(); css.remove(); light(0, null); root.removeFromParent(); own.removeFromParent(); E.on = false; E.key = E.at = E.job = null; },
  };

  // ── The labels ── one for E, and one for the work Space starts
  const css = document.createElement('style'); css.textContent = `.plab{position:fixed;left:0;top:0;pointer-events:none;z-index:4;transition:opacity .12s;white-space:nowrap;padding:7px 15px 8px 9px;border-radius:12px;background:rgba(18,22,26,.8);border:2.5px solid #ffd23a;font-size:20px;font-weight:800;line-height:1.25;box-shadow:0 3px 14px rgba(0,0,0,.35)} .plab b{display:inline-block;min-width:1.15em;padding:0 8px;margin-right:9px;border-radius:6px;background:#ffb02e;color:#221;text-align:center} .plab small{display:block;font-size:14px;font-weight:600;margin-top:4px;opacity:.96} .plab small b{margin-right:6px;padding:0 6px} .plab.note{border-color:#ff6a4a} .plab.why{border-color:rgba(255,255,255,.55);padding-left:15px;font-weight:700;font-size:18px} .plab.job{border-color:#7fd6ff} .plab.job b{background:#7fd6ff} .plab.new{animation:picknew .22s} @keyframes picknew{0%{scale:.86}60%{scale:1.06}100%{scale:1}} @media (max-width:700px){.plab{font-size:16px} .plab small{font-size:12px}}`; document.head.append(css);
  const V = new THREE.Vector3(), keepOff = makeKeepOff(), tagE = makeTag('pick', 'E'), tagJ = makeTag('pickjob', 'Space'); tagJ.tag.classList.add('job');
  function makeTag(id, KEY) {
    const tag = document.createElement('div'); tag.id = id; tag.className = 'plab off'; parent.append(tag); let text = '', px = 0, py = 0, shown = false;
    /** n: what to say. c: it is something the key does. other: more of them close by. over: the other label, when it is up too: never on top of it. */
    const label = (n, c, touch, other, over) => {
      if (!n) { if (shown) { shown = false; tag.classList.add('off'); text = ''; } label.box = null; return; }
      const K = (k, w) => `${touch ? '' : `<b>${k}</b>`}${w}`, more = [...(other || []).map(([k, w, m]) => `${K(k, w)}${touch ? ' (Switch)' : ''}${m > 0 ? `, ${m} more` : ''}`), ...[].concat(c?.more || []).map(([k, w]) => K(k, w))].filter(Boolean), head = n.dead ? n.say : K(KEY, n.say), html = head + more.map((m) => `<small>${m}</small>`).join('');
      if (html !== text) { const fresh = !text || !text.startsWith(head); text = html; tag.innerHTML = html; dress(tag); tag.classList.toggle('note', !c && !n.dead); tag.classList.toggle('why', !!n.dead); if (fresh) { tag.classList.remove('new'); void tag.offsetWidth; tag.classList.add('new'); } label.w = tag.offsetWidth; label.h = tag.offsetHeight; }
      lift(V.set(n.x, y(n.x, n.z) + (n.y ?? 3), n.z)).applyMatrix4(cam.matrixWorldInverse); const behind = V.z > -0.5, f = 1 / Math.tan(cam.fov * Math.PI / 360), d = max(0.5, -V.z), nx = behind ? (V.x < 0 ? -1 : 1) : V.x * f / cam.aspect / d, ny = behind ? -0.3 : V.y * f / d, w = label.w || 200, h = label.h || 40;
      let [X, Y] = keepOff(min(innerWidth - w / 2 - 12, max(w / 2 + 12, (nx + 1) / 2 * innerWidth)), min(innerHeight * 0.74 - h, max(innerHeight * 0.2, (1 - ny) / 2 * innerHeight - h - 14)), w, h); const o = over?.box; if (o && Math.abs(X - o.x) < (w + o.w) / 2 + 8 && Y < o.y + o.h + 8 && Y + h > o.y - 8) { Y = o.y - h - 10 > innerHeight * 0.1 ? o.y - h - 10 : o.y + o.h + 10; [X, Y] = keepOff(X, Y, w, h); }
      const k = shown ? 0.35 : 1; px += (X - px) * k; py += (Y - py) * k; tag.style.translate = `${(px - w / 2).toFixed(1)}px ${py.toFixed(1)}px`; /* not transform: the little pop (scale) would then throw it to the left, over the table */ label.box = { x: px, y: py, w, h }; if (!shown) { shown = true; tag.classList.remove('off'); }
    }; label.tag = tag; label.box = null; return label;
  }

  // ── The light on the thing itself: a yellow edge all round it and a glow that breathes. Its own material is never touched ──
  const root = new THREE.Group(); root.name = 'pick'; root.matrixWorldAutoUpdate = false; scene.add(root); let on = null, parts = [], beat = 0; const YEL = '#ffd21f';
  const edge = new THREE.MeshBasicMaterial({ color: YEL, side: THREE.BackSide, toneMapped: false, fog: false }), glow = new THREE.MeshBasicMaterial({ color: YEL, transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  edge.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
    vec3 nE = normal;
    #ifdef USE_INSTANCING
      nE = mat3(instanceMatrix) * nE;
    #endif
    nE = normalize(mat3(modelViewMatrix) * nE + vec3(1e-5)); gl_Position = projectionMatrix * vec4(mvPosition.xyz + nE * (0.02 + 0.0042 * -mvPosition.z), 1.0);`); };
  const bar = new THREE.BoxGeometry(1, 1, 1), ring = new THREE.Mesh(new THREE.RingGeometry(0.82, 1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: YEL, transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4 })), frame = [0, 1, 2, 3].map(() => new THREE.Mesh(bar, new THREE.MeshBasicMaterial({ color: YEL, toneMapped: false, transparent: true, opacity: 0.8 })));
  const own = new THREE.Group(); for (const m of [ring, ...frame]) { m.visible = false; m.renderOrder = 5; own.add(m); } scene.add(own); const warm = [edge, glow].map((m) => { const q = new THREE.Mesh(bar, m); q.scale.setScalar(0.001); q.position.y = -5; own.add(q); return q; });      // drawn once, too small to see, so the first real one doesn't stall the picture
  function twin(m, mat) {
    let q; if (m.isInstancedMesh) { q = new THREE.InstancedMesh(m.geometry, mat, 0); q.instanceMatrix = m.instanceMatrix; q.count = m.count; } else if (m.isSkinnedMesh) { q = new THREE.SkinnedMesh(m.geometry, mat); q.bindMode = m.bindMode; q.bind(m.skeleton, m.bindMatrix); } else q = new THREE.Mesh(m.geometry, mat);
    q.matrixAutoUpdate = q.matrixWorldAutoUpdate = false; q.frustumCulled = false; q.renderOrder = mat === glow ? 6 : 0; q.userData.of = m; root.add(q); return q;
  }
  const shows = (m) => { for (let o = m; o; o = o.parent) if (!o.visible) return false; return true; };
  function light(dt, c) {
    const all = [].concat(c?.obj || []).filter((o) => o?.parent), obj = all[0] || null; if (obj !== on) { for (const q of parts) { q.removeFromParent(); if (q.isInstancedMesh) q.instanceMatrix = new THREE.InstancedBufferAttribute(new Float32Array(16), 16); } parts = []; on = obj; if (obj) { warm.forEach((q) => q.removeFromParent()); for (const o of all) o.traverse((m) => { if (m.isMesh && parts.length < 160 && !m.material?.transparent && m.geometry?.attributes.normal) parts.push(twin(m, edge), twin(m, glow)); }); } }
    beat += dt; const k = 0.5 + 0.5 * sin(beat * 6.5); glow.opacity = (0.1 + 0.24 * k) * (c?.soft ? 0.3 : 1);
    for (const q of parts) { const m = q.userData.of; q.visible = shows(m); if (!q.visible) continue; if (q.geometry !== m.geometry) q.geometry = m.geometry; if (q.isInstancedMesh) q.count = m.count; q.matrixWorld.copy(m.matrixWorld); if (q.isSkinnedMesh) q.bindMatrixInverse.copy(m.bindMatrixInverse); }
    const F = c && !obj ? c.frame : null, R = c && !obj && !F && !c.bare; ring.visible = !!R; if (R) { ring.position.set(c.x, y(c.x, c.z) + 0.1, c.z); ring.scale.setScalar(max(1.3, c.r || 0) * (1 + 0.06 * k)); }
    frame.forEach((m, i) => { m.visible = !!F; if (!F) return; const [ax, az, bx, bz, h] = F, L = hypot(bx - ax, bz - az), g = y(ax, az), a = -Math.atan2(bz - az, bx - ax); m.rotation.y = a; const w = 0.12 + 0.05 * k; if (i < 2) { m.position.set(i ? bx : ax, g + h / 2, i ? bz : az); m.scale.set(w, h, w); } else { m.position.set((ax + bx) / 2, g + (i === 2 ? 0.15 : h), (az + bz) / 2); m.scale.set(L, w, w); } });
  }
  return pick;
}

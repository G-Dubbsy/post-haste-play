// play/drive.js — the start of every game: in the truck, somewhere else in town, the Project 900 to 1,600 ft of road away.
//
//   route: from play/route.js, or null (no drive: ?drive=0, or the friend, whose host has it)
//   const drive = makeDrive({ S, route, truck, trailer, me, build, scene });
//   seated: he skips it from the driver's seat only: on foot nothing changes round him (Career, play/careerplay.js)
//   drive.step(dt)   fixed step while it lasts. drive.on: still driving. drive.hint(K): { h, mark, loud } for the bottom line.
// Its own clock: never the build clock, never the medal. A tip for a quick drive, $100 more when nothing fell off.
// Hold Enter to skip it (parked at the curb, no tip). Stuck for 12 s: it says so.
import * as THREE from 'three';
import { emit } from '../shared/bus.js';
import { thePad } from '../shared/pads.js';

const { hypot, sin, cos, abs, max, min, round } = Math;
const clock = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
export function makeDrive({ S, route, truck, trailer, me, build, scene, most = { quick: 150, clean: 100 }, seated = false, say = () => {}, look = () => {} }) {
  const T = S.truck, C = S.customer, num = S.num, addr = `${num} ${S.name}`;
  const box = { x: T.x, z: T.z, h: T.heading, hl: 34, hw: 9 };
  // the parking box: orange paint on the road, glowing while you're on your way
  const g = new THREE.Group(), mat = new THREE.MeshBasicMaterial({ color: '#ff8a1e', transparent: true, opacity: 0.22, depthWrite: false, toneMapped: false }), line = new THREE.MeshBasicMaterial({ color: '#ffb02e', transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false });
  { const fill = new THREE.Mesh(new THREE.PlaneGeometry(box.hw * 2, box.hl * 2).rotateX(-Math.PI / 2), mat); fill.position.y = 0.06; g.add(fill); for (const [w, d, x, z] of [[box.hw * 2, 0.5, 0, box.hl], [box.hw * 2, 0.5, 0, -box.hl], [0.5, box.hl * 2, box.hw, 0], [0.5, box.hl * 2, -box.hw, 0]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), line); m.position.set(x, 0.07, z); g.add(m); } for (let i = 0; i < 6; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.25, 6, 0.25), line); m.position.set((i % 2 ? 1 : -1) * box.hw, 3, -box.hl + (i >> 1) * box.hl); g.add(m); } }
  g.position.set(box.x, 0, box.z); g.rotation.y = box.h; g.renderOrder = 2; scene.add(g);
  let on = !!route, secs = 0, wp = 0, held = 0, best = 1e9, still = 0, t = 0;
  const key = (e, d) => { if (e.code === 'Enter' || e.code === 'NumpadEnter') { if (d && !e.repeat) held = 1e-6; else if (!d) held = 0; } }, kd = (e) => key(e, true), ku = (e) => key(e, false);
  addEventListener('keydown', kd); addEventListener('keyup', ku);
  // phones and tablets get a button to hold; a game pad holds Options (Start)
  let padHeld = false, btn = null; if (route && matchMedia('(pointer: coarse)').matches) { btn = document.createElement('button'); btn.textContent = 'Hold to skip the drive'; btn.style.cssText = 'position:fixed;right:14px;top:14px;z-index:6;padding:10px 14px;border-radius:12px;border:0;font:700 15px Arial;color:#fff;background:rgba(20,24,28,.6);touch-action:none'; btn.onpointerdown = (e) => { e.preventDefault(); held = 1e-6; }; btn.onpointerup = btn.onpointercancel = btn.onpointerleave = () => { held = 0; }; document.body.append(btn); }
  const inBox = (x, z) => { const dx = x - box.x, dz = z - box.z, c = cos(box.h), s = sin(box.h); return abs(dx * c - dz * s) < box.hw + 2 && abs(dx * s + dz * c) < box.hl + 4; };
  const onLot = (x, z) => { const dx = x - C.x, dz = z - C.z, c = cos(C.rot), s = sin(C.rot), lx = dx * c - dz * s, lz = dx * s + dz * c; return abs(lx) < C.w / 2 + 2 && lz < 4 && lz > -60; };
  const left = () => { const p = route.points, s = truck.state; let d = hypot(p[wp][0] - s.x, p[wp][1] - s.z); for (let k = wp; k < p.length - 1; k++) d += hypot(p[k + 1][0] - p[k][0], p[k + 1][1] - p[k][1]); return d; };
  const D = {
    route, get on() { return on; }, get secs() { return secs; }, result: null, box,
    /** Parked at the curb, no tip. */
    skip() { if (!on || truck.taken) return; D.before?.(); truck.place(T.x, T.z, T.heading); trailer.hookUp(); if (me.on !== truck) me.state.mode = 'truck'; D.end(true); look(T.heading); },
    /** The friend's screen: the box shows while the host's drive lasts. */
    paint(v) { g.visible = v; },
    end(skipped) {
      on = false; g.visible = false; btn?.remove(); removeEventListener('keydown', kd); removeEventListener('keyup', ku); const lost = D.lost?.() || 0, par = route ? route.feet / 30 + 12 : 60, tip = skipped ? 0 : round(most.quick * max(0, min(1, (2.2 * par - secs) / (1.2 * par))) / 5) * 5, clean = skipped || lost ? 0 : most.clean;
      D.result = { secs, tip, clean, skipped, lost }; build.money += tip + clean;
      const words = skipped ? `You're here. ${addr}` : `You're here! ${clock(secs)} drive. ${tip ? `$${tip} tip` : 'No tip'}${clean ? `, nothing lost: $${clean}` : ''}`; say(words, 5); emit('arrive', { x: truck.state.x, y: 3, z: truck.state.z, tip, clean });
    },
    step(dt) {
      if (!on) return; t += dt; if (me.on === truck || me.state.mode === 'truck' || truck.taken || secs > 0) secs += dt; const s = truck.state, p = route.points;
      if (wp < p.length - 1 && hypot(p[wp][0] - s.x, p[wp][1] - s.z) < 34) wp++;
      { const rest = (k) => { let d = hypot(p[k][0] - s.x, p[k][1] - s.z); for (let j = k; j < p.length - 1; j++) d += hypot(p[j + 1][0] - p[j][0], p[j + 1][1] - p[j][1]); return d; }; for (let k = p.length - 1; k > wp; k--) if (rest(k) < rest(wp) - 20) { wp = k; break; } }      // took a short cut: the arrow follows
      const d = left(); if (d < best - 5) { best = d; still = 0; } else still += dt;
      const pad = !!thePad()?.buttons[9]?.pressed; if (pad && !padHeld) held = 1e-6; else if (!pad && padHeld) held = 0; padHeld = pad;
      if (held > 0 && seated && me.on !== truck) held = 0; if (held > 0) { held += dt; if (held > 0.9) { D.skip(); return; } }
      if (abs(s.speed) < 1.5 && (inBox(s.x, s.z) || onLot(s.x, s.z)) && hypot(s.x - T.x, s.z - T.z) < 90) D.end(false);
      mat.opacity = 0.18 + 0.1 * (0.5 + 0.5 * sin(t * 4));
    },
    hint(K) {
      if (!on) return null; const p = route.points[wp], last = wp === route.points.length - 1, d = round(left() / 10) * 10, mark = [p[0], last ? 4 : 8, p[1], addr, last ? `${addr}, ${d.toLocaleString('en-CA')} ft` : `${addr}, ${d.toLocaleString('en-CA')} ft`];
      if (truck.taken) return { h: held > 0 ? 'Not while your friend is driving' : '', mark };      // the friend at the wheel: just the way there
      if (held > 0) return { h: 'Skipping the drive…', mark, loud: true };
      if (seated && me.on !== truck) return { h: hypot(me.state.x - truck.state.x, me.state.z - truck.state.z) > 6 ? 'Back to the truck' : '', mark: [truck.state.x, 8, truck.state.z, 'Truck'], loud: false };
      if (still > 12 || me.on !== truck) return { h: me.on !== truck && hypot(me.state.x - truck.state.x, me.state.z - truck.state.z) > 6 ? `Back to the truck. ${K('hold Enter', 'skip the drive')}` : K('hold Enter', 'skip the drive'), mark: me.on === truck ? mark : [truck.state.x, 8, truck.state.z, 'Truck'], loud: still > 12 };
      return { h: last && d < 200 ? 'Park in the orange box' : '', mark };
    },
    dispose() { btn?.remove(); removeEventListener('keydown', kd); removeEventListener('keyup', ku); g.removeFromParent(); },
  };
  if (!route) g.visible = false;
  return D;
}

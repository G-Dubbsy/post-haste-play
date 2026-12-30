// view/shots/cut.js: the top rail cut to length, as near as his nose. The best saw he has (or a hacksaw) goes down through a hollow galvanised pipe on the painted line, seen a little from above and from the
// side of the loose end: through its open mouth you see the blade come down inside. Everything is drawn from now.shot (plans/NEXT-fun.md 4.3); nothing here decides anything.
//
//   shot: { tool: { name: 'bandsaw' | 'hacksaw', lv: 0..5 }, d: 0..1, over: ms past 100% or null, x: -1.3..1.3, lean: degrees, path: Float32Array(64), sag: degrees, fell: seconds or -1,
//           end: 'plain' | 'loop' | 'swivel', od: ft, black, rock: -1..1 where the saw is on its stroke, press: 0..1 how hard he is on it, bite: 0..1 how fast it cuts, bind: 0..1 how stuck it is (all four may be left out),
//           bands: [[early P G O B], [late P G O B]] in ms, line: [P G O B] how far off level each ends, in x, secs: how long this saw takes for a whole cut (may be left out: from CUT) }
//   rim(now): the two gauges round the window. Over the top how level the cut is: its hand stands straight up while it is level. Along the bottom, from left to right, how deep it is, and then the second after it is through: when to ease off.
//   PERFECT there is lit from 290 ms before the cut is through.
import * as THREE from 'three';
import { CUT } from '../../fence/now/dials.js';
import { TONE } from '../../fence/look.js';
import { TURN, GRADE_AT, stopsOf, handAt, lineBands, secsOf as usualSecs } from '../../fence/now/cutmath.js';
import { mixed, cutPipe, build, glints, stream, steelAt, timing, clamp, mix, soft, SLOT } from './cutparts.js';
import { bandSaw, hackSaw } from './saws.js';
import { lookOf } from '../../shared/rust.js';

const { sin, cos, abs, min, max, PI, sqrt, floor } = Math, RAD = PI / 180;
/** Feet along the pipe for 1 of x. A PERFECT line is 0.3 of x: exactly while the blade is inside the red. */
export const WIDE = 0.033;
/** How much of the way round the rim is depth. The rest is the second after it is through. */
export { TURN };
/** The camera: where from (the middle of the cut is 0,0,0), what it looks at, how it comes nearer with the cut, and where it goes once the end has dropped, to look at the cut end. */
const CAM = { fov: 30, from: [0.462, 0.270, 0.520], at: [0.006, -0.012, 0], near: 0.05, end: [0.485, 0.195, 0.405], endAt: [-0.022, -0.028, 0] };
const FITTING = { gap: 0.034, z: -0.055, from: -0.140, to: 0.110, post: 0.205 };
/** The band saw rocked over the pipe: how far it tips and slides, radians and feet, all the way out. */
const ROCK = { turn: 0.13, slide: 0.055 };
/** What is left of an early cut tears: how far the lip sticks out, feet. */
const LIPS = { least: 0.012, most: 0.030 };

// ── the gauge ──
export const secsOf = (shot) => { const T = shot.tool || {}; return shot.secs || usualSecs(T.lv ?? 5, T.name === 'hacksaw'); };
const usual = (lv) => [0, 1].map((e) => CUT.best[e].map((b, i) => mix(CUT.rusty[e][i], b, clamp(lv / 5))));
/** ms still to go until it is through. */
export const toGo = (shot) => (1 - timing(shot.d || 0)) * secsOf(shot) * 1000;
/** The two gauges on the rim, in turns from the top. SIDE: as far as the level goes each way, EDGE: x there. FROM, TO: the drop, from the left end of the bottom to the right one. NOTYET: its colour up to where he may ease off. */
export const RIM = { side: 0.2, edge: CUT.edge, from: 0.72, to: 0.28 }; const NOTYET = '#59646c';
export const levelAt = (x) => RIM.side * clamp(x / RIM.edge, -1, 1), dropAt = (u) => mix(RIM.from, RIM.to, u);
/** What each of the sixteen arcs is, clockwise from the top: the level to the right, the drop from its far end back, the level from the left up to the top. */
const ARCS = [4, 3, 2, 1, 0, ...[...GRADE_AT].reverse(), 0, 1, 2, 3, 4], LIT = 5 + GRADE_AT.length - 2;
function lay(arcs, bands, secs, line) {
  const stops = stopsOf(bands, secs), off = [0, ...line.map((v) => levelAt(v)), RIM.side], n = GRADE_AT.length;
  for (let i = 0; i < 5; i++) { arcs[i].from = off[i]; arcs[i].to = max(off[i], off[i + 1]); const o = arcs[arcs.length - 1 - i]; o.from = 1 - arcs[i].to; o.to = 1 - off[i]; }
  for (let i = 0; i < n; i++) { const o = arcs[5 + n - 1 - i]; o.from = dropAt(max(stops[i], stops[i + 1])); o.to = dropAt(stops[i]); }
}

export function make({ parts, mats }) {
  const Rc = 0.06915, RC = Rc * 1.28, FY = -Rc - FITTING.gap - RC;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(CAM.fov, 1, CAM.near, 12), stuff = mixed(mats), pipe = cutPipe({ mix: stuff.plain }), loose = new THREE.Group(), saw = new THREE.Group(), hot = stream(110), lamp = new THREE.PointLight('#ff9a3c', 0, 0.5, 2), hotAt = glints(2);
  loose.add(pipe.off); const side = new THREE.DirectionalLight('#dfeaff', 1.5); side.position.set(4, 1.2, 1.6); const under = parts.spot(0.34, 0.17, 0.85, { round: Rc * 1.28 + 0.0012 }), shade = parts.spot(0.30, 0.22, 0.7, { round: Rc + 0.0011 });
  scene.add(parts.light(), side, under, shade, pipe.rail, loose, saw, hot.obj, lamp, hotAt.obj);

  // ── the end post and the cup the rail goes into, one for each way a side can end ──
  const ends = {};
  function fitting(kind) {
    const b = build(40), zinc = () => b.ink('#7d868c', 0.7, 0.78), dark = () => b.ink('#5f676c', 0.7, 0.9), ax = (x) => [x, FY, FITTING.z]; zinc();
    if (kind === 'loop') { // a loop cap: the rail goes through the ring on top of the post
      b.turn(ax(-0.05), ax(0.05), [[0, RC * 0.86], [0, RC], [0.12, RC * 1.07], [0.5, RC * 1.10], [0.88, RC * 1.07], [1, RC], [1, RC * 0.86], [0, RC * 0.86]], 36); b.turn([0.0, FY - RC, FITTING.z], [0.0, FY - RC - 0.1, FITTING.z], [[0, 0.06], [0.3, 0.075], [1, 0.09]], 20);
    } else {
      const r = RC * 0.88, to = kind === 'swivel' ? 0.045 : FITTING.to; b.turn(ax(FITTING.from), ax(to), [[0.05, r], [0, r + 0.002], [0, RC * 1.05], [0.03, RC * 1.07], [0.075, RC * 1.05], [0.09, RC], [0.84, RC], [0.93, RC * 0.93], [1, RC * 0.7], [1, 0]], 36); dark().turn(ax(FITTING.from + 0.02), ax(FITTING.from + 0.022), [[0, 0], [1, r]], 24);
      if (kind === 'swivel') { zinc().prism([[FITTING.z - 0.02, FY - 0.052], [FITTING.z + 0.02, FY - 0.052], [FITTING.z + 0.02, FY + 0.052], [FITTING.z - 0.02, FY + 0.052]], to - 0.01, to + 0.06, 0.006).turn([to + 0.034, FY - 0.075, FITTING.z], [to + 0.034, FY + 0.082, FITTING.z], [[0, 0], [0, 0.013], [0.9, 0.013], [0.9, 0.022], [0.98, 0.022], [1, 0.016], [1, 0]], 14); }
      // the post it hangs on: a dome on top, the band round it with its bolt
      const p = FITTING.post + (kind === 'swivel' ? 0.015 : 0), pr = 0.099; zinc().turn([p, -0.6, FITTING.z], [p, FY + 0.075, FITTING.z], [[0, pr], [0.90, pr], [0.90, pr * 1.08], [0.93, pr * 1.08], [0.965, pr * 0.95], [0.99, pr * 0.55], [1, 0]], 32); b.turn([p, FY - 0.04, FITTING.z], [p, FY + 0.012, FITTING.z], [[0, pr], [0, pr * 1.09], [1, pr * 1.09], [1, pr]], 32);
    }
    const start = b.count, top = (x, w, z0, z1) => { // a scratch lies over the top of it: a dark groove with a bright edge each side
      const R1 = (kind === 'loop' ? RC * 1.10 : RC) + 0.0005, n = 7, P = (z, off) => { const a = Math.asin(clamp(z / R1, -1, 1)); return [x + off + z * 0.10, FY + cos(a) * R1, FITTING.z + sin(a) * R1]; };
      for (let i = 0; i < n; i++) { const za = mix(z0, z1, i / n), zb = mix(z0, z1, (i + 1) / n), k = (z) => w * (0.25 + 0.75 * sin(PI * clamp((z - z0) / (z1 - z0)) ** 0.8)), a = k(za), c = k(zb); for (const [o0, o1, ink] of [[-1.7, -0.7, '#f4f7f8'], [-0.7, 0.7, '#15181a'], [0.7, 1.7, '#dfe5e8']]) { b.ink(ink, ink === '#15181a' ? 0 : 0.7, ink === '#15181a' ? 0.9 : 0.35, { grain: 0 }); b.quad(P(za, o0 * a), P(zb, o0 * c), P(zb, o1 * c), P(za, o1 * a)); } }
    };
    const cuts = [start]; for (const [x, w, a, c] of [[0.004, 0.0030, -0.045, 0.062], [0.021, 0.0025, -0.03, 0.070], [-0.014, 0.0022, -0.055, 0.050]]) { top(x, w, a, c); cuts.push(b.count); }
    const o = new THREE.Mesh(b.done(0.22), stuff.plain); o.name = `fitting ${kind}`; o.visible = false; scene.add(o); return { o, cuts, was: -1, black: false, tint: Float32Array.from(o.geometry.attributes.color.array), start };
  }
  for (const k of ['plain', 'loop', 'swivel']) ends[k] = fitting(k);
  const paintEnd = (E, black) => { if (E.black === black) return; E.black = black; const c = E.o.geometry.attributes.color, q = new THREE.Color('#25292c'); for (let i = 0; i < E.start; i++) { if (black) c.setXYZ(i, q.r, q.g, q.b); else c.setXYZ(i, E.tint[i * 3], E.tint[i * 3 + 1], E.tint[i * 3 + 2]); } c.needsUpdate = true; };

  // ── what it remembers from one picture to the next (nothing of it counts for anything) ──
  const saws = { hack: null, band: null };      // both are kept: the band saw of the level he has, and the hacksaw he gets when that is not in his hands
  let s = {}, tool = null, bandIs = '', kind = '', end = null, t = 0, was = { d: 0, over: null }, idle = 9, away = 0, spin = 0, sag0 = 0, stay = 0; const eye = new THREE.Vector3(), to = new THREE.Vector3(), a1 = new THREE.Vector3(), a2 = new THREE.Vector3();
  /** Where along the pipe the blade was at depth q: his path as far as it goes, then where the blade is now. */
  const X = (q) => { const p = s.path, d = s.d || 0, x = s.x || 0; if (!p?.length || d <= 0) return x * WIDE; const n = p.length - 1, u = clamp(q) * n, last = d * n, i = floor(u), a = i <= last ? p[i] : x, j = i + 1, b = j <= last ? p[min(n, j)] : x, span = min(1, max(1e-6, last - i)); return (j <= last ? mix(a, b, u - i) : mix(a, x, clamp((u - i) / span))) * WIDE; };
  const arcs = ARCS.map((g) => ({ from: 0, to: 0, colour: TONE[g] || NOTYET })), gauge = { arcs, hand: 0, hand2: 0, glow: 0 }, laid = { secs: 0, k: '' }; let own = null;

  function pick(shot) {
    const T = shot.tool || {}, k = T.name === 'hacksaw' ? 'hacksaw' : `bandsaw ${clamp(Math.round(T.lv ?? 5), 0, 5)}`; if (k !== kind) { const hack = k === 'hacksaw', had = hack ? 'hack' : 'band'; if (!hack && bandIs !== k) { saws.band?.dispose(); saws.band = null; bandIs = k; } kind = k; tool = saws[had]; if (!tool) { tool = saws[had] = hack ? hackSaw({ mix: stuff }) : bandSaw({ mix: stuff, lv: +k.slice(8) }); } saw.clear(); saw.add(tool.obj); }
    const E = ends[shot.end] || ends.plain; if (E !== end) { if (end) end.o.visible = false; end = E; end.o.visible = true; } paintEnd(end, !!shot.black);
  }
  const look0 = (f, g) => (g ? soft(0.12, 0.62, f) : 0);
  function set(shot) { s = shot; pick(shot); pipe.size(shot.od || 0.1383, !!shot.black); was.d = shot.d || 0; was.over = shot.over; idle = 9; away = 0; spin = 0; sag0 = shot.sag || 0; stay = 0; own = usual(clamp(shot.tool?.lv ?? 5, 0, 5)); laid.secs = 0; }

  function step(dt, now) {
    s = now.shot || s; pick(s); t += dt; const d = clamp(s.d || 0), R = pipe.R, hack = kind === 'hacksaw', rusty = !hack && !(s.tool?.lv ?? 5), fell = s.fell ?? -1, gone = fell >= 0, over = s.over || 0;
    // is it cutting? Only by looking: the depth or the time past the end moved since the last picture
    if (dt > 0) { idle = abs(d - was.d) > 1e-7 || (s.over != null && s.over !== was.over) ? 0 : idle + dt; was.d = d; was.over = s.over; }
    const on = s.bite === undefined ? idle < 0.09 && (d > 0 || over > 0) : d < 1 ? s.bite > 0.02 : idle < 0.09, bite = s.bite === undefined || d >= 1 ? 1 : s.bite, load = on ? (d < 1 ? steelAt(d) * bite : gone && over > 400 ? 0.5 : 0) : 0, push = s.press ?? (on ? 1 : 0), stuck = s.bind || 0, rock = clamp(s.rock || 0, -1, 1), runs = s.press === undefined ? on : push > 0.3 && !(gone && !on);
    spin += ((runs ? 1 - 0.85 * stuck : 0) - spin) * (1 - Math.exp(-dt * (runs ? 14 : 3))); away = gone && !on ? min(1, away + dt / 0.42) : 0;

    // the slot, along the way he steered, and the lip where it tore
    const early = gone && d < 0.985, lip = early ? mix(LIPS.least, LIPS.most, soft(0.985, 0.6, d)) * soft(0, 0.05, fell) : 0, x = (s.x || 0) * WIDE; pipe.cut(d, X, lip, x);

    // the loose end: sags on its last steel, swings down, falls
    if (!gone) sag0 = s.sag || 0; const Yb = pipe.Y(d), hinge = max(-R, Yb), drop = gone ? max(0, fell - 0.09) : 0, ang = gone ? mix(sag0, 40, soft(0, CUT.fall, fell)) + 160 * drop : s.sag || 0, fall = 16 * drop * drop; pipe.off.visible = fall < CUT.drop + 0.1;
    if (pipe.off.visible) { const a = -ang * RAD, c = cos(a), n = sin(a), hx = X(d) + SLOT / 2; pipe.off.rotation.set(gone ? drop * 1.6 : 0, 0, a); pipe.off.position.set(hx - (hx * c - hinge * n) + drop * 0.30, hinge - (hx * n + hinge * c) - fall, drop * 0.95); }

    // the saw. It leans half as far again as the number says, so it is seen; about the middle of the blade, so it stays in its slot
    const tilt = (s.lean || 0) * 1.5 * RAD;
    const hover = 0.013 * (1 - soft(0, 0.012, d)) * (1 - 0.6 * push) + 0.011 * (1 - push) * (gone ? 0 : 1),      // it sinks as he leans on it, and comes up a little when he eases off
       press = d >= 1 ? 0.004 + (FITTING.gap - 0.0035) * soft(0, 420, over) : 0, up = away * away * (3 - 2 * away), shake = (rusty ? 0.0024 : 0.0007) * spin * (0.35 + load) + 0.0022 * stuck, j = (a, b) => sin(t * a) * 0.6 + sin(t * b + 1.7) * 0.4;
    saw.position.set(x + j(171, 263) * shake * 0.6, Yb - press + hover + j(197, 311) * shake + up * 0.34, 0); saw.rotation.set(up * 0.12 + (rusty ? j(37, 61) * 0.006 * spin : 0) - (hack ? 0.03 : ROCK.turn) * rock, 0, -tilt); saw.position.x -= sin(tilt) * 0.024; if (!hack) saw.position.z = -ROCK.slide * rock; saw.visible = away < 1; tool.run(dt, spin, rock);

    under.position.set(gone ? -0.06 : 0.01, FY, FITTING.z); under.rotation.x = -PI / 2 + 0.25; under.material.opacity = 0.85 - 0.25 * look0(fell, gone); shade.position.set(-0.185, 0, 0); shade.rotation.x = -PI / 2 + 0.45; shade.visible = saw.visible && !hack; shade.material.opacity = 0.75 * (1 - up);

    // sparks: thick in the walls, thin in the hollow, thrown the way the blade runs (at him). A hacksaw only drops filings
    const cutY = Yb, zo = sqrt(max(0, R * R - min(R, abs(cutY)) ** 2)), much = !on ? 0 : hack ? (d < 1 ? 34 * bite * (0.4 + load) : 0) : d < 1 ? 45 * bite + 700 * load : gone && over > 400 ? 90 : 0, scar = d >= 1 && gone, sy = scar ? FY + RC : cutY, sz = scar ? FITTING.z + 0.06 : zo;
    if (much) { hot.emit(x, sy + 0.001, sz + 0.004, much * dt * 0.8, hack ? [0.1, -0.7, 0.35] : [-0.25, 0.25, 2.3]); if (d < 1) hot.emit(x, sy, -zo * 0.9, much * dt * 0.2, hack ? [0, -0.5, -0.4] : [0.5, 0.9, 0.7]); } hot.step(dt);
    const glow = much ? (hack ? 0.12 : 0.45 + 0.9 * load) * (0.8 + 0.2 * sin(t * 90)) : 0; stay += (glow - stay) * min(1, dt * 24 + (dt ? 0 : 1)); hotAt.obj.visible = stay > 0.02; hotAt.face(cam); hotAt.put(0, x, sy, sz + 0.004, 0.075 * stay); hotAt.put(1, x, sy, scar ? sz : -zo, 0.05 * stay); lamp.position.set(x + 0.03, sy + 0.015, sz + 0.035); lamp.intensity = 0.022 * stay;

    // the cup: nothing, or a scratch for every step he was late
    const L = (s.bands || own)[1], cuts = s.over > 0 && gone ? (over >= L[2] ? 3 : over >= L[1] ? 2 : over > L[0] + 60 ? 1 : 0) : 0; if (cuts !== end.was) { end.was = cuts; end.o.geometry.setDrawRange(0, end.cuts[cuts]); }

    // the camera: a little nearer as it goes, round to the cut end when it has dropped
    const look = gone ? soft(0.12, 0.62, fell) : 0, n = 1 - 0.05 * soft(0, 1, d), buzz = rusty ? 0.0011 * spin : 0; eye.fromArray(CAM.from).multiplyScalar(n).lerp(a1.fromArray(CAM.end), look); to.fromArray(CAM.at).lerp(a2.fromArray(CAM.endAt), look); eye.y += j(143, 229) * buzz; to.y += j(143, 229) * buzz; to.x += j(119, 251) * buzz; cam.position.copy(eye); cam.lookAt(to);
  }

  function rim(now) {
    const q = now.shot || s, bands = q.bands?.[0]?.length ? q.bands : own, secs = secsOf(q), k = laid, line = q.line?.length === 4 ? q.line : lineBands(1); if (k.secs !== secs || k.f !== line[0] || k.g !== line[3] || k.a !== bands[0][0] || k.b !== bands[1][0] || k.c !== bands[0][3] || k.e !== bands[1][2]) { k.secs = secs; k.a = bands[0][0]; k.b = bands[1][0]; k.c = bands[0][3]; k.e = bands[1][2]; k.f = line[0]; k.g = line[3]; lay(arcs, bands, secs, line); }
    const through = q.over != null && q.over >= 0 && (q.d || 0) >= 0.9999, ms = through ? -q.over : toGo(q), lit = ms <= CUT.light && -ms <= bands[1][0]; gauge.hand = dropAt(handAt(q.d || 0, q.over)); gauge.hand2 = levelAt(q.x || 0);
    gauge.glow = !lit ? 0 : ms <= bands[0][0] ? 1 : 0.45 + 0.3 * (CUT.light - ms) / max(1, CUT.light - bands[0][0]); arcs[LIT].colour = lit ? TONE[4] : '#cfe6c4'; return gauge;
  }
  
  /** Before he needs them: the hacksaw and the band saw he will have (3: the red one, as in fence/passes/now/cut.js) are built, some 20 ms each, which used to fall in the picture the cut opens in. The window then draws the stage once out of sight
   *  (warm() in view/closeup.js): the hot spot and the sparks are on for that, at no size at all, and the hacksaw with them, so that nothing is drawn for the very first time in the first bite. The next set() and step() put it all right. */
  function ahead() { for (const name of ['hacksaw', 'bandsaw']) { const shot = { tool: { name, lv: lookOf('bandsaw') ?? 3 }, d: 0 }; set(shot); step(1 / 60, { shot }); } saw.add(saws.hack.obj); hotAt.obj.visible = hot.obj.visible = true; kind = ''; }

  return { scene, cam, fov: CAM.fov, w: 1, h: 1, set, step, rim, ahead, dispose() { saws.hack?.dispose(); saws.band?.dispose(); parts.drop(scene); stuff.dispose(); } };
}

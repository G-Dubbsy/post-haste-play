// fence/nowsign.js: the sign on the fence for the jobs he walks (guide().now, plans/NEXT-fun.md 2.3, 2.4 and 4.8). fence/fx.js calls it as drawNow. Reads, changes nothing.
//
//   A thin ring that closes on a small mark    press. It is on the mark at now
//   A thick arc that fills from the top        keep holding. Full is the moment to let go
//   The ring stands still for a moment         how that press was: outside the mark is too soon, inside it is too late, with the words beside it. A good one goes faint at once: it never outshines the next
//   A small faint ring                         the piece after the next one (and the third staple of a post, fence/passes/farm.js). When its turn comes it grows to full size: one ring at a time is plainly the one to press
//
// readSign(now, G, mem) works out what there is to see, in plain numbers, and needs no picture: dev/now-signs-check.mjs reads those. makeNowSign draws them.
// The words are part of the page, not of the picture, so a controller's button names reach them (play/keys.js).
import * as THREE from 'three';
import { WORD_TONE, GLOW } from './look.js';
import { zone, LETGO } from './grade.js';
import { SIGN, TIES, RINGS, RAIL } from './now/dials.js';
import { lift, riseAt } from '../shared/rise.js';
import { dress } from '../play/keys.js';

/** size: the mark, middle to edge, in feet at ten feet away; it keeps its size on the screen. rest: how strong a ring is before it lights. small: never further in than this. arc: how thick the arc is, a part of the mark. fade: seconds the ring takes to come up, and the word to go.
 *  up: how much higher the sign of a ring on the bottom wire stands, feet. miss: the grey of a piece left off.
 *  touch, soon, rim: a sign that lies on his own figure with touch of it (1 is the mark, a ring 0.2 s before its moment is 1.36) is moved until rim of it is clear of him. At the top wire that is judged for the presses beforehand, with his usual stance; soon is for what that does not know: how he really stands, or at the bottom wire how he will. glide: how fast it goes there and back: it sets off softly and is there in 5 / glide seconds. high: never further up the picture than this, half heights from the middle.
 *  row: the row at the top wire goes up for a mark that will be on him with the first of these, and comes down when all are clear of him with the second. Down again with the same view, only a mark that will be on him with the third sends it up once more, or one that is on him now with the last, and then it stays up. It stays up as well where, at the tie after a post, he would bend into the mark with the fourth. slow, calm: it comes down no faster than slow, half heights in a picture (1.7 dots at 720) and from calm seconds before a press it goes up no faster either. */
export const NOWSIGN = { size: 0.29, rest: 0.85, small: 0.3, arc: 0.3, fade: 0.1, up: 0.55, rim: 1.3, touch: 0.9, soon: 0.2, glide: 24, high: 0.78, row: [0.85, 1, 0.5, 0.3, 0], slow: 1.7 / 360, calm: 0.34, miss: '#aab3b9', edge: 'rgba(8,12,16,.92)' };
const { min, max } = Math, clamp = (v, a = 0, b = 1) => max(a, min(b, v)), PRESS = ['too soon', 'too late'];

/** His own figure, as round pieces on his bones: [bone, feet over it, how wide, middle to edge]. Not his arms: they reach out to the work. */
const FIGURE = [['head', 0.55, 0.55], ['chest', 0.5, 0.68], ['spine', 0.25, 0.6], ['hips', 0, 0.55], ['thighl', -0.7, 0.32], ['thighr', -0.7, 0.32], ['shinl', 0, 0.28], ['shinr', 0, 0.28], ['shinl', -0.7, 0.25], ['shinr', -0.7, 0.25]];
/** His head and chest as they are at most presses at the top wire: [feet up, feet over that, how wide, how far he leans the way he goes]. For where he will be, so that it does not hang on how he bends just now. */
const USUAL = [[5.1, 0.55, 0.55, 0.5], [3.95, 0.5, 0.68, 0.25]];
/** The same at the tie after a post, where he is still bent from going down it, and how far he leans to the fence. */
const BENT = [[4.15, 0.5, 0.55, 1, 0.65], [3.3, 0.45, 0.68, 0.35, 0.2]];
/** How far a round sign at (x, y), R to its edge, has to go along (dx, dy) until it touches none of these: { x, y, r }, r 0 is not there. 0: it is clear where it is. */
export function clearBy(body, x, y, R, dx, dy) {
  let s = 0; for (let n = 0; n < 16; n++) { let hit = false; for (const c of body) { if (!(c.r > 0)) continue; const r = c.r + R, a = x + dx * s - c.x, b = y + dy * s - c.y, q = a * a + b * b - r * r, m = a * dx + b * dy; if (q < -1e-9) { s += Math.sqrt(m * m - q) - m + 1e-7; hit = true; } } if (!hit) break; } return s;
}
/** These go up and nowhere else, all of a row together: beside him the next pieces of the same rail are waiting. */
const UPWARD = new Set(['ties', 'rail']), DIAL = { ties: TIES, rings: RINGS, rail: RAIL };

/** How big the closing ring is, 1 is the mark. to: seconds to go, lead: seconds the ring takes. */
export const ringAt = (to, lead) => max(NOWSIGN.small, 1 + (SIGN.open - 1) * to / lead);
/** 0 nothing yet, 1 half bright, 2 a press now is PERFECT. For a pass that does not say (now.lit). */
export const litAt = (to, bands) => { const ms = to * 1000, B = bands || [[65], [65]]; return ms <= B[0][0] && ms >= -B[1][0] ? 2 : ms > 0 && ms <= SIGN.half ? 1 : 0; };
/** Is the arc there at this place on it? x to the right, y up. The picture has the same line. */
export const arcHas = (x, y, full) => { const a = Math.atan2(x, y); return (a < 0 ? a + Math.PI * 2 : a) / (Math.PI * 2) < full; };

/** How much it is a ring's turn: 0 the one after the next, 1 the next. It comes up as the press before it (or the miss) goes by. */
const turnOf = (i, last) => (i ? 0 : last ? clamp(last.age * 1000 / SIGN.grow) : 1), part = (from, k) => from + (1 - from) * k;
/** How strong the ring of the last press still is. */
export const freezeAt = (step, miss, age) => { const ms = age * 1000; return miss ? SIGN.stay : step >= 3 ? 1 - (1 - SIGN.faint) * clamp(ms / SIGN.flash) : 1 - (1 - SIGN.stay) * clamp((ms - 100) / SIGN.flash); };
const blank = () => ({ on: false, x: 0, y: 0, z: 0, r: 1, big: 1, a: 1, lit: 0, color: '#ffffff' });
/** What the sign remembers from one picture to the next. */
export const signMemory = () => ({ now: null, age: 1e9, n: undefined, hold: null, seen: [], kept: null,
  out: { rings: [blank(), blank(), blank()], freeze: blank(), arc: { ...blank(), old: false, fill: 0, over: 0, overColor: WORD_TONE[2] }, word: { on: false, text: '', side: 0, a: 0, color: '', x: 0, y: 0, z: 0, r: 1, big: 1 }, glow: 0, lift: 0, fresh: false } });
const put = (o, p) => { o.x = p.x; o.y = p.y; o.z = p.z; o.big = p.big || 1; return o; };

/** Everything there is to see just now. mem.out is written over, never made again. */
export function readSign(now, G, mem) {
  const O = mem.out; for (const o of O.rings) o.on = false; O.freeze.on = O.arc.on = O.word.on = false; O.fresh = false; O.glow = 0;
  if (!now || now.job === 'cut') { mem.now = null; mem.kept = null; mem.seen.length = 0; mem.hold = null; mem.age = 1e9; return O; }      // the cut has its signs on the rim of its window
  if (mem.now !== now) { mem.now = now; mem.kept = null; mem.seen.length = 0; mem.hold = null; mem.age = 1e9; mem.n = undefined; }
  const last = now.last, holds = now.how === 'hold' && now.job !== 'rings', going = now.state !== 'done', M = going ? now.marks || [] : [], hold = going && now.hold != null ? now.hold : null; O.lift = now.job === 'rings' ? RINGS.lift : 0;
  // a press he has just made, a piece he let go by, or the click of a hog ring: where was it? The rules say (last.x). If not, on the mark that was nearest to that moment in the last picture
  if (last && (last.n !== undefined ? last.n !== mem.n : last.age < mem.age - 1e-6)) {
    let b = null; for (const s of mem.seen) if (!b || Math.abs(s.to - (last.to || 0)) < Math.abs(b.to - (last.to || 0))) b = s; const p = last.x != null ? last : (now.job === 'rings' && mem.hold !== null && mem.kept) || b || G || M[0];
    mem.kept = p && { x: p.x, y: p.y, z: p.z, big: p.big || b?.big || 1, lead: last.lead || b?.lead || 0.9, hold: holds || now.job === 'rings' ? last.hold ?? (mem.hold > 0.9 && mem.hold < 1 ? 1 : mem.hold) : null }; O.fresh = true;
  }
  mem.age = last ? last.age : 1e9; mem.n = last?.n; const kept = mem.kept, still = SIGN.freeze / 1000;
  // the arc: he is holding
  const arcOn = hold !== null || (holds && going && !(last && kept?.hold != null && last.age < still)), pressed = now.job === 'rings' && kept;
  if (arcOn) {
    const at = pressed || M[0] || G; if (at) {
      const A = put(O.arc, at), v = max(0, hold || 0), lit = M[0] && !pressed ? now.lit ?? litAt(M[0].to, now.bands) : 0; A.on = true; A.old = !!pressed; A.lit = lit; A.fill = min(1, v); A.over = clamp(v - 1); A.a = hold === null ? NOWSIGN.rest : 1;
      A.color = pressed && last ? WORD_TONE[max(0, last.step)] : lit === 2 ? GLOW : '#ffffff'; A.overColor = WORD_TONE[M[0]?.to != null && now.bands && !pressed ? zone(-M[0].to * 1000, now.bands) : 2];
    }
  }
  // the closing rings: the next one, and faint the ones after it (the jobs he walks never hand over more than two). Never where he is to hold
  if (!holds) for (let i = 0; i < O.rings.length && i < M.length; i++) {
    const m = M[i], o = O.rings[i]; if (m.to == null || m.to > m.lead + 1e-6 || m.to * 1000 < -(now.bands?.[1]?.[3] ?? 250) || (O.arc.on && Math.hypot(m.x - O.arc.x, m.y - O.arc.y, m.z - O.arc.z) < 0.05)) continue;
    const turn = turnOf(i, last); put(o, m); o.big *= part(SIGN.turn, turn); o.on = true; o.r = ringAt(m.to, m.lead); o.lit = i ? 0 : now.lit ?? litAt(m.to, now.bands); o.a = part(SIGN.second, turn) * (0.25 + 0.75 * clamp((m.lead - m.to) / NOWSIGN.fade)); o.color = o.lit === 2 ? GLOW : '#ffffff';
  }
  // the freeze, and the word beside it
  if (last && kept && last.age < still + NOWSIGN.fade) {
    const miss = last.miss || (last.step <= 0 && !last.side), color = miss ? NOWSIGN.miss : WORD_TONE[last.step], F = put(O.freeze, kept), say = !miss && last.side && last.step < 4 ? (holds ? LETGO : PRESS)[last.side < 0 ? 0 : 1] : '', W = put(O.word, kept);
    if (last.age < still && !(pressed && O.arc.on)) { F.on = true; F.color = color; F.a = freezeAt(last.step, miss, last.age); F.lit = last.step === 4 ? 2 : 0; F.r = kept.hold != null ? 1 : ringAt(last.to || 0, kept.lead); if (kept.hold != null) { const A = put(O.arc, kept); A.on = A.old = true; A.lit = last.step === 4 ? 2 : 0; A.a = 1; A.fill = min(1, kept.hold); A.over = clamp(kept.hold - 1); A.color = A.overColor = color; F.on = false; } }
    if (say) { W.on = true; W.text = say; W.side = last.side < 0 ? -1 : 1; W.color = color; W.a = clamp((still + NOWSIGN.fade - last.age) / NOWSIGN.fade); W.r = kept.hold != null ? 1.15 : max(1, ringAt(last.to || 0, kept.lead)); }
  }
  O.glow = now.hot ? 0.4 : 0; mem.hold = hold; let n = 0; for (const m of M) if (m.to != null && n < O.rings.length) { const s = mem.seen[n] ||= {}; put(s, m); s.lead = m.lead; s.to = m.to; n++; } mem.seen.length = n;
  return O;
}

const CSS = `.nowword{position:fixed;z-index:2;left:0;top:0;pointer-events:none;white-space:nowrap;font-weight:700;font-size:clamp(15px,2.3vh,30px);line-height:1;text-shadow:0 0 3px ${NOWSIGN.edge},0 0 3px ${NOWSIGN.edge},0 1px 7px ${NOWSIGN.edge}}`;

/** flatMat: how fence/fx.js makes a flat shape that no wall hides and no word is drawn over. me(): his own figure on his own page (actors/person.js), so that the sign to press is never drawn on top of him. Without it nothing is moved. */
export function makeNowSign(root, { flatMat, stepAt = null, me = null }) {
  const f2 = (v) => v.toFixed(4), WIDE = SIGN.open + 0.4, geo = new THREE.PlaneGeometry(WIDE * 2, WIDE * 2), mem = signMemory(), toCam = new THREE.Vector3(), at = new THREE.Vector3(), up = new THREE.Vector3(), DOWN = new THREE.Vector3(0, 1, 0), foot = new THREE.Vector3();
  // One shape does for all of it. Every line has a dark edge, so it shows on grass, on a fence and on a white wall alike. px: one dot of the picture, so a line is never thinner than three of them, at Low graphics too.
  const FRAG = `varying vec2 vP; uniform float uR, uMark, uA, uGlow, uArc, uOver, uHold; uniform vec3 uC, uG, uO; float r, px;
      float line(float r0, float w){ return 1. - smoothstep(w*.5 - px*.6, w*.5 + px*.6, abs(r - r0)); }
      float edge(float r0, float w){ return (1. - smoothstep(w*.5, w*.5 + max(.1, px*3.5), abs(r - r0)))*.85; }
      vec4 over(vec4 a, vec3 c, float k){ float o = k + a.a*(1. - k); return vec4((c*k + a.rgb*a.a*(1. - k))/max(o, 1e-4), o); }
      float upto(float full){ float a = atan(vP.x, vP.y); a = (a < 0. ? a + 6.283185 : a)/6.283185; float e = px/(6.283185*max(r, .2)); return full >= 1. ? 1. : full <= .001 ? 0. : 1. - smoothstep(full - e, full + e, a); }
      void main(){ r = length(vP); px = length(vec2(dFdx(r), dFdy(r))); float w = max(.12, px*${f2(SIGN.px)}), wr = max(.14, px*${f2(SIGN.line)}), t = max(${f2(NOWSIGN.arc)}, px*6.); float R = max(uR, 1.); vec4 c = vec4(.03, .05, .07, max((1. - smoothstep(.85, 1.15, r))*.45, uHold > .5 ? 0. : (1. - smoothstep(R - .1, R + .1, r))*.24)*uMark);
        float g = (r - 1.)/.3; c = over(c, uG, exp(-g*g*1.6)*.62*uGlow);
        if (uHold > .5) { c = over(c, vec3(.03, .05, .07), edge(1., t)); c = over(c, vec3(1.), line(1., t)*.26); c = over(c, uC, line(1., t)*upto(uArc)); c = over(c, uO, line(1.06, t*1.35)*upto(uOver)); }
        else { c = over(c, vec3(.03, .05, .07), max(edge(1., w)*uMark, uR > 0. ? edge(uR, wr) : 0.)); c = over(c, mix(vec3(1.), uG, uGlow), line(1., w)*.85*uMark); if (uR > 0.) c = over(c, uC, line(uR, wr)); }
        c.a *= uA*clearOf(); if (c.a < .01) discard; gl_FragColor = c;\n#include <colorspace_fragment>\n}`;
  const make = (order) => { const u = { uR: { value: 0 }, uMark: { value: 1 }, uA: { value: 1 }, uGlow: { value: 0 }, uArc: { value: 0 }, uOver: { value: 0 }, uHold: { value: 0 }, uC: { value: new THREE.Color('#ffffff') }, uG: { value: new THREE.Color(GLOW) }, uO: { value: new THREE.Color(WORD_TONE[2]) } }, m = new THREE.Mesh(geo, flatMat(u, FRAG)); m.visible = false; m.frustumCulled = false; m.renderOrder = order; root.add(m); return { m, u }; };
  const two = [make(20), make(18), make(17.5)], freeze = make(19), arc = make(21), all = [...two, freeze, arc];
  // the line from a lifted sign down to where the ring goes on
  const stemGeo = new THREE.CylinderGeometry(1, 1, 1, 6), stems = all.map(() => { const u = { uA: { value: 0 } }, m = new THREE.Mesh(stemGeo, flatMat(u, 'varying vec2 vP; uniform float uA; void main(){ float o = uA*clearOf(); if (o < .01) discard; gl_FragColor = vec4(1., 1., 1., o);\n#include <colorspace_fragment>\n}')); m.visible = false; m.frustumCulled = false; m.renderOrder = 17; root.add(m); return { m, u }; });
  let el = null, style = null, said = '', tail = null;
  // ── clear of him: the sign of the piece to press goes off his head and body, as the camera sees them, with a line back to its spot on the fence. All in half heights of the picture ──
  const body = FIGURE.map(() => ({ x: 0, y: 0, r: 0 })), usual = USUAL.map(() => ({ x: 0, y: 0, r: 0 })), bent = BENT.map(() => ({ x: 0, y: 0, r: 0 })), whole = [...body, ...usual], cur = { x: 0, y: 0, vx: 0, vy: 0 }, held = { x: 0, y: 0, at: null }; let whose = null, bones = null, was = false, way = 0, up1 = false, high1 = 0, free1 = 0, wait1 = 0, down1 = 9;      // cur: how far the sign to press is moved just now. held: the same for the answer to the last press, which stays where it was pressed. way: 1 up, 2 ahead along the fence, 3 back along it, kept while it is away from its spot, unless another is less than half as far. up1, high1: the row at the top wire stands up, and by how much. down1: how he looked along the fence as it came down, 9 while it has not. free1, wait1: seconds it could have been down, and how long that has to last: a moment for the ties, a good second when it went up for how he stood and not for what was forecast, for ever once it had to go up again
  const round = (c, r, camera, f) => { at.applyMatrix4(camera.matrixWorldInverse); const d = -at.z; if (d < 0.5) { c.r = 0; return; } c.x = at.x * f / d; c.y = at.y * f / d; c.r = r * f / d; };
  const stance = (S, C, P, camera, f, lane, dy) => { for (let i = 0; i < C.length; i++) { const [y, h, r, on, to = 0] = S[i]; if (!lane) { C[i].r = 0; continue; } const n = -to * (lane.st || 1); at.copy(P.obj.position); at.x += lane.ux * on + lane.rx * n; at.z += lane.uz * on + lane.rz * n; at.y += y * (P.tall || 1) + h + dy; round(C[i], r, camera, f); } };
  function figure(camera, f, lane) {
    const P = me?.(); if (!P?.bones || P.obj.visible === false) return false; if (P !== whose) { whose = P; bones = FIGURE.map(([n]) => P.bones.find((b) => b.name === n)); } const dy = riseAt(P.obj.position.x, P.obj.position.z);
    for (let i = 0; i < body.length; i++) { at.set(0, FIGURE[i][1], 0).applyMatrix4(bones[i].matrixWorld); at.y += dy; round(body[i], FIGURE[i][2], camera, f); }
    stance(USUAL, usual, P, camera, f, lane, dy); stance(BENT, bent, P, camera, f, lane, dy); return true;
  }
  const rest = () => { cur.x = cur.y = cur.vx = cur.vy = way = 0; };
  /** The sign's middle on the picture, back feet nearer to him along the fence: where it will stand beside him later. */
  const spot = (out, camera, f, lane, back) => { up.copy(at); if (back) { up.x -= lane.ux * back; up.z -= lane.uz * back; } lift(up).applyMatrix4(camera.matrixWorldInverse); out.x = up.x * f / -up.z; out.y = up.y * f / -up.z; out.d = -up.z; return out; }, WAY = [0, 1, 2, 3].map(() => ({ x: 0, y: 0, d: 1 })), here = WAY[0], aim = { x: 0, y: 0, d: 1 }, NEXT = [here, { x: 0, y: 0, d: 1 }], LAST = [WAY[3]];
  /** How far it has to go that way to be clear of him all along WAY: from here to where it will be at the press. NEXT: here and a moment on. LAST: at the press. */
  const by = (R, dx, dy, at = WAY, who = whole) => { let s = 0; for (let n = 0; n < 6; n++) { let m = 0; for (const p of at) m = max(m, clearBy(who, p.x + dx * s, p.y + dy * s, R, dx, dy)); if (m < 1e-6) break; s += m; } return s; };
  /** o: the sign to press, to: seconds to its moment, still: he stands and waits for his first one. It is judged where it is, where it will be when he presses and twice in between, so that it is out of the way before that and not on the move at the press. */
  function moveClear(o, camera, lifted, lane, job, to, dt, still, due, pace) {
    if (UPWARD.has(job)) return row(o, camera, lane, job, to, dt, still, due, pace);
    const f = 1 / Math.tan(camera.fov * Math.PI / 360); let tx = 0, ty = 0;
    if (figure(camera, f, null)) {
      const k = place(o, camera, lifted, null, null), dial = lane && DIAL[job], go = dial && to > 0 && !still ? (pace || dial.pace) * to : 0; for (let i = 0; i < 4; i++) spot(WAY[i], camera, f, lane, go * i / 3); spot(NEXT[1], camera, f, lane, min(go, 0.6));
      if (here.d > 0.5 && WAY[3].d > 0.5) { const s = k * f / here.d;
        if (way || by(s * NOWSIGN.touch, 0, 1, NEXT, body) > 0 || by(s * NOWSIGN.soon, 0, 1, WAY, body) > 0) { const R = s * NOWSIGN.rim, high = min(by(R, 0, 1), max(0, NOWSIGN.high - here.y)); let on = Infinity, back = Infinity, ax = 0, ay = 0;
          if (lane) { spot(aim, camera, f, lane, -0.1); ax = aim.x - here.x; ay = aim.y - here.y; const n = Math.hypot(ax, ay); if (n * here.d / f > 0.05) { ax /= n; ay /= n; on = by(R, ax, ay, LAST); back = by(R, -ax, -ay); } }
          const best = min(high, on, back), mine = way === 3 ? back : way === 2 ? on : way ? high : Infinity; if (best < mine * 0.5 && (!way || to > 0.35 || Math.abs(cur.x) + Math.abs(cur.y) < 0.03)) way = best === high ? 1 : best === on ? 2 : 3; if (way > 1) { const s = way === 2 ? by(R, ax, ay, NEXT) : -by(R, -ax, -ay, NEXT); tx = ax * s; ty = ay * s; } else ty = high; } }
    }
    glide(tx, ty, dt);
  }
  /** On its way there. most: no further than this in one picture, half heights. */
  function glide(tx, ty, dt, most = Infinity) {
    if (!was) { cur.x = tx; cur.y = ty; cur.vx = cur.vy = 0; return; } const y0 = cur.y, w = NOWSIGN.glide, e = Math.exp(-w * dt), a = cur.x - tx, b = cur.y - ty, p = (cur.vx + w * a) * dt, q = (cur.vy + w * b) * dt; cur.vx = (cur.vx - w * p) * e; cur.vy = (cur.vy - w * q) * e; cur.x = tx + (a + p) * e; cur.y = ty + (b + q) * e; if (dt > 0 && Math.abs(cur.y - y0) > most) { cur.y = y0 + Math.sign(cur.y - y0) * most; cur.vy = (cur.y - y0) / dt; }
    if (!tx && !ty && Math.abs(cur.x) + Math.abs(cur.y) < 1e-3) rest();
  }
  /** The top wire: all the signs of the row stand up by one amount, or none does. Up as soon as he will cover one of the next three on its way to its press (now.due, fence/now/grammar.js: how far ahead of his feet each will be), so a sign is up there before its turn comes. Down, slowly, once all three are well clear of him. */
  const here1 = { x: 0, y: 0, d: 1 }, HERE = [here1], THERE = WAY.slice(0, 3), ONE = [{ from: 0, to: 0 }];
  function row(o, camera, lane, job, to, dt, still, due, pace) {
    const f = 1 / Math.tan(camera.fov * Math.PI / 360); let on = false;
    if (lane && figure(camera, f, lane)) {
      const k = place(o, camera, 0, null, null) / (o.big || 1), tall = job === 'ties' ? SIGN.post : 1, P = whose.obj.position, rel = (at.x - P.x) * lane.ux + (at.z - P.z) * lane.uz; if (!due?.length) { due = ONE; ONE[0].to = rel - (to > 0 && !still ? (pace || DIAL[job].pace) * to : 0); }
      spot(here1, camera, f, lane, 0); const e = camera.matrixWorld.elements, view = e[8] * lane.ux + e[10] * lane.uz; if (Math.abs(view - down1) > 0.12) { down1 = 9; wait1 = job === 'ties' ? 0.4 : 0; } const first = NOWSIGN.row[down1 < 9 ? 2 : 0], near = still ? NOWSIGN.touch : down1 < 9 ? NOWSIGN.row[4] : NOWSIGN.soon; let need = false, clear = true, want = 0; if (here1.d > 0.5) {
        for (let j = to > 0 || still ? 0 : 1; j < due.length; j++) { const a = j ? due[j].from : rel; for (let i = 0; i < 4; i++) spot(WAY[i], camera, f, lane, rel - a - (due[j].to - a) * i / 3); if (WAY[0].d < 0.5 || WAY[3].d < 0.5) continue; const s = k * f / WAY[3].d; need ||= by(s * first, 0, 1, WAY, usual) > 0 || by(s * near, 0, 1, WAY, body) > 0; clear &&= !by(s * NOWSIGN.row[1], 0, 1, WAY, usual) && !by(s * NOWSIGN.rim, 0, 1, THERE, usual) && !by(s * NOWSIGN.row[1], 0, 1, WAY, body); want = max(want, by(s * tall * NOWSIGN.rim, 0, 1, WAY, usual)); }      // as high as a post's big ring wants, so that the row does not hop at a post
        const s = k * f / here1.d; if (!need && by(s * near, 0, 1, HERE, body) > 0) { need = true; if (!up1) wait1 = 1.2; } clear &&= !by(s * NOWSIGN.row[1], 0, 1, HERE, body) && !(job === 'ties' && by(s * NOWSIGN.row[3], 0, 1, LAST, bent)); want = max(want, by(s * tall, 0, 1, HERE, body)); free1 = clear ? free1 + dt : 0; if (!up1 && need) { up1 = true; high1 = 0; if (down1 < 9) wait1 = Infinity; } else if (up1 && clear && free1 > wait1 && !(still && was)) { up1 = false; down1 = view; } if (up1) high1 = max(high1, want);
        on = clearBy(body, here1.x, here1.y + cur.y, s * NOWSIGN.row[2], 0, 1) > 0;
      } }  else up1 = false;
    const ty = up1 ? min(high1, max(0, NOWSIGN.high - here1.y)) : 0; glide(0, ty, dt, ty < cur.y || (to < NOWSIGN.calm && !on) ? NOWSIGN.slow * min(1, dt * 60) : Infinity); if (!ty && Math.abs(cur.y) < 1e-3) rest();
  }
  /** Puts one of them where it belongs, facing the camera. Returns feet from its middle to the mark. off: moved so far on the screen, clear of him. */
  function place(o, camera, lifted, mesh, stem, off = null) {
    at.set(o.x, o.y + 0.02 + (stepAt?.(o.x, o.z) || 0), o.z); foot.copy(at); toCam.copy(camera.position).sub(lift(up.copy(at))); const d = max(1, toCam.length()), k = NOWSIGN.size * clamp(d / 10, 0.8, 2.6) * (o.big || 1);
    if (lifted) { at.addScaledVector(toCam, min(lifted, d * 0.5) / d); at.y += NOWSIGN.up; }
    const moved = !!off && (off.x !== 0 || off.y !== 0); if (moved) { const w = -lift(up.copy(at)).applyMatrix4(camera.matrixWorldInverse).z * Math.tan(camera.fov * Math.PI / 360), e = camera.matrixWorld.elements; at.x += (e[0] * off.x + e[4] * off.y) * w; at.y += (e[1] * off.x + e[5] * off.y) * w; at.z += (e[2] * off.x + e[6] * off.y) * w; }
    if (mesh) { mesh.position.copy(at); mesh.quaternion.copy(camera.quaternion); mesh.scale.setScalar(k); }
    if (stem) { stem.m.visible = !!lifted || moved; if (lifted || moved) { up.copy(at).sub(foot); const n = up.length(), long = max(0.01, n - k); up.divideScalar(n || 1); stem.m.position.copy(foot).addScaledVector(up, long / 2); stem.m.quaternion.setFromUnitVectors(DOWN, up); const w = 0.008 * clamp(d / 10, 0.8, 2.6); stem.m.scale.set(w, long, w); stem.u.uA.value = 0.75 * o.a; } }
    return k;
  }
  /** Looking along the fence the two rings lie over each other: then the one behind gives way. 1 clear of each other, less when they touch. */
  function apart(a, b, camera) { toCam.copy(camera.position).sub(a.position).normalize(); at.copy(b.position).sub(a.position); const d = at.addScaledVector(toCam, -at.dot(toCam)).length(); return part(0.5, clamp((d / a.scale.x - 1.2) / 1.4)); }
  /** Beside the ring and a little under it: straight beside it is where the next ring closes. */
  function word(W, camera, lifted, off = null) {
    if (!W.on) { if (el && said) { said = ''; el.style.display = 'none'; } return; }
    if (!el) { style = document.createElement('style'); style.textContent = CSS; document.head.append(style); el = document.createElement('div'); el.className = 'nowword'; document.body.append(el); }
    if (said !== W.text) { said = W.text; el.textContent = said; el.style.display = ''; dress(el); }
    const k = place(W, camera, lifted, null, null, off), t = Math.tan(camera.fov * Math.PI / 360); lift(at); const d = max(0.5, toCam.copy(at).sub(camera.position).length()), px = innerHeight / 2 / (d * t); at.project(camera);
    if (at.z > 1 || !Number.isFinite(at.x)) { el.style.display = 'none'; said = ''; return; }
    const wide = el.offsetWidth || 90, R = W.r * k * px, gap = R * 0.5 + 9, x = (at.x + 1) / 2 * innerWidth, y = (1 - at.y) / 2 * innerHeight + R + 10, left = clamp(W.side < 0 ? x - gap - wide : x + gap, 8, max(8, innerWidth - wide - 8));
    el.style.color = W.color; el.style.opacity = W.a.toFixed(2); el.style.transform = `translate(${left.toFixed(1)}px,${clamp(y, 20, innerHeight - 20).toFixed(1)}px) translateY(-50%)`;
  }
  const hide = () => { for (const o of all) o.m.visible = false; for (const s of stems) s.m.visible = false; };
  return {
    mem, cur, held, body, two, freeze, arc, stems, get el() { return el; },
    /** Returns what there is to see (readSign), or null when there is nothing for it to do. lane: the fence he is at, { ux, uz } the way he goes. over: he has no work in hand any more, so the answer to his very last press may finish. */
    draw(now, camera, G = null, dt = 0, over = false, lane = null) {
      if (now) tail = null; else if (tail) tail.last.age += dt; else if (over && mem.now?.last && mem.now.last.age < SIGN.freeze / 1000) mem.now = tail = { ...mem.now, state: 'done', marks: [], hold: null, last: { ...mem.now.last } };
      if (tail && (!over || tail.last.age > SIGN.freeze / 1000 + NOWSIGN.fade)) tail = null; now ||= tail; if (!now && !mem.now) return null;
      const had = mem.now, O = readSign(now, G, mem); if (mem.now !== had) { up1 = false; high1 = 0; wait1 = now?.job === 'ties' ? 0.4 : 0; down1 = 9; } if (!now && !had) return null; hide(); if (!now) { was = false; word(O.word, camera, 0); return O; }
      if (O.fresh) { const K = mem.kept; if (K && !(held.at && held.at.x === K.x && held.at.y === K.y && held.at.z === K.z)) { held.x = cur.x; held.y = cur.y; if (!UPWARD.has(now.job)) rest(); } held.at = K; }      // the click of a hog ring is the same piece again
      const main = now.bars ? null : O.rings[0].on ? O.rings[0] : O.arc.on && !O.arc.old ? O.arc : null; if (main) moveClear(main, camera, O.lift, lane, now.job, now.marks[0]?.to ?? 0, dt, now.state === 'start', now.due, now.pace); else rest(); was = !!main;      // the posts (now.bars) have a camera of their own that keeps the post in sight
      O.rings.forEach((o, i) => { if (!o.on) return; const { m, u } = two[i]; m.visible = true; place(o, camera, O.lift, m, stems[i], i && !UPWARD.has(now.job) ? null : cur); u.uR.value = o.r; u.uA.value = o.a * (NOWSIGN.rest + (1 - NOWSIGN.rest) * o.lit / 2); u.uGlow.value = max(o.lit / 2, i ? 0 : O.glow); u.uC.value.set(o.color); u.uMark.value = i ? 0.6 : 1; });
      for (let i = 1; i < two.length; i++) if (two[i - 1].m.visible && two[i].m.visible) two[i].u.uA.value *= apart(two[i - 1].m, two[i].m, camera);
      if (O.freeze.on) { const o = O.freeze, { m, u } = freeze; m.visible = true; place(o, camera, O.lift, m, stems[3], held); u.uR.value = o.r; u.uA.value = o.a; u.uGlow.value = o.lit / 2; u.uC.value.set(o.color); }
      if (O.arc.on) { const o = O.arc, { m, u } = arc; m.visible = true; place(o, camera, O.lift, m, stems[4], o.old ? held : cur); u.uHold.value = 1; u.uArc.value = o.fill; u.uOver.value = o.over; u.uA.value = o.a; u.uGlow.value = max(o.lit / 2, O.glow); u.uC.value.set(o.color); u.uO.value.set(o.overColor); }
      word(O.word, camera, O.lift, held); return O;
    },
    dispose() { for (const o of [...all, ...stems]) { root.remove(o.m); o.m.material.dispose(); } geo.dispose(); stemGeo.dispose(); el?.remove(); style?.remove(); },
  };
}

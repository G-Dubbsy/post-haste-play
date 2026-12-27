// mayhem/people.js — who is up, who is down, who is ducking. One record per person, wrapped round the state the player or
// crew controller already owns. While mode is 'free' that controller runs him; any other mode and he's ours until it ends.
//
// modes: free, nudge*, stumble, duck, hop, brace, floppy, rise, dust, fist, hat (putting it on), fetch, laugh, dizzy, haul
// p.st is the controller's own plain state { x, z, heading, speed, pose, carry }. p.prev is last step, for drawing in between.
import { makeRng } from '../shared/rng.js';
import { makeDoll } from './ragdoll.js';
import { H } from './world.js';
import { emit } from '../shared/bus.js';
import { E as EP } from '../shared/press.js';
import { fitsAt, keepFit, settle } from '../actors/carts.js';
import { wheeled } from '../actors/handles.js';

const { sin, cos, abs, min, max, hypot, PI } = Math;
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, wrap = (a) => Math.atan2(sin(a), cos(a));
/** What hits the ground when he drops a load. */
export const DROPS = { post: ['post'], teepost: ['teepost'], roundpost: ['roundpost'], posts: ['post', 'post', 'post'], rail: ['pipe'], sticks: ['pipe', 'pipe', 'pipe'], mesh: ['roll'], bag: ['sack'], bucket: ['bucket'], shovel: ['shovel'], stick: ['stick'] };
const TOOL = { dig: 'shovel', pour: 'bag' };

export function makeFolk(M) {
  const list = [], { W } = M;

  function add({ id, person, state, kind = 'crew', step = null, jump = null, draw = null }) {
    const L = person.looks, p = { id, person, st: state, kind, own: step, jump, draw, tall: person.tall, rng: makeRng((person.seed * 7919 + list.length * 104729 + 13) >>> 0), mode: 'free', t: 0, dur: 0, u: 0, prev: { x: state.x, z: state.z, h: state.heading, y: 0 }, y: 0, vx: 0, vz: 0, ox: 0, oz: 0,
      doll: null, fall: null, faceUp: true, hat: !!L.hat, hatThing: null, lost: [], lostCarry: null, todo: [], by: null, safe: 0, tripIn: 0, think: 0, sx: 0, sz: 0, mud: { front: 0, back: 0, n: 0 }, pipe: null, post: W.stander(person.tall), hits: new Map(), eye: null, laughIn: 0, downs: 0 };
    list.push(p); return p;
  }
  const driving = (p) => !!p.st.mode && (p.st.mode !== 'walk' || p.st.busy);
  const DOWN = new Set(['floppy', 'rise']);
  const here = (p) => p.st.mode !== 'away';                                    // a friend whose link dropped is still on the list
  const standing = (p) => !DOWN.has(p.mode) && !driving(p);
  const canFall = (p) => standing(p) && p.mode !== 'inHole' && p.safe <= 0;
  const top = (p) => p.mode === 'duck' ? 3.7 * p.tall : p.mode === 'inHole' ? 3.4 * p.tall : 6.05 * p.tall;
  function go(p, mode, dur = 0) { p.mode = mode; p.t = 0; p.dur = dur; p.u = 0; }
  const free = (p) => { go(p, 'free'); p.eye = null; p.y = 0; if (p.st.pose && !['idle', 'walk', 'run', 'carry'].includes(p.st.pose)) p.st.pose = 'idle'; };

  /** Put him on the ground. v and spin are ft/s and rad/s. how: pipe, bump, trip, roll, machine, dive, thing, dizzy, body. */
  function knock(p, { v, spin = [0, 0, 0], by = null, how = 'bump', speed = 0 }) {
    if (!canFall(p) || M.spare?.(p, by)) return false;
    if (p.rescueOf?.hole?.helper === p) p.rescueOf.hole.helper = null; p.rescueOf = null;
    M.onFall?.(p, how);
    const s = p.st, y = W.gy(s.x, s.z) + p.y + (s.fly || 0), run = hypot(p.vx, p.vz);
    p.doll = makeDoll(W, { x: s.x, y, z: s.z, heading: s.heading, tall: p.tall, stride: run > 2 ? (p.rng.chance(0.5) ? 1 : -1) * min(1, run / 9) : 0.15, rng: p.rng }); p.doll.launch({ v, spin });
    p.from = [s.x, s.z]; p.by = by; p.how = how; p.downs++; p.post.off(); go(p, 'floppy'); p.speed = speed; dropLoad(p, v);
    if (p.hat && (speed > 9 || how !== 'machine')) loseHat(p, v);
    const x = { who: p.id, by, how, speed, x: s.x, y: y + 4, z: s.z, q: clamp(speed / 45, 0.15, 1) }; if (how !== 'dive') emit('knock', x); if (how === 'trip') emit('trip', x); M.count.down(p, by, how, speed); M.onKnock?.(p, x); return true;
  }
  function stumble(p, vx, vz, { dur = 0.62, by = null } = {}) { if (!canFall(p) || p.mode === 'stumble' || M.spare?.(p, by)) return false; if (p.rescueOf?.hole?.helper === p) p.rescueOf.hole.helper = null; p.rescueOf = null; M.onFall?.(p, 'stumble'); go(p, 'stumble', dur); p.by = by; p.st.vx = vx; p.st.vz = vz; emit('bonk', { who: p.id, by, x: p.st.x, y: 4, z: p.st.z, q: clamp(hypot(vx, vz) / 12, 0.1, 0.6) }); return true; }
  const shove = (p, x, z) => { p.sx += x; p.sz += z; };

  function loseHat(p, v) {
    const s = p.st, y = W.gy(s.x, s.z) + 5.85 * p.tall, R = p.rng; p.hat = false;
    p.hatThing = W.add('hat', { x: s.x, y, z: s.z, heading: s.heading, v: [v[0] * 0.45 + R.range(-5, 5), 13 + R.range(0, 7) + v[1] * 0.3, v[2] * 0.45 + R.range(-5, 5)], w: [R.range(-12, 12), R.range(-6, 6), R.range(-12, 12)], data: { owner: p.id, tall: p.tall } });
  }
  function dropLoad(p, v = [0, 0, 0], keep = true) {
    if (p.working) { p.st.carry = null; p.pipe = null; return []; }           // what he had was the fence's: it's still there when he gets up
    const s = p.st, load = s.carry && s.carry !== 'none' ? s.carry : TOOL[s.pose] || null; if (!load || !DROPS[load]) { if (s.carry) s.carry = null; return []; }
    const R = p.rng, h = p.pipe ? p.pipe.th : s.heading, rx = cos(h), rz = -sin(h), y = W.gy(s.x, s.z), om = p.pipe ? p.pipe.om : 0, left = p.roll ? p.roll.left : null;
    const out = (EP.point && p.kind === 'you' && s.armful ? DROPS[load].slice(0, s.armful) : DROPS[load]).map((k, i) => W.add(k, { x: s.x + rx * (0.7 + i * 0.3), y: y + (k === 'sack' || k === 'bucket' || k === 'shovel' ? 3.4 : 5.1) * p.tall + i * 0.25, z: s.z + rz * (0.7 + i * 0.3), heading: k === 'roll' ? h + PI / 2 * 0 : h, v: [v[0] * 0.3 + rx * R.range(1, 5), R.range(2, 7), v[2] * 0.3 + rz * R.range(1, 5)], w: [R.range(-0.8, 0.8), om * 0.8 + R.range(-1.2, 1.2), R.range(-0.8, 0.8)], data: { owner: keep ? p.id : null, by: p.id, left: left ?? 50 } }));
    if (keep && p.kind !== 'you') { p.lost = out; p.lostCarry = s.carry || null; } s.carry = null; p.pipe = null; p.roll = null; return out;
  }

  // ── Walking somewhere by ourselves: hat first, then whatever he dropped ──
  function walkTo(p, x, z, pace) {
    const s = p.st, dx = x - s.x, dz = z - s.z, d = hypot(dx, dz), v = pace * min(1, d / 1.8 + 0.2), wx = d > 0.01 ? dx / d * v : 0, wz = d > 0.01 ? dz / d * v : 0; let a = 0; if (p.snag > 0.35) a = (p.id.length % 2 ? 1 : -1) * 1.1;
    const tx = wx * cos(a) - wz * sin(a), tz = wx * sin(a) + wz * cos(a), ex = tx - s.vx, ez = tz - s.vz, e = hypot(ex, ez), k = e > 40 * H ? 40 * H / e : 1; s.vx += ex * k; s.vz += ez * k; let nx = s.x + s.vx * H, nz = s.z + s.vz * H;
    if (M.world) { const r = M.world.slide(nx, nz, 0.8, (o) => !!o.lies); nx = r.x; nz = r.z; } const real = hypot(nx - s.x, nz - s.z) / H; p.snag = real < pace * 0.3 && d > 1.5 ? (p.snag || 0) + H : max(0, (p.snag || 0) - H * 0.5); s.x = nx; s.z = nz; s.speed = real;
    if (real > 0.8) s.heading = wrap(s.heading + clamp(wrap(Math.atan2(-s.vx, -s.vz) - s.heading) * min(1, H * 11), -10 * H, 10 * H)); return d;
  }
  const face = (p, x, z, k = 9) => { const s = p.st; s.heading = wrap(s.heading + clamp(wrap(Math.atan2(-(x - s.x), -(z - s.z)) - s.heading) * min(1, H * k), -9 * H, 9 * H)); };
  function next(p) {                                                           // what does he do now that he's up?
    p.st.speed = 0; p.st.vx = p.st.vz = 0; p.snag = 0; if (p.kind === 'you') { p.lost = []; free(p); p.st.pose = 'dust'; p.dustT = 0.9; p.safe = p.working ? 3 : 0.9; return; }
    const by = list.find((q) => q.id === p.by && q !== p); if (p.angry && by) { p.angry = false; p.target = by; p.eye = [by.st.x, 5.3, by.st.z]; return go(p, 'fist', 1.15); }
    if (p.hatThing && !p.hatThing.gone) { p.aim = p.hatThing; return go(p, 'fetch', 7); } if (!p.hat && p.person.looks.hat) { p.hat = true; }
    p.lost = p.lost.filter((t) => !t.gone); if (p.lost.length) { p.aim = p.lost[0]; return go(p, 'fetch', 9); }
    free(p); p.safe = 0.3;
  }
  /** Finished helping somebody: a crew member goes and gets what he put down for it. Everybody else is just free. */
  function resume(p) { p.lost = p.lost.filter((t) => !t.gone); if (p.kind === 'crew' && p.lost.length) next(p); else free(p); }
  function getUp(p) {
    const d = p.doll, s = p.st, h = d.heading, up = d.faceUp, ahead = up ? 0.95 * p.tall : 0; let x = d.hips[0] - sin(h) * ahead, z = d.hips[2] - cos(h) * ahead;
    if (M.world) for (let i = 0; i < 6; i++) { const r = M.world.slide(x, z, 0.95); if (!r.hit) break; x = r.x; z = r.z; }
    p.fall = d.cur.slice(); p.faceUp = up; p.flew = d.flew; d.dispose(); p.doll = null; s.x = p.prev.x = x; s.z = p.prev.z = z; s.heading = p.prev.h = h; s.speed = 0; s.vx = s.vz = 0; p.y = p.prev.y = 0; p.jump?.(x, z, h); go(p, 'rise', p.kind === 'you' ? 0.82 : p.rng.range(0.85, 1.1)); p.riseN = (p.riseN || 0) + 1; p.angry = p.how !== 'dive' && p.how !== 'trip' && p.rng.chance(0.7);
  }

  /** Moved by somebody else: never into a wall, never through a fence, and the wheelbarrow in his hands neither. */
  function nudge(p, dx, dz) { const s = p.st; if (!M.world) { s.x += dx; s.z += dz; return; } const r = M.world.slide(s.x + dx, s.z + dz, 0.8), x = r.x, z = r.z; if (fitsAt(s, x, z, M.world, s.heading, wheeled(s) ? list.filter((q) => q !== p && standing(q)).map((q) => q.st) : null)) { s.x = x; s.z = z; } }

  function step(p) {
    const s = p.st, m0 = p.mode, was = { x: s.x, z: s.z, h: s.heading }; act(p); if (m0 === 'free' && p.mode === 'free') return; if (m0 !== 'floppy' && m0 !== 'rise') keepFit(s, was, M.world, wheeled(s) ? list.filter((q) => q !== p && standing(q)).map((q) => q.st) : []); if ((p.mode === 'free' || (p.mode === 'rise' && m0 !== 'rise')) && !p.puppet) settle(s, M.world, list.filter(standing).map((q) => q.st));
  }
  function act(p) {
    const s = p.st; p.ox = p.oz = 0; p.t += H; if (p.dur) p.u = min(1, p.t / p.dur); if (p.safe > 0) p.safe -= H; if (p.tripIn > 0) p.tripIn -= H; if (p.think > 0) p.think -= H; for (const [k, v] of p.hits) v <= 0 ? p.hits.delete(k) : p.hits.set(k, v - H);
    if (p.sx || p.sz) { const k = min(1, H * 12), mx = p.sx * k, mz = p.sz * k; p.sx -= mx; p.sz -= mz; if (hypot(p.sx, p.sz) < 0.01) p.sx = p.sz = 0; if (standing(p)) { const x0 = s.x, z0 = s.z; nudge(p, mx, mz); p.ox = s.x - x0; p.oz = s.z - z0; } }
    if (p.laughIn > 0 && (p.laughIn -= H) <= 0 && p.mode === 'free') { go(p, 'laugh', p.rng.range(1.2, 2)); }
    switch (p.mode) {
      case 'free': if (p.dustT > 0) { p.dustT -= H; if (p.dustT <= 0 || s.speed > 1.2) { p.dustT = 0; if (s.pose === 'dust') s.pose = 'idle'; } } break;
      case 'stumble': { const k = Math.exp(-H * 3.2); s.vx *= k; s.vz *= k; let x = s.x + s.vx * H, z = s.z + s.vz * H; if (M.world) { const r = M.world.slide(x, z, 0.8); x = r.x; z = r.z; } s.x = x; s.z = z; s.speed = hypot(s.vx, s.vz); s.heading += sin(p.t * 13) * 0.03; if (p.u >= 1) { p.safe = 0.2; free(p); } break; }
      case 'dizzy': s.heading += 2.2 * H * cos(p.t * 2.3) + p.drift * H; p.drift *= 1 - H * 1.8; { const r = M.world ? M.world.slide(s.x + sin(p.t * 3.1) * 2.2 * H, s.z + cos(p.t * 2.3) * 2.2 * H, 0.8) : s; s.x = r.x; s.z = r.z; } if (p.u >= 1) free(p); break;
      case 'duck': case 'brace': s.speed = 0; s.vx = s.vz = 0; if (p.u >= 1) { if (p.mode === 'duck' && p.rng.chance(0.45) && p.target) { p.eye = [p.target.st.x, 5.3, p.target.st.z]; go(p, 'fist', 0.9); } else free(p); } break;
      case 'hop': p.y = sin(PI * p.u) * 1.5; if (p.u >= 1) free(p); break;
      case 'laugh': if (p.target) { face(p, p.target.st.x, p.target.st.z); p.eye = [p.target.st.x, 3, p.target.st.z]; } if (p.u >= 1) free(p); break;
      case 'fist': if (p.target) { face(p, p.target.st.x, p.target.st.z, 14); p.eye = [p.target.st.x, 5.3, p.target.st.z]; } if (p.u >= 1) { p.target = null; p.eye = null; next(p); } break;
      case 'dust': if (p.u >= 1) next(p); break;
      case 'floppy': {
        const d = p.doll; d.step(); s.x = d.hips[0]; s.z = d.hips[2]; if (d.landed && !p.down) { p.down = true; M.count.flight(p, d.flew); emit('thud', { who: p.id, x: s.x, y: 0.5, z: s.z, q: clamp(p.speed / 40 + 0.2, 0.2, 1) }); } if (d.broken) { d.hips[0] = p.from[0]; d.hips[2] = p.from[1]; d.hips[1] = 1; }
        if (d.broken || (d.t > 0.75 && d.still > 0.12) || (d.landed && d.t - d.landT > 0.95) || d.t > 3.4) { p.down = false; const k = d.landed ? 0.34 + 0.2 * p.rng.next() : 0.2; p.mud[d.faceUp ? 'back' : 'front'] = min(1, p.mud[d.faceUp ? 'back' : 'front'] + k); p.mud.n++; getUp(p); } break;
      }
      case 'rise': if (p.u >= 1) { p.fall = null; if (p.kind === 'you') next(p); else { p.safe = 0.35; go(p, 'dust', p.how === 'dive' ? 0.35 : p.rng.range(0.6, 0.95)); } } break;
      case 'fetch': {
        const t = p.aim; if (!t || t.gone || p.t > p.dur) { if (t === p.hatThing && t && !t.gone) { W.remove(t); p.hatThing = null; p.hat = true; } else p.lost = []; p.aim = null; next(p); break; }
        const d = walkTo(p, t.cur[0], t.cur[2], p.t < 0.4 ? 5 : 9.5); p.eye = [t.cur[0], t.cur[1], t.cur[2]]; if (d < 1.25 && hypot(...t.vel) < 7) { s.speed = 0; s.vx = s.vz = 0; go(p, 'grab', 0.62); p.got = false; } break;
      }
      case 'grab': {
        const t = p.aim; if (!p.got && p.u > 0.5) { p.got = true; if (t === p.hatThing) { p.hatThing = null; p.holding = true; if (t && !t.gone) W.remove(t); } else { s.carry = p.lostCarry; for (const q of p.lost) if (!q.gone) W.remove(q); p.lost = []; } }
        if (p.u >= 1) { p.eye = null; p.aim = null; if (p.holding) { p.holding = false; go(p, 'hatOn', 0.5); } else next(p); } break;
      }
      case 'hatOn': if (p.u > 0.55) p.hat = true; if (p.u >= 1) next(p); break;
    }
  }
  return { list, add, step, nudge, resume, here, knock, stumble, shove, standing, canFall, driving, top, go, free, dropLoad, loseHat, walkTo, face, DOWN };
}
void abs; void lerp;

// duo/puppet.js — the other player on your screen: where they walk, what they carry, the machine they drive. Everything is
// played back from their own computer, so it moves the way they moved it. Plain state plus a body to draw.
import { KINDS as LOADS } from '../play/spots.js';
import { makeTrack } from './tree.js';
import { stool } from '../actors/poses.js';

const { hypot, min, sin, PI } = Math, wrap = (a) => Math.atan2(sin(a), Math.cos(a)), lerp = (a, b, t) => a + (b - a) * t, smooth = (t) => t * t * (3 - 2 * t);
export const r2 = (v) => Math.round(v * 100) / 100, r3 = (v) => Math.round(v * 1000) / 1000;

/** What a person's own computer says about them, 20 times a second. */
export const sayBody = (st) => [r2(st.x), r2(st.z), r3(wrap(st.heading)), r2(st.speed || 0)];
export const sayPipe = (P) => [r3(wrap(P.th)), r2(P.om), r2(P.y), r2(P.low), r2(P.bend), r2(P.sag), r3(P.tip)];
export const hearPipe = (a) => ({ th: a[0], om: a[1], y: a[2], low: a[3], bend: a[4], sag: a[5], tip: a[6] });
export const sayMachine = (m) => { const s = m.state, b = m.bit, F = m.forks; if (F) return [r2(s.x), r2(s.z), r3(wrap(s.heading)), r2(s.speed), s.on ? 1 : 0, r2(F.y), F.up ? 1 : 0, F.load ? LOADS.indexOf(F.load.k) : -1, F.load ? F.load.n : 0]; return m.kind === 'truck' ? [r2(s.x), r2(s.z), r3(wrap(s.heading)), r2(s.speed), r2(s.steer), s.on ? 1 : 0, r2(s.gas || 0), s.brake ? 1 : 0] : [r2(s.x), r2(s.z), r3(wrap(s.heading)), r2(s.speed), s.on ? 1 : 0, r2(b.x), r2(b.z), r2(b.depth), r2(b.spin), r2(b.lean), r2(b.load), ...(m.boom ? [r3(s.swing), r2(s.reach)] : [])]; };
export const hearMachine = (m, dt, a) => { if (m.forks) m.follow(dt, a[0], a[1], a[2], a[3], a[4] > 0.5, { fy: a[5], up: a[6] > 0.5, lk: Math.round(a[7]), ln: Math.round(a[8]) }); else if (m.kind === 'truck') m.follow(dt, a[0], a[1], a[2], a[3], a[4], a[5] > 0.5, a[6], a[7] > 0.5); else m.follow(dt, a[0], a[1], a[2], a[3], a[4] > 0.5, { x: a[5], z: a[6], depth: a[7], spin: a[8], lean: a[9], load: a[10], ...(m.boom ? { swing: a[11], reach: a[12] } : {}) }); };

/** A body somebody else moves. y(x, z): the ground. */
export function makeBody({ person, x = 0, z = 0, heading = 0, y = null }) {
  const st = { x, z, heading, speed: 0, mode: 'walk', pose: 'idle', carry: null, busy: false, vx: 0, vz: 0, path: null, facing: 0, up: 0, back: 0 }, prev = { x, z, heading, up: 0, back: 0 }; let box = 0, lift = y ? y(x, z) : 0, seat = null, sat = 0, wasIn = false, from = [x, z, heading];
  person.obj.rotation.order = 'YXZ';
  const B = {
    state: st, person, prev, machine: null,
    keep() { prev.x = st.x; prev.z = st.z; prev.heading = st.heading; prev.up = st.up; prev.back = st.back; },
    jump(nx, nz, h = st.heading) { st.x = prev.x = nx; st.z = prev.z = nz; st.heading = prev.heading = h; st.speed = 0; person.jump(nx, nz, h); },
    /** In a seat, on the way to it, or on foot. */
    draw(dt, a = 1) {
      const O = person.obj, P = O.position, m = B.machine; if (m !== seat) { if (m) from = [P.x, P.z, O.rotation.y]; seat = m; sat = 0; }
      if (m) {
        sat = min(1, sat + dt / 0.42); const k = smooth(sat), s = m.state; m.obj.updateMatrixWorld(true); const V = (B.v ||= P.clone()), Q = (B.q ||= O.quaternion.clone()); m.seat.getWorldPosition(V); m.seat.getWorldQuaternion(Q);
        P.set(lerp(from[0], V.x, k), V.y * min(1, k * 1.25) + sin(k * PI) * 0.25, lerp(from[1], V.z, k)); if (k < 1) { O.rotation.set(0, from[2], 0); O.quaternion.slerp(Q, k); } else O.quaternion.copy(Q);
        person.update(dt, k > 0.45 ? { pose: m.pose, carry: 'none', steer: m.kind === 'truck' ? Math.max(-1, min(1, s.steer * 2.6)) : s.steer, gas: s.gas || 0, shake: 0 } : { pose: 'idle', carry: 'none' }); wasIn = true; return;
      }
      if (wasIn) { wasIn = false; person.jump(st.x, st.z, st.heading); B.keep(); } const px = lerp(prev.x, st.x, a), pz = lerp(prev.z, st.z, a), g = y ? y(px, pz) : 0; lift += (g - lift) * min(1, dt * 14); const hh = prev.heading + wrap(st.heading - prev.heading) * a, bk = lerp(prev.back, st.back, a), s0 = stool(st.pose); box = box < s0 ? min(s0, box + dt * 4.5) : Math.max(s0, box - dt * 4.5); person.over = (st.fly || 0) + lerp(prev.up, st.up, a) + box; P.set(px + sin(hh) * bk, lift + person.over, pz + Math.cos(hh) * bk); O.rotation.set(st.tip || 0, hh, 0);
      person.update(dt, { pose: st.pose || 'idle', carry: st.carry || st.prop, speed: st.speed, steer: B.steer || 0, gas: st.gas || 0 });
    },
  };
  return B;
}

/** A thing that arrives as a list of numbers, x and z first and the heading third. Small jumps are walked off, not shown. */
export function makeGuide(how = { turn: [2] }) {
  const T = makeTrack(how); let ox = 0, oz = 0, oh = 0; const out = [];
  return {
    T, push: T.push, clear() { T.clear(); ox = oz = oh = 0; }, get any() { return !!T.last; },
    /** Start from where it stands now instead of jumping to where they say. */
    from(t, x, z, h) { const a = T.at(t); if (!a || hypot(x - a[0], z - a[1]) > 12) { ox = oz = oh = 0; return; } ox = x - a[0]; oz = z - a[1]; oh = wrap(h - a[2]); },
    at(t, dt) { const a = T.at(t); if (!a) return null; const k = Math.exp(-dt * 9); ox *= k; oz *= k; oh *= k; out.length = a.length; for (let i = 0; i < a.length; i++) out[i] = a[i]; out[0] += ox; out[1] += oz; out[2] += oh; return out; },
  };
}

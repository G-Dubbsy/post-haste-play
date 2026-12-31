// duo/puppet.js — the other player on your screen: where they walk, what they carry, the machine they drive. Everything is
// played back from their own computer, so it moves the way they moved it. Plain state plus a body to draw.
import { KINDS as LOADS } from '../play/spots.js';
import { makeTrack } from './tree.js';
import { stool } from '../actors/poses.js';
import { boarding, boxUp, stepOn, go, passengerOf } from '../actors/aboard.js';

const { hypot, min, sin } = Math, wrap = (a) => Math.atan2(sin(a), Math.cos(a)), lerp = (a, b, t) => a + (b - a) * t;
export const r2 = (v) => Math.round(v * 100) / 100, r3 = (v) => Math.round(v * 1000) / 1000;

/** What a person's own computer says about them, 20 times a second. */
export const sayBody = (st) => [r2(st.x), r2(st.z), r3(wrap(st.heading)), r2(st.speed || 0)];
export const sayPipe = (P) => [r3(wrap(P.th)), r2(P.om), r2(P.y), r2(P.low), r2(P.bend), r2(P.sag), r3(P.tip)];
export const hearPipe = (a) => ({ th: a[0], om: a[1], y: a[2], low: a[3], bend: a[4], sag: a[5], tip: a[6] });
/** The scissor lift has no bit: how high its platform is, where he stands on it, and whether it is there at all. Put away it says where it stood last. */
const sayLift = (m) => { const s = m.state, g = m.gone, L = m.last; return [r2(g ? L.x : s.x), r2(g ? L.z : s.z), r3(wrap(g ? L.h : s.heading)), r2(s.speed), s.live ? 1 : 0, r2(s.up), s.stop, g ? 1 : 0, m.tall, r3(s.rel), r2(s.walk), s.settling ? 1 : 0]; };
const hearLift = (m, dt, a) => m.follow(dt, a[0], a[1], a[2], a[3], a[4] > 0.5, { up: a[5], stop: Math.round(a[6]), gone: a[7], tall: Math.round(a[8]), rel: a[9], walk: a[10], settling: a[11] > 0.5 });
export const sayMachine = (m) => { if (m.kind === 'lift') return sayLift(m); const s = m.state, b = m.bit, F = m.forks; if (F) return [r2(s.x), r2(s.z), r3(wrap(s.heading)), r2(s.speed), s.on ? 1 : 0, r2(F.y), F.up ? 1 : 0, F.load ? LOADS.indexOf(F.load.k) : -1, F.load ? F.load.n : 0, r2(b.x), r2(b.z), r2(b.depth), r2(b.spin), r2(b.lean), r2(b.load)]; return m.kind === 'truck' ? [r2(s.x), r2(s.z), r3(wrap(s.heading)), r2(s.speed), r2(s.steer), s.on ? 1 : 0, r2(s.gas || 0), s.brake ? 1 : 0] : [r2(s.x), r2(s.z), r3(wrap(s.heading)), r2(s.speed), s.on ? 1 : 0, r2(b.x), r2(b.z), r2(b.depth), r2(b.spin), r2(b.lean), r2(b.load), ...(m.boom ? [r3(s.swing), r2(s.reach)] : [])]; };
export const hearMachine = (m, dt, a) => { if (m.kind === 'lift') hearLift(m, dt, a); else if (m.forks) m.follow(dt, a[0], a[1], a[2], a[3], a[4] > 0.5, { fy: a[5], up: a[6] > 0.5, ...(Number.isInteger(a[7]) && Number.isInteger(a[8]) ? { lk: a[7], ln: a[8] } : /* halfway between two packets: what it had */ { lk: LOADS.indexOf(m.forks.load?.k), ln: m.forks.load?.n || 0 }), ...(a.length > 14 ? { bit: { x: a[9], z: a[10], depth: a[11], spin: a[12], lean: a[13], load: a[14] } } : {}) }); else if (m.kind === 'truck') m.follow(dt, a[0], a[1], a[2], a[3], a[4], a[5] > 0.5, a[6], a[7] > 0.5); else m.follow(dt, a[0], a[1], a[2], a[3], a[4] > 0.5, { x: a[5], z: a[6], depth: a[7], spin: a[8], lean: a[9], load: a[10], ...(m.boom ? { swing: a[11], reach: a[12] } : {}) }); };

/** A body somebody else moves. y(x, z): the ground. */
export function makeBody({ person, x = 0, z = 0, heading = 0, y = null }) {
  const st = { x, z, heading, speed: 0, mode: 'walk', pose: 'idle', carry: null, busy: false, vx: 0, vz: 0, path: null, facing: 0, up: 0, back: 0 }, prev = { x, z, heading, up: 0, back: 0 }; let box = 0, lift = y ? y(x, z) : 0, seat = null, wasIn = false, late = 0, rode = null, forks = null, lx = 0, lz = 0;
  person.obj.rotation.order = 'YXZ';
  const B = {
    state: st, person, prev, machine: null, /** The truck, while he rides along in it. */ riding: null, /** Which seat there (play/haul.js). */ place: 1, get boards() { return rode === B.riding ? !!person.going?.seat : person.obj.visible; },
    keep() { prev.x = st.x; prev.z = st.z; prev.heading = st.heading; prev.up = st.up; prev.back = st.back; },
    jump(nx, nz, h = st.heading) { person.going = null; st.x = prev.x = nx; st.z = prev.z = nz; st.heading = prev.heading = h; st.speed = 0; person.jump(nx, nz, h); },
    /** In a seat, on the way to it, or on foot. */
    draw(dt, a = 1) {
      const O = person.obj, P = O.position, m = B.machine, sits = () => (m.act ? m.act(st) : { pose: m.pose, carry: 'none', steer: m.kind === 'truck' ? Math.max(-1, min(1, m.state.steer * 2.6)) : m.state.steer, gas: m.state.gas || 0, shake: 0 });
      const far = (o, x, z) => hypot(o.state.x - x, o.state.z - z), here = () => ({ x: P.x, y: P.y, z: P.z, h: O.rotation.y });
      if (m && m !== seat) { person.going = person.obj.visible && far(m, P.x, P.z) < 16 ? boarding(m, here(), 1, y) : null; seat = m; late = 0; }
      if (B.riding && !rode) { rode = B.riding; person.going = person.obj.visible && far(rode, P.x, P.z) < 16 ? boarding(rode, here(), 1, y, { seat: passengerOf(rode, B.place), pose: 'drive' }) : null; }
      if (m) {
        if (person.going && go(person, dt, { x: P.x, z: P.z, h: O.rotation.y, act: sits() })) { wasIn = true; return; }
        m.obj.updateMatrixWorld(true); m.seat.getWorldPosition(P); O.quaternion.copy(m.seat.getWorldQuaternion(B.q ||= O.quaternion.clone())); if (m.glides) person.jump(P.x, P.z); person.update(dt, m.kind === 'lift' ? { ...sits(), aloft: m.state.floor } : sits()); wasIn = true; return;
      }
      const px = lerp(prev.x, st.x, a), pz = lerp(prev.z, st.z, a), hh = prev.heading + wrap(st.heading - prev.heading) * a, g = y ? y(px, pz) : 0, want = stool(st.pose), act = { pose: st.pose || 'idle', carry: st.carry || st.prop, speed: st.speed, steer: B.steer || 0, gas: st.gas || 0 };
      if (!B.riding && (seat || rode)) {                                         // off it: his own computer has him on the grass at once, and the way there comes in over a few frames
        const o = seat || rode; late += dt; const d = far(o, px, pz), moved = hypot(px - lx, pz - lz); lx = px; lz = pz; if ((d < 3 || moved > 0.15) && late < 0.4) { if (seat) { o.obj.updateMatrixWorld(true); o.seat.getWorldPosition(P); O.quaternion.copy(o.seat.getWorldQuaternion(B.q ||= O.quaternion.clone())); person.over = g ? P.y - g : P.y; } person.update(dt, { pose: o.pose, carry: 'none' }); return; }
        person.going = d < 14 ? boarding(o, { x: px, z: pz, h: hh }, -1, y, rode ? { seat: passengerOf(rode, B.place), pose: 'drive' } : {}) : null; if (!person.going) person.jump(st.x, st.z, st.heading); seat = rode = null; late = 0; wasIn = false;
      }
      if ((st.mode === 'forks') !== !!forks) {                                    // onto the skid steer's forks, and off them
        const at = here(); if (st.mode === 'forks') { forks = [at.x, at.y, at.z]; person.going = stepOn(at, 1, () => [st.x, g + st.fly, st.z], y); } else { const f = forks; forks = null; person.going = stepOn({ x: px, z: pz, h: hh }, -1, () => f, y); }
      }
      if (want && !box && !person.going) { person.going = boxUp({ x: P.x, z: P.z, h: hh }, want, y); box = want; }
      if (person.going) { lift = g; if (go(person, dt, { x: px, z: pz, h: hh, act })) return; if (B.riding) O.visible = false; }
      lift += (g - lift) * min(1, dt * 14); const bk = lerp(prev.back, st.back, a); box = box < want ? min(want, box + dt * 4.5) : Math.max(want, box - dt * 4.5); person.over = (st.fly || 0) + lerp(prev.up, st.up, a) + box; if (forks) forks = [px, g + st.fly, pz]; P.set(px + sin(hh) * bk, lift + person.over, pz + Math.cos(hh) * bk); O.rotation.set(st.tip || 0, hh, 0); wasIn = false;
      person.update(dt, act);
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

// fence/standin.js — a plain player and auger with the agreed shapes, until the real ones (actors/) join. No three.js.
import { near, clamp } from './passes/common.js';
import { comeDown } from '../actors/rungs.js';
import { headingOf } from './model.js';
import { mastTip } from './passes/drive.js';

const { hypot, abs, min, max, sin, cos } = Math;

export const makePlayer = (x = 0, z = 0) => ({ x, z, heading: 0, speed: 0, mode: 'walk', pose: 'idle', carry: null, path: null, facing: 0, step: 0 });
export const makeAuger = () => ({ state: { x: 0, z: 0, heading: 0, speed: 0 }, bit: { x: 0, z: 0, depth: -0.6, spin: 0, lean: 0, load: 0 }, aim: null });
const wrap = (d) => ((d + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
export const turn = (a, b, step) => a + clamp(wrap(b - a), -step, step);

export function stepPlayer(p, input, dt) {
  if (p.mode === 'loader' || p.mode === 'ex') return;      // he sits on a machine: that one moves him (makeRig)
  if (p.rung > 0) p.rung--; else if ((p.up || p.back) && comeDown(p, { x: p.x, z: p.z, heading: p.heading, back: p.back }, dt)) return;
  const my = input.my || 0, mx = input.mx || 0;
  if (p.path) {                                   // beside the line: forward and back only
    const { ax, az, bx, bz, side, max } = p.path, L = Math.hypot(bx - ax, bz - az) || 1, ux = (bx - ax) / L, uz = (bz - az) / L, rx = -uz, rz = ux;
    let s = (p.x - ax) * ux + (p.z - az) * uz, r = (p.x - ax) * rx + (p.z - az) * rz;
    const want = (p.path.auto ? 1 : my > 0 ? my : my * 0.6) * max;
    p.speed = near(p.speed, want, dt * (max === 0 ? 40 : Math.abs(want) < Math.abs(p.speed) ? 26 : 16));
    s = clamp(s + p.speed * dt, 0, L); r += (side - r) * Math.min(1, dt * 4.5);
    p.x = ax + ux * s + rx * r; p.z = az + uz * s + rz * r;
    p.heading = turn(p.heading, Math.atan2(-ux, -uz) + (p.facing < 0 ? Math.PI : 0), dt * 6);
  } else {                                        // free: left and right turn you
    const on = p.mode === 'auger', k = on ? p.fine ?? 1 : 1; p.heading += (on ? -mx * 2 * (k > 0 ? 0.2 + 0.8 * k : 0) + (p.nudge || 0) : -mx * 2.4) * dt; p.speed = near(p.speed, my * (input.run ? 16 : 8) * k, dt * 30); if (on && p.down > 0) p.speed = 0;
    p.x -= Math.sin(p.heading) * p.speed * dt; p.z -= Math.cos(p.heading) * p.speed * dt;
  }
  p.step += Math.abs(p.speed) * dt;
}
export function stepAuger(a, player, dt) {
  const st = a.state;
  if (player.mode !== 'auger') {                  // done digging: it trundles off the line by itself
    a.off = (a.off ?? 0) + dt; if (a.off < 3 && player.path) { if (a.off === dt) { const p = player.path, L = Math.hypot(p.bx - p.ax, p.bz - p.az) || 1, k = p.side < 0 ? -1 : 1; a.go = Math.atan2(k * (p.bz - p.az) / L, -k * (p.bx - p.ax) / L); } st.heading = turn(st.heading, a.go, dt * 2.5); st.speed = 8; st.x -= Math.sin(st.heading) * 8 * dt; st.z -= Math.cos(st.heading) * 8 * dt; a.bit.depth = -0.6; a.bit.lean = 0; a.bit.x = st.x - Math.sin(st.heading) * 5.5; a.bit.z = st.z - Math.cos(st.heading) * 5.5; } else st.speed = 0;
    return;
  }
  a.off = 0; if (!player.path) { player.fine = a.fine ?? 1; player.nudge = a.nudge || 0; player.down = a.bit.depth; a.fine = 1; a.nudge = 0; Object.assign(a.state, { x: player.x, z: player.z, speed: player.speed, heading: player.heading }); if (a.bit.depth <= 0) { a.bit.x = player.x - Math.sin(player.heading) * 5.5; a.bit.z = player.z - Math.cos(player.heading) * 5.5; } return; }
  st.x = player.x; st.z = player.z; st.speed = player.speed; st.heading = turn(st.heading, a.aim ?? player.heading, dt * 3.2);
  if (a.bit.depth <= 0) { const k = Math.min(1, dt * 14); a.bit.x += (st.x - Math.sin(st.heading) * 5.5 - a.bit.x) * k; a.bit.z += (st.z - Math.cos(st.heading) * 5.5 - a.bit.z) * k; }
}
/**
 * A plain machine with the post pounder on, for a fence that has no real one (actors/loader.js, actors/excavator.js): the same names as those have, and f.rig reads from it. The tool is where fence/passes/drive.js draws it.
 * step(dt, input, p): he drives it with the sticks, as the real skid steer goes, and p sits on it. still, fine and fineT count for the next step, as there.
 */
export function makeRig(f, { kind = f.rigKind || 'loader', x, z, h } = {}) {
  const sd = f.sides[0], k = min(9, sd.len / 2), s = { x: x ?? sd.ax + sd.ux * k + sd.nx * 13, z: z ?? sd.az + sd.uz * k + sd.nz * 13, heading: h ?? headingOf(sd.ux, sd.uz), speed: 0, turn: 0 }; let still = 0, v = 0;
  const m = {
    kind, wears: 'pounder', pounds: true, digs: false, state: s, fine: 1, fineT: 1, cupWant: null, bit: { x: 0, z: 0, depth: -0.6 }, get still() { return still > 0; }, set still(on) { still = on ? 0.1 : 0; }, get cup() { return { ...mastTip({ kind, x: s.x, z: s.z, h: s.heading }), y: 5 }; }, on: false,
    place(a, b, c = s.heading) { v = hypot(a - s.x, b - s.z); s.x = a; s.z = b; s.heading = c; s.speed = s.turn = 0; },
    step(dt, input, p) {
      m.on = !!p && p.mode === kind; const hold = still > 0; still = max(0, still - dt); if (!m.on) return; const mx = hold ? 0 : input.mx || 0, my = hold ? 0 : input.my || 0, top = 9 * (1 - 0.3 * abs(mx)) * m.fine, want = my > 0 ? my * top : my * top * 0.7, tw = -mx * m.fineT * (1.9 + (1.25 - 1.9) * min(1, abs(s.speed) / 12));
      s.speed = near(s.speed, want, dt * (abs(want) < abs(s.speed) || want * s.speed < 0 ? 24 : 13)); s.turn = near(s.turn, tw, dt * (abs(tw) < abs(s.turn) ? 14 : 8)); if (hold) s.speed = s.turn = 0; m.fine = m.fineT = 1; s.heading += s.turn * dt; s.x -= sin(s.heading) * s.speed * dt; s.z -= cos(s.heading) * s.speed * dt; v = abs(s.speed) * dt; Object.assign(p, { x: s.x, z: s.z, heading: s.heading, speed: s.speed });
    },
  };
  f.rigAt = () => ({ m, kind, x: s.x, z: s.z, h: s.heading, v, on: m.on, aboard: false }); return m;
}
export const button = () => ({ down: false, pressed: false, released: false, held: 0 });
export function press(b, down, dt) { b.pressed = down && !b.down; b.released = !down && b.down; b.held = down ? (b.down ? b.held + dt : 0) : 0; b.down = down; return b; }
/** The player drives the machine out of the way when the work asks (fence/around.js): into the middle of the yard. */
export function moveOff(auger, f) { const P = f.points; let x = 0, z = 0; for (const p of P) { x += p[0] / P.length; z += p[1] / P.length; } Object.assign(auger.state, { x, z, speed: 0 }); auger.bit.x = x; auger.bit.z = z - 5.5; }

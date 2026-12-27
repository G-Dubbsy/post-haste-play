// fence/standin.js — a plain player and auger with the agreed shapes, until the real ones (actors/) join. No three.js.
import { near, clamp } from './passes/common.js';
import { comeDown } from '../actors/rungs.js';

export const makePlayer = (x = 0, z = 0) => ({ x, z, heading: 0, speed: 0, mode: 'walk', pose: 'idle', carry: null, path: null, facing: 0, step: 0 });
export const makeAuger = () => ({ state: { x: 0, z: 0, heading: 0, speed: 0 }, bit: { x: 0, z: 0, depth: -0.6, spin: 0, lean: 0, load: 0 }, aim: null });
const wrap = (d) => ((d + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
export const turn = (a, b, step) => a + clamp(wrap(b - a), -step, step);

export function stepPlayer(p, input, dt) {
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
export const button = () => ({ down: false, pressed: false, released: false, held: 0 });
export function press(b, down, dt) { b.pressed = down && !b.down; b.released = !down && b.down; b.held = down ? (b.down ? b.held + dt : 0) : 0; b.down = down; return b; }
/** The player drives the machine out of the way when the work asks (fence/around.js): into the middle of the yard. */
export function moveOff(auger, f) { const P = f.points; let x = 0, z = 0; for (const p of P) { x += p[0] / P.length; z += p[1] / P.length; } Object.assign(auger.state, { x, z, speed: 0 }); auger.bit.x = x; auger.bit.z = z - 5.5; }

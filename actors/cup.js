// actors/cup.js: the cup of the post pounder on a machine, for the skid steer (actors/loader.js) and the mini excavator (actors/excavator.js): how high it is, and where the piece hangs so that it is right there.
// The cup sits on the top end of the post. How high that is every page works out from the fence itself, so nobody has to say it.
//
//   const cup = makeCup(N, { spot, world, api });      N: { ahead, side, carry, up, rest }: the machine's POUND
//   cup.step(dt)              every step, also on the page of somebody who only looks
//   cup.at()                  { x, z, y }: where the post stands, how high the underside of the cup is over the ground there
//   cup.pose(dt, x, z, h, base, off)   for the picture: puts the piece's own middle in cup.V and its turn in cup.Q. base: the height it stands on when that is not the ground (the trailer), else null. off: where the cup is on the piece, [x, y, z]
//   api.cupOn(x, z)           set by play/gear.js: the post that stands under it, { x, y, z, ax } its top end and which way it leans, in the world, or null
//   api.cupWant               how high it should be with no post under it, or null: as it drives about
import * as THREE from 'three';
const { sin, cos, min, max, exp, abs } = Math, near = (v, to, s) => (v < to ? min(to, v + s) : max(to, v - s)), ease = (dt, k) => 1 - exp(-dt * k);
/** Feet a second: down when nothing is wanted any more, and down onto the end of a post it has just come to. */
export const DOWN = 5, ONTO = 3;

export function makeCup(N, { spot, world, api }) {
  let y = N.carry, sits = false, ox = 0, oz = 0, g0 = null; const UP = new THREE.Vector3(0, 1, 0), A = new THREE.Vector3(), L = new THREE.Vector3(0, 1, 0), O = new THREE.Vector3(), yaw = new THREE.Quaternion(), ground = (x, z) => (world?.y ? world.y(x, z) : 0);
  const under = () => { const p = spot(N.side, -N.ahead), on = api.cupOn?.(p.x, p.z) || null; return { p, on, top: on ? on.y - ground(p.x, p.z) : null }; };
  const cup = {
    V: new THREE.Vector3(), Q: new THREE.Quaternion(), get sits() { return sits; },
    /** As it is right after the piece went on. low: it was hooked up on the grass. */ reset(low) { y = low ? N.rest : N.carry; sits = false; ox = oz = 0; g0 = null; },
    step(dt) {
      const { top } = under(); if (top != null) { if (sits || abs(y - top) < 0.02) { y = top; sits = true; } else y = near(y, top, dt * (y > top ? ONTO : N.up)); return; }
      sits = false; const w = api.cupWant; if (w == null) y = near(y, N.carry, dt * (y > N.carry ? DOWN : N.up)); else y = w < y ? w : near(y, w, dt * N.up);
    },
    get y() { return y; }, at() { const { p, top } = under(); return { x: p.x, z: p.z, y: sits && top != null ? top : y }; },      // it goes down in the same moment as the post
    pose(dt, x, z, h, base, off) {
      const n = sin(h), c = cos(h), cx = x - n * N.ahead + c * N.side, cz = z - c * N.ahead - n * N.side, { on } = under(), k = dt ? ease(dt, 22) : 1, g = base ?? ground(cx, cz); g0 = g0 == null ? g : g0 + (g - g0) * (dt ? min(1, dt * 10) : 1);
      const seat = !!on && sits; ox += ((seat ? on.x - cx : 0) - ox) * k; oz += ((seat ? on.z - cz : 0) - oz) * k; L.lerp(seat && on.ax ? A.fromArray(on.ax) : UP, k).normalize();
      cup.Q.setFromUnitVectors(UP, L).multiply(yaw.setFromAxisAngle(UP, h)); cup.V.set(cx + ox, seat ? on.y : g0 + y, cz + oz).sub(O.fromArray(off).applyQuaternion(cup.Q)); return cup;
    },
  };
  return cup;
}

// play/crowd.js: whoever belongs at the park, the school or the ball diamond (gen/places.js, lot.play): kids on the court or in the yard, players on the infield. Each keeps to a box on
// the ground that is well away from the line being built, so nobody stands in the work. A machine stops for a kid and nobody knocks one over (mayhem/street.js, life/people.js).
// The host has them; everybody else is told where they are with the rest of the street (duo/folksync.js). No three.js.
//   const crowd = makeCrowd({ S, life, seed });   crowd.step(time)     one for the address you are at: at the next one the old ones are gone
import { stream } from '../gen/rand.js';

const { hypot, max } = Math;
/** When they are out, how fast they run about, how long they stand. role: on a box of their own. */
export const CROWD = { from: 7.5, to: 20.5, run: [6.5, 10.5], stroll: [3, 4.4], stand: [0.6, 3.5], watch: [4, 14] };

export function makeCrowd({ S, life, seed }) {
  const A = life.people, T = life.T; let at = null, L = [];
  const clear = () => { for (const p of L) p.gone = true; L = []; };
  function open(lot) {
    clear(); at = lot; (lot.play || []).forEach((q, b) => { const R = stream(seed, `crowd/${lot.key}/${b}`);
      for (let i = 0; i < q.n; i++) {
        const p = A.hire(q.role === 'watch' ? 'walker' : q.role), spot = () => { let best = null, far = -1; for (let k = 0; k < 5; k++) { const x = R.range(q.x0 + 1, q.x1 - 1), z = R.range(q.z0 + 1, q.z1 - 1), d = L.reduce((m, o) => (o === p ? m : Math.min(m, hypot(o.x - x, o.z - z))), 99); if (d > far) { far = d; best = [x, z]; } } return best; };
        [p.x, p.z] = spot(); p.h = R.range(-3, 3); p.hidden = false; p.free = true; p.mode = 'task'; let wait = R.range(0, 3), pace = 0, wave = R.range(4, 40);
        p.task = (o, dt, W) => {
          if (o.path) { if (A.kit.walk(T, o, dt, pace, { others: L, stop: 0.8 })) wait = R.range(...(q.role === 'watch' ? CROWD.watch : CROWD.stand)); o.x = Math.min(q.x1, max(q.x0, o.x)); o.z = Math.min(q.z1, max(q.z0, o.z)); o.pose = A.kit.gaitPose(o); return; }
          A.kit.walk(T, o, dt, 0); const near = hypot(W.player.x - o.x, W.player.z - o.z) < 45; o.pose = 'idle'; if (near) o.lookAt = W.player; if ((wave -= dt) < 0) { if (near) o.wave = 1.4; wave = R.range(25, 70); }
          if (o.wave > 0) { o.wave -= dt; o.pose = 'wave'; } if ((wait -= dt) < 0) { pace = R.range(...(q.role === 'watch' ? CROWD.stroll : CROWD.run)); o.path = [[o.x, o.z], spot()]; o.i = 1; o.goal = o.path[1]; }
        }; L.push(p);
      } });
  }
  return { get list() { return L; }, step(time = 12) { const lot = S.customer, out = lot.play && time > CROWD.from && time < CROWD.to ? lot : null; if (out !== at) { if (out) open(out); else { clear(); at = null; } } } };
}

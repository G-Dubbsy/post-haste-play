// play/liftplay.js — the scissor lift (actors/lift.js) as the game uses it: where it stands, when it is there at all, what it says about its keys.
//
//   const L = makeLiftPlay({ lift, me, world, guest, career, ask, say })
//   L.retarget(yard)   the first Project, or the next one: a tall fence (fence.tall over 1) has it standing ready in Quick Build; in Career it is rented (play/careerplay.js), so there sync(want) says it.
//   L.sync(want)       Career, the host, every step: it is brought or taken away. Never from under somebody.
//   L.hint(K)          the keys, for the line at the bottom        L.touch  on a touch screen
// The host puts it where it stands; with a friend it goes down the link like every machine. ask: ?lift=1, a lift with all its stops on any Project, to try it.
const { hypot, min, max, atan2 } = Math;

/** THE DIALS. from, to: feet from the fence it stands ready. room: how much open ground round its middle. clear: feet from the heaps of material, and from any part of the fence. */
export const STAND = { from: 15, to: 30, room: 5, clear: 9 };

/** The high stretches: [{ x, z, s }], the middle of each, longest first. A fence with none: its first side. */
function high(fence) {
  const mid = (s, k, len) => ({ x: s.ax + s.ux * k, z: s.az + s.uz * k, s, len }), L = fence.runs.filter((r) => r.up >= 1).map((r) => mid(fence.sides[r.side], r.s0 + r.len / 2, r.len)); for (const s of fence.sides) if (s.up >= 1) L.push(mid(s, s.len / 2, s.len));
  return L.length ? L : fence.sides.slice(0, 1).map((s) => mid(s, s.len / 2, s.len));
}
const offSide = (s, x, z) => { const k = max(0, min(s.len, (x - s.ax) * s.ux + (z - s.az) * s.uz)); return hypot(x - s.ax - s.ux * k, z - s.az - s.uz * k); };
/** Open ground for it, by the middle of the first high stretch, on the side he works from: { x, z, h }, along the fence. */
export function liftSpot(fence, world, spots = []) {
  const o = high(fence)[0]; if (!o) return null; const { s } = o, h = atan2(-s.ux, -s.uz), at = (k, d) => [o.x + s.ux * k + s.nx * d, o.z + s.uz * k + s.nz * d];
  for (const tight of [false, true]) for (const side of [1, -1]) for (let d = 20; d > 0; d = d === 20 ? 17 : d === 17 ? STAND.from : d === STAND.from ? 24 : d === 24 ? 27 : d === 27 ? STAND.to : 0) for (const k of [0, 8, -8, 16, -16, 26, -26, 36, -36]) {
    const [x, z] = at(k, d * side); if (!world.free(x, z, tight ? 4.6 : STAND.room)) continue; const c = tight ? 6 : STAND.clear; if (spots.some((q) => hypot(q.x - x, q.z - z) < c) || fence.sides.some((q) => offSide(q, x, z) < c)) continue; return { x, z, h };
  }
  for (let r = STAND.from; r < 90; r += 6) for (let i = 0; i < 20; i++) { const a = i / 20 * Math.PI * 2, x = o.x + Math.sin(a) * r, z = o.z + Math.cos(a) * r; if (world.free(x, z, 4.6) && !fence.sides.some((q) => offSide(q, x, z) < 6)) return { x, z, h }; }
  const [x, z] = at(0, 20); return { x, z, h };
}

export function makeLiftPlay({ lift, me, world, guest = false, career = false, ask = false, say = () => {} }) {
  let fence = null, spots = [], told = 0; lift.say = (t) => say(t, 2.5);
  /** Which way the fence is from the platform, when it is close enough to work on: he turns to it while he works. */
  lift.toward = () => { let b = null, bd = 13; const { x, z } = lift.state; for (const s of fence?.sides || []) { const d = offSide(s, x, z); if (d < bd) { bd = d; b = s; } } if (!b) return null; const k = max(0, min(b.len, (x - b.ax) * b.ux + (z - b.az) * b.uz)), dx = b.ax + b.ux * k - x, dz = b.az + b.uz * k - z; return hypot(dx, dz) < 0.3 ? null : atan2(-dx, -dz); };
  const free = () => me.on !== lift && !lift.puppet, bring = () => { if (guest || !fence || !lift.gone) return false; const p = liftSpot(fence, world, spots); if (!p) return false; lift.place(p.x, p.z, p.h); return true; };
  const L = {
    lift, bring, /** Put away, whoever is on it steps off first. */ away() { if (me.on === lift) { lift.drop(); me.eject(); } lift.away(); },
    retarget(yard) { fence = yard.fence; spots = yard.lay?.spots || []; yard.lift = lift; lift.tall = ask ? 3 : fence.tall || 1; L.away(); if (ask || (!career && lift.tall > 1)) bring(); },
    sync(want) { if (guest) return; want ||= ask; if (want && lift.gone) bring(); else if (!want && !lift.gone && free()) lift.away(); },
    hint(K) {
      if (me.on !== lift || me.hopping || lift.state.settling) return ''; const s = lift.state, L1 = []; if (s.stop < lift.tall - 1) L1.push(K('R', s.stop ? 'up again' : 'up')); if (s.stop > 0) L1.push(K('Q', 'down')); L1.push(K('E', s.up > 0.3 ? 'down, and off it' : 'get off')); return L1.join(' &nbsp; ');
    },
    /** What to say to somebody who is on it for the first time. '' when he knows. */
    first(device) { if (told++) return ''; return device === 'touch' ? 'Jump takes you up one height, the other small button brings you down. Up there it only creeps' : 'Press R to go up one height. Press Q to come down. Up there it only creeps, so you can work along the fence'; },
  };
  return L;
}

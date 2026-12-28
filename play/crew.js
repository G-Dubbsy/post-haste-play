// play/crew.js — the two or three people you work with, and the things lying around that get knocked over.
// They haul and tidy near the side you're on, never in the lane you work in, and never in each other's way on purpose.
import { makePerson } from '../actors/person.js';
import { makeCrew } from '../actors/crew.js';
import { lotToWorld } from '../gen/lot.js';
import { stream } from '../gen/rand.js';
import { insideBy } from '../fence/model.js';
import { on } from '../shared/bus.js';
import { E as EP } from '../shared/press.js';
import { offWork } from '../mayhem/small.js';
import { wheeled } from '../actors/handles.js';

export const LEVELS = [{ id: 'calm', name: 'Calm', level: 0, note: 'Nobody falls over' }, { id: 'some', name: 'Some', level: 0.45, note: 'People trip and tumble now and then' }, { id: 'full', name: 'Full Mayhem', level: 1, note: 'Pipes swing, people fly' }];

export function makeHelp({ S, yard, world, truck, auger, seed }) {
  const R = stream(seed, 'help'), { fence } = yard, C = S.customer, L = S.line, at = (x, z) => lotToWorld(C, x, z), hypot = Math.hypot, crew = [];
  /** Open ground well inside the yard, off the lanes you work in. */
  const last = fence.sides.length - 1, { room } = yard, boxes = yard.lay.spots, offBox = (x, z, r) => boxes.every((b) => hypot(b.x - x, b.z - z) > 10 + r), inner = (x, z, r, off = 9) => world.free(x, z, r) && room.open(x, z, 0.8, off) && hypot(x - room.inside[0], z - room.inside[1]) < room.reach;
  const box = room.box;      // anywhere the fence goes round, and the rest of the lot when that's next to nothing
  const roam = (r = 1.6, off = 9) => { for (const [o, b] of [[off, 1], [off * 0.6, 1], [3, 1], [3, 0]]) for (let i = 0; i < 120; i++) { const x = R.range(box[0], box[1]), z = R.range(box[2], box[3]); if (inner(x, z, r, o) && (!b || offBox(x, z, r))) return [x, z]; } return [...room.mid]; };
  const pile = (() => { const mid = room.mid; let best = null, bd = 1e9; for (let i = 0; i < 200; i++) { const p = roam(4.2, 12), near = Math.min(...boxes.map((b) => hypot(b.x - p[0], b.z - p[1]))), d = hypot(p[0] - mid[0], p[1] - mid[1]) + Math.max(0, 20 - near) * 2; if (d < bd) { bd = d; best = p; } } return best; })();
  const tap = (() => {
    for (const dz of [2.5, 4.5, 6.5, 8.5]) {
      for (const lx of [0, -8, 8, -14, 14, -18, 18]) {
        if (Math.abs(lx) > L.cw - 5) continue;
        const [x, z] = at(lx, L.front - dz);
        if (inner(x, z, 1.5, 6)) return [x, z];
      }
    }
    return roam(1.6, 8);
  })();
  const beside = (i, r0, r1) => { if (!room.tight) for (let k = 0; k < 40; k++) { i = Math.min(i, last); const s = fence.sides[i], [x, z] = yard.spot(i, R.range(8, s.len - 8), R.range(r0, r1)); if (inner(x, z, 1.4, 6) && offBox(x, z, 0)) return [x, z]; } return roam(); };
  const man = (n, p, pace, look = (seed * 7 + n * 13) % 90) => { const c = makeCrew({ person: makePerson({ seed: look, role: 'crew' }), x: p[0], z: p[1], heading: R.range(-3, 3), world, pace }); crew.push(c); return c; };
  const near = (p, dx, dz) => [p[0] + dx, p[1] + dz], apart = (() => { const got = []; return (from = null) => { let best = null, bd = -1; for (let i = 0; i < 40; i++) { const p = roam(1.6, 9), d = Math.min(99, ...got.map((q) => hypot(p[0] - q[0], p[1] - q[1])), hypot(p[0] - pile[0], p[1] - pile[1]) * 1.3); if (d > bd) { bd = d; best = p; } } got.push(best); void from; return best; }; })(),
    hauler = man(1, apart(), 5.4), tidy = man(2, apart(), 4.8); let pipe = null, told = '', due = 12;
  /** Layout: tape from the last mark, then fresh paint on the next, down the sides nobody has dug yet. */
  const marks = () => { const list = []; if (fence.old || fence.spec.temp || fence.spec.panel || fence.spec.farm) return list; fence.sides.slice(1).forEach((s) => { for (const k of s.posts) { const p = fence.posts[k], g = [p.x + s.nx * 1.7, p.z + s.nz * 1.7]; if ((p.state !== 'mark' && p.state !== 'stake') || !world.free(g[0], g[1], 1) || list.length > 60) continue; list.push({ go: g, carry: 'tape' }, { do: 'stoop', secs: 1.8, carry: 'tape', face: [p.x, p.z] }, { do: 'spray', secs: 2.2, carry: 'paint', face: [p.x, p.z] }); } }); return list; };
  /** The crew get their own shovel, from where the big tools were set down. Nobody tells them. */
  const fetch = () => { const p = yard.build.kit?.at; return p && !room.tight && world.free(p[0], p[1], 1) ? [{ go: p }, { do: 'stoop', secs: 1.1, face: near(p, 1, 0) }] : []; };
  /** What the one who rakes does. While they are away with a tool (play/bring.js) it waits. */
  let lent = false, chores = null; const rake = (l) => { chores = l; if (!lent) tidy.give(l); };
  function orders() {
    const i = Math.min(last, Math.max(0, yard.build.pass?.side?.i ?? 2)), face = (s) => { const q = fence.sides[i]; return [s[0] - q.nx * 10, s[1] - q.nz * 10]; };
    if (yard.build.done) { [hauler, tidy, pipe].forEach((c, k) => { if (!c) return; const p = roam(2, 14), give = c === tidy ? rake : c.give; give([{ go: p }, { do: 'wave', secs: 2.4, face: yard.spot(Math.min(last, k % 3), 30, 0) }, { do: 'idle', secs: 5, face: yard.spot(Math.min(last, (k + 1) % 3), 30, 0) }]); }); return; }
    const a = beside(i, 11, 16), b = beside(i, 11, 16), home = near(pile, 2.6, 1);
    if (!H.hauling && fence.spec.farm) hauler.give([{ go: home }, { do: 'set', secs: 1.4, face: pile }, { go: a, carry: 'frails' }, { do: 'idle', secs: 1.4, carry: 'frails', face: face(a) }, { do: 'set', secs: 1.2, face: face(a) }, { go: home }, { do: 'set', secs: 1.4, face: pile }, { go: b, carry: 'bucket' }, { do: 'idle', secs: 2.2, face: face(b) }]);      // farm fence has no concrete: rails, and a bucket of staples
    else if (!H.hauling) hauler.give([{ go: home }, { do: 'set', secs: 1.4, face: pile }, { go: a, carry: 'bag' }, { do: 'idle', secs: 1.2, carry: 'bag', face: face(a) }, { do: 'set', secs: 1.2, face: face(a) }, { go: home }, { do: 'set', secs: 1.4, face: pile }, { go: b, carry: 'bucket' }, { do: 'idle', secs: 2.2, face: face(b) }]);
    // the dirt beside every post on the side you just finished needs raking out
    if (i > 0) { const s = fence.sides[i - 1], list = []; for (const k of s.posts.slice(1, -1)) { const p = fence.posts[k], g = [p.x + s.nx * 3.4, p.z + s.nz * 3.4]; if (!world.free(g[0], g[1], 1)) continue; list.push({ go: g, carry: 'shovel' }, { do: 'dig', secs: 4.5, face: [p.x + s.nx, p.z + s.nz] }); } if (list.length) rake([...fetch(), ...list]); }
    else if (marks().length) rake(marks());
    else { const p = [tidy.state.x, tidy.state.z], q = beside(1, 11, 16); rake([...fetch(), { do: 'dig', secs: 7, face: near(p, 3, 1), carry: 'shovel' }, { go: q, carry: 'shovel' }, { do: 'dig', secs: 8, face: near(q, -3, 1), carry: 'shovel' }, { do: 'idle', secs: 2, face: near(q, 4, 4), carry: 'shovel' }, { go: p, carry: 'shovel' }]); }       // raking out the far end, not standing on the hauler's toes
    if (pipe) { const c = roam(3, 13), d = roam(3, 13); pipe.give([{ go: c, carry: 'rail' }, { do: 'idle', secs: 7, carry: 'rail', face: near(c, 8, 3) }, { go: d, carry: 'rail' }, { do: 'idle', secs: 8, carry: 'rail' }]); }
  }
  const H = {
    crew, pile, tap, roam, hauler, tidy, hauling: false, take() { lent = true; }, free() { if (lent) { lent = false; tidy.give(chores || [{ do: 'idle', secs: 5 }]); } },
    /** Some Projects get a third man, with a length of pipe on his shoulder (play/cast.js). */
    third() { pipe = man(3, apart(), 4.6); return pipe; },
    /** One of the hired crew (play/gang.js): i, the number on the list. */
    hire(i, look) { return Object.assign(man(20 + i * 3, roam(1.6, 9), 5.2, look), { hired: true }); },      // one of the company's own (play/gang.js): he is paid by name, not as a helper for the day
    /** What's lying around. mh.add does nothing on Calm. */
    scatter(mh0, full, clutter = 1) {
      // pointing (?point=1): everything lies where it always did. Only what would lie half over another kind of thing, or over the work on the fence, moves a little (play/grabs.js)
      const LIE = /^(sack|roll|barrow|stick|pipe|shovel)$/, mh = !EP.point ? mh0 : { ...mh0, add(kind, o = {}) { if (!LIE.test(kind) || !EP.fit) return mh0.add(kind, o); const [x, z, heading] = EP.fit({ t: kind, up: o.up }, o.x, o.z, o.heading || 0, true); return mh0.add(kind, { ...o, x, z, heading }); } };
      // out among the farms there is no house next door: on the farm's own ground then, half by the road, half in front of the barn. Not on the lane, not where the fence or the boxes go
      const clear = offWork(fence, boxes), farm = (near) => { const H = C.house, D = H.drive, barn = near > 12 || R.chance(0.5), x = barn ? R.range(H.x0 - 10, H.x1 + 10) : C.plan.X(R.range(6, C.plan.wide - 6)), p = lotToWorld(C, x, barn ? R.range(H.front + 2, H.front + 24) : R.range(-near, -4)); return (x < D.x0 - 4 || x > D.x1 + 4) && clear(...p) ? p : null; };
      const front = (n, kind, r, mine, near) => { const next = S.lots.filter((l) => l.onMain && Math.abs(l.x - C.x) < 150 && !l.bent && !l.field), alone = !next.length && C.field, lots = next.length ? next : [C]; for (let k = 0, t = 0; k < n && t < 300; t++) { const l = k < n * mine && !C.field ? C : R.pick(lots), [x, z] = (alone ? farm(near) : lotToWorld(l, R.range(-l.w * 0.45, l.w * 0.45), R.range(-near, -4))) || [NaN, NaN]; if (Number.isNaN(x) || !world.free(x, z, r + 0.8) || hypot(x - truck.state.x, z - truck.state.z) < 15) continue; mh.add(kind, { x, z, heading: l.rot + R.range(-0.6, 0.6) + Math.PI }); k++; } };
      const back = (n, kind, r) => { n = Math.round(n * clutter); for (let k = 0; k < n; k++) { const [x, z] = roam(r + 0.8, 8); if (hypot(x - pile[0], z - pile[1]) > 5 && hypot(x - auger.state.x, z - auger.state.z) > 9) mh.add(kind, { x, z, heading: R.range(-3, 3) }); } };
      const lots = stream(seed, 'gnomes').next() < 0.04;                     // about one Project in 25 is the gnome house
      front(lots ? 18 : full ? 2 : 1, 'gnome', 0.8, 1, 24); front(full ? 3 : 2, 'gnome', 0.8, 0, 24); back(lots ? 14 : full ? 2 : 1, 'gnome', 0.8); H.gnomeHouse = lots; front(full ? 8 : 5, 'can', 1.1, 0.2, 9); front(full ? 9 : 5, 'trash', 1.1, 0.15, 8); back(full ? 4 : 2, 'chair', 1.4); back(full ? 2 : 1, 'can', 1.1);
      for (const [dx, dz] of [[-0.9, -0.6], [0.9, -0.4], [0, 0.8]]) mh.add('sack', { x: pile[0] + dx, z: pile[1] + dz, heading: dx }); mh.add('roll', { x: pile[0] - 2.2, z: pile[1] + 2, up: true }); mh.add('roll', { x: pile[0] + 0.2, z: pile[1] + 2.6, up: true }); mh.add('toolbox', { x: pile[0] + 2.4, z: pile[1] - 1.8, heading: 0.6 });
      const spotNear = (r, ox, oz) => {
        for (const [dx, dz] of [[ox, oz], [ox + 2, oz], [ox, oz + 2], [-ox, oz], [ox, -oz], [0, 5], [5, 0], [-5, 0]]) {
          const x = pile[0] + dx, z = pile[1] + dz;
          if (inner(x, z, r, 7) && hypot(x - auger.state.x, z - auger.state.z) > 8) return [x, z];
        }
        return roam(r + 0.5, 8);
      };
      const bp = clutter < 0.5 ? roam(2.2, 8) : spotNear(1.8, 3.6, 2.4);
      mh.add('barrow', { x: bp[0], z: bp[1], heading: 0.4, fill: 1, pile });
      const st1 = spotNear(1.0, 2.2, -3.5), st2 = spotNear(1.0, -3.2, -2.5);
      mh.add('stick', { x: st1[0], z: st1[1], heading: 0.5 }); mh.add('stick', { x: st2[0], z: st2[1], heading: -1.1 });
      if (clutter < 0.5) return; if (full) { mh.add('pipe', { x: pile[0], z: pile[1] + 7, heading: 1.5 }); mh.add('pipe', { x: pile[0] + 0.4, z: pile[1] + 7.6, heading: 1.56 }); mh.add('shovel', { x: pile[0] - 3.4, z: pile[1] - 0.5, heading: 1.2 }); }
      else { mh.add('pipe', { x: pile[0], z: pile[1] + 7, heading: 1.5 }); }
    },
    /** Nobody is that careful all day: now and then, where you can see it, somebody finds his own bootlace. Not beside a wheelbarrow somebody pushes: that looks as if he was run over with it. */
    slip(dt, mh, cam, level) {
      if (!level || (due -= dt) > 0) return; due = 1; const push = mh.people.filter((q) => wheeled(q.st)), me = [cam.position.x, cam.position.z], e = cam.matrixWorld.elements;
      const p = R.shuffle(mh.people.filter((q) => q.kind === 'crew' && q.mode === 'free' && hypot(q.vx, q.vz) > 3.5 && !push.some((o) => hypot(q.st.x - o.st.x, q.st.z - o.st.z) < 22) && hypot(q.st.x - me[0], q.st.z - me[1]) < 85 && -(q.st.x - me[0]) * e[8] - (q.st.z - me[1]) * e[10] > 10))[0]; if (!p) return;
      const v = hypot(p.vx, p.vz), dx = p.vx / v, dz = p.vz / v; due = level < 1 ? R.range(28, 55) : R.range(14, 30);
      if (R.chance(0.3)) mh.stumble(p, dx * 9, dz * 9); else mh.knock(p, { v: [dx * 11, 6.5, dz * 11], spin: [dz * 4.4, R.range(-1.5, 1.5), -dx * 4.4], by: 'bootlace', how: 'trip', speed: v });
    },
    update() { const P = yard.build.pass, k = yard.build.done ? 'done' : `${P?.side?.i ?? ''}`; if (k !== told) { told = k; orders(); } },
  };
  return H;
}

/** Knockdowns, with the sounds the game already has. */
export function wireNoise(sound) {
  const p = (name, d, o) => sound.play(name, { x: d.x, z: d.z, q: d.q ?? 0.6, ...o });
  on('clang', (d) => (d.cut ? null : d.wood ? p('postSetWood', d, { gain: 0.35 + d.q, rate: 0.9 }) : d.what === 'can' || d.what === 'lid' ? p('binTip', d, { gain: 0.25 + d.q * 0.5, rate: 1.5 }) : d.what === 'gnome' || d.what === 'trash' ? p('postSet', d, { gain: 0.5 }) : p('railJoin', d, { gain: 0.35 + d.q, rate: 0.85 })));
  on('twang', (d) => p('tie', d, { gain: 1.4, rate: 0.45 }));
  on('knock', (d) => p('postDrop', d, { gain: 1, rate: 0.75 })); on('thud', (d) => p('postSet', d, { gain: 0.4 + d.q * 0.6, rate: 0.8 })); on('bonk', (d) => p('postSet', d, { gain: 0.7, rate: 1.2 }));
  on('wrap', (d) => { p('rock', d, { gain: 1, rate: 0.55 }); p('flutter', d, { gain: 1.2, rate: 0.6 }); }); on('wrapTug', (d) => p('tie', d, { gain: 0.7, rate: 0.8 })); on('wrapOff', (d) => p('flutter', d, { gain: 0.9, rate: 1.2 })); on('gateSwing', (d) => p(d.drag ? 'root' : 'tie', d, { gain: 0.9, rate: d.drag ? 0.7 : 0.75 })); on('gateShut', (d) => p('tie', d, { gain: 1, rate: 0.6 }));
  on('smash', (d) => { p('rock', d, { gain: 0.8, rate: 1.7 }); p('tie', d, { gain: 0.8, rate: 0.7 }); }); on('whoosh', (d) => p('flutter', d, { gain: 0.35, rate: 0.7 })); on('screech', (d) => p('airBrake', d, { gain: 0.6, rate: 1.5 })); on('rollUp', (d) => p('meshStep', d, { gain: 1 })); on('rollStop', (d) => p('meshStep', d, { gain: 1.2, rate: 0.8 }));
  on('holeTrap', (d) => { p('postDrop', d, { gain: 0.9, rate: 0.72 }); if (d.wet) p('splash', d, { gain: 0.9 }); else p('hole', d, { gain: 0.85 }); });
  on('holePop', (d) => { p('hole', d, { gain: 0.85, rate: 1.25 }); p('postSet', d, { gain: 0.65, rate: 1.15 }); });
  on('barrowTip', (d) => { p('binTip', d, { gain: 0.75, rate: 0.95 }); p('pour', d, { gain: 0.95, rate: 0.85 }); });
  // the truck's own doors, cones, the school bus, a cow that got out, and small things
  on('door', (d) => p('carDoor', d, { gain: 0.9, rate: d.open ? 1.12 : 0.96 })); on('cone', (d) => p('plastic', d, { gain: 0.35 + d.q * 0.7, rate: 1.4 })); on('busDoor', (d) => { const b = d.bus || d; if (b.x !== undefined) p('airBrake', b, { gain: 0.7, rate: 1.25 }); });
  on('cowOut', (d) => p('moo', d, { gain: 1 })); on('cowStuck', (d) => p('moo', d, { gain: 0.8, rate: 1.08 })); on('hat', (d) => p('flutter', d, { gain: 0.4, rate: 1.3 })); on('spill', (d) => { p('binTip', d, { gain: 0.6, rate: 1.1 }); p('plastic', d, { gain: 0.5 }); });
  on('fling', (d) => p('flutter', d, { gain: 1, rate: 0.6 })); on('hoseClear', (d) => { if (d.x !== undefined) p('flutter', d, { gain: 0.5, rate: 0.8 }); }); on('unroll', (d) => p('meshStep', d, { gain: 1.2, rate: 0.85 })); on('rollLoose', (d) => p('meshStep', d, { gain: 1.1, rate: 0.9 })); on('rollAway', (d) => p('meshStep', d, { gain: 1.3, rate: 1.15 }));
  on('concreteSet', (d) => p('rock', d, { gain: 0.75, rate: 0.9 }));
  on('carryGrab', (d) => p('railStep', d, { gain: 0.55, rate: 0.95 })); on('boing', (d) => p('boing', d, { gain: 0.5 + 0.5 * d.q, rate: 1.25 - 0.4 * d.q })); on('handsFull', (d) => p('fullHands', d, { gain: 0.8, rate: 1 }));
  // round H: a tidy stack in the orange box, the drive done, a piece off the load
  on('stack', (d) => { p('postSet', d, { gain: 0.8, rate: 1.25 }); p('railStep', d, { gain: 0.5, rate: 1.3 }); });
  on('arrive', (d) => { p('chime', d, { gain: 1, rate: 1 }); if (d.tip) p('money', d, { gain: 0.9 }); });
  on('carryTip', (d) => { p('railJoin', d, { gain: 0.85, rate: 0.8 }); p('postDrop', d, { gain: 0.8, rate: 0.85 }); });
  on('ghPop', (d) => { p('squirrel', d, { gain: 0.45, rate: 0.62 }); p('hole', d, { gain: 0.5, rate: 1.2 }); });
  on('ghOut', (d) => { p('squirrel', d, { gain: 1, rate: d.bonk ? 0.9 : 0.75 }); p('hole', d, { gain: 0.8, rate: 1.4 }); if (d.bonk) p('postSet', d, { gain: 1, rate: 1.35 }); });
  on('soak', (d) => p('splash', d, { gain: d.who === 'you' ? 1.3 : 0.5, rate: 1.1 })); on('slip', (d) => { p('splash', d, { gain: 1.1, rate: 0.7 }); p('stepDirt', d, { gain: 0.9, rate: 0.7 }); });
  on('gooseHiss', (d) => p('airBrake', d, { gain: 0.75, rate: 1.7 })); on('gooseHit', (d) => { p('goose', d, { gain: 1.5, rate: 1.25 }); p('flutter', d, { gain: 1.2 }); p('postDrop', d, { gain: 0.6, rate: 1.1 }); }); on('gooseNip', (d) => { p(d.metal ? 'railStep' : 'tie', d, { gain: 0.9, rate: 0.75 }); p('flutter', d, { gain: 0.4, rate: 1.2 }); }); on('gooseLand', (d) => { p('flutter', d, { gain: 1.2, rate: 0.8 }); p('postSet', d, { gain: 0.5, rate: 0.8 }); });
  on('ghPlug', (d) => { p('stepDirt', d, { gain: 0.9, rate: 0.85 }); p('postSet', d, { gain: 0.65, rate: 0.85 }); });
  on('sprinklerOn', (d) => p('splash', d, { gain: 0.95, rate: 1.25 }));
  on('tapShut', (d) => { p('airBrake', d, { gain: 0.4, rate: 1.6 }); p('tie', d, { gain: 0.55, rate: 0.8 }); });
  on('gloveSteal', (d) => p('bark', d, { gain: 0.95, rate: 1.1 }));
  on('gloveBack', (d) => { p('bark', d, { gain: 0.85, rate: 1.18 }); p('perfect', d, { gain: 0.45 }); });
  on('gooseHonk', (d) => p('goose', d, { gain: d.far ? 1.5 : 1.15, rate: d.far ? 0.86 : 0.95 })); on('gooseWhack', (d) => { p('postSet', d, { gain: 1.2, rate: 1.1 }); p('goose', d, { gain: 1.5, rate: 1.45 }); p('flutter', d, { gain: 1.2, rate: 1.3 }); }); on('gooseGone', (d) => p('flutter', d, { gain: 1.3, rate: 0.9 }));
  on('gooseCharge', (d) => { p('goose', d, { gain: 1.35, rate: 1.12 }); p('flutter', d, { gain: 0.95, rate: 0.9 }); });
  on('gooseShoo', (d) => { p('goose', d, { gain: 1.0, rate: 1.22 }); p('flutter', d, { gain: 1.0, rate: 1.15 }); });
}

// mayhem/index.js — knocking people over, trips, dropped loads, runaway mesh. Everything goes through here.
//
//   const mh = await makeMayhem({ level: 1, scene, world, solids, ground, bounds, machines: [truck, auger], seed });
//   mh.you(me);  mh.crew(bob);                 wraps the player (actors/player.js) and crew (actors/crew.js)
//   mh.add('gnome', { x, z, heading });        also: pipe, post, roll, can, trash, chair, toolbox, shovel, sack, bucket
//   mh.hose([[x, z], ...]);                    something to trip on
//   fixed step:   mh.step(H, input.state, view.yaw)      runs the player, the machines he owns and the crew, then the mayhem
//   drawn frame:  const g = mh.warp(dt);                 the same dt, shorter during a slow-motion blink
//                 const L = mh.lens(dt, view.yaw, aspect)   backs the camera off for a long pipe, turns it to see them land
//                 const kick = mh.draw(g, alpha)         draws all of them; kick 0..1 is how hard to shake the camera
//   two players: mh.pal(puppet) adds the other one (duo/puppet.js). remote: a stand-in world fed by the host (duo/mirror.js); then
//                 nothing is worked out here, only your own hands and what it all looks like.
//   mh.count      plain numbers for the awards           mh.snapshot()   what a second player needs (see NEXT-mayhem.md)
// level 0..1: at 0 nobody falls and the physics file is never fetched; step and draw just run the player and crew.
// ground(x, z) -> height, only for hilly test yards. The game's own ground is flat: leave it out.
import { makeRng } from '../shared/rng.js';
import { emit } from '../shared/bus.js';
import { E as EP } from '../shared/press.js';
import { loadPhysics, makeWorld, H, ends } from './world.js';
import { makeFolk, clamp, lerp, wrap, DROPS } from './people.js';
import { makePipes, LONG } from './pipe.js';
import { makeRolls } from './roll.js';
import { makeMachines } from './machines.js';
import { makeCount } from './count.js';
import { makeHoles } from './holes.js';
import { makeBarrows } from './barrow.js';
import { makeCarries, PAIR_SPECS } from './carry.js';
import { makeTroubles } from './troubles.js';

const { sin, cos, abs, min, max, hypot, sign, PI } = Math, button = () => ({ down: false, pressed: false, released: false, held: 0 });
const NONE = { mx: 0, my: 0, lookX: 0, lookY: 0, run: false, act: button(), alt: button(), use: button(), honk: button() };

export async function makeMayhem({ level = 1, scene = null, world = null, solids = [], ground = null, bounds, machines = [], seed = 1, view = true, dust = null, tilt = !!ground, remote = null, holes = null, yard = null } = {}) {
  if (!(level > 0) && !remote) return calm(machines);
  if (!remote) await loadPhysics();
  const W = remote ? remote.world(ground) : makeWorld({ solids, ground, bounds }), M = { W, world, level, rng: makeRng(seed), count: makeCount(), time: 0, slowT: 0, slowWait: 0, need: null, busy: false, remote: !!remote, gy: W.gy, hoses: [], kick: 0 };
  const setLevel = (l) => { M.level = clamp(l, 0.05, 1); M.need = { knock: lerp(24, 12.5, M.level), stumble: lerp(11, 5.2, M.level), bump: lerp(22, 11.5, M.level) }; }; setLevel(level);
  const F = M.folk = makeFolk(M), pipes = makePipes(M), rolls = makeRolls(M), mach = M.mach = makeMachines(M, machines);
  const holesSys = makeHoles(M, holes), barrows = makeBarrows(M), carries = makeCarries(M, rolls), troubles = makeTroubles(M, yard);
  M.holes = holesSys; M.barrows = barrows; M.carries = carries; M.troubles = troubles; M.yard = yard;
  M.splats = remote ? W.splats : barrows.splats; M.pairs = remote ? W.pairs : carries.pairs;
  M.onFall = (p, why) => {                                                    // he is already on his way down: what he had spills, but it doesn't knock him over a second time
    p.going = true;
    if (p.barrow) { if (why === 'rescue') barrows.release(p); else barrows.letGo(p, why); }      // he lets go of the handles: it stays where it was, unless it was going fast
    if (p.pair) carries.tip(p.pair, 'drop');
    p.going = false;
    if (p.joinPair) { if (p.joinPair.helper === p) p.joinPair.helper = null; p.joinPair = null; }
    p.joinSolo = null;
  };
  M.punch = (p, q, sp) => { if (p.kind !== 'you' && q.kind !== 'you') return; if (p.kind === 'you') { M.star = q; M.starT = 1.5; } M.kick = max(M.kick, clamp(sp / 70, 0.15, 0.75)); if (sp > 27 && M.slowWait <= 0) { M.slowT = 0.34; M.slowWait = 2.2; } };
  M.jolt = (p, bang) => { if (p.kind === 'you') M.kick = max(M.kick, clamp(bang / 60, 0.1, 0.6)); };
  M.onKnock = (p, x) => {                                                     // his friends find it funny
    if (x.how === 'dive') return; if (p.kind === 'you') M.kick = max(M.kick, 0.45);
    for (const q of F.list) { if (q === p || q.kind === 'you' || q.mode !== 'free' || q.id === x.by) continue; const d = hypot(q.st.x - p.st.x, q.st.z - p.st.z); if (d < 34 && d > 5 && q.rng.chance(p.kind === 'you' ? 0.6 : 0.22)) { q.laughIn = q.rng.range(0.45, 0.9); q.target = p; } }
  };
  let you = null, V = null, idn = 0;

  // ── Who's in it ──
  function wireYou(me, id = 'you') { you = F.add({ id, person: me.person, state: me.state, kind: 'you', jump: me.jump }); you.me = me; for (const q of mach.list) if (me.machines.includes(q.m)) q.owner = you; V?.person(you); return you; }
  /** The other player. q: { state, person, step(), draw(dt, a), jump(x, z, h), pipe() } */
  function wirePal(q, id = 'pal') { const p = F.add({ id, person: q.person, state: q.state, kind: 'you', step: q.step, draw: q.draw, jump: q.jump }); p.puppet = q; for (const k of mach.list) k.pal = p; M.two = true; V?.person(p); return p; }
  function wireCrew(c, id = 'crew' + ++idn) { const p = F.add({ id, person: c.person, state: c.state, kind: 'crew', step: (w) => c.step(H, w), draw: c.draw }); V?.person(p); return p; }
  function add(kind, o = {}) {
    if (kind === 'roll') return rolls.place(o.x, o.z, o.heading || 0, o.left, o.up ?? true);
    if (kind === 'barrow') return barrows.place(o.x, o.z, o.heading || 0, o);
    const t = W.add(kind, o); if (kind === 'can') W.add('lid', { x: o.x, z: o.z, y: t.cur[1] + 1.62 }); return t;
  }

  // ── Picking up and putting down ──
  const LOOSE = { pipe: 'Pick up the pipe', roll: 'Pick up the mesh roll', gate: 'Carry the gate', post: 'Pick up the post', shovel: 'Pick up the shovel', sack: 'Pick up the bag', bucket: 'Pick up the bucket', stick: 'Pick up the stick' };
  const seg = [0, 0, 0, 0, 0, 0], near = { k: 0, y: 0 };
  function distTo(t, x, z) {                                                   // to a thing, or the nearest spot along a long one (left in near)
    if (!t.K.long) return hypot(t.cur[0] - x, t.cur[2] - z) - (t.K.r || 0) * 0.5; ends(t.cur, t.K.long, seg);
    const ax = seg[3] - seg[0], az = seg[5] - seg[2], l = ax * ax + az * az || 1, k = near.k = clamp(((x - seg[0]) * ax + (z - seg[2]) * az) / l, 0, 1); near.y = seg[1] + (seg[4] - seg[1]) * k; return hypot(seg[0] + ax * k - x, seg[2] + az * k - z);
  }
  function pickable(p) {
    let best = null, bd = 3.4; const s = p.st;
    for (const t of W.things.values()) { if (!t.K.hold || t.kind === 'toolbox' || t.kind === 'barrow' || (t.kind === 'roll' && t.data.loose)) continue; const d = t.kind === 'roll' ? (rolls.near(s.x, s.z, bd) === t ? 1 : 99) : distTo(t, s.x, s.z); if (d < bd && abs(t.cur[1] - W.gy(s.x, s.z)) < 3) { bd = d; best = t; } }
    return best;
  }
  function pickUp(p, t) {
    if (remote) { remote.tell('pick', t.id); p.st.carry = t.K.hold; p.pipe = null; W.remove(t); return; }
    if (t.kind === 'gate') { carries.startOne(p, 'gate', t); return; }
    p.st.carry = t.K.hold; p.pipe = null; if (t.kind === 'roll') { p.roll = { left: t.data.left ?? 50 }; emit('rollUp', { x: t.cur[0], y: 1, z: t.cur[2], trail: t.data.trail }); }
    W.remove(t); if (LONG[p.st.carry]) emit('clang', { who: p.id, what: 'pickup', x: p.st.x, y: 4, z: p.st.z, q: 0.12 });
  }
  function putDown(p, onEnd) {
    if (remote) { remote.tell('drop', { end: onEnd ? 1 : 0, om: p.pipe?.om || 0, th: p.pipe?.th || 0, ...(EP.point && EP.put ? { at: EP.put } : null) }); p.st.carry = null; p.pipe = null; p.roll = null; return; }
    const s = p.st, P = p.pipe, h = s.heading, fx = -sin(h), fz = -cos(h), rx = cos(h), rz = -sin(h), g = W.gy(s.x, s.z);
    if (s.carry === 'mesh') { const r = rolls.place(s.x + fx * 2.2, s.z + fz * 2.2, h, 50, onEnd, onEnd ? null : [p.vx * 0.6 + fx * 1.2, 0, p.vz * 0.6 + fz * 1.2]); r.data.by = p.id; s.carry = null; p.roll = null; return; }
    if (P && abs(P.om) > 2.4) {                                               // let go in mid-swing: there it goes
      const k = sign(P.om), sp = abs(P.om) * P.half * 0.42, kind = DROPS[s.carry][0]; s.carry = null; p.pipe = null; p.flung = M.time;
      W.add(kind, { x: s.x, y: g + P.y + 0.4, z: s.z, heading: P.th, v: [p.vx - cos(P.th) * k * sp + fx * 6, 8, p.vz + sin(P.th) * k * sp + fz * 6], w: [0, P.om * 0.9, 0], data: { by: p.id } }); emit('whoosh', { who: p.id, x: s.x, y: 5, z: s.z, q: 1 }); return;
    }
    const kinds = DROPS[s.carry] || []; s.carry = null; p.pipe = null; const at = EP.point && (p.putAt || (p.kind === 'you' && !p.puppet && EP.put)); p.putAt = null; if (at) { kinds.forEach((k, i) => W.add(k, { x: at[0] + i * 0.3, z: at[1] + i * 0.3, y: W.gy(...at) + 0.7, heading: h, data: { by: p.id } })); return; }      // pointing: on the clear ground the ring showed
    kinds.forEach((k, i) => W.add(k, { x: s.x + rx * (1.5 + i * 0.3) + fx * 0.4, z: s.z + rz * (1.5 + i * 0.3) + fz * 0.4, y: g + 1.4, heading: h, v: [p.vx * 0.5 + rx * 1.5, 0, p.vz * 0.5 + rz * 1.5], data: { by: p.id } }));
  }
  /** E on foot, when there's no machine to get into. True when it was for us. */
  function hands(p, inp) {
    const s = p.st, U = inp.use; if (p.mode !== 'free' || F.driving(p)) { p.holdE = 0; return false; }
    if (U.pressed) {
      if (p.barrow || (remote && s.carry === 'barrow')) { if (remote) { remote.tell('barrowDrop', barrows.leave(p)); s.carry = null; } else barrows.release(p); return true; }
      if (p.pair || (remote && (s.carry === 'pair' || s.carry === 'pairPipe' || s.carry === 'pairGate' || s.carry === 'gate'))) { if (remote) { remote.tell('pairDrop', 1); s.carry = null; } else carries.release(p); return true; }
      const o = EP.on ? (EP.key?.startsWith('mh:') ? EP.at : null) : offer(p); if (o && take(p, o)) return true;
      if (s.carry === 'mesh') { p.holdE = 1e-6; return true; } if (s.carry) { putDown(p); return true; }
    }
    if (p.holdE > 0) { p.holdE += H; if (p.holdE > 0.34) { putDown(p, true); p.holdE = 0; } else if (!U.down) { putDown(p, false); p.holdE = 0; } return true; }  // tap: drops it on its side. hold: stands it up
    return false;
  }
  /** Do it: one of the things offer() and offers() come up with. */
  function take(p, o) {
    const s = p.st; switch (o.k) {
      case 'stuck': if (remote) remote.tell('pullOut', o.q.id); else holesSys.pullOut(p, o.q); return true;
      case 'trouble': if (remote) { remote.tell('trouble', { k: o.tr.k, id: o.tr.id }); if (o.tr.k === 'dog' && s.carry === 'stick') s.carry = null; } else troubles.interact(p, o.tr); return true;
      case 'loose': if (remote) remote.tell('haul', o.t.id); else { F.go(p, 'haul', 0.9); p.haul = o.t; o.t.held = true; M.count.add('stops'); } return true;
      case 'join': if (remote) { remote.tell('pairJoin', o.j.wire); s.carry = PAIR_SPECS[o.j.kind]?.carry || 'pair'; } else carries.join(p, o.j); return true;
      case 'barrow': if (remote) { remote.tell('barrow', o.b.id); barrows.take(p, o.b); s.carry = 'barrow'; } else barrows.grab(p, o.b); return true;
      case 'pick': pickUp(p, o.t); return true;
    } return false;
  }
  /** For a moment he does not trip, slip or get run into (play/aim.js: he walks to the wheelbarrow by himself). The host has to know it of a friend. */
  function steady(p, s = 0.25) { p.tripIn = max(p.tripIn, s); p.safe = max(p.safe, s); if (remote && !((p.steadyT = (p.steadyT || 0) - H) > 0)) { p.steadyT = 0.4; remote.tell('steady', 1); } }
  /** Off the grass and into his arms with the rest of its kind (play/grabs.js): from here on it is material, play/load.js counts it. */
  function takeOut(p, t) { if (remote) remote.tell('gone', t.id); W.remove(t); }
  const barrowSay = (b) => (b.data.fill < 0.1 ? 'Push the wheelbarrow. It is empty' : b.data.fill > 0.1 && b.data.set < 0.98 ? `Push the wheelbarrow: concrete for ${barrows.posts(b)} post${barrows.posts(b) === 1 ? '' : 's'}` : 'Push the wheelbarrow');
  /** The one thing E would do with empty hands (or a stick for the dog). The prompt asks this too, so the screen never promises something else.
   *  Beside a machine's door E gets you in, unless a friend is stuck right there. */
  function offer(p) {
    const s = p.st, free = !s.carry; if (free) { const q = holesSys.nearStuck(p); if (q) return { k: 'stuck', q }; if (s.near) return null; }
    const tr = troubles.interactable(p); if (tr) return { k: 'trouble', tr }; if (!free) return null;
    if (troubles.state.dg.hasGlove) { let b = null, bd = 4.8; for (const t of W.things.values()) if (t.kind === 'stick' && !t.gone) { const d = distTo(t, s.x, s.z); if (d < bd) { bd = d; b = t; } } if (b) return { k: 'pick', t: b }; }       // the one thing he'll trade for
    const t = rolls.near(s.x, s.z, 4.4); if (t && t.data.loose) return { k: 'loose', t };
    const j = remote ? remoteJoinable(p) : carries.joinable(p); if (j) return { k: 'join', j };
    const b = barrows.near(s.x, s.z), q = pickable(p); if (b && !(q && distTo(q, s.x, s.z) < hypot(b.cur[0] - s.x, b.cur[2] - s.z) - 1.2)) return { k: 'barrow', b };
    return q ? { k: 'pick', t: q } : null;
  }
  /** For play/pick.js: everything here that E could be for, each with its own label. The same things offer() goes through, but all of them. */
  function offers(p) {
    const s = p.st, L = []; if (p.mode !== 'free' || F.driving(p) || p.barrow || p.pair) return L; const free = !s.carry, add = (o, id, x, z, say, w, r = 0.6, y = 3, obj = null) => L.push({ key: `mh:${o.k}:${id}`, at: o, x, z, y, r, w, say, obj });
    if (free) { const q = holesSys.nearStuck(p); if (q) add({ k: 'stuck', q }, q.id, q.st.x, q.st.z, 'Pull them out of the hole', -8, 1, 5, q.person?.obj); }
    for (const tr of troubles.all(p)) add({ k: 'trouble', tr }, tr.k + (tr.id ?? ''), tr.x, tr.z, tr.say || tr.label, -6, tr.r || 1, tr.y || 3.4, V?.troubleObj?.(tr)); if (!free) return L;
    const glove = troubles.state.dg.hasGlove, b = barrows.near(s.x, s.z), t = rolls.near(s.x, s.z, 4.4), j = remote ? remoteJoinable(p) : carries.joinable(p);
    if (t && t.data.loose) add({ k: 'loose', t }, t.id, t.cur[0], t.cur[2], 'Stop the roll', -5, 1, 3, V?.obj?.(t.id)); if (j) { const q = j.pair || j.target?.st || s; add({ k: 'join', j }, 'j', q.x ?? s.x, q.z ?? s.z, `Help carry the ${j.label}`, -1, 2, 4); }
    if (b) add({ k: 'barrow', b }, b.id, b.cur[0], b.cur[2], b.data.fill < 0.1 && barrows.nearPile(b) ? 'Refill the wheelbarrow' : b.data.fill > 0.1 && b.data.set < 0.98 ? `Push the wheelbarrow: concrete for ${barrows.posts(b)} post${barrows.posts(b) === 1 ? '' : 's'}` : 'Push the wheelbarrow', 0.5, 1.2, 3.4, V?.obj?.(b.id));
    for (const q of W.things.values()) {
      if (!q.K.hold || q.gone || q.kind === 'toolbox' || q.kind === 'barrow' || (q.kind === 'roll' && q.data.loose)) continue; const d = distTo(q, s.x, s.z), reach = q.kind === 'stick' && glove ? 4.8 : 3.4; if (d > reach || abs(q.cur[1] - W.gy(s.x, s.z)) > 3) continue; const long = q.K.long; let x = q.cur[0], z = q.cur[2]; if (long) { x = seg[0] + (seg[3] - seg[0]) * near.k; z = seg[2] + (seg[5] - seg[2]) * near.k; }
      add({ k: 'pick', t: q }, q.id, x, z, q.kind === 'stick' && glove ? 'Pick up the stick to trade for your glove' : LOOSE[q.kind] || 'Pick it up', q.kind === 'stick' && glove ? -3 : 0.5, 0.4, 2.6, V?.obj?.(q.id));
    }
    return L;
  }
  function remoteJoinable(p) {
    const s = p.st;
    for (const pr of M.pairs) {
      if (pr.b || pr.a === p.id) continue;
      if (hypot(pr.x - s.x, pr.z - s.z) < 6.4) return { kind: pr.kind, label: PAIR_SPECS[pr.kind]?.label || pr.kind, wire: { p: pr.id } };
    }
    for (const q of F.list) {
      if (q === p || q.mode !== 'free' || F.driving(q) || q.working) continue;
      if (q.st.carry !== 'rail' && q.st.carry !== 'mesh') continue;
      const kind = q.st.carry === 'rail' ? 'pipe' : 'roll';
      if (hypot(q.st.x - s.x, q.st.z - s.z) < (kind === 'pipe' ? 9.5 : 6.2)) return { kind, label: PAIR_SPECS[kind].label, wire: { s: q.id } };
    }
    return null;
  }
  /** What the other player asks for with his own hands. The thing may be gone by now: then nothing happens. */
  /** Thrown off the skid steer's forks: from as high as they were. */
  function fling(p, v, up = 0) { p.st.mode = 'walk'; const y0 = p.y; p.y = (p.y || 0) + up; F.knock(p, { v: [v[0], v[1], v[2]], spin: [v[2] * 0.25, 0, -v[0] * 0.25], by: 'loader', how: 'machine', speed: 12 }); if (p.mode === 'free') p.y = y0; }
  function act(p, what, v) {
    if (what === 'toss') { fling(p, v, v[3] || 0); return; }
    if (what === 'wiggle' && p.mode === 'inHole') { holesSys.wiggle(p, v); return; } if (what === 'shoo') { troubles.shooGoose(p); return; } if (what === 'wave') { troubles.wave(p); return; }
    if (p.mode !== 'free' || F.driving(p)) return; const s = p.st, t = what === 'pick' || what === 'haul' || what === 'barrow' || what === 'gone' ? W.things.get(v) : null, close = t && hypot(t.cur[0] - s.x, t.cur[2] - s.z) < (t.K.long || 2) / 2 + 9;
    if (what === 'gone') { if (close && !t.data.loose) W.remove(t); } else if (what === 'pick' && close && !s.carry && !t.data.loose) pickUp(p, t); else if (what === 'haul' && close && t.data.loose) { F.go(p, 'haul', 0.9); p.haul = t; t.held = true; M.count.add('stops'); }
    else if (what === 'drop' && s.carry) { if (p.pipe) { p.pipe.om = v.om; p.pipe.th = v.th; } p.putAt = v.at || null; putDown(p, !!v.end); p.putAt = null; } else if (what === 'dizzy') { F.dropLoad(p); p.drift = v; F.go(p, 'dizzy', 1.4); }
    else if (what === 'pullOut') { const id = v === 'pal' ? 'you' : v === 'you' ? 'pal' : v, q = F.list.find((x) => x.id === id); if (q && hypot(q.st.x - s.x, q.st.z - s.z) < 9) holesSys.pullOut(p, q); }
    else if (what === 'barrow' && close && !s.carry && !p.barrow) barrows.grab(p, t);
    else if (what === 'steady') steady(p, 0.7);
    else if (what === 'barrowDrop' && p.barrow) { if (Array.isArray(v) && v.length === 5) p.holeCool = max(p.holeCool || 0, 1.6); barrows.release(p, Array.isArray(v) && v.every(Number.isFinite) && hypot(v[0] - s.x, v[1] - s.z) < 5 ? { x: v[0], z: v[1], h: v[2] } : null, 0, Array.isArray(v) && v.length === 5 && v.every(Number.isFinite) ? [v[3], v[4]] : null); }      // set down to start work: the hole he works at is not one to fall in, and that he works comes a moment later
    else if (what === 'barrowAct' && p.barrow) barrows.action(p);
    else if (what === 'pairDrop' && p.pair) carries.release(p);
    else if (what === 'pairJoin' && !s.carry && !p.pair) {
      if (v?.p) { const pr = carries.pairs.find((x) => x.id === v.p); if (pr) carries.attach(p, pr); }
      else if (v?.s) { const id = v.s === 'pal' ? 'you' : v.s === 'you' ? 'pal' : v.s, q = F.list.find((x) => x.id === id); if (q && (q.st.carry === 'rail' || q.st.carry === 'mesh')) carries.startPair(q.st.carry === 'rail' ? 'pipe' : 'roll', q, p, { left: q.roll?.left ?? 50 }); }
    }
    else if (what === 'summon') carries.summonHelper(p);
    else if (what === 'trouble') troubles.interact(p, v);
  }
  function hauling(p) {                                                        // heels in, hanging on to a roll
    p.t += H; p.u = min(1, p.t / p.dur); const t = p.haul, s = p.st; if (!t || t.gone) { F.free(p); return; }
    const k = Math.exp(-H * 5), v = t.body.linvel(), a = t.body.angvel(); t.body.setLinvel({ x: v.x * k, y: min(v.y, 1), z: v.z * k }, true); t.body.setAngvel({ x: a.x * k, y: a.y * k, z: a.z * k }, true);
    const dx = t.cur[0] - s.x, dz = t.cur[2] - s.z, d = hypot(dx, dz) || 1, go = max(0, d - 2) * 0.4, r = world ? world.slide(s.x + dx / d * go, s.z + dz / d * go, 0.8) : { x: s.x + dx / d * go, z: s.z + dz / d * go }; s.x = r.x; s.z = r.z; s.heading = wrap(Math.atan2(-dx, -dz)); s.speed = s.vx = s.vz = 0;
    if (p.u >= 1) { const { left, trail } = t.data, x = t.cur[0], z = t.cur[2]; W.remove(t); rolls.place(x, z, s.heading, left, true).data.trail = trail; emit('rollStop', { who: p.id, x, y: 1, z, q: 0.7 }); p.haul = null; F.free(p); }
  }

  // ── One fixed step ──
  function step(dt, inp, yaw = 0) {
    M.time += H; if (M.slowWait > 0) M.slowWait -= H; let swing = false, want = null, dir = 0;
    for (const p of F.list) { p.prev.x = p.st.x; p.prev.z = p.st.z; p.prev.h = p.st.heading; p.prev.y = p.y; p.ctl = p.mode !== 'free'; }
    for (const p of F.list) if (p.working) p.holeCool = max(p.holeCool || 0, 1.6);                                  // a step clear of the hole you were just working on
    if (you) {
      const s = you.st, me = you.me; let use = inp; if (you.ctl) use = NONE; else if (!M.busy && hands(you, inp)) use = you.mode === 'free' ? { ...inp, use: NONE.use } : NONE;
      const mag = hypot(use.mx, use.my); if (mag > 0.05) want = Math.atan2(sin(yaw) * use.my - cos(yaw) * use.mx, cos(yaw) * use.my + sin(yaw) * use.mx); dir = use.mx;
      you.working = M.busy; if (M.busy && !M.two) you.safe = max(you.safe, 0.3);
      const holdingWorld = !M.busy && (s.carry === 'barrow' || s.carry === 'pair' || s.carry === 'pairPipe' || s.carry === 'pairGate' || s.carry === 'gate');
      const long = !M.busy && !!LONG[s.carry] && s.mode === 'walk'; swing = long && use.act.down && you.mode === 'free';
      if (long) { s.pose = swing ? 'sweep' : 'onShoulder'; s.slow = swing ? 0.45 : s.heavy || 1; }
      else if (!M.busy && !holdingWorld) { if (s.pose === 'sweep' || s.pose === 'onShoulder' || s.pose === 'barrow' || s.pose === 'carry2') s.pose = 'idle'; s.slow = s.heavy || 1; s.steer = 0; }
      if (M.busy) s.slow = troubles.pace(you);
      if (inp.honk?.pressed && you.mode === 'free') {
        if (troubles.shooHint(you)) { if (remote) remote.tell('shoo', 1); else troubles.shooGoose(you); } else if (troubles.waveHint(you)) { if (remote) remote.tell('wave', 1); else troubles.wave(you); }          // shouting at a goose works with your hands full, and so does the horn
        else if (!M.busy && (s.carry === 'rail' || s.carry === 'mesh' || s.carry === 'gate')) { if (remote) remote.tell('summon', 1); else carries.summonHelper(you); }
      }
      if (you.ctl) { const k = { x: s.x, z: s.z, heading: s.heading, vx: s.vx, vz: s.vz, pose: s.pose, speed: s.speed }; me.step(H, NONE, yaw); Object.assign(s, k); } else me.step(H, use, yaw);
      if (!M.busy && F.driving(you) && s.carry) { if (you.barrow) barrows.release(you); else if (you.pair) carries.release(you); else putDown(you); }
    } else for (const q of mach.list) q.m.update(H, null);
    if (remote) { mine(want, swing, dir, inp); return; }
    for (const p of F.list) { const hat = p.hatThing, s = p.st; if (p.kind === 'you' && p.mode === 'free' && !p.hat && hat && !hat.gone && p.safe <= 0 && hypot(hat.cur[0] - s.x, hat.cur[2] - s.z) < 2.4) { W.remove(hat); p.hatThing = null; p.hat = true; emit('hat', { who: p.id, x: s.x, y: 6, z: s.z }); } }
    const dreaming = { machines: [], me: you && F.standing(you) ? you.st : null }, around = { machines, me: you && F.standing(you) ? you.st : null };
    for (const p of F.list) if (p !== you && !p.ctl && !p.pair && (!p.barrow || p.puppet)) { if (!(p.dreamT > M.time)) { p.dreamT = M.time + p.rng.range(4, 9); p.dream = p.rng.chance(0.5 * M.level); } p.own?.(p.dream ? dreaming : around); }   // half of them aren't watching for trucks, and have to jump
    for (const p of F.list) if (p.mode === 'haul') hauling(p); else F.step(p);
    for (const p of F.list) { p.vx = (p.st.x - p.prev.x) / H; p.vz = (p.st.z - p.prev.z) / H; if (hypot(p.vx, p.vz) > 60) p.vx = p.vz = 0; }
    holesSys.step(you, inp); barrows.step(you, inp); carries.step(); troubles.step();
    for (const p of F.list) if (LONG[p.st.carry] || p.pipe) { if (p === you) { if (!M.busy) pipes.step(p, want, swing, dir); else p.pipe = null; } else if (p.puppet) { if (p.working) p.pipe = null; else pipes.follow(p, p.puppet.pipe()); } else pipes.step(p, hypot(p.vx, p.vz) > 1 ? Math.atan2(-p.vx, -p.vz) : p.st.heading, false, 0); }
    bumps(); trips(); flying(); notice(); mach.step(); rolls.step();
    for (const p of F.list) if (F.standing(p) && p.mode !== 'inHole' && !(p.flung && M.time - p.flung < 0.7)) p.post.set(p.st.x, W.gy(p.st.x, p.st.z) + p.y, p.st.z, 0); else p.post.off();
    W.step(); breakage();
  }

  /** On the friend's computer: his own pipe, his own feet, his own brakes. Everybody else comes from the host. */
  let remWig = 0, remMx = 0;
  function mine(want, swing, dir, inp) {
    remote.step(H, F, you); troubles.applyRemote(remote.troubles?.() || null, remote.name); for (const q of F.list) if (q.puppet && q.mode === 'free') { q.puppet.step(); remote.pipe(q, LONG[q.st.carry] && !q.working ? q.puppet.pipe() : null); } const p = you, s = p.st; p.vx = (s.x - p.prev.x) / H; p.vz = (s.z - p.prev.z) / H; if (hypot(p.vx, p.vz) > 60) p.vx = p.vz = 0; for (const [k, v] of p.hits) v <= 0 ? p.hits.delete(k) : p.hits.set(k, v - H);
    barrows.mirror(you, M.busy ? null : inp); if (remWig > 0) remWig -= H;
    if (p.mode === 'inHole' && inp && remWig <= 0) {
      if (inp.act.pressed) { remMx = remMx >= 0 ? -1 : 1; remote.tell('wiggle', remMx); remWig = 0.16; }
      else if (abs(inp.mx) > 0.35 && sign(inp.mx) !== remMx) { remMx = sign(inp.mx); remote.tell('wiggle', remMx); remWig = 0.16; }
    }
    if (p.mode === 'free') {
      barrows.aside(p); if (p.dustT > 0) { p.dustT -= H; if (p.dustT <= 0 || s.speed > 1.2) { p.dustT = 0; if (s.pose === 'dust') s.pose = 'idle'; } }
      if (s.carry === 'barrow') { if (inp?.act?.pressed) remote.tell('barrowAct', 1); }
      else if (s.carry === 'pair' || s.carry === 'pairPipe' || s.carry === 'pairGate' || s.carry === 'gate') {
        s.pose = 'carry2'; s.slow = s.carry === 'gate' ? 0.45 : 0.88;
        const pr = M.pairs.find((x) => x.b && (x.a === 'you' || x.b === 'you'));
        if (pr) {
          const otherId = pr.a === 'you' ? pr.b : pr.a, other = F.list.find((q) => q.id === otherId);
          if (other) {
            const dx = s.x - other.st.x, dz = s.z - other.st.z, d = hypot(dx, dz) || 1, sp = PAIR_SPECS[pr.kind]?.span || 5, err = d - sp;
            if (abs(err) > 0.45) { const pull = clamp(err * 3.8, -8, 8) * H, nx = s.x - dx / d * pull, nz = s.z - dz / d * pull, r = world ? world.slide(nx, nz, 0.8) : { x: nx, z: nz }; s.x = r.x; s.z = r.z; }
            s.steer = clamp((pr.tilt || 0) * 1.4, -1, 1);
          }
        }
      }
      if (LONG[s.carry] || p.pipe) { if (!M.busy) pipes.step(p, want, swing, dir); else p.pipe = null; } if (p.mode !== 'free') { remote.tell('dizzy', p.drift || 0); p.mode = 'free'; }
      if (!F.driving(p) && !M.busy) for (const q of F.list) { if (q === p || !F.standing(q) || q.mode === 'inHole') continue; const dx = s.x - q.st.x, dz = s.z - q.st.z, d = hypot(dx, dz); if (d < 1.6 && d > 0.01) { const r = world ? world.slide(q.st.x + dx / d * 1.6, q.st.z + dz / d * 1.6, 0.8) : s; s.x = r.x; s.z = r.z; } }
    }
    for (const q of mach.list) if (q.owner && F.driving(q.owner) && s.mode === q.kind) mach.step(q);
  }

  function bumps() {
    const L = F.list;
    for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
      const a = L[i], b = L[j], dx = b.st.x - a.st.x, dz = b.st.z - a.st.z, d = hypot(dx, dz); if (d > 5.5) continue;
      if (a.mode === 'floppy' || b.mode === 'floppy') { if (a.mode === 'floppy') tumble(a, b); else tumble(b, a); continue; }
      if (d > 2.05 || !F.canFall(a) || !F.canFall(b) || a.hits.get(b.id) > 0) continue; const nx = dx / (d || 1), nz = dz / (d || 1), c = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
      if (c < 4) { if (d < 1.6) { const k = (1.6 - d) / 2; F.shove(a, -nx * k, -nz * k); F.shove(b, nx * k, nz * k); } continue; }
      a.hits.set(b.id, 0.5); b.hits.set(a.id, 0.5); const mine = max(0, a.vx * nx + a.vz * nz) >= max(0, -(b.vx * nx + b.vz * nz)), who = mine ? a : b, other = mine ? b : a, sx = mine ? nx : -nx, sz = mine ? nz : -nz;
      if (c > M.need.bump) {                                                  // full speed: both of them go down
        F.knock(other, { v: [sx * c * 0.95, 7.5, sz * c * 0.95], spin: [sz * 3.4, other.rng.range(-3, 3), -sx * 3.4], by: who.id, how: 'bump', speed: c });
        F.knock(who, { v: [sx * c * 0.42, 8, sz * c * 0.42], spin: [sz * 5, who.rng.range(-2, 2), -sx * 5], by: other.id, how: 'bump', speed: c }); if (who.kind === 'you' || other.kind === 'you') M.kick = max(M.kick, 0.5);
      } else if (c > 6.2 * lerp(1.7, 1, M.level)) F.stumble(other, sx * c * 0.9, sz * c * 0.9, { by: who.id });
    }
  }
  function tumble(f, q) {                                                      // somebody in the air lands on somebody
    const d = f.doll; if (!d || d.t > 1.5 || d.landed || !F.canFall(q) || q.hits.get(f.id) > 0 || q.id === f.by) return;
    for (const k of [0, 7]) {
      const l = hypot(q.st.x - d.cur[k], q.st.z - d.cur[k + 2]); if (l > 1.7 || d.cur[k + 1] - W.gy(q.st.x, q.st.z) > 6.4) continue; const v = d.parts[k / 7].linvel(), sp = hypot(v.x, v.z); if (sp < 9) continue; q.hits.set(f.id, 1); const m = 0.62;
      if (sp > 13) F.knock(q, { v: [v.x * m, 6.5, v.z * m], spin: [v.z / sp * 3.5, 0, -v.x / sp * 3.5], by: f.by && f.by !== q.id ? f.by : f.id, how: 'body', speed: sp }); else F.stumble(q, v.x * 0.6, v.z * 0.6, { by: f.id });
      d.push(-v.x * 0.4, 1, -v.z * 0.4); return;
    }
  }

  function overHose(p) { for (const L of M.hoses) for (let i = 0; i < L.length - 1; i++) { const [ax, az] = L[i], ex = L[i + 1][0] - ax, ez = L[i + 1][1] - az, k = clamp(((p.st.x - ax) * ex + (p.st.z - az) * ez) / (ex * ex + ez * ez || 1), 0, 1); if (hypot(ax + ex * k - p.st.x, az + ez * k - p.st.z) < 0.3) return true; } return false; }
  function trips() {
    for (const p of F.list) {
      if (!F.canFall(p) || p.mode === 'fetch' || p.tripIn > 0 || p.y > 0.1) continue; const v = hypot(p.vx, p.vz); if (v < 4.5) continue; let on = null;
      if (!(p.flung && M.time - p.flung < 1)) for (const t of W.things.values()) {
        if (!t.K.trip || t.data.owner === p.id || hypot(t.cur[0] - p.st.x, t.cur[2] - p.st.z) > (t.K.long || 2) / 2 + 2) continue; const d = distTo(t, p.st.x, p.st.z);
        if (d > (t.K.long ? 0.45 : 0.75) || (t.K.long && near.y - W.gy(p.st.x, p.st.z) > 1.1) || hypot(...t.vel) > 14) continue; if (distTo(t, p.prev.x, p.prev.z) < d - 1e-4) continue; on = t; break;
      }
      const what = on ? on.kind : overHose(p) ? 'hose' : null; if (!what) continue; p.tripIn = 0.9; const run = v > 10.5, odds = (p.kind === 'you' ? (run ? 0.85 : on?.K.hold || p.barrow ? 0 : 0.08) : run ? 0.8 : 0.07) * (what === 'hose' ? 0.8 : 1) * M.level; if (!p.rng.chance(odds)) continue;
      const dx = p.vx / v, dz = p.vz / v; F.knock(p, { v: [p.vx * 1.15 + dx * 2, 6, p.vz * 1.15 + dz * 2], spin: [dz * 4.2, p.rng.range(-1.5, 1.5), -dx * 4.2], by: what, how: 'trip', speed: v });
      if (on) { const k = on.K.mass > 30 ? 0.35 : 0.6; on.body.setLinvel({ x: p.vx * k, y: 3, z: p.vz * k }, true); on.body.setAngvel({ x: 0, y: p.rng.range(-2, 2), z: 0 }, true); if (on.K.ring) emit('clang', { who: p.id, what, x: p.st.x, y: 0.3, z: p.st.z, q: 0.25 }); }
    }
  }

  function flying() {                                                          // loose things that hit people
    for (const t of W.things.values()) {
      if (!t.awake || t.K.lite || t.kind === 'roll' || t.kinematic) continue; const sp = hypot(...t.vel), w = t.K.long ? t.body.angvel() : null; if (sp + (w ? abs(w.y) * t.K.long / 2 : 0) < 11) continue;
      for (const p of F.list) {
        if (!F.canFall(p) || p.hits.get(t.id) > 0 || (t.data.by === p.id && t.age < 0.5) || (t.shoved === p.id && t.shovedT > M.time)) continue; const d = distTo(t, p.st.x, p.st.z), y = (t.K.long ? near.y : t.cur[1]) - W.gy(p.st.x, p.st.z); if (d > 0.95 || y > F.top(p) || y < 0.35) continue;
        let vx = t.vel[0], vz = t.vel[2]; if (w) { const k = near.k - 0.5; vx += w.y * (seg[5] - seg[2]) * k; vz -= w.y * (seg[3] - seg[0]) * k; } const s = hypot(vx, vz), e = s * min(1, t.K.mass / 22); if (s < 8) continue; p.hits.set(t.id, 0.8);
        const dx = vx / s, dz = vz / s, far = clamp(e * 0.6, 8, 22), top = y > 3 ? 4.5 : -5; if (e > M.need.knock) F.knock(p, { v: [dx * far, 8, dz * far], spin: [dz * top, 0, -dx * top], by: t.data.by || t.kind, how: 'thing', speed: s }); else F.stumble(p, dx * e * 0.8, dz * e * 0.8, { by: t.data.by || t.kind });
        t.body.setLinvel({ x: t.vel[0] * 0.35, y: 5, z: t.vel[2] * 0.35 }, true); if (t.K.ring) emit('clang', { who: p.id, what: t.kind, x: p.st.x, y, z: p.st.z, q: clamp(s / 45, 0.15, 1) }); if (you && t.data.by === you.id) M.punch(you, p, s); break;
      }
    }
  }

  function notice() {                                                          // crew see it coming, sometimes
    for (const q of F.list) {
      if (q.kind === 'you' || q.mode !== 'free' || q.think > 0 || F.driving(q)) continue;
      for (const p of F.list) {
        if (p === q || !F.standing(p)) continue; const dx = q.st.x - p.st.x, dz = q.st.z - p.st.z, d = hypot(dx, dz) || 1, P = p.pipe, sees = (sin(q.st.heading) * dx + cos(q.st.heading) * dz) / d;   // 1: looking right at him
        if (P && abs(P.om) > 1.6 && d < P.half + 1 && d > 1.2) {
          const to = Math.atan2(-dx, -dz), w = sign(P.om); let best = 9; for (const e of [0, PI]) { let a = ((to - P.th - e) * w) % (2 * PI); if (a < 0) a += 2 * PI; best = min(best, a); } const tt = best / abs(P.om); if (tt > 0.4 || tt < 0.1) continue;
          const up = pipes.heightAt(P, d) / q.tall, r = q.rng.next(); q.think = 0.85; q.target = p; if (sees < -0.35 && r > 0.15) break;
          if (r < (abs(P.om) > 5 ? 0.17 : 0.4)) { if (up > 3.75) F.go(q, 'duck', tt + 0.26); else F.go(q, 'hop', max(0.5, tt + 0.22)); M.count.add('ducks'); emit('whoosh', { who: q.id, x: q.st.x, y: 5, z: q.st.z, q: 0.5 }); } else if (r < 0.85) { q.eye = [p.st.x, 5, p.st.z]; F.go(q, 'brace', tt + 0.3); }
          break;
        }
        const c = ((p.vx - q.vx) * dx + (p.vz - q.vz) * dz) / d; if (c > 11 && d > 2.4 && d / c < 0.45 && sees > 0 && abs(p.vx * dz - p.vz * dx) / (d * (hypot(p.vx, p.vz) || 1)) < 0.3) { q.think = 1; q.target = p; q.eye = [p.st.x, 5, p.st.z]; F.go(q, 'brace', d / c + 0.12); break; }
      }
    }
  }

  function breakage() {
    for (const t of W.things.values()) {
      const K = t.K, D = t.data;
      if (K.breaks) {
        if (t.bang > 11) { const was = D.counted; M.count.hit(t, D.by); if (!was && D.counted && t.kind === 'gnome' && yard?.fine) { yard.fine(10); emit('digNote', { text: 'Gnome down. $10 on the bill', who: 'you' }); } } if (D.counted && !D.first) D.first = M.time;                       // first knock sends it flying, the landing breaks it
        if (D.first && M.time - D.first > 0.12 && t.bang > K.breaks) { const [x, y, z] = t.cur, R = M.rng; for (let i = 0; i < 6; i++) W.add('bit', { x: x + R.range(-0.3, 0.3), y: y + R.range(-0.4, 0.6), z: z + R.range(-0.3, 0.3), v: [t.vel[0] * 0.5 + R.range(-9, 9), R.range(4, 13), t.vel[2] * 0.5 + R.range(-9, 9)], w: [R.range(-9, 9), R.range(-9, 9), R.range(-9, 9)], data: { piece: i } }); M.count.add('smashed'); emit('smash', { what: t.kind, by: D.by || null, x, y, z, q: clamp(t.bang / 50, 0.3, 1) }); W.remove(t); continue; }
      } else if (!K.lite && t.bang > 12 && t.age > 0.2 && !(t.noise > M.time)) { t.noise = M.time + 0.18; if (t.kind === 'can' || t.kind === 'chair') M.count.hit(t, D.by); emit(K.ring ? 'clang' : 'thud', { what: t.kind, x: t.cur[0], y: t.cur[1], z: t.cur[2], q: clamp(t.bang / 60, 0.1, 0.7) }); }
      if (t.kind === 'bit' && t.age > 14) W.remove(t);
    }
  }

  // ── Picture ──
  if (view && scene) { const { makeView } = await import('./view.js'); V = makeView(M, { scene, dust }); if (tilt) machines.forEach(V.machine); }
  /** A blink of slow motion after a really good one. It only slows this screen, so leave it out with two players. */
  function warp(dt) { if (M.two) M.slowT = 0; if (M.slowT <= 0) return dt; M.slowT -= dt; return dt * lerp(1, 0.16, clamp(M.slowT / 0.12, 0, 1)); }
  function draw(dt, a = 1) {
    remote?.draw(a, F); if (you && !you.ctl && you.mode === 'free') you.me.draw(dt, a); else for (const q of mach.list) q.m.draw(dt, a);
    for (const p of F.list) if (p !== you && !p.ctl && p.mode === 'free') p.draw?.(dt, a); V?.draw(dt, a); const k = M.kick; M.kick = 0; return k;
  }
  /** Camera help: a long pipe needs room, and you want to see where they land. Page: view.zoom = L.zoom; look.x += L.x; look.y += L.y. */
  const eye = { zoom: 1, x: 0, y: 0 };
  function lens(dt, yaw, aspect = 1.7) {
    const s = you?.st, star = M.star, long = s && LONG[s.carry] > 12 && you.mode === 'free', down = you && F.DOWN.has(you.mode); if (M.starT > 0) M.starT -= dt;
    const show = star && M.starT > 0 && star.doll, want = long ? (you.pipe?.low > 0.5 || show ? 1.62 : 1.38) : show ? 1.35 : down ? 1.2 : 1; eye.zoom += (want - eye.zoom) * (1 - Math.exp(-dt * (want > eye.zoom ? 4.5 : 1.6))); eye.x = eye.y = 0;
    if (show) { const h = star.doll.hips, off = wrap(Math.atan2(-(h[0] - s.x), -(h[2] - s.z)) - yaw), free = Math.atan(0.5 * aspect * 1.1) * 0.55; if (abs(off) > free && abs(off) < 2.6) eye.x = -clamp((off - sign(off) * free) * 5.5, -3.4, 3.4) * dt; }
    return eye;
  }
  /** Only what moved, rounded to a hundredth of a foot. */
  function snapshot() {
    const r = (n) => Math.round(n * 100) / 100, q = (c, i) => [r(c[i + 3]), r(c[i + 4]), r(c[i + 5]), r(c[i + 6])];
    return {
      t: r(M.time), things: [...W.things.values()].filter((t) => t.awake).map((t) => [t.id, r(t.cur[0]), r(t.cur[1]), r(t.cur[2]), ...q(t.cur, 0)]),
      people: F.list.map((p) => p.doll ? [p.id, p.mode, ...p.doll.hips.map(r), ...Array.from({ length: 11 }, (_, i) => q(p.doll.cur, i * 7)).flat()] : [p.id, p.mode, r(p.st.x), r(p.st.z), r(p.st.heading), r(p.u), p.hat ? 1 : 0, p.pipe ? r(p.pipe.low) : 0]),
    };
  }
  /** The friend's link is gone. Nothing of theirs stays busy: the load goes down where they stood and nobody runs to help a ghost. */
  function leave(p) {
    if (!p || remote) return; if (p.barrow) barrows.release(p); if (p.pair) carries.release(p); if (p.joinPair?.helper === p) p.joinPair.helper = null; p.joinPair = p.joinSolo = null;
    for (const q of F.list) if (q.joinSolo === p) { q.joinSolo = null; F.resume(q); }
    if (p.mode === 'inHole') { const h = p.hole?.helper; p.hole = null; if (h) { h.rescueOf = null; F.resume(h); } } if (p.rescueOf?.hole?.helper === p) p.rescueOf.hole.helper = null; p.rescueOf = null;
    if (p.doll) { p.doll.dispose(); p.doll = null; } if (p.haul) { p.haul.held = false; p.haul = null; } if (p.hatThing && !p.hatThing.gone) W.remove(p.hatThing); p.hatThing = null; p.hat = !!p.person.looks.hat; p.pipe = null; p.st.carry = null; F.free(p); troubles.gone(p);
  }
  /** The wheelbarrow he has by the handles, or null. */
  const pushed = (p) => p.barrow || p.holds || (p.st.carry === 'barrow' && [...W.things.values()].find((t) => t.kind === 'barrow' && t.data.pusher === p.id)) || null;
  /** Every wheelbarrow somebody has wheeled off, with good wet concrete in it: where, for how many posts (n), and use(k) when so many are taken out of it. For play/load.js. */
  function wet() { const L = []; for (const t of W.things.values()) { const n = t.kind === 'barrow' && t.data.out ? barrows.posts(t) : 0; if (n) L.push({ x: t.cur[0], z: t.cur[2], n, use: (k) => barrows.use(t, k) }); } return L; }
  /** Work starts with the handles in his hands: it stands beside him, upright, off the line he works on. */
  function park(p, side = null, clear = []) {
    const t = pushed(p), to = t && barrows.parkAt(p, t, side, clear); if (remote) { if (p.st.carry !== 'barrow') return; remote.tell('barrowDrop', barrows.leave(p, to)); p.st.carry = null; if (p.st.pose === 'barrow') p.st.pose = 'idle'; } else if (p.barrow) barrows.release(p, null, 0, to);
  }
  /** One plain prompt line for the HUD, covering holes, wheelbarrow, two-person carries and M1 items. */
  function prompt(p, K) {
    if (!p) return '';
    const s = p.st;
    if (p.mode === 'inHole') return `Stuck in a hole! ${K('A/D', 'or')} ${K('Space', 'wiggle free')}`;
    if (p.mode !== 'free' || F.driving(p)) return '';
    if (p.barrow || s.carry === 'barrow') {
      const b = pushed(p), D = b?.data, n = barrows.posts(b), box = n && yard?.boxTakes?.(b.cur[0], b.cur[2]), w = box ? null : yard?.work?.(), down = K('E', 'Set down'), low = D?.set > 0.6 && n ? ' &nbsp; Setting!' : '';
      if (w && !w.lack) return `${K('Space', w.say)} &nbsp; ${down}${low}`;
      if (w && D && D.set < 0.98) return `${w.lack} needed here too &nbsp; ${down}${low}`;
      if (D && D.fill > 0.1) return D.set >= 0.98 ? `${K('Space', 'Chip concrete out')} &nbsp; ${K('E', 'Set down')}` : `${box ? K('Space', 'Tip the concrete into the box') : n < 6 && barrows.nearPile(b) ? K('Space', 'Fill it up') : `Concrete for ${n} post${n === 1 ? '' : 's'}. Wheel it to the holes`} &nbsp; ${down}${low}`;
      if (p.barrow && barrows.nearPile(p.barrow)) return `${K('Space', 'Fill concrete')} &nbsp; ${K('E', 'Set down')}`;
      return K('E', 'Set wheelbarrow down');
    }
    if (p.pair || s.carry === 'pair' || s.carry === 'pairPipe' || s.carry === 'pairGate' || s.carry === 'gate') {
      const pr = p.pair || M.pairs.find((x) => x.a === p.id || x.b === p.id);
      if (pr && !pr.b) return `Heavy ${PAIR_SPECS[pr.kind]?.label || 'load'} &nbsp; ${K('H', 'Call helper')} &nbsp; ${K('E', 'Drop')}`;
      return `Walk in step &nbsp; ${K('E', 'Put it down')}`;
    }
    const o = offer(p);
    if (o?.k === 'stuck') return K('E', 'Pull them out!');
    if (o?.k === 'trouble') return K('E', o.tr.label);
    if (troubles.shooHint(p)) return K('H', 'Shoo the goose'); { const w = troubles.waveHint(p); if (w) return K('H', w); }
    if (o?.k === 'loose') return K('E', 'Stop it!');
    if (o?.k === 'join') return K('E', `Help carry the ${o.j.label}`);
    if (o?.k === 'barrow') return K('E', o.b.data.fill < 0.1 && barrows.nearPile(o.b) ? 'Refill the wheelbarrow' : o.b.data.fill > 0.1 && o.b.data.set < 0.98 ? `Push the wheelbarrow: concrete for ${barrows.posts(o.b)} post${barrows.posts(o.b) === 1 ? '' : 's'}` : 'Push the wheelbarrow');
    if (s.carry === 'rail') return `${K('Space', 'Swing')} &nbsp; ${K('E', p.pipe && abs(p.pipe.om) > 2.4 ? 'Let it fly' : 'Put it down')} &nbsp; ${K('H', 'Helper')}`;
    if (s.carry === 'mesh') return `${K('E', 'Drop')} &nbsp; ${K('hold E', 'Stand up')} &nbsp; ${K('H', 'Helper')}`;
    if (s.carry) return K('E', 'Put it down');
    const t = o?.t; if (!t) return '';
    return K('E', LOOSE[t.kind] || 'Pick it up');
  }
  return {
    /** True while the fence work has hold of him: he can't be knocked over, and what he carries is the fence's. */
    set busy(b) { M.busy = b; }, wall: W.wall, unwall: W.unwall,
    level, setLevel, leave, M, you: wireYou, pal: wirePal, crew: wireCrew, act, add, hose(pts, r, color) { M.hoses.push(pts); pts.mesh = V?.hose(pts, r, color) || null; return pts; }, unhose(pts) { const i = M.hoses.indexOf(pts); if (i >= 0) M.hoses.splice(i, 1); if (pts.mesh) { pts.mesh.removeFromParent(); pts.mesh.geometry.dispose(); pts.mesh.material.dispose(); pts.mesh = null; } }, step, draw, warp, lens, count: M.count.data, snapshot, people: F.list, folk: F, things: W.things, knock: F.knock, stumble: F.stumble, toss(p, v, up = 0) { if (remote) remote.tell('toss', [...v, up]); else fling(p, v, up); },
    offers, take, takeOut, steady, barrowSay, gripOf: (t) => barrows.gripOf(t), objOf: (id) => V?.obj?.(id) || null, pickable, rolls, holes: holesSys, setHoles: holesSys.set, barrows, carries, wet, park, pushed, troubles, splats: M.splats, pairs: M.pairs, prompt, carry(p, what) { p.st.carry = what; p.pipe = null; }, get slow() { return M.slowT > 0; }, ground: W.gy, dispose() { V?.dispose(); W.dispose(); },
  };
}

/** Level 0: nobody falls, nothing is fetched. Same calls, so the page doesn't care. */
function calm(machines) {
  let me = null, other = null; const crew = [], no = () => null;
  return {
    level: 0, leave: no, you(m) { me = m; return { id: 'you', st: m.state, mode: 'free' }; }, pal(q) { other = q; return { id: 'pal', st: q.state, mode: 'free', puppet: q }; }, crew(c) { crew.push(c); return { id: 'crew' + crew.length, st: c.state, mode: 'free' }; }, add: no, act: no, hose: no, unhose: no, pickable: no, knock: no, stumble: no, toss: no, setLevel: no, wall: no, busy: false, dispose: no, carry: no, setHoles: no, troubles: null, prompt: () => '', splats: [], pairs: [], warp: (dt) => dt, lens: () => ({ zoom: 1, x: 0, y: 0 }), ground: () => 0, slow: false,
    step(dt, inp, yaw) { if (me) me.step(dt, inp, yaw); else for (const m of machines) m.update(dt, null); other?.step(); for (const c of crew) c.step(dt, { machines, me: me?.state }); },
    draw(dt, a) { if (me) me.draw(dt, a); else for (const m of machines) m.draw(dt, a); other?.draw(dt, a); for (const c of crew) c.draw(dt, a); return 0; }, count: makeCount().data, snapshot: () => ({ t: 0, things: [], people: [] }), people: [], things: new Map(),
  };
}

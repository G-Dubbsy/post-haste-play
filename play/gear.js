// play/gear.js: what the skid steer wears on its front, the forks or the auger, and where the other one lies.
//
//   const gear = makeGear({ loader, trailer, me, scene, world, duo, onDeck })      made by play/haul.js; one of them, on every page
//   gear.step(dt, input)   every step, before the load looks at the keys      gear.draw(dt)   after the machine is drawn
//   gear.hint(K), gear.choices()     the bottom line in the seat, and what can be pointed at on foot
//   gear.pack(), gear.heard(text)    over the link: the host keeps it, a friend asks (duo.ask('haul', { at: 1 })), and everybody sees the same swap
//   gear.ride(on)          the trailer takes the other one along, or it goes back on the ground beside the machine      gear.own(on)   the company has an auger, or not      gear.settle(), gear.follow(on)   where the machine went
//
// Drive up to the one on the ground or on the trailer, or stand at it with the machine close by: one press, and the two change places.
// Anybody may do it, however many there are: the seat goes first, and nothing is swapped under somebody who is digging.
import * as THREE from 'three';
import { DECK_Y } from '../actors/trailer.js';
import { emit } from '../shared/bus.js';
import { E as EP, mine as myE } from '../shared/press.js';

const { hypot, abs, sin, cos, min, max, atan2, PI } = Math, r2 = (v) => Math.round(v * 100) / 100, other = (k) => (k === 'auger' ? 'forks' : 'auger'), ease = (t) => t * t * (3 - 2 * t);
const NEAR = 6.6, DECK = 12.5, FOOT = 10, TIME = 1.5, DOWN = 0.45;      // feet from the plate to the attachment: from the seat, up on the trailer, for somebody on foot. How long it takes, and the part of it the arms go down in
const SLOT = { forks: { lx: 0, lz: -4.1, side: 0 }, auger: { lx: 0, lz: -7.0, side: 1 } };      // on the deck, ahead of the machine: the auger lies across it
const NAME = { forks: 'forks', auger: 'auger' };

export function makeGear({ loader, trailer, me, scene, world, duo = null, onDeck = () => false }) {
  const G = loader.gear, st = me.state, guest = !!duo && !duo.boss, off = { x: 0, z: 0, h: 0, deck: false, gone: false }, solid = { x: 0, z: 0, hx: 2.2, hz: 2.4, rot: 0, top: 1.3, tag: 'gear', light: true };
  let anim = null, moved = true, first = true, inWorld = false; for (const k of ['forks', 'auger']) if (k !== loader.tool) scene.add(G[k]);
  /** Where the one that is off the machine is: the middle of its back plate, which way it points, how high, and lying on its side or not. */
  const spot = () => { if (!off.deck) return { x: off.x, z: off.z, h: off.h, y: world?.y ? world.y(off.x, off.z) : 0, side: 0 }; const S = SLOT[other(loader.tool)], p = trailer.at(S.lx, S.lz); return { x: p.x, z: p.z, h: trailer.state.heading, y: DECK_Y + (trailer.obj.position.y || 0), side: S.side }; };
  const middle = (p) => ({ x: p.x - sin(p.h) * (p.side ? 0.6 : 2.3), z: p.z - cos(p.h) * (p.side ? 0.6 : 2.3) });
  function wall() { if (inWorld) { world.remove(solid); inWorld = false; } if (off.gone || off.deck) return; const p = spot(), m = middle(p); Object.assign(solid, { x: m.x, z: m.z, rot: p.h }); world.add(solid); inWorld = true; }
  /** On the ground beside the machine, wherever there is room. */
  function beside() { const m = loader.state; let p = null; for (const [x, z] of [[7.4, -2], [-7.4, -2], [7.4, 3], [-7.4, 3], [0, -14], [11, 0], [-11, 0], [0, 12]]) { const q = loader.at(x, z), c = middle({ ...q, h: m.heading }); if (world.free(c.x, c.z, 2.6, loader.solid)) { p = q; break; } } p ||= loader.at(7.4, -2); Object.assign(off, { x: p.x, z: p.z, h: m.heading, deck: false }); wall(); }
  const plate = () => loader.at(0, loader.heel()), gap = () => { const p = spot(), q = plate(); return hypot(p.x - q.x, p.z - q.z); };
  /** Ahead of the machine, not behind it. */
  const ahead = () => { const m = middle(spot()), s = loader.state; return cos(atan2(-(m.x - s.x), -(m.z - s.z)) - s.heading) > (off.deck ? 0.93 : 0.35); };      // on the trailer he has to face it: the truck's bundles are right beside it, and E takes those too
  const ready = () => !off.gone && !anim && !(loader.bit.depth > 0.05) && loader.obj.visible && (!off.deck || abs(trailer.state.speed) < 0.5);
  /** From the seat. fresh: just swapped, and he has not driven anywhere yet: E gets him off. */
  const seat = () => me.on === loader && !me.hopping && ready() && moved && abs(loader.state.speed) < 5 && ahead() && gap() < (off.deck ? DECK : NEAR);
  const foot = () => !me.on && !loader.taken && !loader.ride?.() && ready() && gap() < FOOT;
  function swap() {
    if (!ready()) return false; if (loader.forks.load) { emit('digNote', { text: 'Set the bundle down first', who: 'you' }); return false; }
    if (guest) { duo.ask('haul', { at: 1 }); return true; } go(); return true;
  }
  /** The two change places. The one that comes off goes where the other one lay; on the trailer each has its own place. */
  function go() { const k = other(loader.tool), from = spot(); anim = { t: 0, k, from, y: 0, on: false }; loader.wear(k, true); moved = false; if (off.deck) { /* its own place on the deck */ } wall(); emit('forks', { who: 'loader', up: false, x: loader.state.x, y: 3, z: loader.state.z }); }
  /** The auger's own hinge: 0 hangs plumb, 1 lies flat ahead of the plate or, side, across it. */
  const V = new THREE.Vector3(), Q = new THREE.Quaternion(), V2 = new THREE.Vector3(), Q2 = new THREE.Quaternion(), S1 = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  const stand = (g, p) => { g.position.set(p.x, p.y, p.z); g.rotation.set(0, p.h, 0); };
  const flat = (k, side) => { if (k === 'auger') G.fold(1, side); };
  const say = () => `${NAME[other(loader.tool)]}`;
  const gear = {
    get on() { return loader.tool; }, get off() { return off.gone ? null : { ...spot(), k: other(loader.tool), deck: off.deck }; }, get busy() { return !!anim; }, swap, beside,
    /** For the friend's ask (host). */
    remote() { if (ready() && !loader.forks.load) go(); },
    step(dt, input) {
      if (first) { first = false; if (!off.x && !off.z && !off.deck) beside(); }
      if (anim) { anim.t += dt; loader.hold = 0.1; if (!anim.on && anim.t > TIME) { const p = anim.at || spot(); anim = null; G.carriage.add(G[loader.tool]); G[loader.tool].position.set(0, 0, 0); G[loader.tool].quaternion.identity(); emit('clang', { who: 'loader', what: 'gear', x: p.x, y: 1, z: p.z, q: 0.8 }); emit('digNote', { text: `The ${NAME[loader.tool]} ${loader.tool === 'forks' ? 'are' : 'is'} on`, who: 'you' }); } }
      if (!moved && !anim && (gap() > (off.deck ? DECK : NEAR) + 1.5 || me.on !== loader)) moved = true;
      if (input?.use.pressed && seat()) { input.use.pressed = false; swap(); } else if (input?.use.pressed && !me.on && myE('hitch') && gear.choices().length) { input.use.pressed = false; if (foot()) swap(); else emit('digNote', { text: 'Drive the skid steer up to it first', who: 'you' }); }
    },
    draw(dt) {
      const k = loader.tool, o = other(k), g = G[o]; g.visible = !off.gone; if (!anim) { if (g.parent !== scene) scene.add(g); if (!off.gone) { stand(g, spot()); flat(o, off.deck ? SLOT[o].side : 0); } return; }
      // they pass each other: the new one along the ground onto the plate, the old one up and over to where the new one lay
      const u = min(1, anim.t / TIME), w = ease(max(0, (u - DOWN) / (1 - DOWN))); G.carriage.updateWorldMatrix(true, false); G.carriage.matrixWorld.decompose(V, Q, S1);
      const n = G[k]; if (n.parent !== scene) scene.add(n); Q2.setFromAxisAngle(UP, anim.from.h); n.position.set(anim.from.x, anim.from.y, anim.from.z).lerp(V, w); n.quaternion.copy(Q2).slerp(Q, w); if (k === 'auger') G.fold(1, anim.from.side * (1 - w));
      if (g.parent !== scene) scene.add(g); const p = spot(); anim.at = { x: V.x, z: V.z }; g.position.copy(V).lerp(V2.set(p.x, p.y, p.z), w); g.position.y += sin(w * PI) * 2.6; Q2.setFromAxisAngle(UP, p.h); g.quaternion.copy(Q).slerp(Q2, w); if (o === 'auger') G.fold(max(ease(min(1, u / DOWN)), 0), p.side * w);
    },
    hint(K) { if (anim) return me.on === loader ? { h: 'Hooking up', loud: false } : null; if (seat()) return { h: K('E', `Hook up the ${say()}`), loud: true }; return null; },
    choices() { if (me.on || !ready() || loader.taken || loader.ride?.()) return []; const m = middle(spot()); if (!EP.point && gap() >= FOOT) return []; return [{ key: 'hitch', x: m.x, z: m.z, y: off.deck ? 4.4 : 2.6, h: spot().h, long: off.deck ? 0 : 2.4, r: 2, w: -1, say: gap() < FOOT ? `Hook up the ${say()}` : `The skid steer's ${say()}`, obj: G[other(loader.tool)] }]; },
    /** The machine was put somewhere else (the shop's place for it): the other one lies beside it there. */
    settle() { if (!off.gone && !off.deck) { first = false; beside(); } },
    /** Off to another Project: nothing is left behind. */
    follow(on) { if (off.gone) return; if (on) gear.ride(true); else if (!off.deck && hypot(off.x - loader.state.x, off.z - loader.state.z) > 60) beside(); },
    /** The trailer has the machine on it: the other attachment rides along at the front of the deck. */
    ride(on) { if (off.gone) return; if (on) off.deck = true; else if (off.deck) { beside(); return; } wall(); },
    own(on) { if (off.gone === !on) return; off.gone = !on; if (off.gone && loader.tool === 'auger' && !(loader.bit.depth > 0.05)) { loader.wear('forks'); G.carriage.add(G.forks); G.forks.position.set(0, 0, 0); G.forks.quaternion.identity(); scene.add(G.auger); } anim = null; if (!off.gone && !off.deck) beside(); else wall(); },
    pack: () => [loader.tool === 'auger' ? 1 : 0, off.deck ? 1 : 0, off.gone ? 1 : 0, r2(off.x), r2(off.z), r2(off.h)].join('|'),
    heard(t) { if (!t || t === gear.was) return; const [a, d, n, x, z, h] = t.split('|').map(Number), k = a ? 'auger' : 'forks', had = gear.was !== undefined; gear.was = t; first = false; if (k !== loader.tool && had && !n) go(); else if (k !== loader.tool) { loader.wear(k); G.carriage.add(G[k]); G[k].position.set(0, 0, 0); G[k].quaternion.identity(); scene.add(G[other(k)]); } Object.assign(off, { deck: !!d, gone: !!n, x, z, h }); wall(); },
    onDeck,
  };
  return gear;
}

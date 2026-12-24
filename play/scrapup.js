// play/scrapup.js: the old fence's scrap, with pointing on (play/aim.js). Every old rail, roll of mesh, post and stub that lies there is picked up with E like any other
// thing, held down for more of the same, put down with E where he points, and put on the trailer with E when he points at the trailer. There is no scrap "job" to start or stop.
// (Without pointing it is still fence/passes/scrap.js.) What lies, who has it and what is loaded is fence.old.scrap, which duo/tearsync.js keeps the same for everybody. No three.js.
//
//   const S = makeScrapUp({ yard, me, load, duo, objOf })        one a Project; null when there is no old fence
//   S.held         what he has now, a list      S.step(input)   every step, after pick.step       S.drop()   all of it down, here
//   S.list(L, y)   what can be pointed at, added to the list of play/grabs.js                    S.say, S.what   for the line at the bottom and the outline on the grass
import { DIAL } from '../fence/passes/scrap.js';
import { lying, slotKind } from '../fence/old.js';
import { E } from '../shared/press.js';
import { emit } from '../shared/bus.js';
import { lay } from './outline.js';

const { sin, cos, hypot, min, max, PI } = Math, PAY = { roll: 8, rail: 3, top: 5, post: 10, stub: 9 };
const NAME = { rail: ['old rail', 'old rails'], roll: ['roll of old mesh', 'rolls of old mesh'], top: ['broken post', 'broken posts'], post: ['old post', 'old posts'], stub: ['old stub', 'old stubs'] };
/** A post and a stub both have their concrete on: they go together. */
const sort = (p) => (p.ball ? 'post' : p.k), weight = (p) => (p.ball && p.term ? 2 : 1), ACROSS = { rail: 1, roll: 1 };
/** Its outline on the ground, the way it lies. A rail and a roll have their middle at x, z; a post its foot. */
export const scrapZone = (p) => lay({ scrap: p }, p.x, p.z, p.h - (ACROSS[p.k] ? PI / 2 : 0));

export function makeScrapUp({ yard, me, load, duo = null, objOf = () => null }) {
  const O = yard().fence.old, st = me.state; if (!O) return null; const who = () => O.who ?? 0; let was = 0, t = 0, t0 = 0, from = [0, 0], away = 0, money = 0, best = 0, secs = 0, logged = false;
  const held = () => O.scrap.filter((p) => p.st === 'held' && p.by === who()), nameOf = (L) => NAME[L[0].k][L.length === 1 ? 0 : 1];
  /** Somebody with free hands close by has the other end of a heavy one. As many as there are. */
  /** Held by somebody who is not here any more. */
  const lone = (p) => p.st === 'held' && p.by !== who() && !mates().some((m) => m.n === p.by);
  const mates = () => (duo?.mates || []).map((m) => ({ n: m.n, s: m.state, w: m.pal.w })), helped = () => mates().some((m) => !m.w && hypot(m.s.x - st.x, m.s.z - st.z) < 5.5);
  const other = () => !!load()?.arm || (!!st.carry && !held().length) || st.tool === 'mixbarrow';
  /** Can he take this one too? true, 'full' or 'other'. */
  function room(p) { const H = held(); if (!H.length) return other() ? 'other' : true; if (sort(H[0]) !== sort(p)) return 'other'; return H.reduce((a, q) => a + weight(q), 0) + weight(p) <= (DIAL.cap[p.k] || 1) || 'full'; }
  function take(p) { const w = room(p); if (w !== true) return w; if (p.st !== 'lie') return 'none'; p.st = 'held'; p.by = who(); t0 = t; from = [st.x, st.z]; hold(); emit('railStep', { x: p.x, y: 0.4, z: p.z, q: 0.4 }); return true; }
  /** In his hands: how he stands and how fast he goes. */
  function hold() { const heavy = held().some((p) => p.ball), help = heavy && helped(); st.carry = 'none'; st.pose = 'carry'; st.heavy = heavy ? (help ? 0.95 : DIAL.alone) : 0.92; O.helped = help; was = 1; }
  function empty() { was = 0; st.heavy = 0; O.helped = false; if (st.carry === 'none') st.carry = null; if (st.pose === 'carry') st.pose = 'idle'; }
  const zero = (p) => (E.put && !E.put.free ? E.put : null) || E.fit?.({ scrap: p }, st.x - sin(st.heading) * 2.5, st.z - cos(st.heading) * 2.5, st.heading) || [st.x, st.z];
  const S = {
    get held() { return held(); }, get helped() { return !!O.helped; }, room, take,
    get say() { const H = held(); return H.length ? `Put the ${nameOf(H)} down` : ''; }, /** For the outline of where it would lie. */ get what() { const H = held(); return H.length ? { scrap: H[0], n: H.length } : null; },
    /** All of it down: where he points, or right here when he is knocked over. */
    drop(here = false) {
      const H = held(); if (!H.length) return; const h = st.heading, q = here ? [st.x, st.z] : zero(H[0]), c = cos(h), s = sin(h);
      H.forEach((p, i) => { const k = ((i + 1) >> 1) * (i & 1 ? 1 : -1) * (p.k === 'roll' ? 1.3 : p.ball ? 0.75 : 0.3), a = ACROSS[p.k]; Object.assign(p, { st: 'lie', by: -1, x: q[0] + (a ? s : c) * k, z: q[1] + (a ? c : -s) * k, h: h + (a ? PI / 2 : 0) }); }); empty(); emit('postDrop', { x: q[0], y: 0, z: q[1], q: 0.5 });
    },
    /** On the trailer: the money, and more of it when he did not dawdle on the way. */
    load() {
      const H = held(), b = O.bed?.(); if (!H.length || !b) return 'other'; const [x, z] = b.at(0, 0), heavy = H.some((p) => p.ball), par = hypot(from[0] - x, from[1] - z) / (heavy && !O.helped ? 5.5 : 9.5) + 3, q = min(1, 0.62 + 0.38 * min(1, par / max(0.5, t - t0))), B = yard().build, m0 = B.money, b0 = B.best;
      for (const p of H) Object.assign(p, { st: 'on', by: -1, slot: O.scrap.filter((o) => o.st === 'on' && slotKind(o.k) === slotKind(p.k)).length, q, messy: 0 });
      B.ctx.hit(q, H.reduce((a, p) => a + (PAY[p.k] || 4), 0), { x: st.x, y: 4, z: st.z }); money += B.money - m0; best += B.best - b0; empty(); emit(heavy ? 'postDrop' : 'railJoin', { x, y: 2, z, q: 0.5 }); return true;
    },
    list(L) {
      const H = held(), o0 = other(); for (const p of O.scrap) if (p.st === 'lie') { const zone = scrapZone(p), k = `scrap:${sort(p)}`, same = H.length && sort(H[0]) === sort(p); L.push({ key: `scrap:${p.id}`, sort: 'material', kind: k, k, x: zone.x, z: zone.z, zone, y: 2.6, n: 1, obj: objOf(p), more: true, have: same ? H.length : 0, eSay: same ? 'Take one more' : `Pick up the ${NAME[p.k][0]}${p.ball ? '. It is heavy' : ''}`, e: o0 || (H.length && !same) ? null : () => take(p) }); }
      const b = H.length && O.bed?.(); if (b) { const [x, z] = b.at(0, 0); L.push({ key: 'scrap:bed', sort: 'material', area: { x, z, h: b.h, w: 11.4, d: 25 }, x, z, y: 5, place: true, eSay: `Put the ${nameOf(H)} on the trailer`, e: () => S.load() }); }
    },
    step(input) {
      t += 1 / 60; const B = yard().build, H = held(); if (B.putDown && !B.putDown.scrap) { const a = B.armful, p = B.putDown; B.armful = () => a?.() || held().length > 0; B.putDown = Object.assign((q) => { S.drop(); p(q); }, { scrap: true }); }      // he starts on the fence: it goes down beside him
      if (!duo?.guest && O.scrap.some(lone)) { if ((away += 1 / 60) > 10) for (const p of O.scrap) if (lone(p)) Object.assign(p, { st: 'lie', by: -1 }); } else away = 0;      // whoever had it is gone for good: it lies where it lay
      if (!logged && best > 0 && O.posts.every((p) => p.state === 'out') && !lying(O).length) { logged = true; const g = max(0, min(1, money / best)); B.log.push({ kind: 'scrap', side: 0, secs, money, q: g }); emit('passDone', { x: st.x, y: 3, z: st.z, kind: 'scrap', q: g }); }
      if (!H.length) { if (was) empty(); return; } secs += 1 / 60; if (O.down?.(who()) || me.on || (st.carry && st.carry !== 'none')) return S.drop(true); hold();
      if (input.use.pressed && E.on && E.key === 'none') { input.use.pressed = false; S.drop(); }
    },
    /** What to do with it, for the list and the arrow. */
    hint() { const H = held(), b = H.length && !me.on && O.bed?.(); if (!b) return null; const [x, z] = b.at(0, 0); return { h: H.some((p) => p.ball) && !O.helped ? `Drag the ${nameOf(H)} to the trailer. Somebody beside you makes it quicker` : `Take the ${nameOf(H)} to the trailer`, mark: [x, 5, z, 'Trailer'], loud: false }; },
  };
  return S;
}

// play/tools.js: the big tools on the Project. They ride in the truck, come off beside the orange box with the unloading, and are in one pair of
// hands at a time: E picks one up, E puts it down, and it stays where it was put. The rules and every number are in play/toolrules.js.
//
//   const kit = makeTools({ scene, me, yard, haul, truck, place, duo, loaded, levels, byHand, say });   and yard.build.kit = kit
//   down()              true while he is off his feet or down a hole: then the wheelbarrow is let go of (main.js)
//   levels()            what level each of the company's tools is (toolrules.js levelsOf), or null: Quick Build, good tools in their ordinary look
//   kit.wants(kind)     the big tool this work waits for you to fetch, or null: you hold it, it needs none, or it is done the slow way
//   kit.begin(kind)     the work starts: what it has no use for is set down, and the slow way is said once
//   kit.has(id), kit.pace(kind), kit.rough(kind)    for the passes, through their ctx: is it in his hands, how fast, how much does it squeal
//   kit.step(input)     after the yard's own step; kit.last(input, taken) when nothing else wants E
//   kit.hint(K)         { h, mark, loud, want } for the bottom line and the light
// Two players: the host's list is the one that counts. The friend asks (pick up, put down), and sees the host's answer. Nothing here is solid:
// The levels are the host's as well and go along with the list, so a tool looks and works the same for everybody.
// A tool stays in his hands till he puts it down himself: other work and an armful only hide it. Only the wheelbarrow stays where it stands, and
// what he had is set down, and said so, when he gets on a machine or takes hold of a wheelbarrow. st.driver: he has the hand driver out. It is
// nobody else's and lies nowhere: it comes out at the first post he drives by hand and stays till he puts it away or takes another tool.
// A tool on the grass is walked over, so it can never be in the way. st.tool is yours, st.prop what shows in your hands between pieces of work.
import * as THREE from 'three';
import { emit } from '../shared/bus.js';
import { makeProp } from '../actors/props.js';
import { E as EP, mine as myE } from '../shared/press.js';
import { whenKit } from '../shared/kit.js';
import { makeCart } from './toolview.js';
import { setLooks, onRust } from '../shared/rust.js';
import { SKINS } from '../shared/skins.js';
import { BIG, IDS, STEPPED, NEAR, LEVELS, TOP, packLevels, readLevels, bigFor, paceOf, handOf, kindsOf, aboard, timesOf, titleOf } from './toolrules.js';
import { BOX } from './spots.js';
import { handFirst, byMachine } from '../fence/driven.js';
import { rigName } from '../fence/passes/drive.js';
import { BARROW } from '../fence/passes/set.js';
import { makeGlint } from './glint.js';
import { barOf, wheelOf, GRIP } from '../actors/handles.js';
import { layRow } from './grabs.js';
import { KEEP } from './mix.js'; import { READY } from './prices.js';
import { PILE } from './onhand.js';

const { sin, cos, hypot, round, abs, max, PI } = Math, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), AHEAD = 5, FLAT = new Set(['winch', 'clamshell']), WIDE = { mixbarrow: 3.6, winch: 3.4, clamshell: 2.6, pounder: 2.4 };
/** Where each one rides on the truck, in the truck's own feet: x, y, z, then how it is turned (x, y, z). Only a company's own are shown there. The wheelbarrow lies upside down on the pallet of concrete, or in the empty box (low). */
const RIDE = { mixbarrow: [0, 5.4, 7.3, 0, 0, PI], bandsaw: [-1.3, 5.42, 4.05], nailer: [-0.6, 5.42, 4.05], saw: [0.15, 5.42, 4.05], pounder: [0.85, 5.42, 4.05, 0, PI / 2], winch: [-2.35, 3.8, 5.9, 0, PI / 2, PI / 2] }, rideOf = (T, id) => T?.spec?.ride?.[id] || RIDE[id];      // a truck with a closed box has its own places (actors/trucks.js)

export function makeTools({ scene, me, yard, haul, truck, place, duo = null, mix = null, loaded = null, levels = null, byHand = () => false, water = () => true, say = () => {}, down: felled = () => null }) {
  const st = me.state, { fence, build } = yard, kinds = kindsOf(fence), T = new Map(), root = new THREE.Group(), host = !duo?.guest, mine = duo ? duo.id : 'h', player = (s) => s[0] === 'h' || s[0] === 'g', /** Whose it is, for a tool in somebody's hands: { id, name, state, pal }, or undefined. */ whose = (s) => duo?.mates.find((m) => m.id === s), told = new Set(), foot = { x: st.x, z: st.z, h: st.heading }; root.name = 'big tools'; scene.add(root);
  st.tool = null; st.prop = null; st.driver = false; let wrong = '', LV = null, wanted = null, asked = null, need = null, needT = 0, missed = 0, mixed = false, clock = 0, lateAt = -1, push = { id: null, n: 0, t: 0 }, home = null, out = false, dirty = true, bagT = 0, bagN = 1;
  const lay = yard.lay, gy = (x, z) => place?.y?.(x, z) ?? 0, r1 = (v) => round(v * 10) / 10;
  /** What is on the truck changes at the shop: new ones wait aboard, ones taken off it are gone. */
  const setLevels = (by) => { LV = by || null; setLooks(LV); }, lvOf = (id) => LV?.[id] ?? null;
  const bare = (t) => { t.o?.removeFromParent(); t.o = t.mix = null; };
  function refresh() { if (!host) return; setLevels(levels?.()); const L = aboard(kinds, loaded?.() || null, byHand()); for (const id of L) if (!T.has(id)) T.set(id, { id, s: 'a', x: 0, z: 0, h: 0, o: null }); for (const [id, t] of T) if (t.s === 'a' && !L.includes(id)) { bare(t); T.delete(id); } dirty = true; }
  /** A row along the long side of the orange box, on whichever side has the open ground. */
  function row() {
    if (home) return home; const i = (build.pass || build.what?.at?.q || build.plan)?.side?.i ?? 0, sp = lay.spots[lay.spotOf[i]] || lay.spots.find((q) => q.used && Object.values(q.have || {}).some((n) => n > 0)) || lay.spots[0];
    return (home = layRow({ sp, box: BOX, ids: IDS, wide: WIDE, open }));
  }
  const here = () => { const s = lay.spots[0]; if (haul.load?.shop || haul.load?.tidy) return false; return !s || hypot(truck.state.x - s.x, truck.state.z - s.z) < 320; };
  /** Off the truck and beside the box, all of them at once. */
  function unload() { const L = row(); let n = 0; for (const t of T.values()) if (t.s === 'a') { const q = L[t.id], p = EP.point && EP.fit ? EP.fit({ tool: t.id }, q.x, q.z, q.h, true) : [q.x, q.z, q.h]; /* pointing: one moves over when it would lie on something */ Object.assign(t, { x: p[0], z: p[1], h: p[2], s: 'd' }); n++; } if (n) { dirty = true; const p = Object.values(L)[0]; emit('stack', { x: p.x, y: 1, z: p.z, kind: 'tools', n }); if (!out) say('The big tools are off the truck, beside the orange box'); out = true; } }
  const down = (t, x, z, h) => { Object.assign(t, { s: 'd', x: r1(x), z: r1(z), h: round(h * 100) / 100 }); dirty = true; };
  /** Where one goes when you let go of it: the wheelbarrow in front of you, the rest by your right boot. */
  const open = (x, z) => (!yard.room?.free || yard.room.free(x, z, 0.8)) && (!fence.freeAt || fence.freeAt(x, z));      // room: the house, the yard and your own fence. freeAt: the truck and the trailer too
  /** Can anybody get to it? Somewhere to stand within an arm's reach. */
  const canGet = (t) => { for (const r of [0, 1.6, 2.8]) for (let a = 0; a < 6.28; a += r ? 0.785 : 7) if (open(t.x + sin(a) * r, t.z + cos(a) * r)) return true; return false; };
  function spotOf(id, f) {
    const far = id === 'mixbarrow' ? AHEAD : 0.4, side = id === 'mixbarrow' ? 0 : 1.5, at = (k) => [f.x - sin(f.h) * far * k + cos(f.h) * side * k, f.z - cos(f.h) * far * k - sin(f.h) * side * k];
    if (EP.point && EP.fit && id !== 'mixbarrow') return EP.put || EP.fit({ tool: id }, ...at(1), f.h);      // pointing: where the outline showed, never right on top of something else
    let best = [f.x, f.z]; for (let k = 0.2; k < 1.01; k += 0.2) { const p = at(k); if (!open(p[0], p[1])) break; best = p; } return [best[0], best[1], f.h];      // out from his feet as far as it is clear: never in a wall, under the truck or over a fence
  }
  const ask = (...v) => duo.ask('tool', v);
  function drop(f = foot) { const t = T.get(st.tool); st.tool = st.prop = null; if (!t) return; const w = t.id === 'mixbarrow' && st.bar?.on === t.id ? wheelOf(st, t.id) : null, q = w ? [w.x, w.z, st.heading] : spotOf(t.id, f), p = EP.point && EP.fit && t.id === 'mixbarrow' ? EP.fit({ tool: t.id }, ...q, false, false, true) : q; down(t, p[0], p[1], p[2]); t.from = p.from && hypot(p.from[0] - p[0], p.from[1] - p[1]) > 0.1 ? { x: p.from[0], z: p.from[1], k: 0 } : null;      // the wheelbarrow stays right where its wheel is. from: it lay on something, so it slides off
    emit('stack', { x: t.x, y: 0.5, z: t.z, kind: 'tool', n: 1 }); if (!host) { t.lag = clock + 1.5; ask('down', t.id, t.x, t.z, t.h); } }
  function take(id) { const t = T.get(id); if (!t || t.s !== 'd') return false; if (st.tool) drop(); st.driver = false; if (id === 'mixbarrow') { const b = barOf(st); b.at = { x: t.x, z: t.z, h: t.h }; b.on = null; b.avoid = fence.posts.filter((p) => p.state === 'hole'); } t.s = mine; st.tool = id; dirty = true; emit('carryGrab', { x: st.x, y: 3, z: st.z, q: 0.5 }); if (!host) { t.lag = clock + 1.5; ask('up', id); } return true; }
  // ── At the shop (play/shopload.js) ── the company's tools stand in the yard, and E beside the truck puts the one in his hands on it
  function stow() { const t = T.get(st.tool); if (!t) return false; st.tool = st.prop = null; t.s = 'a'; t.from = null; dirty = true; emit('carryGrab', { x: st.x, y: 3, z: st.z, q: 0.5 }); if (!host) { t.lag = clock + 1.5; ask('stow', t.id); } return true; }
  const free = () => st.mode === 'walk' && !st.busy && !st.carry && !me.on && !yard.working;
  /** How far his hands are from it. The wheelbarrow is long: anywhere along it, from the wheel back to the grips. */
  const midOf = (t, k = 0.5) => (t.id === 'mixbarrow' ? [t.x + sin(t.h) * AHEAD * k, t.z + cos(t.h) * AHEAD * k] : [t.x, t.z]), away = (t) => { const k = t.id === 'mixbarrow' ? clamp(((st.x - t.x) * sin(t.h) + (st.z - t.z) * cos(t.h)) / AHEAD, 0, 1) : 0, [x, z] = midOf(t, k); return hypot(x - st.x, z - st.z); };
  function near() { if (!free() || st.near || EP.point) return null; let b = null, bd = NEAR; for (const t of T.values()) if (t.s === 'd') { const d = away(t); if (d < bd) { bd = d; b = t; } } return b; }
  // ── The wheelbarrow has concrete in it whenever there are bags near it (play/mix.js): nothing to fill ──
  /** Where it is: where it stands, or in front of whoever has it. null: on the truck. */
  const cartAt = () => { const t = T.get('mixbarrow'); if (!t || t.s === 'a') return null; if (t.s === 'd' || t.s === 'c') return [t.x, t.z]; const s = t.s === mine ? st : whose(t.s)?.state; if (!s) return null; const w = wheelOf(s, 'mixbarrow'); return [w.x, w.z]; };
  const bags = (c = cartAt()) => (!mix || !c ? 99 : mix.at(c[0], c[1], BARROW.fill > 0.5 ? KEEP : 0, 'tool'));
  /** For play/load.js, the same as the yard's own ones (mayhem/index.js carts). whose: in the other one's hands, so it is not there for him. */
  const carts = () => { const c = cartAt(), t = T.get('mixbarrow'); return c && mix ? [{ x: c[0], z: c[1], n: bags(c), wet: mix.wet('tool') > 0, use: (k) => mix.use(c[0], c[1], k, 'tool'), whose: t.s === 'd' || t.s === mine ? null : t.s }] : []; };
  /** The wheelbarrows near enough to him to set a post from. */
  const beside = () => (build.foot ? (haul.carts?.() || []).filter((q) => !q.whose && hypot(q.x - st.x, q.z - st.z) < PILE) : []);
  /** One of them has concrete near it. arms: or he brings it himself. */
  const mixBy = () => beside().some((q) => q.n > 0 || mix?.arms(q.x, q.z) > 0);
  /** One stands here, and it is empty: it is the bags that are missing. */
  const dry = () => !!mix && mix.due() && mix.any() && beside().length > 0 && !mixBy();
  const DRY = 'No concrete near the wheelbarrow. Bring bags, or push it to them';
  const theirs = (id) => { const s = T.get(id)?.s; return !!duo && !!s && player(s) && s !== mine; }, holder = (id) => duo.nameOf(T.get(id)?.s);

  // ── Pictures of the ones lying there ──
  let wasOn = '';
  const again = () => { for (const t of T.values()) bare(t); dirty = true; }, glint = makeGlint(scene), off = whenKit(again), off2 = onRust(again), box = new THREE.Box3();
  function draw() {
    for (const t of T.values()) {
      const up = t.s === 'a' && !!LV && !!RIDE[t.id] && !!truck?.body && truck.id, v = t.s === 'd' || up || (t.s === 'c' && t.id === 'mixbarrow');      // 'c': the helper has it (play/bring.js). In their hands (actors/person.js), only the wheelbarrow is pushed
      if (t.o && t.up !== up) bare(t); if (!v) { if (t.o) t.o.visible = false; continue; }
      if (!t.o) {
        const g = t.o = new THREE.Group(), i = new THREE.Group(), R = up && rideOf(truck, t.id); t.up = up; g.add(i); if (t.id === 'mixbarrow') { const c = makeCart(i); if (c) { c.g.visible = true; t.mix = c.mix; t.mixY = c.mix.scale.y; if (up) { c.mix.removeFromParent(); c.shovel.removeFromParent(); } } else i.add(makeProp('bucket')); } else { i.add(makeProp(t.id)); if (!up && FLAT.has(t.id)) i.rotation.x = PI / 2; }
        if (up) i.rotation.set(R[3] || 0, R[4] || 0, R[5] || 0); g.updateMatrixWorld(true); box.setFromObject(i); if ((up || t.id !== 'mixbarrow') && Number.isFinite(box.min.y)) { i.position.y = -box.min.y; if (up) { i.position.x = -(box.min.x + box.max.x) / 2; i.position.z = -(box.min.z + box.max.z) / 2; } } (up ? truck.body : root).add(g);
        if (up) g.position.set(R[0], R[1], R[2]);
      }
      t.o.visible = true; if (!up && !(t.s === 'c' && t.seen)) { t.seen = true; const F = t.from, k = F ? F.k * F.k * (3 - 2 * F.k) : 1, x = F ? F.x + (t.x - F.x) * k : t.x, z = F ? F.z + (t.z - F.z) * k : t.z; t.o.position.set(x, gy(x, z), z); t.o.rotation.y = t.h; }
    }
    for (const c of [...root.children]) if (![...T.values()].some((t) => t.o === c)) c.removeFromParent();
  }

  const cap = (s) => s[0].toUpperCase() + s.slice(1);
  /** A post pounder or the hand driver in his hands, and the post he stands at is not one for it: what it takes instead. */
  function other() {
    if (!(st.tool === 'pounder' || (st.driver && !st.tool)) || !free()) return ''; let p = null, d = 4; for (const q of fence.posts) if (q.state !== 'set') { const k = hypot(q.mx - st.x, q.mz - st.z); if (k < d) { d = k; p = q; } } if (!p) return '';
    if (p.driven) return byMachine(fence, p) ? `This post takes the post pounder on the ${rigName(fence)}` : ''; if (p.plate || !fence.posts.some((q) => q.driven)) return ''; return `This post is not driven. It goes in ${p.state === 'mark' ? 'a hole: dig it first' : fence.spec.farm ? 'its hole' : 'its hole, with concrete'}`;
  }

  const pick = (id) => (id === 'mixbarrow' ? `Take the wheelbarrow${mix && !bags() && mix.due() && mix.any() ? '. No concrete near it' : ''}` : `Pick up ${BIG[id].the}`);
  /** What the next thing on his list takes, when he hasn't got it: only with the material there and his hands free. It comes off the truck for it, the same as for work he stands at. */
  function ahead() {
    if (haul.load?.shop) { if (!free() || st.tool || haul.load.armful || haul.load.arm) return null; let b = null, bd = 1e9; for (const t of T.values()) if (t.s === 'd' && haul.load.shopAt?.(t.x, t.z)) { const d = hypot(t.x - st.x, t.z - st.z) - (t.id === need ? 4 : 0); if (d < bd) { bd = d; b = t; } } return b?.id || null; }      // at the shop (play/shopload.js): the nearest tool that is not on the truck yet
    const q = build.plan, kind = q && !build.lacking && !build.auto && free() && !haul.drive.on && !haul.load?.armful && build.sortOf?.(q), id = kind && bigFor(kind); if (!id || st.tool === id || (kind === 'drive' && (st.driver || handFirst(fence))) || theirs(id)) return null;
    if (id === 'mixbarrow') { const p = build.placeOf(q); if (p && (haul.carts?.() || []).some((c) => !c.whose && hypot(c.x - p[0], c.z - p[1]) < PILE)) return null; }      // one stands near enough to it already
    const t = T.get(id); if (!t || (t.s === 'a' && !here())) return null; if (t.s === 'a') { if (host) unload(); else if (!t.lag || t.lag < clock) { t.lag = clock + 1.5; ask('out'); } } return id;
  }
  /** The one he needs: what he stands at or points at right away, the next thing on the list when it has been that for a moment. */
  function needed() { const id = build.done || me.on || yard.working ? null : wanted || ahead(); if (id === need) needT = 0; else if ((id && id === wanted) || st.tool === need || yard.working || me.on || (needT += 1 / 60) > 0.6) { need = id; needT = 0; } }
  const kit = {
    stowAt: null, stow, /** Host: these stand in a row here, and one goes on the truck again. */ yardOut(list, [x, z, h]) { let u = -list.reduce((a, t) => a + (WIDE[t.id] || 2.2) + 0.8, 0) / 2; for (const t of list) { const w = (WIDE[t.id] || 2.2) + 0.8; u += w / 2; down(t, x + u * cos(h), z - u * sin(h), h + PI); u += w / 2; } }, aboard(t) { t.s = 'a'; t.from = null; dirty = true; },
    list: T, root, kinds, refresh, take, drop, near, midOf, carts, /** Pointing: where it is taken hold of, { x, z }, and where he stands with it (the wheelbarrow only) and the middle of it. */
    gripOf(t) { if (t.id !== 'mixbarrow') return { x: t.x, z: t.z }; const s = sin(t.h), c = cos(t.h), at = (k) => [t.x + s * k, t.z + c * k], [x, z] = at(GRIP.mixbarrow); return { x, z, stand: at(AHEAD), body: at(1) }; }, nameOf: (id) => BIG[id]?.the || '', /** Where the row is, once it is out: the crew fetch theirs there too. */ get at() { return out && home ? [home.saw.x, home.saw.z] : null; }, get out() { return out; }, get wanted() { return wanted; }, /** The one that glows (play/toolglow.js), and how many times he tried the work without it. */ get need() { return need; }, get missed() { return missed; }, byHand,
    byName: (id) => BIG[id]?.the || '', has: (id) => !!build.auto || st.tool === id || (id === 'mixbarrow' && mixed), /** Setting posts out of a wheelbarrow that stands near him. */ get mixed() { return mixed; }, /** Asked every step the work is going, so what a bad tool costs is counted here: seconds, by piece of work. */ late: {},
    /** Is there water for the mix: the free end of a garden hose near the wheelbarrow he works from (play/hoselay.js)? Without one it is by the pail. mixes: is there a wheelbarrow here at all? */
    water() { if (beside().some((q) => q.wet)) return true; const c = st.tool === 'mixbarrow' ? cartAt() : null, L = c ? [c] : beside().map((q) => [q.x, q.z]); return L.length ? L.some((q) => water(...q)) : water(st.x, st.z); }, get mixes() { return st.tool === 'mixbarrow' || beside().length > 0; },
    pace: (kind) => { const id = bigFor(kind), p = paceOf(kind, kit.has(id), lvOf(id), theirs(id)) * (kind === 'set' && beside().some((q) => q.wet) ? READY.pace : 1); kit.slow(id, p); return p; },
    /** A job done on his own feet (fence/now/tool.js): the level of a big tool, is it in his hands (or at the Project, for one there is no doing without), has somebody else got it, and how much faster ready mix makes it. slow: a step of work at pace p, for the day sheet. */
    tool: (id) => ({ lv: lvOf(id), has: kit.has(id) || !BIG[id].slow, theirs: theirs(id), more: id === 'mixbarrow' && beside().some((q) => q.wet) ? READY.pace : 1 }),
    slow(id, p) { if (p < 1 && lateAt !== clock) { lateAt = clock; kit.late[id] = (kit.late[id] || 0) + (1 - p) / 60; } },
    /** How wide PERFECT is with it and how much the marker jumps: { spot, jump } (toolrules.js LEVELS). */
    hand: (kind) => { const id = bigFor(kind); return handOf(kind, kit.has(id), lvOf(id), theirs(id)); },
    /** How much the tool in his hands squeals and drags: 1 a rusty one, 0 a good one. */
    rough: (kind) => { const id = bigFor(kind), lv = lvOf(id); return lv === null || lv < 0 || !(kit.has(id) || !BIG[id].slow) ? 0 : SKINS[lv].rough; }, lvOf,
    wants(kind) {
      const id = bigFor(kind); if (!id || build.auto || st.tool === id || (id === 'mixbarrow' && (mixBy() || (beside().length > 0 && mix && !mix.any()))) || (kind === 'drive' && (st.driver || handFirst(fence)))) return null; if (!T.has(id)) refresh(); const t = T.get(id); if (!t || theirs(id)) return null;
      if (t.s === 'a') { if (!here()) return null; if (host) unload(); else if (!t.lag || t.lag < clock) { t.lag = clock + 1.5; ask('out'); } }
      if (t.s === 'd') { if (t.gx !== t.x || t.gz !== t.z || clock > (t.gt || 0)) Object.assign(t, { gx: t.x, gz: t.z, gt: clock + 1, got: canGet(t) }); if (!t.got) return null; }      // nobody can get to it: the slow way
      asked = id; return id;
    },
    /** The big tool it takes and he hasn't got in his hands: only to say so. */
    lacks(kind) { const id = bigFor(kind); return id && !build.auto && st.tool !== id && !(id === 'mixbarrow' && beside().length) && !(kind === 'drive' && (st.driver || handFirst(fence))) && T.get(id)?.s === 'd' ? BIG[id].the : ''; },
    /** E at the start spot without it. The third time you mean it: true, and the work goes the slow way. So nothing can ever hold a Project up. */
    insist(id) {
      push = push.id === id && clock < push.t ? { id, n: push.n + 1, t: clock + 8 } : { id, n: 1, t: clock + 8 }; if (push.n > 2) { push.n = 0; return true; } missed++; need = id;
      if (push.n === 2) emit('digNote', { text: !BIG[id].slow ? `Once more and ${BIG[id].the} is brought over` : `Once more starts it without ${BIG[id].the}, the slow way`, who: 'you' }); return false;
    },
    /** play/bring.js, the host: the helper picks it up, has it here now, lays it down, or puts it into the hands of who called (false: those are full). */
    lend: {
      up(id) { const t = T.get(id); t.s = 'c'; dirty = true; emit('carryGrab', { x: t.x, y: 3, z: t.z, q: 0.5 }); }, at: (id, x, z, h) => Object.assign(T.get(id), { x: r1(x), z: r1(z), h: round(h * 100) / 100 }),
      down(id, x, z, h) { const p = EP.point && EP.fit ? EP.fit({ tool: id }, x, z, h) : [x, z, h]; down(T.get(id), p[0], p[1], p[2]); emit('stack', { x, y: 0.5, z, kind: 'tool', n: 1 }); },
      to(id, who) { const t = T.get(id); if (id === 'mixbarrow') return false; if (who === mine) { if (!free() || st.tool) return false; t.x = r1(st.x); t.z = r1(st.z); t.s = 'd'; return take(id); } const m = whose(who), b = m?.state; if (!b || b.mode !== 'walk' || b.carry || m.pal.w || [...T.values()].some((q) => q.s === who)) return false; t.s = who; dirty = true; return true; },
    }, /** Set by play/bring.js: 'can' he can call for it, 'on' it is on its way. */ helper: null,
    begin(kind) {
      const id = bigFor(kind); if (st.tool === 'mixbarrow' && st.tool !== id) drop({ x: st.x, z: st.z, h: st.heading }); if (kind === 'drive') st.driver = !build.auto && st.tool !== 'pounder'; mixed = !build.auto && id === 'mixbarrow' && st.tool !== id && (mixBy() || (beside().length > 0 && !!mix && !mix.any())); if (mixed) return; if (id && kit.has(id) && lvOf(id) === 0 && !told.has(id)) { told.add(id); emit('digNote', { text: `The ${titleOf(id, 0).toLowerCase()} ${id === 'winch' ? 'grind and slip. The next ones up are faster and steadier' : `wobbles and drags. The next one up is ${timesOf(LEVELS[0].speed, LEVELS[1].speed)} and steadier`}`, who: 'you' }); } if (!id || kit.has(id) || (BIG[id].slow && told.has(id))) return;
      if (!BIG[id].slow) {                                       // there is no doing it without: one that nobody can get to is handed over, and there is a spare for the second pair of hands
        const t = T.get(id); if (t && !theirs(id)) { if (t.s === 'a' && host) unload(); if (take(id)) return; } if (!told.has(id) && theirs(id)) emit('digNote', { text: `${holder(id)} has ${BIG[id].the}. You use the spare`, who: 'you' }); told.add(id); return;
      }
      told.add(id);
      if (kind === 'drive' && handFirst(fence)) { if (T.has(id) && !theirs(id)) emit('digNote', { text: `The hand driver does it. With ${BIG[id].the} it goes faster`, who: 'you' }); return; }
      emit('digNote', { text: theirs(id) ? `${holder(id)} has ${BIG[id].the}. ${kind === 'drive' ? 'You have the hand driver' : 'You do it the slow way'}` : BIG[id].without || `No ${BIG[id].name.toLowerCase()}`, who: 'you' });
    },
    step(input) {
      clock += 1 / 60; wanted = asked; asked = null; needed();
      if (host) {
        if (!out && !haul.drive.on && here() && haul.load && (haul.load.armful || haul.load.loose.some((q) => !haul.load.shopAt?.(q.x, q.z)) || lay.spots.some((q) => Object.values(q.have || {}).some((n) => n > 0) || Object.values(q.used || {}).some((n) => n > 0)))) { refresh(); unload(); }
        if (duo && host) for (const t of T.values()) if (t.s[0] === 'g' && whose(t.s)) { const s = whose(t.s).state; t.last = { x: s.x, z: s.z, heading: s.heading }; } else if (t.s[0] === 'g') { const b = t.last; down(t, b?.x ?? foot.x, b?.z ?? foot.z, b?.heading ?? 0); }
      }
      // off his feet or down a hole: the wheelbarrow stays up where it was. Past the hole, so he can climb out to it
      if (st.tool === 'mixbarrow' && !yard.working) { const m = felled(); if (m) { let far = m === 'inHole' ? 2.7 : 0; const b = barOf(st), fx = -sin(st.heading), fz = -cos(st.heading); b.on = null; while (far > 0 && !open(st.x + fx * (AHEAD + far), st.z + fz * (AHEAD + far))) far = max(0, far - 0.45); const t = T.get(st.tool); st.tool = st.prop = null; down(t, foot.x + fx * (AHEAD + far), foot.z + fz * (AHEAD + far), st.heading); emit('thud', { what: 'barrow', x: t.x, y: 0.5, z: t.z, q: 0.3 }); if (!host) { t.lag = clock + 1.5; ask('down', t.id, t.x, t.z, t.h); } } }
      // both hands are wanted for something else, or you climbed on a machine: it stays where you stood
      if (st.tool && (me.on || st.busy || (st.carry && (st.carry === 'barrow' || (st.tool === 'mixbarrow' && !build.armful?.()))) || (st.mode !== 'walk' && st.mode !== 'floppy')) && !yard.working) { const id = st.tool; drop(); if (id !== 'mixbarrow') emit('digNote', { text: `${cap(BIG[id].the)} stays here, on the grass`, who: 'you' }); } if (st.mode === 'walk' && !me.on) Object.assign(foot, { x: st.x, z: st.z, h: st.heading });
      if (input.use.pressed) { const t = EP.on ? T.get(EP.key?.startsWith('tool:') ? EP.key.slice(5) : '') : near(); if (t?.s === 'd' && (EP.on || !yard.atStart)) { input.use.pressed = false; take(t.id); } }
      const no = yard.working || build.done ? '' : other(); if (no !== wrong) { wrong = no; if (no) emit('digNote', { text: no, who: 'you' }); }      // once each time he comes up to such a post
      st.prop = st.tool && !st.carry && !yard.working && !me.on && st.mode === 'walk' ? (st.tool === 'mixbarrow' && !BARROW.here ? 'bucket' : st.tool) : st.driver && !st.carry && !yard.working && !me.on && st.mode === 'walk' ? 'driver' : null;      // no wheelbarrow model came: a bucket in his hand
    },
    /** Nothing at your feet, no gate, no machine: E puts it down. */
    last(input, taken) { if (input.use.pressed && (EP.on ? myE('toolDown') : !taken && !st.near && !yard.atStart) && (st.tool || st.driver) && free()) { input.use.pressed = false; if (st.tool && kit.stowAt?.()) stow(); else if (st.tool) drop(); else st.driver = false; } },
    /** For play/pick.js: every one at your feet, and the one in your hands when there is nothing else. */
    choices() {
      if (!free()) return []; const L = []; for (const t of T.values()) if (t.s === 'd' && away(t) < NEAR + 1) L.push({ key: `tool:${t.id}`, x: midOf(t)[0], z: midOf(t)[1], y: 2.6, r: 0.6, w: t.id === wanted ? -4 : 0, say: `${pick(t.id)}${st.tool ? `, leave ${BIG[st.tool].the} here` : ''}`, obj: t.o });
      if (st.tool) L.push({ key: 'toolDown', idle: true, x: st.x, z: st.z, say: kit.stowAt?.() ? `Put ${BIG[st.tool].the} on the truck` : `Put down ${BIG[st.tool].the}` }); else if (st.driver) L.push({ key: 'toolDown', idle: true, x: st.x, z: st.z, say: 'Put the hand driver away' }); return L;
    },
    hint(K) {
      if (me.on || yard.working || build.done) return null; const n = near(), w = need && T.get(need), swap = n && st.tool ? `. ${BIG[st.tool].the[0].toUpperCase() + BIG[st.tool].the.slice(1)} stays here` : '';
      if (n && (!w || n === w || hypot(w.x - st.x, w.z - st.z) > 12)) return { h: K('E', `${pick(n.id)}${swap}`), loud: n === w, want: n === w, near: true, mark: n === w ? null : w ? [w.x, 3, w.z, BIG[w.id].the.replace(/^the ./, (s) => s[4].toUpperCase())] : undefined };
      if ((w?.id === 'mixbarrow' && !st.carry && dry()) || (st.tool === 'mixbarrow' && dry())) return { h: `${DRY}${st.tool ? ` &nbsp; ${K('E', `Put down ${BIG[st.tool].the}`)}` : ''}`, want: true, loud: !st.tool };
      const hp = w && kit.helper?.(w.id); if (w && (w.s === 'c' || hp === 'on')) return { h: `The helper is bringing ${BIG[w.id].the}`, want: true, mark: null };
      if (w && w.s === 'd' && (need === wanted || !yard.atStart)) return { h: st.carry ? 'Put that down first' : `Grab ${BIG[w.id].the}${hp === 'can' ? ` &nbsp; ${K('H', 'Call the helper for it')}` : ''}`, want: true, loud: true, mark: null };      // where it is: play/toolglow.js
      const o = other(); if (o) return { h: o, want: true, loud: true };
      return !free() ? null : st.tool ? { h: K('E', `Put down ${BIG[st.tool].the}`), idle: true } : st.driver ? { h: K('E', 'Put the hand driver away'), idle: true } : null;
    },
    /** For the button on a phone. */
    touch: () => (near() ? 'Take' : (st.tool || st.driver) && free() ? 'Put down' : ''),
    // ── over the link ──
    /** who: the letter of the one who asks. */ remote(v, who = 'g') { if (!host || !Array.isArray(v)) return; const [op, id, x, z, h] = v, t = T.get(id); if (op === 'out') { if (here()) unload(); } else if (op === 'up' && t?.s === 'd') { for (const q of T.values()) if (q.s === who) { const b = duo.stateOf(who) || foot; down(q, b.x, b.z, b.heading ?? b.h); } t.s = who; dirty = true; } else if (op === 'stow' && t?.s === who) { t.s = 'a'; dirty = true; } else if (op === 'down' && t?.s === who && [x, z, h].every(Number.isFinite)) down(t, x, z, h); },
    /** tv: the level of every tool by its place in IDS, one letter each, '-' for one the company hasn't got. Nothing in Quick Build. */
    pack: () => ({ tl: [...T.values()].map((t) => [IDS.indexOf(t.id), t.s, t.x, t.z, t.h]), ...(LV ? { tv: packLevels(LV) } : {}) }),
    unpack(tl, tv = null) {
      if (host) return; setLevels(readLevels(tv)); if (!Array.isArray(tl)) return; const got = new Set(); for (const [i, s, x, z, h] of tl) { const id = IDS[i]; if (!id) continue; got.add(id); let t = T.get(id); if (!t) T.set(id, t = { id, s: 'a', x: 0, z: 0, h: 0, o: null }); if (t.lag > clock) { if (t.s === s) t.lag = 0; continue; } if (t.s !== s || t.x !== x || t.z !== z) { Object.assign(t, { s, x, z, h }); dirty = true; } if (s === 'd' && !out) { out = true; home = Object.fromEntries(IDS.map((k) => [k, { x, z, h }])); } }
      if (out && [...T.values()].every((q) => q.s === 'a' || BIG[q.id].always)) { out = false; home = null; }      // back on the truck at the shop: the next row is somewhere else
      for (const [id, t] of T) if (!got.has(id)) { bare(t); T.delete(id); } const t = T.get(st.tool); if (st.tool && !(t?.lag > clock) && t?.s !== mine) st.tool = st.prop = null; if (!st.tool) for (const q of T.values()) if (q.s === mine && !(q.lag > clock) && free()) st.tool = q.id;      // the host says so: it is his list
    },
    draw(dt = 0) { if (truck && truck.id !== wasOn) { wasOn = truck.id; dirty = true; } for (const t of T.values()) if (t.from) { t.from.k += dt / 0.4; if (t.from.k >= 1 || t.s !== 'd') t.from = null; dirty = true; } if (dirty) { dirty = false; draw(); } const b = T.get('mixbarrow'); if ((bagT -= dt) <= 0) { bagT = 0.2; bagN = bags(); } BARROW.fill = clamp(BARROW.fill + (bagN > 0 ? 1 : -1) * dt / 0.6, 0, 1); if (b?.o && b.s === 'c') { const o = b.o, k = 1 - Math.exp(-dt * 12), x = o.position.x + (b.x - o.position.x) * k, z = o.position.z + (b.z - o.position.z) * k, a = b.h - o.rotation.y; o.position.set(x, gy(x, z), z); o.rotation.y += Math.atan2(sin(a), cos(a)) * k; } if (b?.mix && (b.s === 'd' || b.s === 'c')) { b.mix.visible = BARROW.fill > 0.05; b.mix.scale.y = b.mixY * max(0.05, BARROW.fill); } if (b?.up && b.o) b.o.position.y = haul.pallet ? rideOf(truck, 'mixbarrow')[1] : truck.spec.bed + 0.02; glint.step(dt, !!LV && STEPPED.some((id) => LV[id] === TOP)); },
    dispose() { off?.(); off2(); glint.dispose(); for (const t of T.values()) bare(t); root.removeFromParent(); st.tool = st.prop = null; st.driver = false; if (build.kit === kit) build.kit = null; },
  };
  refresh(); build.kit = kit; void abs; return kit;
}

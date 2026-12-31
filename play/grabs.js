// play/grabs.js: everything you can point at, as one list (?point=1). A thing is pointed at anywhere along it: its place is its own outline and half a foot
// (play/outline.js). Work on the fence and the step of a machine are a small round spot. play/aim.js puts your circle over one of them; what E and Space do
// there is in the entry itself. No three.js, so dev/point-check.mjs runs it.
//
//   const G = makeGrabs({ me, world, truck, trailer, rigs, yard, kit, load, haul, gates, wrap, mh, you })     all but the first five are asked for: () => it
//   G.all(push)          [{ key, id, sort, kind, x, z, zone, y, eSay, e(), more, sSay, s() | 'job', n, obj, frame, area, moving }]     push: with a wheelbarrow, only work
//   G.under(L, x, z, was)   the one the circle at x, z is on, or null: the one on top, and side by side the one nearest its middle
//   G.next(k, x, z)         the nearest other one of a kind, for a key held down.   G.here(k, x, z): how many of them lie around here
//   G.fit(what, x, z, h)    where to put something down (what: see play/outline.js): right there, or as little to the side as it takes. The rules: G.fits
//   G.rest(dt)              what was thrown or kicked and comes to rest on top of something else slides off it, gently
// e() and s() answer true, or why not: 'full', 'other', 'none'.
import { AIM } from '../fence/look.js';
import { covered, endsOf, far, kindOf, lay, lying, mid, middle, near, spot, topAt } from './outline.js';
import { route } from './round.js';

const { hypot, sin, cos, min, max, abs, sign, PI } = Math, PILED = { post: 'posts', pipe: 'pipe', sack: 'concrete', roll: 'mesh' };
/** How far from the mast he can be pointing, feet: right under it. */
const POUNDER = 2.2;
const NONE = [], NAME = { posts: ['post', 'posts'], concrete: ['bag of concrete', 'bags of concrete'], pipe: ['pipe', 'pipes'], mesh: ['roll of mesh', 'rolls of mesh'], gate: ['gate', 'gates'], panel: ['panel', 'panels'] };
/** What a wood, a farm or a temp fence calls them. nameAs says which, once a Project (play/load.js). */
const NAMES = {
  wood: { posts: ['4x4 post', '4x4 posts'], pipe: ['2x4', '2x4s'], panel: ['bundle of boards', 'bundles of boards'] },
  farm: { posts: ['wood post', 'wood posts'], pipe: ['line post', 'line posts'], mesh: ['roll of page wire', 'rolls of page wire'], panel: ['brace rail', 'brace rails'] },
  temp: { posts: ['base', 'bases'], concrete: ['sandbag', 'sandbags'], pipe: ['brace', 'braces'], mesh: ['bucket of clamps', 'buckets of clamps'] },
}; let named = null;
export const nameAs = (kind) => { named = NAMES[kind] || null; };
export const nameOf = (k, n) => (named?.[k] || NAME[k])[n === 1 ? 0 : 1];
const ODD = { gate: 'Pick up the gate', shovel: 'Pick up the shovel', bucket: 'Pick up the bucket', stick: 'Pick up the stick' }, RIDE = { truck: 'Drive the truck', loader: 'Drive the skid steer', auger: 'Get on the auger', ex: 'Get on the mini excavator' };

/** Where the ring of a piece of work goes: at the post, in the middle of a gate, and 3 ft in from the end of a stretch (the middle of a short one). */
export function markOf(fence, q, o) {
  const r = q.run, sd = q.side; if (!r || o.post || o.r) return [o.x, o.z]; const at = (s) => [sd.ax + sd.ux * (r.s0 + s), sd.az + sd.uz * (r.s0 + s)]; if (q.kind === 'gate' || q.kind === 'down' || r.len < 6 + AIM.gap) return at(r.len / 2);
  return at(max(3, min(r.len - 3, (o.x - sd.ax) * sd.ux + (o.z - sd.az) * sd.uz - r.s0)));
}
/** Every place on the line where there will be work some time: nothing is put down there. */
export function lineOf(fence) {
  const L = fence.posts.map((p) => [p.mx ?? p.x, p.mz ?? p.z]); for (const p of fence.old?.posts || []) L.push([p.x, p.z]); for (const r of fence.runs) { const s = fence.sides[r.side], at = (k) => L.push([s.ax + s.ux * (r.s0 + k), s.az + s.uz * (r.s0 + k)]); if (r.gate || r.len < 6 + AIM.gap) at(r.len / 2); else { at(3); at(r.len - 3); } } return L;
}
/** How far x, z is outside a storage place: 0 is in it. */
export const outside = (a, x, z) => { const c = cos(a.h), s = sin(a.h), dx = x - a.x, dz = z - a.z; return hypot(max(0, abs(dx * c - dz * s) - a.w / 2), max(0, abs(dx * s + dz * c) - a.d / 2)); };

/** The tool row, along the long side of the orange box, on whichever side has the open ground. sp: the box. ids: in order. wide: how wide each is. open(x, z): room for it. */
export function layRow({ sp, box, ids, wide, open }) {
  const at = (x, z) => { const c = cos(sp.h), s = sin(sp.h); return [sp.x + x * c + z * s, sp.z - x * s + z * c]; }; let best = null, bs = -1;
  for (const d of [1, -1]) { let x = -box.w / 2 + 1, n = 0; const L = {}; for (const id of ids) { const w = wide[id] || 1.9; x += w / 2; let [a, b] = at(x, d * (box.d / 2 + 3)); if (open(a, b)) n++; else [a, b] = at(x * 0.7, d * (box.d / 2 - 1)); L[id] = { x: a, z: b, h: sp.h + (d > 0 ? 0 : PI) }; x += w / 2; } if (n > bs) { bs = n; best = L; } }
  return best;
}

export function makeGrabs({ me, world, truck, trailer, rigs, yard, kit, load, haul, gates, wrap, mh, you, folks = null, scrap = () => null }) {
  const st = me.state; let line = null, lineF = null, last = [], fresh = [], tick = 0, moved = new Map(); void trailer;      // fresh: put down since the last look round, so two things let go of together don't land on each other
  const lined = () => { const f = yard().fence; if (f !== lineF) { lineF = f; line = lineOf(f).map(([x, z]) => ({ kind: 'work', zone: spot(x, z, AIM.r.work) })); } return line; };

  /** Both hands on the wheelbarrow: nothing else is taken with it. E puts it down first. */
  const wheels = () => st.tool === 'mixbarrow', across = (z) => !!world.cross?.(st.x, st.z, z.x, z.z);      // a wheelbarrow on the other side of a fence is not lifted over it

  /** The work on the fence. Two pieces of work in one place: the first one shows, the next when it is done. */
  function work(L) {
    const B = yard().build, f = yard().fence, at = []; for (const o of B.tempSpots || NONE) { const Z = spot(o.x, o.z, AIM.r.work); if (o.long) Object.assign(Z, { h: o.h, c: cos(o.h), s: sin(o.h), b: o.long }); L.push({ key: `job:${o.id}`, id: o.id, q: o.q, pt: o, sort: 'work', x: o.x, z: o.z, kind: 'work', zone: Z, y: 4.2, s: 'job', sSay: '', soft: o.dead }); }      /* temp fence (duo/tempwork.js) */ if (!B.foot || B.done || (st.carry && !B.armful?.())) return;
    for (const o of B.spotsNow) { const [x, z] = markOf(f, o.q, o), G = o.q.kind === 'gate' && o.q.run, sd = o.q.side; if (at.some((p) => hypot(p[0] - x, p[1] - z) < (p[2] === o.q.kind ? 3 : 1.5))) continue; at.push([x, z, o.q.kind]); L.push({ key: `job:${o.id}`, id: o.id, q: o.q, pt: o, /* a gate is all of its opening */ ends: G ? [sd.ax + sd.ux * G.s0, sd.az + sd.uz * G.s0, sd.ax + sd.ux * (G.s0 + G.len), sd.az + sd.uz * (G.s0 + G.len)] : null, sort: 'work', x, z, kind: 'work', zone: spot(x, z, AIM.r.work), y: 4.2, s: 'job', sSay: '' }); }
  }
  /** Material on the ground. Every one is there by itself, however they lie across each other: any post is as good as the next. With the key held down the nearest others of its kind come along too (G.next). */
  function piles(L, ld, M) {
    const put = (k, id, n, zone, obj, take) => { const why = ld.room(k); L.push({ key: `pile:${k}:${id}`, sort: 'material', kind: k, k, x: zone.x, z: zone.z, zone, y: 2.6, n, obj, more: true, single: ld.most?.(k) < 2, eSay: why === 'full' ? '' : ld.arm ? 'Take one more' : `Pick up a ${nameOf(k, 1)}`, e: why === 'other' || wheels() ? null : () => { const w = ld.room(k); return w === true ? take() : w; } }); };
    for (const d of ld?.decks?.() || NONE) put(d.k, 'deck', d.n, d.zone, d.obj, () => ld.fromDeck(d.k));      // temp fence: right off the stack on the trailer
    if (ld) for (const q of ld.loose) put(q.k, `g${q.id}`, q.n, lay({ k: q.k, n: q.n }, q.x, q.z, q.h), q.g, () => ld.takeOne(q));
    if (M && ld) for (const t of M.things.values()) { const k = PILED[t.kind]; if (!k || t.gone || t.held || t.data.loose || abs(t.cur[1] - M.ground(t.cur[0], t.cur[2])) > 3) continue; put(k, `m${t.id}`, 1, lying(t, t.cur, M.ground(t.cur[0], t.cur[2])), M.objOf(t.id), () => { M.takeOut(you(), t); ld.gain(k, 1); return true; }); }
  }
  /** How much room there is around a place to climb on: 2.6 and up is enough. Below zero: something lies in it, so only when there is no other place at all. */
  const roomAt = (d, L) => L.reduce((n, o) => { if (o.area || o.line || o.last) return n; if (o.zone.spot) return min(n, hypot(o.x - d.x, o.z - d.z)); const f = far(o.zone, d.x, d.z) - AIM.r.machine; return min(n, f < 0 ? f - 1 : f + 2.6); }, 2.7);
  /** Up against it anywhere, on his side of a fence: its step may be where he can't get to. */
  const against = (m) => { const dx = st.x - m.state.x, dz = st.z - m.state.z, c = cos(m.state.heading), s = sin(m.state.heading); return hypot(max(0, abs(dx * c - dz * s) - m.solid.hx), max(0, abs(dx * s + dz * c) - m.solid.hz)) < 2 && !world.cross?.(st.x, st.z, m.state.x, m.state.z); };
  /** One place to climb on. The walk-behind auger: the back of it, or further round when something is in the way there. The skid steer and the mini excavator: the front. The truck: the driver's door. */
  function step(m, L) {
    const h = m.state.heading, c = cos(h), s = sin(h), back = (d) => (d.x - m.state.x) * s + (d.z - m.state.z) * c, left = (d) => (d.x - m.state.x) * c - (d.z - m.state.z) * s, D = m.doorsAt(); if (m === truck) return D.find((d) => left(d) < 0) || D[0];
    if (m.kind === 'ex' || m.kind === 'loader') {      // these two are climbed on from the front: a front corner past the arms, then in front, then the side toward the front. Only then anywhere else
      const X = m.solid.hx, Z = m.solid.hz + 1.3, put = (x, z) => ({ side: sign(x), x: m.state.x + x * c - z * s, z: m.state.z - x * s - z * c }), gapAt = (d) => (world.free(d.x, d.z, 0.85) && !world.cross?.(m.state.x, m.state.z, d.x, d.z) ? roomAt(d, L) : -1);      // never on the far side of a fence
      for (const T of [[put(-X, Z), put(X, Z), put(0, Z)], [put(-X - 1.4, Z * 0.5), put(X + 1.4, Z * 0.5)], D]) { let b = null, bs = 2.58; for (const d of T) { const n = gapAt(d); if (n > bs + 0.01) { bs = n; b = d; } } if (b) return b; } return D[0];
    }
    D.sort((a, b) => back(b) - back(a)); const wide = max(...D.map((d) => abs(left(d)))), long = back(D[0]); for (const [x, z] of [[-1, 0.9], [1, 0.9], [-1, 0], [1, 0], [-1, -0.7], [1, -0.7], [-0.5, 1.5], [0.5, 1.5], [-1.5, 0.5], [1.5, 0.5], [-1.5, -0.4], [1.5, -0.4], [0, 1.9], [-1.4, 1.4], [1.4, 1.4]]) D.push({ side: sign(x), x: m.state.x + x * wide * c + z * long * s, z: m.state.z - x * wide * s + z * long * c });
    let b = D[0], bs = -9; for (const d of D) { if (!world.free(d.x, d.z, 0.85)) continue; const n = roomAt(d, L); if (n > bs + 0.01) { bs = n; b = d; } } return b;
  }

  /** Can he stand there? The house, the trailer, a hedge, the fence that is up already. */
  const open = (x, z, r = 0.8) => { const Y = yard(); return world.free(x, z, r) && (!Y.room?.free || Y.room.free(x, z, r)) && (!Y.fence.freeAt || Y.fence.freeAt(x, z)); };
  const G = {
    all(push = false) {
      const L = []; fresh = []; tick++; work(L); if (push) return (last = L); const ld = load(), M = mh(), arm = ld?.arm || null, bare = !st.carry, K = kit(), y = you(), W = wrap(), down = () => { if (ld?.arm) ld.putDown(); scrap()?.drop(); };
      for (const g of gates().list()) L.push({ key: `gate:${g.r.id}`, sort: 'work', kind: 'work', x: g.x, z: g.z, zone: spot(g.x, g.z, AIM.r.work), y: 5, frame: g.frame, sSay: g.open ? 'Shut the gate' : 'Open the gate', s: () => gates().swing(g.r), ...(g.fix && bare ? { eSay: g.r.leaf.slide ? 'It binds. Loosen the rollers' : 'It drags. Take it off', e: () => gates().takeOff(g.r) } : null) });
      for (const t of K.list.values()) if (t.s === 'd') { const zone = lay({ tool: t.id }, t.x, t.z, t.h), g = K.gripOf(t); L.push({ key: `tool:${t.id}`, sort: 'tool', kind: `tool:${t.id}`, x: g.stand ? g.x : zone.x, z: g.stand ? g.z : zone.z, zone, stand: g.stand, y: 2.8, obj: t.o, eSay: `${t.id === 'mixbarrow' ? 'Take' : 'Pick up'} ${K.nameOf(t.id)}${st.tool ? `, leave ${K.nameOf(st.tool)}` : ''}`, e: bare && !(g.stand && across(zone)) ? () => K.take(t.id) : null }); }
      piles(L, ld?.ready ? ld : null, M); scrap()?.list(L);
      for (const p of ld?.places?.() || []) { if (!p.sp && st.tool && bare && !arm && K.stowAt?.()) { L.push({ key: p.key, sort: 'material', area: p, x: p.x, z: p.z, y: 3.4, place: true, eSay: `Put ${K.nameOf(st.tool)} on the truck`, e: () => K.stow() }); continue; } if (!p.sp && (ld.shop || ld.tidy) && !arm && !ld.canStore(st.carry)) continue; const it = arm && (arm.n === 1 ? `the ${nameOf(arm.k, 1)}` : `the ${nameOf(arm.k, 2)}`); if (!arm && bare && !p.any) continue; const back = p.sp ? 'in the box' : ld.shop || ld.tidy ? (p.trailer ? 'on the trailer' : 'on the truck') : 'back on the truck'; L.push({ key: p.key, sort: 'material', area: p, x: p.x, z: p.z, y: 3.4, place: true, eSay: arm ? `Put ${it} ${back}` : bare ? (p.sp ? 'Look in the box' : 'Look on the truck') : `Put it ${back}`, e: !wheels() && (arm || bare || ld.canStore(st.carry)) ? () => (arm || !bare ? ld.storeIn(p) : ld.openMenu(p)) : null }); }
      for (const h of W?.own?.lines() || []) L.push({ key: `hose:${h.i}`, sort: 'other', line: h, x: h.x, z: h.z, r: AIM.r.hose, y: 1.8, obj: h.obj, eSay: 'Take hold of the hose', e: bare && !arm && !wheels() ? () => W.own.take(h.i, h.x, h.z) : null });
      for (const c of haul.choices()) { const shed = c.key.startsWith('shed:'), Z = spot(c.x, c.z, AIM.r.machine); if (c.long) Object.assign(Z, { h: c.h, c: cos(c.h), s: sin(c.h), b: c.long }); L.push({ key: c.key, sort: shed ? 'material' : 'machine', kind: shed ? 'shed' : 'step', x: c.x, z: c.z, zone: Z, y: c.y, obj: c.obj, via: true, [shed ? 'e' : 's']: true, [shed ? 'eSay' : 'sSay']: c.say }); }
      for (const c of folks?.() || []) L.push({ key: c.key, sort: 'other', kind: 'other', x: c.x, z: c.z, zone: spot(c.x, c.z, c.round || AIM.r.machine), ring: c.ring, last: c.last, stops: c.stops, y: c.y, moving: true, sSay: c.say, s: () => { c.do(); return true; } });      // play/folks.js
      if (M && y) {
        for (const c of M.offers(y)) { const k = c.at.k; if (k === 'pick' || k === 'barrow') continue; const join = k === 'join'; L.push({ key: c.key, sort: 'other', kind: 'other', x: c.x, z: c.z, zone: spot(c.x, c.z, AIM.r.other), y: c.y, obj: c.obj, moving: k !== 'join', [join ? 'eSay' : 'sSay']: c.say, [join ? 'e' : 's']: () => { M.take(y, c.at); return true; } }); }
        for (const t of M.things.values()) {
          if (!t.K.hold || t.gone || t.held || t.kind === 'toolbox' || PILED[t.kind] || abs(t.cur[1] - M.ground(t.cur[0], t.cur[2])) > 3) continue; const big = t.kind === 'barrow'; if (big && t.data.pusher) continue;
          const zone = lying(t, t.cur, M.ground(t.cur[0], t.cur[2])), g = big ? M.gripOf(t) : zone; L.push({ key: `mh:${t.id}`, sort: big ? 'tool' : 'other', kind: t.kind, x: g.x, z: g.z, zone, stand: g.stand, y: 3, obj: M.objOf(t.id), eSay: big ? M.barrowSay(t) : ODD[t.kind] || 'Pick it up', e: bare && !(big && (wheels() || across(zone))) ? () => { M.take(y, big ? { k: 'barrow', b: t } : { k: 'pick', t }); return true; } : null });
        }
      }
      /* last, so nothing lies on the step */ for (const m of rigs) if (!m.taken && me.on !== m && m.obj?.visible !== false && abs(m.state.z) < 5000) { const d = step(m, L); L.push({ key: `in:${m.kind}`, beside: m.pounds && against(m) ? 99 : 0, sort: 'machine', kind: 'step', x: d.x, z: d.z, zone: spot(d.x, d.z, AIM.r.machine), y: m === truck ? 6 : 5, obj: m.obj, soft: true, sSay: yard().build.stop === m ? `Get on the ${m.name || 'auger'} and move it off the fence line` : RIDE[m.kind] || `Get on the ${m.name || m.kind}`, s: bare || arm || scrap()?.held.length ? () => { down(); me.getOn(m, d); return true; } : null }); }
      { const P = ld?.pound; if (P?.on && arm?.k === P.k && P.takes) { const [x, z] = P.at(); L.push({ key: 'rig:load', sort: 'machine', kind: 'step', x, z, zone: spot(x, z, POUNDER), y: 4.5, obj: null, sSay: `Set the ${nameOf(P.k, 1)} in the pounder`, s: () => P.set() }); } }      // it holds one post, and he puts it there, whoever sits on it (play/load.js)
      return (last = L);
    },
    /** What he has hold of that isn't in his arms: { say, drop() }, or null. The lines on the hoses: dim() puts them all out. */
    get holding() { return wrap()?.own?.holding || null; }, /** The old fence's scrap (play/scrapup.js). */ get scrap() { return scrap(); }, dim() { wrap()?.own?.dim(); },
    /** What the circle is on. Something that moves goes first, a hose after the things that lie there, a storage place last. Of the ones right under its middle the top one wins; as high as each other, the one whose middle line is nearest. */
    under(L, x, z, was = null, size = AIM.size) {
      const C = []; let least = 1e9; for (const o of L) {
        if (!o.e && !o.s) continue; const keep = was === o.key ? 0.12 : 0; let d, m = 0, top = 0;
        if (o.line) { const a = o.line.near(x, z); o.x = o.line.x = a.x; o.z = o.line.z = a.z; d = hypot(a.x - x, a.z - z); if (d > o.r + size + keep) continue; d += 10; m = d; }      // a hose: wherever on it the circle is
        else if (o.area) { d = outside(o.area, x, z); if (d > 0.2 + keep) continue; d += 20; m = d; }
        else { const Z = o.zone; d = far(Z, x, z); if (d > Z.p + size + keep) continue; const q = mid(Z, x, z); m = q.d - keep; top = topAt(Z, x, z); d = max(0, d - (Z.p - AIM.round)); o.tag = [q.x, q.z]; if (o.last) d += 5; else if (o.moving) d -= 10; }
        C.push([o, d, m, top]); least = min(least, d);
      }
      let b = null, T = -1, B = 1e9; for (const q of C) if (q[1] <= least + 0.2) T = max(T, q[3]); for (const [o, d, m, top] of C) if (d <= least + 0.2 && top >= T - AIM.level && m < B) { B = m; b = o; } return b;
    },
    /**
     * A wheelbarrow is pointed at from any side, and taken by its grips: the way he steps round to them (play/round.js). Empty: he is close enough to the grips already, or
     * nobody can get to them (against a wall, the trailer, a hedge). Then he takes it from where he is and it turns to him, so it can never be left where it can't be taken again.
     */
    way: (o) => (!o.stand || hypot(o.stand[0] - st.x, o.stand[1] - st.z) < AIM.slide ? NONE : route(o.zone, [st.x, st.z], o.stand, open) || NONE),
    /** He is walking there by himself, so what lies in the way is not his doing: he steps over the bags and round the wet concrete, and nobody runs him down. */
    steady() { const M = mh(), y = you(); if (M && y) M.steady?.(y); },
    /** Is the circle still on it? The lit one is kept for a moment, so it doesn't flicker where two meet. */
    on: (o, x, z, size = AIM.size) => !!o.zone && far(o.zone, x, z) <= o.zone.p + size,
    /** How far it is from him: to the thing itself, not to its middle. */
    from: (o, x, z) => (o.area ? outside(o.area, x, z) : o.zone ? far(o.zone, x, z) : hypot(o.x - x, o.z - z)),
    /**
     * Nothing under the circle: the piece of work he stands at and roughly faces. For a stretch that is anywhere from its end post to its ring. The one nearest to the circle, and at a corner or a bend the side he looks square at, not the one he stands beside (AIM.square). The
     * one it was stays until another is clearly nearer or he turns away from it (AIM.catch, AIM.keep).
     */
    facing(L, x, z, h, was = null) {
      let b = null, bs = 1e9; const fx = -sin(h), fz = -cos(h); for (const o of L) {
        if (o.s !== 'job') continue; const kept = o.key === was, G = o.ends, ax = G ? G[0] : o.pt.x, az = G ? G[1] : o.pt.z, ux = (G ? G[2] : o.x) - ax, uz = (G ? G[3] : o.z) - az, n = ux * ux + uz * uz, k = n && !o.pt.r ? max(0, min(1, ((x - ax) * ux + (z - az) * uz) / n)) : 1, dx = ax + ux * k - x, dz = az + uz * k - z, d = hypot(dx, dz), mx = ax + ux * 0.5 - x, mz = az + uz * 0.5 - z, c = max(d ? (dx * fx + dz * fz) / d : 1, (mx * fx + mz * fz) / (hypot(mx, mz) || 1)), cx = x + fx * AIM.ahead, cz = z + fz * AIM.ahead, j = n && !o.pt.r ? max(0, min(1, ((cx - ax) * ux + (cz - az) * uz) / n)) : 1, off = hypot(ax + ux * j - cx, az + uz * j - cz);
        if (d > AIM.catch + (kept ? 0.8 : 0) || (d > 1.2 && c < (kept ? 0.2 : 0.45))) continue; const v = off + d * 0.3 + (n ? AIM.square * abs(ux * fx + uz * fz) / Math.sqrt(n) : 0) - (kept ? AIM.keep : 0); if (v < bs) { bs = v; b = o; }
      } return b;
    },
    next(k, x, z) { let b = null, bd = AIM.pile; for (const o of last) if (o.k === k && o.e && !o.area) { const d = far(o.zone, x, z); if (d < bd) { bd = d; b = o; } } return b; },
    here: (k, x, z) => last.reduce((n, o) => (o.k === k && !o.area && far(o.zone, x, z) < AIM.pile ? n + o.n : n), 0),
    /** Nothing at all within 4 ft of it. */
    clear: (x, z, r = 4) => open(x, z) && lined().every((q) => hypot(q.zone.x - x, q.zone.z - z) > r) && [...last, ...fresh].every((o) => o.line || G.from(o, x, z) > (o.area ? 1.4 : r)),
    /**
     * May this lie here? At least half of its place shows, and at least half of everything else's (or no less than before it came): other kinds only, the same kind may lie right
     * across it. Not on the step of a machine. Its middle on open ground and not in a storage place. o: { kind, zone }. skip: itself, when it lies there already.
     */
    fits(o, skip = null, around = G.around(o.zone, 0, skip)) {
      const Z = o.zone; if (!open(Z.x, Z.z, 0.6)) return false; const Q = []; for (const q of around) { if (q.area) { if (outside(q.area, Z.x, Z.z) < 1) return false; continue; } if (q.kind === o.kind || !near(Z, q.zone)) continue; if (q.kind === 'step' && far(Z, q.x, q.z) < q.zone.p) return false; Q.push(q); }
      if (!Q.length) return true; if (covered(Z, Q.map((q) => q.zone)) > AIM.half) return false;
      for (const q of Q) { const w = around.was.get(q) || (() => { const R = around.filter((w) => w !== q && w.zone && w.kind !== q.kind && near(w.zone, q.zone)).map((w) => w.zone), v = { R, c: covered(q.zone, R) }; around.was.set(q, v); return v; })(); if (covered(q.zone, [...w.R, Z]) > max(AIM.half, w.c + 0.001)) return false; } return true;
    },
    /** For the checks: how much of its place other kinds cover, 0 to 1. */
    cover: (o) => covered(o.zone, G.around(o.zone, 0, o.key).filter((q) => q.zone && q.kind !== o.kind).map((q) => q.zone)),
    /** Everything that counts within r feet of a place: what lies there, the work on the fence, the steps of the machines. was: how much of each is covered already, worked out once. */
    around(Z, r, skip = null) { const L = []; for (const list of [lined(), last, fresh]) for (const q of list) if (q !== skip && q.key !== (skip || 0) && !q.line && !q.moving && (q.area ? outside(q.area, Z.x, Z.z) < r + 2 : near(Z, q.zone, r + 13))) L.push(q); L.was = new Map(); return L; },
    /** The nearest place where it fits, its middle at x, z if that does. turn: a wheelbarrow may be turned, so he can stand behind it. */
    find(w, x, z, h = 0, turn = false) {
      const kind = kindOf(w), at = (u, v, a) => ({ kind, zone: { ...lay(w, 0, 0, a), x: u, z: v } }), ends = (o) => { const [[a, b], [c, d]] = endsOf(o.zone), n = Math.ceil(hypot(c - a, d - b)) + 1; for (let i = 0; i <= n; i++) if (!world.free(a + (c - a) * i / n, b + (d - b) * i / n, 0.2)) return false; return true; }, /* never through a wall or a fence */ T = turn && (w.tool === 'mixbarrow' || w.t === 'barrow') ? [0, 1, -1, 2, -2, 3, -3, 4].map((i) => h + i * PI / 4) : [h];
      const mine = (w.tool === 'mixbarrow' || w.t === 'barrow') && hypot(x - st.x, z - st.z) < 9 && !!world.cross; /* the wheelbarrow he lets go of stays on his side */ const good = (u, v, strict) => { if (mine && world.cross(st.x, st.z, u, v)) return null; for (const a of T) { const o = at(u, v, a); if ((!strict || ends(o)) && (T.length < 2 || !strict || [2.2, 3.1, 3.9, 4.6].every((k) => open(u + sin(a) * k, v + cos(a) * k))) && G.fits(o, null, A)) return [u, v, a]; } return null; }, A = G.around(at(x, z, h).zone, 14);
      const a0 = Math.atan2(st.x - x, st.z - z); for (const strict of [true, false]) for (let r = 0; r <= (strict && !turn ? 4 : 14); r += r < 1 ? 0.25 : r < 3 ? 0.4 : 0.7) for (let i = 0, n = r ? Math.ceil(r * 4) + 7 : 1; i < n; i++) { const a = a0 + (i & 1 ? 1 : -1) * ((i + 1) >> 1) / n * PI * 2, g = good(x + sin(a) * r, z + cos(a) * r, strict); if (g) return g; } return [x, z, h];      // the side toward him first
    },
    /** [x, z, h] for its own zero point, x and z being where it was wanted. at: x, z is that zero point already, not its middle. only: just asking. The answer knows its outline (.zone) and where it was wanted (.from). */
    fit(w, x, z, h = 0, turn = false, only = false, at = turn) {
      const o = at ? lay(w, x, z, h) : { x, z }, [u, v, a] = G.find(w, o.x, o.z, h, turn), p = [...middle(w, u, v, a), a]; p.zone = lay(w, p[0], p[1], a); p.from = middle(w, o.x, o.z, a); if (!only) fresh.push({ kind: kindOf(w), zone: p.zone }); return p;
    },
    /** What was thrown, kicked or knocked over and now lies still on top of something else, or in the way of a machine's step: it slides off, as far as it takes and no further. Whatever did not move stays where it is, and what was only bumped waits for what bumped it to go first. Only where the yard is played (not on the friend's screen). */
    rest(dt) {
      const M = mh(); if (!M || M.M?.remote) return; let L = null; for (const id of moved.keys()) if (!M.things.has(id)) moved.delete(id);
      for (const t of M.things.values()) {
        if (!t.K.hold || t.kind === 'toolbox' || !t.body) continue; let s = moved.get(t.id); if (!s) moved.set(t.id, s = { x: t.cur[0], z: t.cur[2], still: 9, tries: 0, to: null, t: 0 });
        if (t.held || t.gone || t.data.pusher || t.data.loose || t.kinematic) { s.still = 0; s.tries = 0; if (s.to) { s.to = null; hits(t, true); } continue; } const [x, , z] = t.cur;
        if (s.to) { s.t += dt; const dx = s.to[0] - x, dz = s.to[1] - z, d = hypot(dx, dz), v = min(2.4, 0.5 + d * 3, s.t * 8); if (d < 0.05 || s.t > 2.5) { s.to = null; s.still = 0; hits(t, true); s.x = x; s.z = z; t.body.setLinvel({ x: 0, y: 0, z: 0 }, true); continue; } const y = t.body.linvel().y; t.body.setLinvel({ x: dx / d * v, y: min(y, 0.2), z: dz / d * v }, true); t.body.setAngvel({ x: 0, y: 0, z: 0 }, true); continue; }
        if (hypot(x - s.x, z - s.z) > 1) s.tries = 0; const v = t.awake ? hypot(t.vel[0], t.vel[1], t.vel[2]) : 0; if (v > 0.25) { s.still = 0; s.fast = max(s.fast || 0, v); continue; } if (s.still >= 9) continue; const wait = hypot(x - s.x, z - s.z) > 1 || s.fast > 3 ? 0.4 : 1.5; s.still += dt; if (s.still < wait) continue; s.still = 9; s.fast = 0; s.x = x; s.z = z; if (s.tries >= 3 || abs(t.cur[1] - M.ground(x, z)) > 3) continue;
        L ||= G.all(); const o = L.find((q) => q.key === `mh:${t.id}` || q.key === `pile:${q.k}:m${t.id}`); if (!o || G.fits(o, o.key)) continue; const p = slideTo(o); if (!p) continue; s.tries++; s.t = 0; hits(t, false); s.to = [x + p[0] - o.zone.x, z + p[1] - o.zone.z];
      }
    },
    /** What is here? For the mark that shows the way (play/whereto.js). */
    nearTo(x, z) { let b = null, bd = 7; for (const o of last) { if (o.line) continue; const d = o.area ? outside(o.area, x, z) + 0.5 : hypot(o.x - x, o.z - z); if (d < bd) { bd = d; b = o; } } return b; },
  };
  /** While it slides it doesn't take along what it lies on: 2 is the other loose things (GRP.LOOSE of mayhem/world.js). */
  function hits(t, on) { for (const c of t.cols || []) { const g = c.collisionGroups(); c.setCollisionGroups(on ? g | 2 : g & ~2); } }
  /** The nearest place for a thing that lies here already, within 5 ft. */
  function slideTo(o) { const A = G.around(o.zone, 5, o.key); for (let r = 0.2; r < 5; r += 0.2) for (let i = 0, n = Math.ceil(r * 5) + 7; i < n; i++) { const a = i / n * PI * 2, x = o.zone.x + sin(a) * r, z = o.zone.z + cos(a) * r; if (G.fits({ kind: o.kind, zone: { ...o.zone, x, z } }, o.key, A)) return [x, z]; } return null; }
  return G;
}

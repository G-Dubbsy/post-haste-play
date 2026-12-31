// play/gear.js: what the skid steer and the mini excavator wear, and where every piece lies that is on neither: the forks and the auger of the skid steer, the auger of the mini excavator, and the post pounder, which goes on both.
//
//   const gear = makeGear({ loader, ex, trailer, me, scene, world, duo, onDeck })      made by play/haul.js; one of them, on every page. loader or ex may be null
//   gear.pieces            every piece: { k, name, kind, x, z, h, y, side, where }. k: forks, auger, exauger, pounder. kind (the pounder): the machine whose shape it has, ex or loader, or ''. x, z, h: its back plate and which way it points. where: grass, deck, loader or ex (that machine wears it), gone (not his, or not here)
//   gear.wearer()          the machine with the pounder on, or null
//   gear.start(m)          the yard begins with the pounder already on this machine: the pages that play by themselves, and the checks. What it wore lies beside it
//   gear.place(k, where)   put a piece somewhere without anybody hooking it up: { x, z, h } on the grass, 'deck', 'gone'. For the pounder also kind: 'ex' or 'loader'. start and place are the host's: a friend's page hears it
//   gear.tell(fence)       fence.rig of this yard reads its place from here (fence/model.js rigRecord)      gear.atShop   (x, z) => true at the shop; Career sets it
//   gear.step(dt, input)   every step, before the load looks at the keys      gear.draw(dt)   after the machines are drawn
//   gear.swap(k, m)        piece k onto machine m, what m wore lies where k lay. Left out: the one ahead and nearest      gear.hint(K), gear.choices()     the bottom line in the seat, and what can be pointed at on foot
//   gear.onOff             (m, x, z) => {}: the pounder comes off m, its cup was over x, z. On the host only, set by whoever looks after the post in it
//   gear.pack(), gear.heard(text)    over the link: the host keeps it, a friend asks (duo.ask('haul', { at: k, am: m.kind })), the host looks again (remote), and everybody sees the same swap
//   gear.ride(on, m)       the trailer takes the machine's own other pieces along, or they go back on the ground beside it      gear.own(on)   the company has an auger for the skid steer, or not      gear.settle(), gear.follow(on)   where the machine went
//
// Drive up to a piece on the ground or on the trailer, or stand at it with the machine close by: one press, and it changes places with what the machine wears. A machine always wears something.
// Anybody may do it, however many there are: the seat goes first, and nothing is swapped under somebody who is digging, or with a post half in the ground.
import * as THREE from 'three';
import { emit } from '../shared/bus.js';
import { E as EP, mine as myE } from '../shared/press.js';
import { makePounder, topOf, halfIn, standing, hungIn, longOf, HANG } from './poundview.js';

const { hypot, abs, sin, cos, min, max, atan2, PI } = Math, r2 = (v) => Math.round(v * 100) / 100, ease = (t) => t * t * (3 - 2 * t);
const SOON = 16, NEAR = 6.6, DECK = 12.5, FOOT = 10, BY = 9, TIME = 1.5, DOWN = 0.45, KEYS = ['forks', 'auger', 'exauger', 'pounder'], WORE = ['forks', 'auger', 'pounder'], KINDS = ['', 'loader', 'ex'], PLACE = /^([gd]|-?[\d.]+(e-?\d+)?,-?[\d.]+(e-?\d+)?,-?[\d.]+(e-?\d+)?)?$/;      // feet from the plate to the attachment: from the seat, up on the trailer, for somebody on foot, and how near he has to stand. How long it takes, and the part of it the arms go down in
const FITS = { loader: ['forks', 'auger', 'pounder'], ex: ['exauger', 'pounder'] }, NAME = { forks: 'forks', auger: 'auger', exauger: 'auger', pounder: 'post pounder' };
/** Half sizes on the grass and how far ahead of its back plate its middle is. */
const SIZE = { forks: [2.2, 2.4, 2.3, 1.3], auger: [2.2, 2.4, 2.3, 1.3], exauger: [0.7, 2.7, 2, 1.3], loader: [2, 1.2, 1.1, 3.6], ex: [0.8, 1.6, 1.2, 3.4] };
/** Feet over another piece's post before the cup goes up out of its way, over its top by so much, and faster than this it only passes over one. */
const CLEAR = 5, OVER = 0.35, PASS = 2.5, FAR = 200;

export function makeGear({ loader, ex = null, trailer, me, scene, world, duo = null, onDeck = () => false }) {
  const G = loader?.gear, MINE = loader ? ['forks', 'auger'] : [], st = me.state, guest = !!duo && !duo.boss, rigs = [loader, ex].filter(Boolean), P = Object.fromEntries(KEYS.map((k) => [k, { x: 0, z: 0, h: 0, deck: false, gone: k === 'pounder' || (k === 'exauger' ? !ex : !loader), kind: '', in: false, solid: { x: 0, z: 0, hx: 2.2, hz: 2.4, rot: 0, top: 1.3, tag: 'gear', light: true } }]));
  const anims = {}, moved = { loader: true, ex: true }, shapes = {}; let first = true, F = null, exAt = null;
  const worn1 = (m) => (m.pounds ? 'pounder' : m === ex ? 'exauger' : m.tool), wearer = () => (loader?.pounds ? loader : ex?.pounds ? ex : null), worn = (k) => (k === 'pounder' ? wearer() : rigs.find((m) => worn1(m) === k) || null), loose = (k) => !P[k].gone && !worn(k), takes = (k) => rigs.filter((m) => FITS[m.kind].includes(k)), own = (k) => (k === 'exauger' ? ex : loader), other = (k) => (k === 'auger' ? 'forks' : 'auger'), are = (k) => (k === 'forks' ? 'are' : 'is');
  /** The pounder has a shape for each machine: that of the one that wore it last. */ const kindOf = () => P.pounder.kind || (ex ? 'ex' : 'loader'), shape = (kind = kindOf()) => (shapes[kind] ||= makePounder(kind)), pic = (k) => (k === 'pounder' ? shape().g : k === 'exauger' ? ex.gear.auger : G[k]);
  /** Where a piece rides on the deck, ahead of the machine, clear of what the machine wears and of the others: feet from the trailer's middle, how high over the deck, how it is turned, and lying across it or not. The forks point back, and what else there is stands on them. */
  function slot(k) {
    const up = loose('forks') && P.forks.deck ? 0.2 : 0; if (k === 'forks') return { lx: 0, lz: -8.2, y: 0, h: PI, side: 0 }; if (k === 'exauger') return { lx: -2.2, lz: -3.8, y: 0, h: 0, side: 0 }; if (k === 'auger') return { lx: 0, lz: loader.tool === 'pounder' ? -5.6 : -7, y: up, h: 0, side: 1 };
    if (ex && onDeck(ex)) return kindOf() === 'ex' ? { lx: -1.9, lz: -4.5, y: 0, h: 0, side: 0 } : { lx: -0.8, lz: -6, y: 0, h: PI / 2, side: 0 };
    return loader?.tool === 'forks' ? { lx: 0, lz: -3.3, y: onDeck(loader) ? 0.5 : 0, h: 0, side: 0 } : { lx: 0, lz: kindOf() === 'ex' ? -5.3 : -5.95, y: up, h: 0, side: 0 };
  }
  /** Where a piece is that is off its machine: the middle of its back plate, which way it points, how high, and lying on its side or not. */
  const spot = (k) => { const o = P[k]; if (!o.deck) return { x: o.x, z: o.z, h: o.h, y: world?.y ? world.y(o.x, o.z) : 0, side: 0 }; const S = slot(k), p = trailer.at(S.lx, S.lz); return { x: p.x, z: p.z, h: trailer.state.heading + S.h, y: trailer.deckY + (trailer.obj.position.y || 0) + S.y, side: S.side }; };
  const sizeOf = (k) => SIZE[k === 'pounder' ? kindOf() : k], middle = (k, p = spot(k)) => { const l = p.side ? 0.6 : sizeOf(k)[2]; return { x: p.x - sin(p.h) * l, z: p.z - cos(p.h) * l }; };
  /** What lies on the grass is solid. */
  function wall() { for (const k of KEYS) { const o = P[k]; if (o.in) { world.remove(o.solid); o.in = false; } if (o.deck || !loose(k)) continue; const p = spot(k), m = middle(k, p), [hx, hz, , top] = sizeOf(k); Object.assign(o.solid, { x: m.x, z: m.z, rot: p.h, hx, hz, top }); world.add(o.solid); o.in = true; } }
  /** On the ground beside the machine it belongs to, wherever there is room. */
  function lay(k, by = own(k)) { const m = by.state, l = sizeOf(k)[2]; let p = null; for (const [x, z] of [[7.4, -2], [-7.4, -2], [7.4, 3], [-7.4, 3], [0, -14], [11, 0], [-11, 0], [0, 12]]) { const q = by.at(x, z); if (world.free(q.x - sin(m.heading) * l, q.z - cos(m.heading) * l, 2.6, by.solid)) { p = q; break; } } p ||= by.at(7.4, -2); Object.assign(P[k], { x: p.x, z: p.z, h: m.heading, deck: false }); wall(); }
  /** All of the skid steer's own that lies about. */ const beside = () => { for (const k of MINE) if (loose(k)) lay(k); };
  /** The picture of what a machine wears hangs on it. */
  function attach(m) { const k = worn1(m), on = m === loader ? G.carriage : ex.gear.obj, g = pic(k); m.piece = k === 'pounder' ? shape() : null; if (g.parent !== on) { on.add(g); if (m === loader) { g.position.set(0, 0, 0); g.quaternion.identity(); } } g.visible = true; }
  const off = (k) => { const g = pic(k); if (g.parent !== scene) scene.add(g); return g; };
  /** This machine wears k now, at once. */
  function put(m, k) { const was = worn1(m); delete anims[m.kind]; if (was !== k) off(was); m.piece = null; if (k === 'pounder') setKind(m.kind); m.wear(k === 'exauger' ? 'auger' : k); attach(m); }
  function setKind(kind) { if (P.pounder.kind === kind) return; const g = shapes[P.pounder.kind]?.g; P.pounder.kind = kind; if (g) g.visible = false; }
  /** What a machine wears when it has nothing special on. */ const plain = (m) => put(m, m === loader ? 'forks' : 'exauger');
  const gap = (m, k) => { const p = spot(k), q = m === loader && !m.pounds ? loader.at(0, loader.heel()) : m.hook(); return hypot(p.x - q.x, p.z - q.z); };
  /** Ahead of the machine, not behind it. */
  const ahead = (m, k) => { const c = middle(k), s = m.state; return cos(atan2(-(c.x - s.x), -(c.z - s.z)) - (m.face?.() ?? s.heading)) > (P[k].deck ? 0.93 : 0.35); };      // on the trailer he has to face it: the truck's bundles are right beside it, and E takes those too
  const going = (k) => rigs.some((m) => anims[m.kind] && (anims[m.kind].k === k || anims[m.kind].old === k));
  /** Nothing is changed while it digs or pounds, or with a post half in the ground under the cup. */
  const pinned = (m) => m.still || m.bit.depth > 0.05 || (m.pounds && !!halfIn(F, m.cup.x, m.cup.z)), ready = (m) => !!m && !anims[m.kind] && m.obj.visible && !pinned(m), can = (m, k) => ready(m) && loose(k) && !going(k) && (!P[k].deck || abs(trailer.state.speed) < 0.5);
  /** The piece this machine would get: of those near enough the nearest. */
  const best = (m, far, look) => { let b = null, bd = 1e9; for (const k of FITS[m.kind]) if (can(m, k) && (!look || ahead(m, k))) { const d = gap(m, k); if (d < (P[k].deck ? DECK : far) && d < bd) { bd = d; b = k; } } return b; };
  /** From the seat. moved: not just swapped, he has driven somewhere since: before that E gets him off. */
  const seat = () => { const m = me.on; return rigs.includes(m) && !me.hopping && ready(m) && moved[m.kind] && abs(m.state.speed) < 5 ? best(m, NEAR, true) : null; };
  /** The post pounder lies right ahead of him and he drives too fast to hook it up. */
  const fast = () => { const m = me.on; return rigs.includes(m) && !me.hopping && moved[m.kind] && m.state.speed >= 5 && can(m, 'pounder') && !P.pounder.deck && ahead(m, 'pounder') && gap(m, 'pounder') < SOON; };
  /** On his feet: the machine this piece goes on from here, the nearest one nobody sits on. */
  const foot = (k, far = FOOT) => { let b = null, bd = far; if (me.on) return null; for (const m of takes(k)) if (!m.taken && !m.ride?.() && can(m, k)) { const d = gap(m, k); if (d < bd) { bd = d; b = m; } } return b; };
  /** He stands by the piece, or by a machine that takes it. Anywhere else E is not for this. */
  const near = (k) => { const c = middle(k), d = (x, z) => hypot(x - st.x, z - st.z); return st.mode === 'walk' && min(d(c.x, c.z), ...takes(k).filter((m) => m.obj.visible).map((m) => d(m.state.x, m.state.z))) < BY; };
  const aimed = () => { const q = EP.on && String(EP.key || '').startsWith('hitch:') ? EP.key.slice(6) : ''; if (q) return P[q] && loose(q) ? q : null; let b = null, bd = 1e9; for (const k of KEYS) if (loose(k) && near(k)) { const m = foot(k), d = m ? gap(m, k) : 99; if (d < bd) { bd = d; b = k; } } return b; };
  /** The machine this piece would go on from here has a post half in the ground: that one first. */ const half = (m) => m.pounds && m.obj.visible && !anims[m.kind] && !!halfIn(F, m.cup.x, m.cup.z), FINISH = 'Finish the post in the pounder first', first1 = (k) => !foot(k) && takes(k).some((m) => half(m) && gap(m, k) < FOOT);
  const note = (text) => emit('digNote', { text, who: 'you' });
  function swap(k = null, m = null) {
    if (!k) { m ||= rigs.includes(me.on) ? me.on : null; k = m ? best(m, NEAR, true) : aimed(); } if (k && !m) m = foot(k); if (!k || !m || !can(m, k)) return false; if (m.forks?.load) { note('Set the bundle down first'); return false; }
    if (guest) { duo.ask('haul', { at: k, am: m.kind }); return true; } go(m, k); return true;
  }
  /** The two change places. The one that comes off goes where the other one lay; on the trailer each has its own place. */
  function go(m, k) {
    const old = worn1(m), from = spot(k), { x, z, h, deck } = P[k], c = m.cup, kind = kindOf(); if (c && !guest) gear.onOff?.(m, c.x, c.z); anims[m.kind] = { t: 0, m, k, old, from, kind }; m.wear(k === 'exauger' ? 'auger' : k, true); m.piece = null; if (k === 'pounder') P.pounder.kind = m.kind; m.hold = 0.1; moved[m.kind] = false; Object.assign(P[old], { x, z, h, deck }); off(old); wall(); emit('forks', { who: m.kind, up: false, x: m.state.x, y: 3, z: m.state.z });
  }
  /** How a piece rests at p: into V and Q. low: what it has to be lifted so it does not sink in. */
  const V = new THREE.Vector3(), Q = new THREE.Quaternion(), V2 = new THREE.Vector3(), Q2 = new THREE.Quaternion(), EU = new THREE.Euler(0, 0, 0, 'YXZ');
  function rest(k, p, kind, v, q) { const lie = k === 'exauger'; v.set(p.x, p.y + (lie ? 0.6 : k === 'pounder' && kind === 'ex' ? 0.72 : 0), p.z); q.setFromEuler(EU.set(lie ? PI / 2 : 0, p.h, 0, 'YXZ')); }
  /** The skid steer's auger has its own hinge: 0 hangs plumb, 1 lies flat ahead of the plate or, side, across it. */
  const fold = (k, f, side) => { if (k === 'auger') G.fold(f, side); };
  /** The cup of the pounder follows the post by itself: on the end of the one that goes in, clear of the grass with one hanging in it, out of the way of what stands there, else low. Every page works that out from the fence. */
  function carry(m) {
    m.cupOn ||= (x, z) => { const p = abs(m.state.speed) < PASS || m.still ? halfIn(F, x, z) : null; if (!p) return null; const t = topOf(F, p); if (world?.y) t.y += world.y(t.x, t.z); return t; };
    const c = m.cup, h = m.hold > 0 ? null : hungIn(F), y = standing(F, c.x, c.z, CLEAR), w = max(h ? longOf(F, h) + HANG : 0, y ? y + OVER : 0); m.cupWant = w || null;
  }
  /** What fence.rig is read from. */
  const R = { m: null, kind: '', x: 0, z: -9999, h: 0, v: 0, on: false, aboard: true }, home = (x, z) => !!gear.atShop?.(x, z);
  function where() {
    const m = wearer(); R.m = m; R.v = 0; R.on = false;
    if (m) { const s = m.state; R.kind = m.kind; R.x = s.x; R.z = s.z; R.h = s.heading; R.v = abs(s.speed) / 60; R.on = me.on === m || !!duo?.mates?.some((q) => q.machine === m); R.aboard = !!m.ride?.() || onDeck(m) || home(s.x, s.z); return R; }
    const o = P.pounder; R.kind = o.kind; if (o.gone) return Object.assign(R, { x: 0, z: -9999, h: 0, aboard: true }); const p = spot('pounder'); R.x = p.x; R.z = p.z; R.h = p.h; R.aboard = o.deck || home(p.x, p.z); return R;
  }
  /** What has no place yet lies beside its machine. */
  const once = () => { if (!first) return; first = false; for (const k of KEYS) if (k !== 'pounder' && loose(k) && !P[k].x && !P[k].z && !P[k].deck) lay(k); };
  const mineOf = (m) => FITS[m.kind].filter((k) => k !== 'pounder'), farFrom = (k, m) => hypot(P[k].x - m.state.x, P[k].z - m.state.z) > 60;
  const gear = {
    get on() { return loader?.tool; }, get off() { if (!loader || loader.pounds) return null; const k = other(loader.tool); return P[k].gone ? null : { ...spot(k), k, deck: P[k].deck }; }, get busy() { return !!(anims.loader || anims.ex); }, swap, beside,
    get pieces() { return KEYS.map((k) => { const m = worn(k), o = P[k], p = m ? { ...m.at(...(m === loader ? [0, loader.heel()] : [0.55, -8.2])), h: m.state.heading, y: 0, side: 0 } : spot(k); return { k, name: NAME[k], kind: k === 'pounder' ? (m?.kind || o.kind) : '', x: p.x, z: p.z, h: p.h, y: p.y, side: p.side, where: m ? m.kind : o.gone ? 'gone' : o.deck ? 'deck' : 'grass' }; }); },
    wearer, atShop: null, onOff: null, tell(fence) { F = fence || null; if (fence?.rig) fence.rigAt = where; },
    /** The picture of a piece, for checks and page scripts. */ pic,
    start(m) {
      if (guest || !m?.wear || !rigs.includes(m)) return false; const w = wearer(); if (w === m) return true; if (w) plain(w); const old = worn1(m);
      Object.assign(P.pounder, { gone: false, deck: false }); put(m, 'pounder'); lay(old, m); once(); return true;
    },
    place(k, to) {
      const o = P[k]; if (guest || !o || !to) return false; const m = worn(k); if (m) { if (k !== 'pounder') return false; plain(m); }
      o.gone = to === 'gone'; o.deck = to === 'deck'; if (k === 'pounder') { if (to.kind) setKind(to.kind); else if (!o.kind) setKind(kindOf()); } if (typeof to === 'object') Object.assign(o, { x: to.x, z: to.z, h: to.h || 0 }); wall(); return true;
    },
    /** Friend n asks for piece k on a machine (host). Is it still free, and is nobody else on that machine? */
    remote(v, n = 1) {
      const m = rigs.find((q) => q.kind === v?.am), k = v?.at; if (!m || !FITS[m.kind].includes(k) || !can(m, k) || m.forks?.load || m.ride?.()) return; const who = me.on === m ? 0 : duo?.mates?.find((q) => q.machine === m)?.n ?? n; if (who !== n || gap(m, k) > (P[k].deck ? DECK : FOOT) + 3) return; go(m, k);
    },
    step(dt, input) {
      once(); if (ex && !guest) { const s = ex.state; if (exAt && hypot(s.x - exAt[0], s.z - exAt[1]) > FAR && loose('exauger') && !P.exauger.deck && farFrom('exauger', ex)) lay('exauger'); exAt = [s.x, s.z]; }      // set down somewhere else altogether (the shop, out of sight): its auger comes along
      for (const m of rigs) {
        const a = anims[m.kind]; if (a) { a.t += dt; m.hold = 0.1; if (a.t > TIME) { delete anims[m.kind]; m.hold = 0; attach(m); const p = m.hook(); emit('clang', { who: m.kind, what: 'gear', x: p.x, y: 1, z: p.z, q: 0.8 }); if (hypot(st.x - p.x, st.z - p.z) < 60) note(`The ${NAME[a.k]} ${are(a.k)} on`); } }
        else if (!moved[m.kind] && (me.on !== m || !FITS[m.kind].some((k) => loose(k) && gap(m, k) < (P[k].deck ? DECK : NEAR) + 1.5))) moved[m.kind] = true;
        if (m.pounds) carry(m);
      }
      if (!input?.use.pressed) return; const k = seat(); if (k) { input.use.pressed = false; swap(k, me.on); return; } if (me.on || me.hopping || !gear.choices().length || !myE(EP.on && String(EP.key || '').startsWith('hitch:') ? EP.key : 'hitch')) return;
      const q = aimed(); if (!q || !near(q)) return; const m = foot(q); input.use.pressed = false; if (m) swap(q, m); else note(first1(q) ? FINISH : `Drive the ${takes(q).filter((o) => o.obj.visible).map((o) => o.name).join(' or the ') || 'machine'} up to it first`);
    },
    draw() {
      for (const k of KEYS) { if (going(k) || (k === 'exauger' ? !ex : k !== 'pounder' && !loader) || (k === 'pounder' && P[k].gone && !shapes[P[k].kind])) continue; const m = worn(k), g = pic(k); if (m) { attach(m); continue; } g.visible = !P[k].gone; if (P[k].gone) { off(k); continue; } off(k); const p = spot(k); rest(k, p, kindOf(), g.position, g.quaternion); fold(k, 1, p.side); if (k === 'pounder' && shape().link) shape().link.visible = false; }
      // they pass each other: the new one along the ground onto the machine, the old one up and over to where the new one lay
      for (const m of rigs) {
        const a = anims[m.kind]; if (!a) continue; const u = min(1, a.t / TIME), w = ease(max(0, (u - DOWN) / (1 - DOWN))), old = off(a.old), p = spot(a.old);
        const kind = a.k === 'pounder' && u < DOWN ? a.kind : kindOf(), g = a.k === 'pounder' ? shape(kind).g : pic(a.k); if (a.k === 'pounder') { for (const q in shapes) shapes[q].g.visible = q === kind; if (shape(kind).link) shape(kind).link.visible = false; } if (g.parent !== scene) scene.add(g); g.visible = old.visible = true;
        m.grip(a.k, V, Q); rest(a.k, a.from, kind, V2, Q2); g.position.copy(V2).lerp(V, w); g.quaternion.copy(Q2).slerp(Q, w); fold(a.k, 1, a.from.side * (1 - w));
        m.grip(a.old, V, Q); rest(a.old, p, kindOf(), V2, Q2); old.position.copy(V).lerp(V2, w); old.position.y += sin(w * PI) * 2.6; old.quaternion.copy(Q).slerp(Q2, w); fold(a.old, max(ease(min(1, u / DOWN)), 0), p.side * w); if (a.old === 'pounder' && shape().link) shape().link.visible = false;
      }
    },
    hint(K) { if (anims[me.on?.kind] && rigs.includes(me.on)) return { h: 'Hooking up', loud: false }; const k = seat(); if (!k && fast()) return { h: 'Slow down to hook up the post pounder', loud: true }; return k ? { h: K('E', `Hook up the ${NAME[k]}, lay down the ${NAME[worn1(me.on)]}`), loud: true } : null; },
    choices() {
      const L = []; if (me.on) return L; for (const k of KEYS) { if (!loose(k) || going(k)) continue; const free = takes(k).filter((m) => (ready(m) || half(m)) && !m.taken && !m.ride?.()); if (!free.length) continue; const m = foot(k), p = spot(k), c = middle(k, p), deck = P[k].deck; if (!EP.point && !m) continue;
        L.push({ key: `hitch:${k}`, x: c.x, z: c.z, y: deck ? 4.4 : k === 'pounder' ? 4.6 : 2.6, h: p.h, long: deck ? 0 : sizeOf(k)[1], r: 2, w: -1, say: m ? `Hook up the ${NAME[k]}${k === 'pounder' && takes(k).length > 1 ? ` on the ${m.name}` : ''}` : first1(k) ? FINISH : k === 'pounder' ? 'The post pounder' : `The ${own(k).name}'s ${NAME[k]}`, obj: pic(k) }); }
      return L;
    },
    /** The skid steer was put somewhere else (the shop's place for it): its other pieces lie beside it there. The mini excavator's too, when it is far away from them. */
    settle() { for (const k of MINE) if (loose(k) && !P[k].deck) { first = false; lay(k); } if (ex && loose('exauger') && !P.exauger.deck && farFrom('exauger', ex)) lay('exauger'); },
    /** Off to another Project: a machine's own pieces are not left behind. on: the skid steer is on the trailer. */
    follow(on) { if (ex && loose('exauger')) { if (onDeck(ex)) gear.ride(true, ex); else if (!P.exauger.deck && farFrom('exauger', ex)) lay('exauger'); } if (on) return gear.ride(true); for (const k of MINE) if (loose(k) && !P[k].deck && farFrom(k, loader)) lay(k); },
    /** The trailer has machine m on it: its own other pieces ride along at the front of the deck. Never the post pounder: that goes nowhere by itself. */
    ride(on, m = loader) { if (!m) return; for (const k of mineOf(m)) if (loose(k)) { if (on) P[k].deck = true; else if (P[k].deck) lay(k); } wall(); },
    /** He has an auger for the skid steer, or not. */
    own(on) { const A = P.auger; if (!loader || A.gone === !on) return; A.gone = !on; if (A.gone && loader.tool === 'auger' && !(loader.bit.depth > 0.05)) plain(loader); if (anims.loader && (anims.loader.k === 'auger' || anims.loader.old === 'auger')) { delete anims.loader; attach(loader); } if (loose('auger') && !A.deck) lay('auger'); else wall(); },
    /** What both machines wear, the pounder's shape, and each piece: nothing (worn), g (not here), d (on the deck) or its place. */
    pack: () => [WORE.indexOf(loader?.wears), WORE.indexOf(ex?.wears), KINDS.indexOf(P.pounder.kind), ...KEYS.map((k) => { const o = P[k]; return worn(k) ? '' : o.gone ? 'g' : o.deck ? 'd' : [r2(o.x), r2(o.z), r2(o.h)].join(); })].join('|'),
    /** An unknown form is not read at all. */
    heard(t) {
      const q = String(t || '').split('|'); if (!t || t === gear.was || q.length !== 3 + KEYS.length || q.slice(3).some((v) => !PLACE.test(v))) return; const had = gear.was !== undefined, tells = [[loader, WORE[q[0]]], [ex, WORE[q[1]] === 'auger' ? 'exauger' : WORE[q[1]]]]; gear.was = t; first = false;
      for (const [m, k] of tells) if (m && k && k !== worn1(m)) { if (had && loose(k) && !anims[m.kind] && !going(k) && gap(m, k) < DECK + 6) go(m, k); else { const o = k === 'pounder' && wearer(); if (o && o !== m) plain(o); P[k].gone = false; put(m, k); } }
      if (KINDS[q[2]]) setKind(KINDS[q[2]]); KEYS.forEach((k, i) => { const v = q[3 + i], o = P[k]; o.gone = v === 'g'; o.deck = v === 'd'; if (v && !o.gone && !o.deck) [o.x, o.z, o.h] = v.split(',').map(Number); }); wall();
    },
    onDeck,
  };
  for (const m of rigs) attach(m); for (const k of MINE) if (k !== loader.tool) off(k); return gear;
}

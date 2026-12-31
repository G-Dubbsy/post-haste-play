// play/haul.js — round H, "Haul it": the trailer behind the truck, the machine chained on it, the ramps.
//
//   const haul = makeHaul({ S, truck, auger, world, surface, yard, me });
//   haul.step(input)    fixed step, before yard.step: E at the back of the trailer drops the ramps
//   haul.hint(K)        { h, mark, loud } for the HUD, or null
// The machine rides chained down (auger.ride) until the ramps drop. Then it is just a machine on a deck: take it off,
// or drive it off the side (2 ft drop, a thump and a bill). Never stuck: the deck and ramps only lift it, never hold it.
import { boarding, stepOn, passengerOf } from '../actors/aboard.js';
import { TRUCK } from './tempload.js';
import { makeTrailer } from '../actors/trailer.js';
import { emit } from '../shared/bus.js';
import { E as EP, mine as myE } from '../shared/press.js';
import { makeDrive } from './drive.js';
import { DRIVE, TRUCKS as PRICED } from './prices.js';
import { makeLoad, clearForks } from './load.js';
import { makeShed } from './shed.js';
import { makeGear } from './gear.js';
import { pileOn } from './armful.js';
import { makeCargo } from './cargo.js';
import { needs } from './spots.js';
import { makeWinch } from './winch.js';
import { byMachine } from '../fence/driven.js';

/** Seconds more on the medal clock for every post he has to set in the pounder: alone, with armfuls, it takes about 7. */
const LOADS = 8;

const { hypot, abs } = Math, KIND = { posts: 'posts', bag: 'concrete', sticks: 'pipe', mesh: 'mesh', gate: 'gate', fposts: 'posts', tposts: 'pipe', fmesh: 'mesh', frails: 'panel', tfeet: 'posts', tbag: 'concrete', tbrace: 'pipe', tbucket: 'mesh' };
export function makeHaul({ S, place: lay = null, truck, auger, loader = null, ex = null, world, surface, yard, me, scene, route = null, duo = null, career = false, tow = 'crew' }) {      // career: any machine rides the trailer, or none (play/careerplay.js)
  const trailer = makeTrailer({ truck, world, surface, id: tow }), seat = { lx: 0, lz: 2.4, dh: 0 }; let chained = true, riding = true, was = trailer.deckY, sore = 0, told = 0, drove = 0, lastX = 0, lastZ = 0;
  // the trailer moves with the truck, every step and every frame, also when the other player drives it
  const tu = truck.update, td = truck.draw, tf = truck.follow; truck.update = (...a) => { tu(...a); trailer.step(a[0]); }; truck.draw = (...a) => { td(...a); trailer.draw(...a); }; truck.follow = (...a) => { tf(...a); trailer.step(a[0]); };
  const pin = () => { const w = trailer.at(seat.lx, seat.lz); return { x: w.x, z: w.z, heading: trailer.state.heading + seat.dh, speed: trailer.state.speed }; };
  const rigs = [auger, loader, ex].filter(Boolean), SEAT = { auger: { lx: 0, lz: 2.4 }, loader: { lx: 0, lz: 2.8 }, ex: { lx: 0, lz: 2.2 } }, REACH = new Map(rigs.map((m) => [m, m.reach])), onDeck = (m) => !!m && trailer.lift(m.state.x, m.state.z) != null; let cargo = career ? null : auger;      // the machine that goes where the trailer goes
  const lined = (m) => { if (!career || !trailer.rampsDown) return false; const l = trailer.local(m.state.x, m.state.z); return abs(l.lx) < 2.2 && l.lz > 0 && l.lz < trailer.spec.end + 6.5 && abs(Math.sin(m.state.heading - trailer.state.heading)) < 0.35; };      // square behind the ramps: long forks reach over the deck before the tracks are on the ramps
  for (const m of career ? rigs : [auger]) { m.lift = (x, z) => { const l = trailer.lift(x, z); return l == null ? null : l + (world.hill?.(x, z) ? trailer.floor(x, z) : 0); }; m.over = (s) => s.tow && (trailer.lift(m.state.x, m.state.z) != null || lined(m)); m.ride = () => (riding && m === cargo ? pin() : null); }
  if (career) { chained = riding = false; was = null; } else { auger.taken = true; const p = pin(); auger.place(p.x, p.z, p.heading); }
  const loaded = () => { if (yard.fence.spec.temp || yard.fence.spec.farm) return { rolls: 0, gate: 0 }; const f = yard.fence, mesh = f.runs.filter((r) => !r.gate).reduce((a, r) => a + r.len, 0); return { rolls: Math.min(6, Math.ceil(mesh / 50)), gate: f.runs.filter((r) => r.gate).length }; };
  const goods = makeCargo({ truck, trailer }), aboard = () => { const n = needs(yard.fence).total; if (yard.fence.spec.temp) Object.assign(TRUCK, n); goods.show(yard.fence.spec, n); };      // the same load with the kit's models, once they are in
  trailer.load(loaded()); aboard();
  if (route) { truck.place(route.start.x, route.start.z, route.start.heading); trailer.hookUp(); const p = pin(); auger.place(p.x, p.z, p.heading); me.jump(route.start.x, route.start.z, route.start.heading); me.state.mode = 'truck'; }      // every game starts in the driver's seat, somewhere else in town
  if (yard.fence.spec.temp && !career) { chained = riding = false; was = null; auger.obj.visible = false; auger.place(0, -9999, 0); world.remove(auger.solid); }      // temp fence: no auger and no concrete on the trailer, just panels (play/temp.js)
  // two players: one drives, the other rides. The friend starts in the passenger seat; E at that door gets either of you back in
  const gear = loader || ex ? makeGear({ loader, ex, trailer, me, scene, world, duo, onDeck }) : null; gear?.tell(yard.fence); if (gear) { const last = ex || loader, ld = last.draw; last.draw = (...a) => { ld(...a); gear.draw(a[0]); }; }      // what the skid steer and the mini excavator wear, and what lies about. tell: the yard's fence reads where the post pounder is from here (fence/model.js rigRecord)
  let ride = !!duo && !duo.boss, outT = 0, put = false, seen = false; const guest = ride, st = me.state;
  // which seat is yours beside the driver: 1 the passenger's, then the back of the cab. As many as the truck has (seats in play/prices.js); whoever has no seat left at the start rides in the box
  let place = 1; const SEATS = [[1.5, -1.2], [-1.5, 1.4], [1.5, 1.4], [0, 1.4], [0, -1.2]], DOORS = [[5.2, -1.6], [-5.2, 1.2], [5.2, 1.4], [5.2, 4.4], [-5.2, 4.4]], most = () => (PRICED.find((t) => t.id === truck.id)?.seats || 2) - 1;
  const riders = () => duo?.mates.filter((m) => m.me?.m === 'ride') || [], freeSeat = () => { let p = 1; const L = riders().map((m) => m.me.o || 1); while (L.includes(p)) p++; return p; }, full = () => freeSeat() > most(), boxed = () => place > most();
  const seatAt = () => truck.at(...(boxed() ? [place % 2 ? 1.3 : -1.3, truck.spec.hz * 0.55] : SEATS[place - 1] || SEATS[0])), doorAt = () => truck.at(...(DOORS[place - 1] || DOORS[0])), driverName = () => duo.mates.find((m) => m.machine === truck)?.name || duo.pal.name;
  /** The machine on the trailer, as the host has it (Career). */
  function heard(N) {
    const c = rigs.find((m) => m.kind === N.cg) || null; if (c !== cargo) { if (cargo) { cargo.taken = false; cargo.reach = REACH.get(cargo); } cargo = c; riding = !!c; chained = false; was = null; if (c) Object.assign(seat, SEAT[c.kind], { dh: 0 }); }
    chained = !!cargo && N.hc === 1; if (cargo && !chained && me.on !== cargo && !duo.now.own?.[cargo.kind] /* anybody, not just the host */) cargo.taken = false; if (N.rd !== undefined && N.rd !== ramped) { ramped = N.rd; trailer.ramps(!!N.rd); }
  }
  let ramped = -1;
  const ground = world?.y ? (x, z) => world.y(x, z) : null, SEATED = { get seat() { return passengerOf(truck, place); }, pose: 'drive' }, spotOf = () => { const o = me.person.obj; return { x: o.position.x, z: o.position.z, h: o.rotation.y }; }; let sat = false;      // he is seen getting in and out (actors/aboard.js)
  function getOff(walk = true) { const was = sat; ride = sat = false; me.ride = null; st.mode = 'walk'; if (st.pose === 'ride') st.pose = 'idle'; me.person.obj.visible = true; if (walk) { const d = [doorAt(), truck.at(5.2, 3), truck.at(5.2, -6), truck.at(-5.2, -1.6)].find((q) => world.free(q.x, q.z, 0.9)) || doorAt(); me.jump(d.x, d.z, truck.state.heading); me.person.going = was && hypot(d.x - truck.state.x, d.z - truck.state.z) < 12 ? boarding(truck, { x: d.x, z: d.z, h: st.heading }, -1, ground, SEATED) : null; } emit('door', { x: st.x, y: 3, z: st.z, open: true, q: 0.6 }); }
  const canRide = () => { if (!duo || ride || me.on || me.hopping || st.busy || st.carry || st.mode !== 'walk' || !truck.taken || abs(truck.state.speed) > 4 || full()) return false; place = freeSeat(); const d = doorAt(); return hypot(d.x - st.x, d.z - st.z) < 6.5; };
  // the skid steer: when the other one is driving it you can stand on the forks. A hard turn or a bump throws you off
  let onForks = false, lvl = 0, told2 = 0; const tipD = () => { const p = loader.forks.tip(); return hypot(p.x - st.x, p.z - st.z); };
  const canFork = () => !!loader && loader.tool === 'forks' && loader.taken && !onForks && !ride && !me.on && !me.hopping && !st.busy && !st.carry && st.mode === 'walk' && loader.forks.y < 2.4 && abs(loader.state.speed) < 6 && tipD() < 5.2;
  function hopOff(walk) { onForks = false; me.ride = null; st.mode = 'walk'; st.fly = 0; if (walk) { const t = loader.forks.tip(), h = loader.state.heading, d = [1, -1].map((k) => ({ x: t.x + Math.cos(h) * k * 4.6, z: t.z - Math.sin(h) * k * 4.6 })).find((q) => world.free(q.x, q.z, 0.9)) || t, f = [t.x, t.y, t.z]; me.jump(d.x, d.z, h); me.person.going = stepOn({ x: d.x, z: d.z, h }, -1, () => f, ground); } }
  /** Career: the mini excavator that drives the posts here still stands on the trailer, or at the shop (play/careerplay.js towed). */ const aboard1 = () => career && !!yard.fence.rig?.aboard && yard.fence.posts.some((p) => p.state !== 'set' && byMachine(yard.fence, p)), waits = () => yard.waiting || (cargo === ex && aboard1());
  let drive = makeDrive({ S, route, truck, trailer, me, build: yard.build, scene, most: career ? DRIVE : undefined, seated: career, say: (...a) => H.say(...a), look: (h) => H.look(h) }), first = true;
  const H = {
    trailer, drive, gear, load: null, /** The yard's wheelbarrows with wet concrete, is he pushing one that can stand here, and set it down beside him (mayhem/index.js, set in play/main.js). */ wet: () => [], pushing: () => false, park() {}, /** Concrete on the pallet in the truck's box: what rides on top of it (play/tools.js). */ get pallet() { return goods.pallet; }, say() {}, /** Turn the camera to look this way, at once. */ look() {}, get chained() { return chained; }, get riding() { return riding; },
    /** Once the level is known: the stock, the drop spots, the strip and the helper. */
    attach({ help, calm, scene, level = calm ? 0 : 1, you }) {
      if (H.load) return; lvl = level; H.load = makeLoad({ S, yard, me, truck, trailer, world, scene, help, calm, you, cargo: goods, wet: () => H.wet(), duo: duo ? { boss: duo.boss, ask: (w, v) => duo.ask(w, v), get mates() { return duo.mates; } } : null });
      if (!calm) yard.par = Math.round(yard.par + 0.65 * yard.feet);      // the medals: time for your own trips to the truck (the drive is outside the clock)
      if (!calm && H.load.pound?.on) yard.par += LOADS * yard.fence.posts.filter((p) => p.driven && byMachine(yard.fence, p)).length;      // and time to set every post in the pounder by hand
      H.load.busy = () => chained && !H.load.shop; if (career) H.load.tied = () => me.on === loader && onDeck(loader);      // E at the back is for the ramps first
      { const B = yard.build; B.need = (q, at) => (q?.kind === 'drivem' && aboard1() ? 'rig' : H.load.short(q, at)); B.hold = H.load.hold; B.onBegin = (q, at) => H.load.begin(q, at); B.feed = (q, at) => H.load.feed(q, at); B.armful = () => H.load.armful || (!!B.foot && H.pushing()); B.putDown = (q) => { H.load.putDown(); if (me.state.carry === 'barrow') H.park(q?.side); }; B.wordOf = (k) => (k === 'rig' ? 'mini excavator' : H.load.word(k)); } if (duo) { /* how many of k the others have in their arms, all of them together */ H.load.held = (k) => duo.mates.reduce((a, m) => a + (KIND[m.me?.c] === k ? m.me.n || 1 : 0), 0); H.load.pal = (k = null) => { const L = duo.mates.map((m) => ({ k: KIND[m.me?.c] || null, name: m.name })); return L.find((q) => q.k && q.k === k) || L.find((q) => q.k) || L[0] || null; }; /* what somebody else is carrying; k: he who has that, if anybody */ } H.load.toolNear = () => !!H.toolNear?.();
      H.shed = makeShed({ L: H.load, truck, trailer, world, scene, me, build: yard.build, level, duo: guest ? duo : null, say: (...a) => H.say(...a) }); drive.lost = () => H.shed.count; drive.before = () => { if (EP.point && H.load?.arm) H.load.storeIn({ sp: null }); };
    },
    /** Lines for the results card. */
    rows() { const r = drive.result; if (!r) return ''; const c = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`; const L = H.load, more = L?.extra ? `<tr><td>More stuff brought out</td><td>-$${L.extra}</td></tr>` : '', trips = L ? `<tr><td>Trips: you ${L.trips.me}, helper ${L.trips.helper}</td><td></td></tr>` : ''; return (r.skipped ? '<tr><td>Drive</td><td>skipped</td></tr>' : `<tr><td>Drive ${c(r.secs)}, tip</td><td>$${r.tip}</td></tr>${r.clean ? `<tr><td>Nothing lost off the load</td><td>$${r.clean}</td></tr>` : ''}`) + trips + more + (H.shed?.rows() || ''); },
    /** Drop the ramps and let the machine go. The others: loosen, forget and goesUp, at the end of the file. */
    unchain() { if (!chained) return; if (guest) duo.ask('haul', { u: 1 }); chained = false; if (cargo) cargo.taken = false; trailer.ramps(true); emit('digNote', { text: 'Ramps down. Get on and take it off the trailer', who: 'you' }); },
    /** Career: the machine on the trailer now, or null. */
    get cargo() { return cargo; }, onDeck,
    /** Career, at the shop: the yard crew puts machine m on the trailer, tied down (null: none). The one that was on goes to park(it). */
    carry(m, park = null) { if (cargo && cargo !== m && onDeck(cargo) && me.on !== cargo) { riding = false; cargo.taken = false; cargo.reach = REACH.get(cargo); park?.(cargo); } cargo = m || null; if (cargo) { Object.assign(seat, SEAT[cargo.kind], { dh: 0 }); chained = riding = true; cargo.taken = true; const p = pin(); cargo.place(p.x, p.z, p.heading); was = trailer.deckY; } else { chained = riding = false; was = null; } trailer.ramps(false); for (const q of [loader, ex]) if (q) gear?.ride(cargo === q, q); },
    /** Career: the next Project, in the same page. The load is for it now; a machine sitting on the deck is tied down again. */
    retarget(Y, R) { yard = Y; gear?.tell(Y.fence); H.offForks = clearForks(loader); drive.dispose(); H.drive = drive = makeDrive({ S, route: R, truck, trailer, me, build: Y.build, scene, most: career ? DRIVE : undefined, seated: career, say: (...a) => H.say(...a), look: (h) => H.look(h) }); H.load?.dispose(); H.load = null; H.shed?.dispose?.(); H.shed = null; first = true; put = seen = false; outT = 0; H.seen = null; trailer.load(loaded()); aboard(); if (cargo && onDeck(cargo) && me.on !== cargo) { chained = riding = true; cargo.taken = true; } trailer.ramps(false); },
    /** Host: friend n has left the game. What he had in his arms lies at x, z. */
    left(n, x, z, h) { if (!guest) H.load?.left(n, x, z, h); }, /** What was on the forks when the last Project ended, in words: it went back to the shop (play/shopload.js says it). */ offForks: '',
    /** Host: the friend's ramps, takes and drops. */
    remote(v, no = 1) { if (!v) return; if (v.at) gear?.remote(v, no); else if (v.wn) H.winch?.pull(); else if (v.rp) trailer.ramps(!trailer.rampsDown); else if (v.u) H.unchain(); else if (v.r) H.shed?.take(v.r); else H.load?.apply(v, no); },
    /** For the link (host): the count, the chains, the drive. */
    pack() { return { tk: truck.id, ti: trailer.id, ga: gear?.pack(), ...(career ? { cg: cargo?.kind || '', rd: trailer.state.ramps > 0.5 ? 1 : 0 } : null), hl: H.load?.pack(), hc: chained ? 1 : 0, dv: drive.on ? 1 : 0, th: Math.round(trailer.state.heading * 1000) / 1000, ...H.load?.packGround(), hd: H.shed?.pack(), w1: truck.wearing.pack(), w2: trailer.wearing.pack() }; },
    /** A friend's piled-high armful, on his body over here. */
    arms(person, carry, n) { pileOn(person, KIND[carry], n); },
    get ride() { return ride; }, /** Career: out at the door, to load the truck (play/shopload.js). */ getOut() { if (ride) { getOff(); put = true; } }, /** Career: left behind, so into the passenger seat from wherever he is. */ hopIn() { if (!duo || ride || me.on || me.hopping || st.busy || st.carry || yard.working) return false; ride = true; place = freeSeat(); outT = 0; put = true; return true; }, /** Which seat he has: 1 beside the driver. */ get place() { return ride ? place : 0; },
    /** After the player's own step: the rider stays in the seat. */
    get onForks() { return onForks; },
    after() { if (onForks) { const p = loader.forks.tip(); st.x = p.x; st.z = p.z; st.heading = loader.state.heading; st.vx = st.vz = st.speed = 0; st.mode = 'forks'; st.fly = p.y; st.pose = 'idle'; me.ride = loader; return; } if (!ride) return; if (duo && riders().some((m) => (m.me.o || 1) === place && m.n < duo.no)) { place = freeSeat(); if (boxed()) H.say('The cab is full. You ride in the box', 4); } if (!sat) { sat = true; const o = spotOf(), d = hypot(o.x - truck.state.x, o.z - truck.state.z); me.person.going = me.person.obj.visible && d > 3 && d < 14 ? boarding(truck, o, 1, ground, SEATED) : null; } const s = seatAt(); me.jump(s.x, s.z, truck.state.heading); me.state.mode = 'ride'; me.ride = truck; me.person.obj.visible = !!me.person.going; },
    get nearRear() { const r = trailer.rear(); return !me.on && hypot(me.state.x - r.x, me.state.z - r.z) < 6.5; },
    /** Career: just behind the ends of the ramps, clear of the load at the back: E there puts the ramps up or down. */
    get nearRamps() { const r = trailer.at(0, trailer.spec.end + 3.3); return !me.on && hypot(me.state.x - r.x, me.state.z - r.z) < 2.8; },
    step(input) {
      if (chained && cargo) cargo.taken = true;      // nobody climbs on it while it's tied down
      if (guest) gear?.heard(duo.now.ga); gear?.step(1 / 60, input);
      if (guest) {
        const N = duo.now; if (N.tk) truck.become(N.tk); if (N.ti) trailer.become(N.ti); if (N.hl && N.hl !== H.seen) { H.seen = N.hl; H.load?.unpack(N.hl); } H.load?.unpackGround(N.hb, N.hp); H.load?.lose(N.hx, duo.no); H.shed?.unpack(N.hd); if (career && N.cg !== undefined) heard(N); else if (N.hc === 0 && chained) { chained = false; auger.taken = false; trailer.ramps(true); } if (N.th != null && me.on !== truck) trailer.aim(N.th); drive.paint(N.dv === 1);
        truck.wearing.unpack(N.w1); trailer.wearing.unpack(N.w2);      // the dents and the dirt the host has on them
        // the drive is over: out at the door, once (joined after it: stay where the link put you)
        if (N.dv === 1) { put = false; if (!seen && hypot(truck.state.x - S.truck.x, truck.state.z - S.truck.z) > 60) { seen = true; H.look(truck.state.heading); } } else if (N.dv === 0 && !ride) put = true;
        outT = ride && N.dv === 0 && !put ? outT + 1 / 60 : 0; if (outT > 1) { put = true; outT = 0; getOff(seen || career); if (seen) H.look(truck.state.heading); }
      }
      if (onForks) { const F = loader.forks, T = F.toss, v = loader.state; if (T && lvl) { const h = v.heading, k = 7 + T.q * 9, up = F.y; hopOff(false); H.toss?.([Math.cos(h) * T.side * k - Math.sin(h) * v.speed * 0.5, 7 + T.q * 6, -Math.sin(h) * T.side * k - Math.cos(h) * v.speed * 0.5], up); emit('digNote', { text: 'Thrown off the forks!', who: 'you' }); } else if (!loader.taken || (input.use.pressed && abs(v.speed) < 8)) hopOff(true); input.use.pressed = false; input.mx = input.my = 0; input.run = false; }
      else if (input.use.pressed && myE('forks') && canFork()) { onForks = true; me.person.going = stepOn(spotOf(), 1, () => { const p = loader.forks.tip(); return [p.x, p.y, p.z]; }, ground); input.use.pressed = false; emit('step', { surface: 'concrete', x: st.x, y: 1, z: st.z, q: 0.8, side: 1 }); }
      if (ride) { if (input.use.pressed && abs(truck.state.speed) < 4) getOff(); input.use.pressed = false; input.mx = input.my = 0; input.run = false; }
      else if (input.use.pressed && myE('ride') && canRide()) { ride = true; input.use.pressed = false; emit('door', { x: st.x, y: 3, z: st.z, open: false, q: 0.6 }); }
      if (first && !(career && drive.on && H.load?.shop) && !(career && !guest && drive.on && me.on !== truck && !ride)) { first = false; if (drive.on) H.say('Drive to the Project. Hold Enter to skip the drive', 6); } drive.step(1 / 60);
      if (loader && lvl && !career && !drive.on && H.load && told2 < 9 && (told2 += 1 / 60) >= 9) H.say(`The shop's skid steer and mini excavator are by the doors. ${gear?.pieces.some((q) => q.k === 'pounder' && q.where !== 'gone') ? 'Both take the post pounder' : 'The skid steer takes forks or an auger'}`, 7);
      if (H.load) H.load.road = !!H.load.shop || (EP.point && (drive.on || (guest && duo.now.dv === 1))); H.shed?.step(input); if (H.load && !(career && yard.build.done && !EP.point)) { if (!drive.on) H.load.start(); H.load.step(input); }
      if (career && !guest && !chained && !riding) { const q = rigs.find((m) => m !== cargo && me.on !== m && onDeck(m)); if (q && !onDeck(cargo)) { if (cargo) cargo.reach = REACH.get(cargo); cargo = q; was = trailer.lift(q.state.x, q.state.z); } }      // driven up the ramps: this one rides now
      if (career && !chained && input.use.pressed && myE('ramps') && H.nearRamps && !me.on && !st.busy && !st.carry) { if (guest) duo.ask('haul', { rp: 1 }); else trailer.ramps(!trailer.rampsDown); input.use.pressed = false; emit('digNote', { text: trailer.rampsDown ? 'Ramps up' : !cargo || !onDeck(cargo) ? 'Ramps down. Drive a machine up onto the trailer' : H.goesUp?.(cargo) ? 'Ramps down' : `Ramps down. Get on the ${cargo.name || 'machine'} and drive it off`, who: 'you' }); }
      truck.state.heavy = (cargo && onDeck(cargo) ? 0.4 : 0) + 0.1; if (H.winch) { if (input.use.pressed && myE('winch') && H.winch.can()) { input.use.pressed = false; if (guest) duo.ask('haul', { wn: 1 }); else H.winch.pull(); } if (!guest) H.winch.step(1 / 60); H.slope(); }
      sore -= 1 / 60; told -= 1 / 60; if (!cargo) { if (!guest && trailer.rampsDown && truck.state.on && abs(truck.state.speed) > 2) trailer.ramps(false); return; } const a = cargo.state, on = trailer.lift(a.x, a.z), mine = me.on === cargo;
      if (chained && !H.load?.road && input.use.pressed && myE('rear') && H.nearRear && !me.state.busy) { H.unchain(); input.use.pressed = false; }
      // nobody on it and sitting on the deck: it goes where the trailer goes
      if (!chained) { if (on != null && !mine && !cargo.taken && !riding && abs(a.speed) < 0.5) { const l = trailer.local(a.x, a.z); Object.assign(seat, { lx: l.lx, lz: l.lz, dh: a.heading - trailer.state.heading }); riding = true; } else if (riding && (mine || cargo.taken)) riding = false; }
      if (on != null && mine) { const lim = !career ? -4.4 : gear?.pieces.some((q) => q.where === 'deck') ? (cargo === loader ? 2.8 : cargo === ex ? 2.2 : trailer.spec.shift - 7 + cargo.solid.hz) : cargo === loader ? 0.6 : trailer.spec.shift - 7 + cargo.solid.hz, l = trailer.local(a.x, a.z); if (l.lz < lim) { const w = trailer.at(l.lx, lim); a.x = w.x; a.z = w.z; a.speed = Math.max(0, a.speed); } }   // the headboard and the rolls stop it
      drove = mine ? 1.5 : drove - 1 / 60; const gone = hypot(a.x - lastX, a.z - lastZ); lastX = a.x; lastZ = a.z;      // only the one who was driving it pays: not when it rolls clear by itself, is set down somewhere else, or the other player has it
      if (was != null && was > 1.2 && on == null && !chained && sore <= 0 && drove > 0 && gone < 3) { sore = 2; const cost = 40; yard.build.money -= cost; cargo.jolt?.(1.6); emit('thud', { x: a.x, y: 0.3, z: a.z, q: 1 }); emit('digNote', { text: `Off the side! -$${cost}`, who: 'you' }); }
      was = on; cargo.reach = on != null && !chained ? 7.5 : career ? REACH.get(cargo) : 3.6;      // from the ground at the back, up onto the deck
      if (!(career && guest) && !chained && trailer.rampsDown && truck.state.on && abs(truck.state.speed) > 2 && ((trailer.lift(a.x, a.z) == null && hypot(a.x - trailer.state.x, a.z - trailer.state.z) > 4) || (career && riding))) trailer.ramps(false);    // drive off: they fold up
    },
    /** What the bottom line says about the trailer, when it has something to say. */
    /** For play/pick.js: the ramps, the passenger door, the forks, and whatever the load has to offer. */
    choices() {
      if (me.on || ride || onForks || st.busy || st.carry) return []; const L = []; if (canFork()) { const p = loader.forks.tip(); L.push({ key: 'forks', x: p.x, z: p.z, y: 3, r: 1, w: 1, say: 'Ride the forks', bare: true }); } if (canRide()) { const d = doorAt(); L.push({ key: 'ride', x: d.x, z: d.z, y: 5, r: 1, w: -1, say: 'Ride along', bare: true }); } if (gear) L.push(...gear.choices());
      if (career && !chained && H.nearRamps) { const r = trailer.at(0, trailer.spec.end + 3.3); L.push({ key: 'ramps', x: r.x, z: r.z, y: 2.5, r: 1.5, w: 0, say: trailer.rampsDown ? 'Put the ramps up' : 'Put the ramps down' }); } if (chained && cargo && !H.load?.road && H.nearRear) { const r = trailer.rear(); L.push({ key: 'rear', x: r.x, z: r.z, y: 4, r: 2.5, w: -2, say: 'Drop the ramps' }); }
      return [...L, ...(H.winch?.choice() ? [H.winch.choice()] : []), ...(H.shed?.choices?.() || []), ...(H.load && (!drive.on || H.load.shop) && !(career && yard.build.done && !EP.point) ? H.load.choices?.() || [] : [])];
    },
    /** For the list of what is next (play/todo.js): the machine still has to come off the trailer. '' when it doesn't. */
    next() { if (!cargo || yard.build.done || !(waits() || (duo && (cargo !== loader || cargo.digs) && (chained || !cargo.taken) && yard.fence.posts.some((p) => p.state === 'mark' && !p.driven && !p.plate)))) return ''; const a = cargo.state; return chained || trailer.lift(a.x, a.z) != null ? `Take the ${cargo.name || 'walk-behind auger'} off the trailer` : ''; },
    hint(K) {
      if (onForks) return { h: abs(loader.state.speed) < 8 ? K('E', 'Hop off the forks') : 'Hang on!', loud: false };
      if (canFork()) return { h: K('E', 'Ride the forks'), loud: true }; const gh = gear?.hint(K); if (gh) return gh;
      if (loader && !me.on && st.near === 'loader' && !st.carry && !st.busy && !drive.on) return { h: K('E', 'Drive the skid steer'), loud: true };
      if (ex && !me.on && st.near === 'ex' && !st.carry && !st.busy && !drive.on) return { h: K('E', 'Get on the mini excavator'), loud: true };
      if (ride) return { h: abs(truck.state.speed) < 4 ? K('E', truck.taken ? `Get out. ${driverName()} is at the wheel` : 'Get out') : `Riding along. ${driverName()} is driving`, mark: drive.on ? drive.hint(K)?.mark : duo.now?.dv === 1 ? [S.truck.x, 4, S.truck.z, S.name] : undefined, loud: false };
      if (canRide()) return { h: K('E', 'Ride along'), loud: true }; if (H.winch?.can()) return { h: K('E', 'Winch the truck back to the road'), loud: true };
      if (guest && me.on === truck && duo.now.dv === 1) return { h: 'Park in the orange box', mark: [S.truck.x, 4, S.truck.z, S.name] };
      const sh = H.shed?.hint(K); if (sh?.h) return sh; if (drive.on) { const d = drive.hint(K); return sh && d && !me.on ? { ...d, mark: sh.mark } : d; } const fh = loader && me.on === loader && !(career && onDeck(loader)) && H.load?.forkHint(K); if (fh) return fh; const lh = yard.lacking !== 'rig' && !chained && (!riding || H.load?.arm) && !(career && me.on && me.on === cargo && onDeck(cargo)) && H.load?.hint(K); if (lh) return lh;
      if (career && H.nearRamps) return { h: K('E', trailer.rampsDown ? 'Ramps up' : 'Ramps down'), loud: true }; if (!cargo) return sh || null;
      const a = cargo.state, r = trailer.rear(), on = trailer.lift(a.x, a.z), nm = cargo.name || 'auger', Nm = nm[0].toUpperCase() + nm.slice(1), late = career && yard.build.done;
      if (chained) { if (late) return null; if (me.on === truck) return { h: K('E', 'Get out'), mark: [r.x, 3, r.z, 'Ramps'] }; if (me.on) return null; if (H.nearRear) return { h: K('E', 'Drop the ramps'), loud: true }; return waits() ? { h: H.next(), mark: [r.x, 3, r.z, 'Ramps'] } : null; }
      if (me.on === cargo && on != null) return { h: H.goesUp?.(cargo) ? trailer.local(a.x, a.z).lz < trailer.spec.back - 1 ? K('E', 'Get off. It rides here') : 'All the way up onto the trailer' : late && riding ? K('E', 'Get off. It rides here') : K('S', 'Down the ramps'), loud: true };
      if (on != null && !me.on && waits() && !late) return me.state.near === cargo.kind ? { h: K('E', `Get on the ${nm}`), loud: true } : { h: H.next(), mark: [a.x, 6, a.z, Nm] };
      return sh || null;
    },
  };
  if (lay?.grade && S.land.hills) { H.winch = makeWinch({ scene, truck, me, world, place: lay, say: (...a) => H.say(...a) }); let once = false; H.slope = () => { if (once || me.on !== truck || truck.state.park || abs(truck.state.speed) > 6 || abs(lay.grade(truck.state.x, truck.state.z, truck.state.heading)) < 0.05) return; once = true; H.say('It rolls on a hill. Space sets the hand brake before you get out', 5); }; }
  /** Career, at the shop: the machine on the trailer stands loose: anybody drives it down or leaves it. Its ramps stay as they are. */
  H.loosen = () => { if (!chained) return; chained = false; if (cargo) cargo.taken = false; };
  /** Career: machine m has nothing to do with the trailer any more (it was driven off and went on as something else). The ramps stay as they are. */
  H.forget = (m) => { if (cargo !== m || !m) return; m.taken = false; m.reach = REACH.get(m); cargo = null; chained = riding = false; was = null; };
  /** Career, set by play/careerplay.js: is this machine on its way up onto the trailer, to stay there? */ H.goesUp = null;
  H.hint.next = H.next; return H;      // the screen gets it along with the hint
}

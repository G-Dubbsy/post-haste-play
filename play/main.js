// play/main.js — the game page: one street, you, a truck, an auger and a back yard that needs a fence.
// Address options: ?seed=123  &gfx=low  &stats=1  &go=1 (skip the first card)  &bot=good (plays itself, for checking)  &auto=1 (work starts without E)
import * as THREE from 'three';
import { makeStreet, fits, hidden } from '../gen/street.js';
import { newSeed } from '../gen/rand.js';
import { World } from '../view/world.js';
import { Sky } from '../view/sky.js';
import { U, dress } from '../view/paint.js';
import { createInput } from '../actors/input.js';
import { makePadCard, padMenu } from './padcard.js';
import { makeCollider } from '../actors/collide.js';
import { makePerson } from '../actors/person.js';
import { makePlayer } from '../actors/player.js';
import { rigDecks } from '../actors/leap.js';
import { WX, makeWeather, saysOf } from './weather.js';
import { makeLamps } from '../view/lamps.js';
import { eyes } from '../actors/way.js';
import { makeCamera } from '../actors/camera.js';
import { SEE } from '../view/leaves.js';
import { load as loadModels } from '../shared/models.js';
import { makeTruck } from '../actors/truck.js';
import { TRUCKS, modelsOf } from '../actors/trucks.js';
import { TRAILERS, trailerModels } from '../actors/trailers.js';
import { makeAuger } from '../actors/auger.js';
import { makeLoader } from '../actors/loader.js';
import { makeExcavator } from '../actors/excavator.js';
import { makeLift } from '../actors/lift.js'; import { makeLiftPlay } from './liftplay.js';
import { makeFx } from '../view/fx.js';
import { makeMarks } from '../view/marks.js';
import { SOILS } from '../fence/ground.js';
import { mats, setSky, FINISH } from '../actors/mats.js';
import { createFenceView } from '../fence/view.js';
import { makeTear } from './tear.js';
import { createFx } from '../fence/fx.js';
import { SUN } from '../fence/steel.js';
import { makeBot } from '../fence/bots.js';
import { on, emit } from '../shared/bus.js';
import { createSound } from '../sound/index.js';
import { makeNoise } from './noise.js';
import { makeLife } from '../life/index.js'; import { lyingOf } from '../life/ours.js';
import { makePlace } from './place.js';
import { makeYard, ask } from './yard.js';
import { trueUp } from '../gen/trueup.js';
import { makeHaul } from './haul.js';
import { makeTemp } from './temp.js';
import { clearBehind, LONG } from './curb.js';
import { planRoute } from './route.js';
import { makeFolks } from './folks.js';
import { nextAt, leave, clearOld, arrive } from './nextyard.js';
import { dressProject } from '../gen/project.js';
import { offers, projectAt, jobSeed, unpack, fenceUp, townBook, lastTown, closeTown } from './town.js';
import { makeStanding } from './standing.js';
import { makeShots } from './shots.js';
import { makeHud } from './hud.js';
import { makeBeacon } from './whereto.js';
import { makeHelp, wireNoise, LEVELS } from './crew.js';
import { castFor } from './cast.js';
import { lotToWorld } from '../gen/lot.js';
import { makeMayhem } from '../mayhem/index.js';
import { makeWrap } from './wrap.js';
import { makeGates } from './gates.js';
import { makePick } from './pick.js';
import { makeAim } from './aim.js';
import { makeGrabs } from './grabs.js';
import { makeScrapUp } from './scrapup.js';
import { makeSections, ptOf } from './section.js';
import { E } from '../shared/press.js';
import { startKit, whenKit } from '../shared/kit.js';
import { loadPhysics } from '../mayhem/world.js';
import { makeCrash } from '../mayhem/crash.js';
import { makeStreetKnocks } from '../mayhem/street.js';
import { setRise } from '../view/riseshader.js';
import { offWork } from '../mayhem/small.js';
import { makeSpill } from '../mayhem/spill.js';
import { makeToolView } from './toolview.js';
import { makeDriveView } from './driveview.js';
import { makePullRig } from './pullrig.js';
import { makeHotWire } from './hotwire.js';
import { makeTools } from './tools.js';
import { makeToolGlow } from './toolglow.js';
import { makeMix } from './mix.js'; import { BOX } from './spots.js'; import { makeReady, endsOn, hardOf } from './ready.js'; import { makeReadyView } from './readyview.js'; import { makeBog } from './bog.js';
import { levelsOf, STEPPED } from './toolrules.js';
import { byMachine, tallOf } from '../fence/driven.js'; import { pounds } from './career.js'; import { vary } from './groove.js'; import { beatOn } from '../fence/now/grammar.js'; import { makeHeld } from '../fence/now/postsigns.js'; import { isTall as bigPost } from '../fence/model.js'; import { MISS } from '../fence/now/dials.js'; import { makeCloseup, drawAhead } from '../view/closeup.js'; import { makePlate } from './jobplate.js'; import { makeRumble } from './rumble.js'; import { makePressLog } from './presslog.js'; import { dress as dressKeys } from './keys.js'; import { thePad } from '../shared/pads.js';
import '../mayhem/poses.js';                                                    // windmill and getting up: thrown off the pull, on every level

const TUTS = ['Is that one meant to be over there?', 'My dog could line up posts better than that', 'Is it modern art?', 'Did you measure that, or just feel it?', 'I think that post wants to live next door', 'Good thing I am not paying for it'];
const $ = (id) => document.getElementById(id), Q = new URLSearchParams(location.search), H = 1 / 60, clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
await new Promise((r) => setTimeout(r, 30));                                    // let the cover paint first
const models = loadModels([...(Q.get('career') === '1' || TRUCKS[Q.get('truck')] ? modelsOf() : ['truck']), ...(Q.get('career') === '1' || TRAILERS[Q.get('trailer')] ? trailerModels() : ['trailer'])]);                                 // models/*.glb; one that will not come is drawn the old way

const duo = Q.get('duo') && parent !== window && parent.PHLINK ? (await import('../duo/game.js')).makeDuo(Q.get('duo')) : null, guest = !!duo?.guest;          // two players: duo/

// ── The town, and which address on its street this time. ?seed= the town, ?at= the address; neither: back to the street you were fencing ──
// What fence they want: not too like the last three you built. Two players: the town and the address decide, so both get the same one.
// ── Career (play/careerplay.js): ?career=1, or the Career button on the first card. A day at the shop, its board of calls. With a friend the host's page is inside friend.html (duo/shell.js) ──
const CAREER = Q.get('career') === '1' && (!duo || parent.PHLINK.yard.career) ? await import('./careerplay.js') : null, CB = CAREER ? CAREER.boot(duo) : null;
const want = ask(), lastThree = () => { if (duo) return null; try { const m = JSON.parse(localStorage.getItem('ph3d.projects') || '[]'); return Array.isArray(m) ? m.filter((q) => q && typeof q === 'object') : []; } catch { return []; } }, memory = lastThree();
let seed = CB ? CB.seed : Q.get('seed') ? Number(Q.get('seed')) >>> 0 : lastTown()?.seed ?? newSeed() % 1000000, S = CB?.S || null, book = CB?.book || null, project = CB?.project || null;
for (let i = 0, at = Q.get('at'); i < 60 && !project; i++, at = null) {
  S = makeStreet(seed, at); book = townBook(seed, duo ? parent.PHLINK : null); const ok = (l) => { const J = projectAt(S, seed, l, want, memory); return J && (!want.shape || J.shape === want.shape); };
  const open = (at && S.at === at) || duo ? S.sites : S.sites.filter((l) => book.done[l.key] === undefined), l = [S.customer, ...open].find((q) => open.includes(q) && ok(q));
  if (!l) { seed++; continue; } if ((l.shop || l.works) && Q.get('at') !== l.key) { Q.set('seed', seed); Q.set('at', l.key); location.replace(`?${Q}`); await new Promise(() => {}); }      // the shop's pipe is longer: start over knowing that
  if (l !== S.customer) S = makeStreet(seed, l.key); project = projectAt(S, seed, S.customer, want, memory);
}
const cameFrom = CB ? null : Q.get('from'); Q.delete('from'); if (cameFrom) clearOld(S, cameFrom);      // the last yard, and where the truck stood (play/nextyard.js)
if (!CB) { Q.set('seed', seed); Q.set('at', S.at); history.replaceState(null, '', `?${Q}`); dressProject(S, project); }      // Career dresses every call on the board before the town is drawn
let job = jobSeed(S, seed); const up = Object.entries(book.done).filter(([k]) => k !== S.at || CB?.since?.[k]).map(([k, t]) => [k, unpack(t, CB ? CB.co.day : Object.keys(book.done).length)]).filter(([, f]) => f); for (const [k, f] of up) fenceUp(S, k, f);      // the ones already built stay up

setRise(S.land.rise);      // the sledding hill of this town, if it has one: before anything is drawn (shared/rise.js)
const phone = matchMedia('(pointer: coarse)').matches, keptGfx = (() => { try { return localStorage.getItem('ph3d.gfx'); } catch { return null; } })(), set = { high: Q.get('gfx') ? Q.get('gfx') !== 'low' : keptGfx ? keptGfx !== 'low' : !phone };      // ph3d.gfx: G in the game, or the front menu's settings
// The canvas has no see-through channel, so the page behind never shows in soft leaf edges (white sparkle along the far skyline). three always asks for one, so the context is made here.
const view3d = document.createElement('canvas'), ctx3d = view3d.getContext('webgl2', { alpha: false, antialias: true, powerPreference: 'high-performance' });
const gl = new THREE.WebGLRenderer({ canvas: view3d, context: ctx3d, antialias: true, powerPreference: 'high-performance', reversedDepthBuffer: true }); $('view').append(gl.domElement); gl.domElement.tabIndex = 0;
// With no see-through channel a canvas nothing has drawn on yet is black: keep it hidden until the first frame, so the loading screen stays sky blue.
view3d.style.visibility = 'hidden';
gl.toneMapping = THREE.AgXToneMapping; gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFShadowMap; gl.info.autoReset = false;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(58, 1, 0.3, 16000), sky = new Sky(scene, S); sky.setHour(15, gl);

// ── Everything that moves gets the street's haze and cloud shade ──
dress(mats.cloth, { light: 'outgoingLight += diffuseColor.rgb * 0.17;' }); for (const k of ['paint', 'metal', 'glass', 'wire', ...FINISH]) dress(mats[k], k === 'gold' ? { light: 'outgoingLight += diffuseColor.rgb * 0.2;' } : undefined);
trueUp(S);      // what you bump into gets the shape of what is drawn, now that the Project is worked out (gen/trueup.js)
const town = new World(scene, S, { birds: false }), place = makePlace(S), world = Object.assign(makeCollider(S.solids, place.y), { hill: place.hill, grade: place.grade }), { surface } = place;
await models;
clearBehind(S, world, CB ? LONG : 0); const home = CB ? CAREER.parkAt(CB, world) : null, truck = makeTruck({ ...(home || S.truck), world, surface, id: CB ? CB.co.use.truck : Q.get('truck') || 'crew' }), auger = makeAuger({ x: 0, z: 0, world, surface }); let C = S.customer; const hx = (home ? CB.shop : C).side > 0 ? Math.PI : 0, SH = CB ? CB.shop : C.shop ? C : null;      // Career: the morning starts at the shop
// the shop keeps a skid steer with forks on its apron, nose to the drive
/** Quick Build, a tall fence (fence/tall.js): its holes are too big for the auger, so a skid steer with the auger on stands in the yard, some way in from the fence and facing it. */
function bigDigger() {
  const P = project.points, [ix, iz] = project.inside, cx = P.reduce((a, p) => a + p[0], 0) / P.length, cz = P.reduce((a, p) => a + p[1], 0) / P.length, l = Math.hypot(ix - cx, iz - cz) || 1, u = [(ix - cx) / l, (iz - cz) / l]; let at = [ix + u[0] * 14, iz + u[1] * 14];
  search: for (const d of [14, 18, 10, 23, 28]) for (const s of [0, 8, -8, 15, -15]) { const x = ix + u[0] * d - u[1] * s, z = iz + u[1] * d + u[0] * s; if (world.free(x, z, 6)) { at = [x, z]; break search; } }
  const m = makeLoader({ x: at[0], z: at[1], heading: Math.atan2(at[0] - cx, at[1] - cz), world, surface }); m.wear('auger'); m.gear.carriage.add(m.gear.auger); return m;
}
/** Quick Build, a fence with posts for the post pounder: both machines are made, out of sight. Which of them comes is only known once the fence is laid out (below, where the yard is). */
const POUND = !CB && pounds(project), putBy = (m) => { m.obj.visible = false; m.place(0, -9999, 0); world.remove(m.solid); return m; };
const loader = SH ? (() => { const hs = SH.house, [x, z] = lotToWorld(SH, hs.x0 + 29, -11), [fx, fz] = lotToWorld(SH, hs.x0 + 34, -11); return makeLoader({ x, z, heading: Math.atan2(-(fx - x), -(fz - z)), world, surface }); })() : !CB && (project.tall > 8 || project.slide) ? bigDigger() : POUND ? putBy(makeLoader({ x: 0, z: -9999, heading: 0, world, surface })) : null, ex = SH ? (() => { const hs = SH.house, [x, z] = lotToWorld(SH, hs.x0 + 19.5, -13), [fx, fz] = lotToWorld(SH, hs.x0 + 19.5, -8); return makeExcavator({ x, z, heading: Math.atan2(-(fx - x), -(fz - z)), world, surface }); })() : POUND ? putBy(makeExcavator({ x: 0, z: -9999, heading: 0, world, surface })) : null, lift = makeLift({ x: 0, z: -9999, world, surface }), rigs = [truck, auger, loader, ex, lift].filter(Boolean); lift.away();      // the scissor lift: put away until a tall fence wants it (play/liftplay.js)
const person = makePerson(duo ? duo.look : { seed: 7, role: 'foreman' }), beside = guest ? [5, -5, 8, -8].find((d) => world.free((home || S.truck).x + (home ? CB.shop : C).side * 3 + d, (home ? CB.shop : C).side * 25.5, 1.2)) ?? 3 : 0, me = makePlayer({ x: (home || S.truck).x + (home ? CB.shop : C).side * 3 + beside, z: (home ? CB.shop : C).side * 25.5, heading: hx, world, surface, person, machines: rigs });
let yard = makeYard({ S, world, me, auger, loader, ex, seed: job, duo, project, keep: !!CB }), { build, fence } = yard; const points = () => Q.get('point') !== '0' && !Q.get('bot') && Q.get('auto') !== '1'; E.point = points();      // every kind of fence: point at it (play/aim.js), alone, with a friend and in Career. ?point=0 is the old way of choosing; a friend gets the host's (duo/shell.js).
const haul = makeHaul({ S, place, truck, auger, loader, ex, world, surface, yard, me, scene, duo, career: !!CB, tow: CB ? CB.co.use.trailer : Q.get('trailer') || 'crew', route: CB || duo?.guest || Q.get('drive') === '0' ? null : (cameFrom && arrive(S, world, surface, cameFrom)) || planRoute(S, world, job) }), { trailer } = haul;
// Quick Build: the machine for the post pounder stands in the yard and the pounder lies in the grass in front of it: hooking it up is the first thing he does. A tall post takes the mini excavator, and so does a yard where the skid steer digs.
// On from the start, and never empty: a page that plays by itself, and the older games (?vary=0, ?beat=0)
if (POUND && fence.rig && yard.rigPlace) {
  if ((!SH && (project.tall > 8 || project.slide)) || fence.posts.some((p) => byMachine(fence, p) && tallOf(fence, p) > 10)) fence.rigKind = 'ex'; const m = fence.rigKind === 'ex' ? ex : loader, p = yard.rigPlace; m.obj.visible = true; m.place(p.x, p.z, p.h);
  if (Q.get('bot') || Q.get('auto') === '1' || !(vary.on && beatOn)) haul.gear.start(m); else { const at = [[0, -15], [0, -13], [0, -18], [7.4, -4], [-7.4, -4]].map(([x, z]) => m.at(x, z)); haul.gear.place('pounder', { ...(at.find((q) => world.free(q.x - Math.sin(p.h) * 1.5, q.z - Math.cos(p.h) * 1.5, 2.7)) || at[0]), h: p.h, kind: m.kind }); }
}
scene.add(truck.obj, trailer.obj, auger.obj, person.obj); if (loader) scene.add(loader.obj); if (ex) scene.add(ex.obj); scene.add(lift.obj);
const sun = () => { SUN.uSunDir.value.copy(U.uSunDir.value); SUN.uSunCol.value.copy(U.uSunCol.value); }; sun();
const lamps = makeLamps({ scene, S, y: place.y, truck });
let steel = createFenceView({ scene, renderer: gl, fence, ground: yard.ground, dress, seed: job }); const standing = makeStanding({ list: up.map(([, f]) => f), scene, gl, env: steel.envMap, dress, world }); if (CB) for (const [at, f] of CAREER.halfBuilt(CB, S)) standing.half(f, at);      // the yards of several days he is not at
/** A truck with a cover on its box, or a liftgate: the tailgate and the glass open for whoever stands at the back while there is something to load or unload (truck.openBack). */
const backDoor = () => { const T = truck.spec, L = haul.load; if (!T.shut && !T.gate) return; const q = truck.at(0, T.hz + 0.5), near = (p) => !!p && p.mode === 'walk' && Math.hypot(p.x - q.x, p.z - q.z) < 8.5; truck.openBack(!!L && Math.abs(truck.state.speed) < 1 && (!!L.shop || L.onTruck.concrete > 0) && [me.state, ...(duo?.mates || []).map((m) => m.state)].some(near)); };
const dust = makeFx({ scene, place, fence, build, soil: (x, z) => SOILS[yard.ground.soilAt(x, z)]?.dirt, machines: rigs, others: () => duo?.others }), fx = createFx({ scene, air: dust, stepAt: (x, z) => fence.stepAt?.(x, z) || 0, me: () => person });      // everything in the air (view/fx.js); fence/fx.js throws its bits through it
const marks = makeMarks({ scene, S, place, surface, yard, fence, machines: rigs, trailer, me, pal: (n) => duo?.mates.find((m) => m.n === n), air: dust, mine: duo?.no || 0 });      // ruts, boot prints, drag marks (view/marks.js); marks.feet is the lawn rutted
const CROWN = { maple: [38, 14.5, 14], oak: [42, 18, 13], birch: [36, 8.5, 13.5], small: [17, 7.6, 5.6] };          // height and half sizes of the leaves, as in view/leaves.js
/** The first look: straight ahead, or turned just enough that no pole, trunk or fir stands in front of the camera. */
function opening() {
  const p = me.state; for (const o of [0, 0.3, -0.3, 0.6, -0.6, 0.9, -0.9, 1.3, -1.3]) { let ok = true; for (let d = 3; d < 19 && ok; d += 1) { const x = p.x + Math.sin(hx + o) * d, z = p.z + Math.cos(hx + o) * d; ok = world.free(x, z, 1.5) && !S.trees.some((t) => !CROWN[t.kind] && Math.hypot(t.x - x, t.z - z) < (t.kind === 'cedar' ? 4.5 : 10.5) * (t.s || 1)); } if (ok) return hx + o; } return hx;
}
me.others = () => (playing && !moving && !yard.working && you.mode === 'free' && !haul.ride && !haul.drive?.on ? [...(duo?.mates || []).map((m) => m.state), ...help.crew.map((c) => c.state)] : []);      // who he does not stand in (actors/player.js)
me.leap.may = () => playing && !moving && !yard.working && you.mode === 'free' && !(build.done && !shots.glided);
const input = createInput(gl.domElement, { host: $('view') }), shell = duo ? parent.document : null, menu = padMenu(() => [{ say: `Sound: ${sound.muted ? 'off' : 'on'}`, go: () => sound.mute() }, { say: `Graphics: ${set.high ? 'high' : 'low'}`, go: graphics }, { say: `Close-up: ${{ all: 'all', cut: 'cut only', off: 'off' }[closeup.mode]}`, go: () => { const was = closeup.mode; closeup.setMode({ all: 'cut', cut: 'off', off: 'all' }[was]); if (was === 'off' && vary.on && beatOn) drawAhead([closeup.sample()]); } }, { say: `Rumble: ${rumble.on ? 'on' : 'off'}`, go: () => { rumble.on = !rumble.on; } }, ...(duo && !duo.guest && parent.PHLINK?.room ? [{ say: 'Invite a friend', go: () => parent.PHLINK.invite(), close: true }] : [])]);
const closeup = makeCloseup({ host: document.body, cam }), plate = makePlate({ host: document.body, dress: dressKeys }), rumble = makeRumble({ pad: thePad, device: () => input.device }), presslog = makePressLog();      // his own work up close, its name plate, the controller's rumble, how his presses went (plans/NEXT-fun.md, 0.3)
if (vary.on && beatOn) drawAhead([closeup.sample(), plate.sample()]);      // while it loads, so the first cut opens without a slow picture
const padCard = makePadCard({ up: () => menu.el || ($('card').classList.contains('gone') ? null : $('card')), other: () => !!shell && !shell.getElementById('card').hidden }); input.card = (g, dt) => { if (g.buttons.some((q) => q.pressed)) wake(); return padCard(g, dt); };      // a button wakes the sound, the way a key does
input.tap = (b) => { if (playing) b === 8 ? bKey() : menu.open(); }; let shots = null; const view = makeCamera(cam, { world, see: SEE, yaw: opening(), poles: S.poles, trees: S.trees, crowns: S.trees.filter((t) => CROWN[t.kind]).map((t) => { const [h, rx, ry] = CROWN[t.kind], s = t.s || 1; return { x: t.x, z: t.z, r: rx * s * 1.12, h: ry * s, y: (h - ry) * s + (t.y || 0), g: t.y || 0 }; }) }), bot = Q.get('bot') ? makeBot(Q.get('bot'), seed + 3) : null;
on('bump', (d) => !d.far && d.who !== 'car' && view.shake(0.12 + d.q * 0.68));
const sound = createSound(), wake = () => sound.unlock(); addEventListener('keydown', wake); addEventListener('pointerdown', wake); addEventListener('touchend', wake);
const life = makeLife({ street: S, seed, player: me.state, truck, sound, dress, low: !set.high, hidden }); life.set({ time: 15, fence, wx: WX, world, stood: () => standing.all.map((a) => a.f), low: () => yard.lies?.low }); scene.add(life.obj);
const weather = makeWeather({ winter: S.seasonName === 'winter', force: Q.get('weather'), hour: () => hour, plan: () => (CB ? { seed: CB.co.seed, n: CB.co.day, calm: !how.level, level: how.level, career: true } : { seed, n: job, calm: !how.level, level: how.level }) });      // what kind of day it is (play/weather.js). ?weather=rain to look at one
const crash = life.crash = makeCrash({ S, world, town, life, sound, me, machines: rigs, seed, guest, trailer, roomFor: offWork(fence, yard.lay.spots) }), spill = makeSpill({ scene, y: place.y, seed });
on('loose', () => hud.say('The truck is rolling away! Catch it and get in', 4)); on('atrest', () => hud.say('The truck has come to rest', 3));      // left on a hill without the hand brake (actors/slope.js)
let help = makeHelp({ S, yard, world, truck, auger, seed: job }); scene.add(...help.crew.map((c) => c.person.obj)); marks.crew(help.crew); wireNoise(sound); shots = makeShots({ cam, view, world, build, me, folk: () => [me.state, ...help.crew.map((c) => c.state || c.st).filter(Boolean)] });
const toolview = makeToolView({ scene, me: { get state() { return me.state; }, person }, duo, crew: () => [...help.crew, ...(folks?.outCrew || [])], carts: () => folks?.gang.carts || [], place, world }); marks.carts = () => folks?.gang.carts || []; dust.tip = toolview.tip; const driveview = makeDriveView({ ex, crew: () => folks?.gang.drives || [], scene, me: { get state() { return me.state; }, person }, duo, air: dust, place, world, soil: (x, z) => SOILS[yard.ground.soilAt(x, z)]?.dirt });      // the tools at work (play/toolview.js)
const pullrig = makePullRig({ scene, world, place, folk: () => [me.state, ...(duo?.mates || []).map((m) => m.state), ...help.crew.map((c) => c.state || c.st), life.state.dog?.d, ...(life.state.herd?.cows || [])].filter((o) => o && o.x !== undefined).map((o) => [o.x, o.z]) }), hotwire = makeHotWire({ me, emit, free: () => you.mode === 'free' && !yard.working, drop: () => kit.drop() });      // what stretches the page wire, and what a live wire does (farm fence)
/** The concrete truck, Career only (play/ready.js): ordered on the board (play/careerplay.js), it stands on the road and fills the wheelbarrows. */
let hardLot = null, hardL = []; const ready = !CB ? null : makeReady({ world, guest, fence: () => fence, at: () => S.truck, calm: () => !how.level, say: (t, s) => hud.say(t, s), bag: (n) => { if (haul.load) haul.load.onTruck.concrete += n; }, money: () => CB.co.money, pay: (m, w) => CR?.paid(m, w),
  people() { const P = build.pass, spot = (p) => (p ? [p.x, p.z] : null), L = [{ x: me.state.x, z: me.state.z, player: me.state.mode === 'walk', pours: P?.kind === 'set' && P.phase === 'pour' ? spot(P.post) : null }]; for (const m of duo?.mates || []) if (m.state) L.push({ x: m.state.x, z: m.state.z, player: m.state.mode === 'walk', pours: m.pal.w && m.pal.ph === 'pour' ? spot(fence.posts[m.pal.cp]) : null }); for (const c of help.crew) L.push({ x: c.state.x, z: c.state.z }); return L; },
  carts() { const L = []; for (const t of mh?.things?.values() || []) if (t.kind === 'barrow' && !t.gone) L.push({ id: t.id, x: t.cur[0], z: t.cur[2], over: 1 - 2 * (t.cur[3] ** 2 + t.cur[5] ** 2) < 0.6, who: t.data.pusher || 'you' }); for (const q of kit?.carts() || []) L.push({ id: 'tool', x: q.x, z: q.z, who: q.whose ? duo?.mates.find((m) => m.id === q.whose)?.local || 'pal' : 'you' }); return L; },
  things: () => [...(mh?.things?.values() || [])].filter((t) => !t.gone && t.cur).map((t) => ({ x: t.cur[0], z: t.cur[2] })), hard: () => (hardLot === S.customer ? hardL : (hardLot = S.customer, hardL = hardOf(S.customer, surface))), ends: endsOn(S) }), readyView = ready && makeReadyView({ scene, ready });
const noise = makeNoise({ sound, ready, machines: rigs, trailer });
/** Soft ground (play/bog.js): how rained on it is comes from the weather (WX.wet in play/weather.js, 0 to 1). */
const wetNow = () => WX.wet || 0, bog = makeBog({ on: () => me.on, soil: (x, z) => yard.ground.soilAt(x, z), surface, wet: wetNow, calm: () => !how.level, say: (t, s) => hud.say(t, s), towing: () => !!trailer });
lift.soft = (x, z) => bog.softAt(x, z); const lifts = makeLiftPlay({ lift, me, world, guest, career: !!CB, ask: Q.get('lift') === '1', say: (t, s) => hud.say(t, s) }); lifts.retarget(yard);      // ?lift=1: a lift with all its stops in any yard, to try it
let readyWas = 'off'; const readyClock = (() => { if (!ready) return () => {}; const d = document.createElement('div'); d.id = 'readyclock'; d.style.cssText = 'position:fixed;top:14px;left:50%;transform:translateX(-50%);z-index:6;padding:7px 14px;border-radius:9px;background:rgba(20,26,32,.74);color:#fff;font-weight:700;font-size:15px;pointer-events:none;display:none'; document.body.append(d); let was = ''; return () => { const t = playing && !build.done ? ready.words() : ''; if (t === was) return; was = t; d.textContent = t; d.style.display = t ? '' : 'none'; d.style.background = /\$/.test(t) ? 'rgba(176,58,24,.86)' : 'rgba(20,26,32,.74)'; }; })();
let kit = null; const mix = makeMix({ fence: () => fence, me, load: () => haul.load, truck, trailer, box: BOX, things: () => mh?.things, gone: (t) => mh.takeOut?.(you, t), plenty: () => !haul.load?.ready || !build.foot, ready: () => ready });      // the concrete in both wheelbarrows: whatever bags are near
const hud = makeHud({ S, yard, me, auger, truck, input, cam, phone, duo }); hud.haul = Object.assign((K) => scrap?.hint() || haul.hint(K), { next: haul.hint.next }); hud.gear = (K) => haul.gear?.hint(K) || null; hud.haulRows = haul.rows; haul.say = hud.say; haul.carts = () => [...(mh?.carts?.() || []), ...(kit?.carts() || []), ...(ready?.chutes() || [])]; haul.wet = () => haul.carts().filter((q) => q.n > 0); haul.pushing = () => you?.st.carry === 'barrow' && !!mh.pushed?.(you); haul.park = (side) => mh.park?.(you, side, fence.posts); haul.look = (h) => { view.yaw = h; view.snap(); }; if (haul.drive.on) haul.look(truck.state.heading);
let beacon = makeBeacon({ scene, y: place.y, small: E.point }); hud.beacon = (m) => beacon.set(m, m && E.point ? grabs.nearTo(m[0], m[2]) : null);
on('digNote', (d) => !d.far && hud.say(d.text, 3.2)); let tuts = 0;
on('crooked', (d) => { if (tuts++ % 2 === 0 || d.q < 0.2) hud.say(`Neighbour: "${TUTS[(tuts + seed) % TUTS.length]}"`, 4); });
hud.sky = () => { const s = how.level ? saysOf(weather.today()) : ''; return s === 'Clear' ? '' : s; };
duo?.wire({ S, me, truck, auger, loader, ex, lift, yard, build, fence, life, help, world, place, scene, hud, view, cam, haul, get wrap() { return wrap; }, get folks() { return folks; }, ready, weather });

sound.onmute = (m) => hud.say(m ? 'Sound off' : 'Sound on', 1.5);

// ── How much of it falls over ──
let wrap = null, mh = await makeMayhem({ level: 0 }), you = mh.you(me), how = LEVELS.find((l) => l.id === (Q.get('mayhem') || localStorage.getItem('ph3d.mayhem'))) || LEVELS[1]; help.crew.forEach((c) => mh.crew(c)); eyes.list = () => [[me.state, Math.atan2(cam.matrixWorld.elements[8], cam.matrixWorld.elements[10])], ...(duo?.mates || []).filter((m) => m.state).map((m) => [m.state, m.state.heading])];      // who the crew step aside for, and who may see them (actors/way.js)
const knocks = life.knocks = makeStreetKnocks({ life: life.state, crash, me, machines: rigs, trailer, crew: () => help.crew, mh: () => mh, duo, guest, level: () => (playing ? how.level : 0), fine: (n) => { build.money -= n; }, say: (s) => hud.say(s, 2.2) });      // things and people you can hit (mayhem/knock.js)
let tear = makeTear({ scene, gl, fence, dress, env: steel.envMap, seed: job, me, trailer, world, mh: () => mh, you: () => you, duo, build });      // tear out and replace: the old fence and its scrap (play/tear.js)
/** The pictures made ready ahead of time, for so many seconds at most: on a slow computer it takes long, and until it is over he can walk but nothing answers him. The rest comes while he plays. */
const warm = (most) => Promise.race([gl.compileAsync(scene, cam), new Promise((r) => { setTimeout(r, most * 1000); })]);
async function stir() {
  if (!how.level && !guest) { duo?.begin(mh, you, 0); return; } const near = 260, c = C, cast = castFor(job, how.level, yard.room.tight), bounds = [c.x - near, -near, c.x + near, near].map(Math.round), openHoles = () => [...fence.posts.filter((p) => p.state === 'hole' && p.hole?.open).map((p) => ({ id: p.id, x: p.x, z: p.z, r: p.terminal ? 0.55 : 0.45, depth: p.hole.depth || 3, wet: p.fill > 0.1 || p.ground?.soil === 'wet' })), ...fence.strays.flatMap((h, i) => (h.depth > 1.5 && (h.open || h.part) ? [{ id: 1000 + i, x: h.x, z: h.z, r: 0.45, depth: h.depth, wet: h.soil === 'wet' }] : []))], m = await makeMayhem({ level: how.level, scene, world, solids: S.solids.filter((s) => !s.cam && s.x > bounds[0] && s.x < bounds[2] && s.z > bounds[1] && s.z < bounds[3]), ground: place.y, tilt: false, bounds, machines: [...rigs, trailer], seed, dust, remote: duo?.mirror || null, holes: openHoles, yard: { inside: yard.room.mid, tight: yard.room.tight, cast: cast.trouble, boxes: yard.lay.spots, street: () => lotToWorld(C, (Math.random() < 0.5 ? -1 : 1) * (25 + Math.random() * 50), 30), path: (ax, az, bx, bz) => life.T?.nav.path(ax, az, bx, bz, 'dog') || null, pay: (n, x, z) => { build.money += n; emit('money', { amount: n, x, y: 3, z }); }, fine: (n) => { build.money -= n; }, mix, work: () => { const o = build.what?.at; if (!o?.pt || o.stop || !build.foot) return null; const w = o.lack && haul.load?.word(o.lack).replace('the ', ''); return { say: o.pt.say || build.sayOf?.(o.q) || 'Get to work here', lack: w ? w[0].toUpperCase() + w.slice(1) : '' }; }, inBox: (x, z) => !!haul.load?.inBox(x, z), dock: yard.dock, tap: help.tap, roam: help.roam, fence, dog: life.dog, dogObj: life.dogObj, pile: help.pile, side: () => build.pass?.side?.i ?? Math.max(0, fence.sides.findIndex((s) => s.posts.some((i) => fence.posts[i].state !== 'set'))), going: () => yard.clock > 0 && build.progress < 0.93 && fence.posts.some((p) => p.state !== 'mark' && p.state !== 'stake'), done: () => build.done } });
  you = m.you(me); if (cast.third) scene.add(help.third().person.obj); (guest ? duo.crew(help.crew) : help.crew).forEach((q, i) => m.crew(q, `crew${i + 1}`)); if (!guest) help.scatter(m, how.level === 1, cast.clutter); duo?.begin(m, you, how.level); wrap?.dispose(); wrap = !how.level ? null : makeWrap({ scene, fence, mh: m, world, tap: help.tap, load: () => haul.load, me, you: () => you, fine: (n) => { build.money -= n; }, seed, full: how.level === 1, duo, wet: () => kit?.water() && kit.mixes }); m.draw(1 / 60, 1); await warm(4); mh = m;
}
const onWall = (side) => { for (const r of side.runs.map((k) => fence.runs[k])) { const k = r.s0 + r.len / 2; r.phys = mh.wall({ x: side.ax + side.ux * k, z: side.az + side.uz * k, hx: r.len / 2, hz: 0.15, rot: -Math.atan2(side.uz, side.ux), top: 5 }); } }; const offWall = (r) => { if (r.phys) mh.unwall?.(r.phys); r.phys = null; }; yard.onWall = onWall; yard.offWall = offWall;
hud.onIntro = (row) => { for (const l of LEVELS) { const b = document.createElement('button'); b.className = 'pick'; b.innerHTML = `${l.name}<small>${l.note}</small>`; b.onclick = () => { how = l; if (duo) parent.PHLINK.yard.level = l.id; localStorage.setItem('ph3d.mayhem', l.id); for (const q of row.children) q.classList.toggle('on', q === b); }; b.classList.toggle('on', l === how); row.append(b); } };
let folks = null; const atFeet = (K) => (!how.level || !mh.prompt ? '' : wrap?.hint(K) || mh.prompt(you, K)), plain = (k, w) => w;      // a gate comes after whatever is at your feet
let gates = makeGates({ fence, me, yard, redo: (r, wait) => yard.redo(r, wait), can: () => !duo || !build.done }); build.auto = !!bot || Q.get('auto') === '1';      // a page that plays itself starts its own work
let temp = makeTemp({ fence, yard, haul, trailer: haul.trailer, mh: () => mh, level: () => how.level, me, duo, seed: job });      // temp fence panels: the trailer load and the wind (play/temp.js)
const tryLevels = Q.get('levels'), levels = CB ? () => levelsOf(CB.co.tools) : /^[0-5]+$/.test(tryLevels || '') ? () => Object.fromEntries(STEPPED.map((id, i) => [id, +(tryLevels[i] ?? tryLevels.at(-1))])) : null;      // the company's tools. ?levels=5 or ?levels=012345 outside Career: to look at them (dev/levels-look.mjs)
kit = makeTools({ scene, me, yard, haul, truck, place, duo, mix, loaded: CB ? () => CB.co.tools.loaded : null, levels, byHand: () => !!yard.byHand?.(), water: (x, z) => wrap?.water(x, z) ?? true, say: (s) => hud.say(s, 3), down: () => (you.mode === 'free' ? null : you.mode) }); hud.tools = (K) => kit.hint(K); hud.toolTouch = () => kit.touch(); haul.toolNear = () => !!kit.near();      // the big tools you fetch (play/tools.js)
// What E will do is chosen in one place and said before you press it (play/pick.js)
const RIDE = { truck: 'Drive the truck', loader: 'Drive the skid steer', auger: 'Get on the auger', ex: 'Get on the mini excavator', lift: 'Get on the scissor lift' }, digsNow = () => !build.pass && !build.hands && build.plan?.kind === 'dig' && !build.cut?.has(build.plan.side.i);
const doors = () => me.doors().map(({ m, d }) => { const k = m.kind, off = build.stop === m; const big = k === 'truck'; return { key: `in:${k}`, x: big ? d.x : m.state.x, z: big ? d.z : m.state.z, y: big ? 6 : 5, r: big ? 1 : 4, w: off ? -3 : k !== 'truck' && digsNow() ? 0 : 1, say: off ? `Get on the ${m.name || 'auger'} and move it off the fence line` : RIDE[k] || `Get on the ${m.name || k}`, obj: m.obj, soft: true }; });
const eList = () => [yard.choices?.(), kit.choices(), gates.choices(), folks?.choices(), haul.choices(), wrap?.choices(), how.level ? mh.offers?.(you) : null, doors()];
let away = false, moving = false;      // away: between two yards, there is no ground to stand on.  moving: Career: on the way from one Project to the next (switchTo)
const newGrabs = () => E.point ? makeGrabs({ me, world, truck, trailer, rigs, yard: () => yard, kit: () => kit, load: () => haul.load, haul, gates: () => gates, wrap: () => wrap, mh: () => (how.level ? mh : null), you: () => you, folks: () => folks?.choices(), scrap: () => scrap }) : null;      // point at it (play/aim.js)
const newPick = () => E.point ? makeAim({ scene, cam, me, y: place.y, world, grabs, load: () => haul.load, kit: () => kit, work: () => yard.choices?.()[0] || null, free: () => { if (moving) return false; const s = me.state; if (playing && build.done && !shots.glided && !me.on) return 'hush'; return playing && !me.leap.up && (!haul.drive.on || haul.load?.road) && !me.on && !me.hopping && s.mode === 'walk' && !s.busy && !s.path && !yard.working && you.mode === 'free' && !you.pair; } }) : makePick({ scene, cam, me, y: place.y, free: () => { if (moving) return false; const s = me.state; if (playing && build.done && !shots.glided && !me.on && !build.auto) return 'hush'; return playing && !build.auto && !me.leap.up && !me.on && !me.hopping && s.mode === 'walk' && !s.busy && !s.carry && !yard.working && you.mode === 'free' && !you.barrow && !you.pair; }, sources: eList });
const newScrap = () => (E.point && fence.old ? makeScrapUp({ yard: () => yard, me, load: () => haul.load, duo, objOf: (p) => tear?.objOf(p) }) : null);      // tear-out: the old rails, rolls and posts, picked up by pointing
let scrap = newScrap(), grabs = newGrabs(), pick = newPick(), sections = E.point ? makeSections({ scene, y: place.y }) : null; view.tip = () => (E.point ? pick.tip : null);
/** Career: the new Project is there. Pointing goes on or off with its kind, and nothing of the last one stays on the screen. Everybody's page does this for itself, by the same fence. */
function repoint() { sections?.dispose(); pick.dispose(); beacon.dispose(); E.point = points(); beacon = makeBeacon({ scene, y: place.y, small: E.point }); scrap = newScrap(); grabs = newGrabs(); pick = newPick(); sections = E.point ? makeSections({ scene, y: place.y }) : null; }
const toolglow = makeToolGlow({ scene, cam, me, y: place.y, kit: () => kit, pick: () => pick });      // the tool he needs next, and where it is
hud.glows = (m) => { const t = kit?.need && kit.list.get(kit.need); return !!t && t.s === 'd' && Math.hypot(m[0] - t.x, m[2] - t.z) < 1; };
const lightUp = () => { const P = yard.working && !me.on ? build.pass : null, o = pick.job; sections.draw({ fence, cam, own: !playing || moving || build.done ? null : o ? { q: o.q, pt: o.pt } : P?.task ? { q: P.task, pt: ptOf(fence, P.cp ?? -1) } : null, busy: !o, friends: playing && !moving && !build.done ? build.picks.map((k) => ({ q: k.q, pt: ptOf(fence, k.cp) })) : [] }); };      // the whole piece of fence he points at
const looseFrom = () => yard.lies.from({ kit: () => kit, load: () => haul.load, lads: () => (duo?.mates || []).map((m) => m.state.lad) }); looseFrom();      // what lies in the yard now, for its hitboxes (play/loosebox.js)
const boxes = Q.get('boxes') === '1' ? (await import('./boxes.js')).makeBoxes({ scene, world, me, y: place.y }) : null;      // a debug view: every hitbox as a thin outline
const zones = Q.get('zones') === '1' ? (await import('./zones.js')).makeZones({ scene, me, sources: eList, build: () => build, fence: () => fence, load: () => haul.load, y: place.y, free: (x, z) => world.free(x, z, 0.85) }) : null;      // a debug view: every place where a key does something, on the ground
hud.picking = () => (E.on ? pick : null); input.foot = () => !me.on && me.state.mode === 'walk';
// jump, climb, bounce (actors/leap.js)
me.leap.decks = rigDecks({ truck, trailer: haul.trailer, full: () => haul.pallet }); me.leap.onNo = () => { if (pick.no) pick.no('jump'); else { emit('handsFull', { x: me.state.x, y: 4, z: me.state.z, q: 0.3 }); hud.say('Put that down to jump or climb', 1.6); } };
let rolls = 0; const ROLLS = ['Meant to do that', 'Ten out of ten', 'The grass broke the fall', 'Again!'], LSAY = { splash: () => 'Splash!', high: () => 'Too high to jump', tumble: () => `${ROLLS[rolls++ % ROLLS.length]}${rolls < 3 ? '. Tap jump just before you land to stay on your feet' : ''}` }; me.leap.onSay = (k) => hud.say(LSAY[k](), k === 'tumble' ? 3 : 1.6);
let bounced = 0; on('boing', (d) => { if (!d.far && ++bounced === 1) hud.say(`Press ${input.device === 'touch' ? 'Jump' : 'V'} as you land to go higher. Walk off the edge to get down`, 5); });
hud.leap = (K) => (me.on === lift ? lifts.hint(K) : me.leap.hint && !me.leap.up ? K('V', me.leap.hint.say) : ''); hud.upOn = (K) => (me.leap.mode === 'on' && playing && !moving ? K('E', 'Get down') : '');
hud.gate = () => (atFeet(plain) || !gates.near() ? '' : gates.fix ? 'fix' : 'gate');
hud.hands = (K) => {                                                             // what E / Space do when there's something at your feet or you're in a hole
  return atFeet(K) || gates.hint(K);
};
on('barrowTip', (d) => { if (d.who === 'you' && d.cost) hud.say('Spilt! That cost a bag of concrete', 3); });
// trouble: a few words, gone in a moment. What to press shows at the bottom once you're close, and the red arrow says where
let ghSaid = -99; const trouble = (t, where = true) => { hud.say(t, 2.2); if (where) hud.trouble(7); };
// a cow of the farm fence Project (life/herd.js). COW_TIP: dollars for walking one home, a guess
const COW_TIP = 15;
on('cowOut', () => hud.say('A cow got out. Walk behind it and it goes home', 5)); on('cowStuck', () => hud.say('A cow is behind the new fence. Open the gate and walk it out', 5)); on('cowHome', (d) => { if (!guest && !build.done) build.money += COW_TIP; hud.say(`${d.who === 'you' ? 'You walked the cow home' : 'The cow is home'}. The farmer adds $${COW_TIP}`, 3); }); life.set({ herdHold: () => !playing || !fence.spec.farm });
on('ghPop', () => { if (time - ghSaid > 70) { ghSaid = time; trouble('Groundhog!'); } });
on('sprinklerOn', () => trouble('Sprinkler! Shut the tap'));
on('gloveSteal', (d) => (d.who === 'you' ? trouble('Hey! My glove!') : hud.say('Dog stole a glove', 2)));
on('gloveBack', (d) => { if (d.who === 'you') hud.say(d.bored ? 'He dropped your glove' : d.traded ? 'Good trade' : 'Got it back!', 2); });
on('gooseHit', (d) => { if (d.who === 'you') hud.say('Goosed!', 1.6); });
on('ghOut', (d) => { if (d.who === 'you') hud.say(d.bonk ? 'Right on the head!' : 'Evicted!', 1.8); });
hud.bog = (K) => bog.hint(K); hud.troubleAt = () => mh.troubles?.mark(you) || null; if (yard.dock) yard.dock.traffic = (x, z, r) => life.state.cars.cars.some((k) => k.mode !== 'away' && k.mode !== 'parked' && !k.gone && Math.hypot(k.x - x, k.z - z) < r); life.set({ movers: () => { const d = mh?.troubles?.state.dv, r = ready?.state, L = d?.active ? [{ x: d.x, z: d.z, h: d.h, v: Math.abs(d.v), back: d.v < 0, W: 8.2, L: 24.5 }] : []; if (r && (r.mode === 'come' || r.mode === 'go')) L.push({ x: r.x, z: r.z, h: r.h, v: r.v, back: r.back, W: 8.2, L: 27 }); return L; } }); life.set({ gear: () => haul.gear, lying: () => lyingOf({ gear: haul.gear, load: haul.load, kit, things: mh?.things, pull: pullrig.pool, y: place.y }) }); hud.goose = () => !!mh.troubles?.shooHint(you); hud.hail = () => mh.troubles?.waveHint?.(you) || null;
hud.extra = () => { const n = mh.count; const rows = [...folks.rows(), ...knocks.rows(), ['Knocked down', n.knocks], ['Fell in a hole', n.holes], ['Concrete spilled', n.spills], ['Carries tipped', n.tips], ['Groundhogs plugged', n.groundhogs], ['Sprinklers shut off', n.taps], ['Gloves rescued', n.gloves], ['Goose attacks', n.gooseHits], ['Gnomes on the bill', n.gnomes ? `${n.gnomes}, -$${n.gnomes * 10}` : 0], ['Cans sent flying', n.cans], ['Wound round the auger', n.wraps]].filter((r) => r[1]); if (n.longest.ft > 8) rows.push(['Longest flight', `${Math.round(n.longest.ft)} ft`]); return rows.map((r) => `<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join(''); };

// ── Light: the clock in Career. In Quick Build the day goes by as the fence goes up: early morning, late morning or mid afternoon when you pull up, by the seed, and low sun when the last tie goes on ──
const EARLY = [7.6, 10.5, 15, 15][Math.abs(job) % 4]; let hour = CR0() ?? EARLY, lit = -9, litGrey = 0;
function CR0() { return CB ? CB.co.today.hour : null; }
/** How low and warm the sun is: 0 in the middle of the day, 1 at sundown. */
function warmth() { return Math.max(clamp((hour - 16) / 3), clamp((9 - hour) / 2) * 0.8); }
function daylight(dt) {
  const want = Q.has('hour') ? +Q.get('hour') : CR ? CR.hour() : build.done ? 18.9 : EARLY + build.progress * (18.2 - EARLY); hour += (want - hour) * Math.min(1, dt * (CR ? 2 : 0.5)); if (guest) weather.hear(duo.now); weather.step(dt); U.uWind.value = WX.wind; U.uWet.value = WX.wet; U.uSnow.value = WX.lying; sky.setHour(hour, gl, WX); sun(); lamps.update(cam.position, U.uGlow.value); truck.dusk = U.uGlow.value; life.set({ time: hour });
  if (Math.abs(hour - lit) > 0.7 || Math.abs(WX.grey - litGrey) > 0.3) { lit = hour; litGrey = WX.grey; const dull = (c) => { const q = new THREE.Color(c), l = q.r * 0.3 + q.g * 0.59 + q.b * 0.11; return '#' + q.lerp(new THREE.Color(l * 0.95, l, l * 1.04), WX.grey * 0.95).getHexString(); }; const w = warmth(), m = (a, b) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), w).getHexString(), d = U.uSunDir.value; setSky(gl, { top: dull(m('#5b8fc9', '#6a7fb0')), horizon: dull(m('#f4e6cc', '#ffbf85')), ground: WX.lying ? '#c3cad4' : m('#6d7a48', '#5c5639'), sun: dull(m('#fff1d0', '#ffb870')), sunDir: [d.x, d.y, d.z], strength: 0.75 }); steel.relight(gl, w); standing.relight(steel.steel.envMap); }
}
function size() { const w = innerWidth, h = innerHeight; gl.setPixelRatio(Math.min(devicePixelRatio || 1, set.high ? 1.5 : devicePixelRatio > 1 ? 1 : 0.75)); gl.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); cam.userData.h = gl.domElement.height; dust.size(gl.domElement.height, cam.fov); }
function quality() { sky.shadows(set.high ? 2048 : 1024, set.high ? 330 : 150); town.quality(set.high); dust.low(!set.high); size(); }
addEventListener('resize', size); quality();

// ── The loop: game in fixed steps, picture as often as the screen wants ──
let picMs = 1000 / 60, acc = 0, last = 0, time = 0, playing = false, finished = 0, kicked = 0;
// The camera on a machine (actors/machineview.js): how close the work is. With the post pounder on the machine says so itself (its view and tip)
view.task = () => { const P = yard.working ? build.pass : null, near = (a, b) => 1 - clamp((P.near - a) / (b - a)); if (P?.kind === 'drivem') return P.phase === 'walk' || P.phase === 'ride' ? { work: near(5, 11) } : { work: 1, busy: true }; if (P?.kind === 'dig' && me.on) return P.phase === 'drive' ? { work: P.post ? near(6, 13) : 0 } : { work: 1, busy: true }; return { work: forksNear(), busy: me.on?.bit?.depth > 0.05 }; };
/** The forks: 1 where they can take or set something down, less the further the place for what they carry is, 0 anywhere else. */
const noKey = () => '', forksNear = () => { const m = me.on, F = m?.forks, h = F && m.tool === 'forks' ? haul.load?.forkHint(noKey) : null; if (!h) return 0; if (h.loud) return 1; if (!h.mark) return 0; const t = F.tip(); return 1 - clamp((Math.hypot(h.mark[0] - t.x, h.mark[2] - t.z) - 6) / 7); };
const toldView = new Set(); let seatT = 0;
/** How to move the camera, once for the machines and once for the mini excavator. */
function tellView(dt) {
  const m = me.on !== truck && me.on; if (!m || bot) { seatT = 0; return; } const boom = m.boom && !m.pounds, k = boom ? 'boom' : m === lift ? 'lift' : 'plain', dv = input.device, L = dv === 'pad' ? 'right stick' : 'mouse'; seatT += dt; if (toldView.has(k) || seatT < 1 || hud.saying) return; toldView.add(k); if (m === lift) { hud.say(lifts.first(dv), 7); return; }
  hud.say(dv === 'touch' ? (boom ? 'Drag on the right to swing the boom, up and down reaches. While it digs, that looks around' : 'Drag on the right to look around') : boom ? `The ${L} swings the boom, up and down reaches. ${dv === 'pad' ? 'Press it in' : 'Hold C'} to look around` : `Use the ${L} to look around. It comes back when you drive off`, 6);
}
/** How the work in hand wants to be looked at. The camera stays the one that follows you (actors/camera.js): this only leans it. */
const shotOf = (P) => { const c = P.cam?.(), L = P.lane; if (!c || c.pos) return { dist: 12, height: 6.5, yaw: L ? -0.4 * L.st : 0, look: null, k: 2.4, line: L ? Math.atan2(-L.ux, -L.uz) : undefined }; c.line = L && !me.on ? Math.atan2(-L.ux, -L.uz) : undefined; return c; };
const carBox = new Map();                                                       // the neighbours' cars are solid, wherever they are now
function cars() {
  const p = me.state, Q = (duo?.mates || []).map((m) => m.state); for (const c of life.state.cars.cars) { let b = carBox.get(c); const near = c.mode !== 'away' && !c.gone && Math.min(Math.hypot(c.x - p.x, c.z - p.z), ...Q.map((q) => Math.hypot(c.x - q.x, c.z - q.z))) < 90; if (b) { world.remove(b); if (!near) { carBox.delete(c); continue; } } else if (near) carBox.set(c, b = { hx: c.W / 2, hz: c.L / 2, top: 5, tag: 'traffic' }); else continue; b.x = c.x; b.z = c.z; b.rot = c.h; crash.box(b, c); world.add(b); }
  for (const [c, b] of carBox) if (!life.state.cars.cars.includes(c)) { world.remove(b); carBox.delete(c); }
}
const IDLE = { down: false, pressed: false, released: false, held: 0 };
function step() {
  // i.yaw is which way the picture faces: a push on a post follows it. (This note sat mid-line from 499c0fa to 2026-12-21 and hid the rest of the line: the game stepped before Start and passing cars were not solid.)
  let i = input.step(H); if (away) return;      // the controller chose the next Project on a card just now: this step's yard is put away, and so are the steps still to come in this picture
  i.yaw = bot ? undefined : Math.atan2(cam.matrixWorld.elements[8], cam.matrixWorld.elements[10]); i.late = vary.on && beatOn ? Math.min(MISS.late, picMs / 2 + 8) : 0; duo?.pre(H); if (!playing) return; cars();
  if (bot && build.pass && yard.working) { const b = bot(H, build, me.state); i.mx = b.mx; i.my = b.my; i.act.pressed = b.act && !bot.act; i.act.down = bot.act = !!b.act; if (b.alt !== undefined) { i.alt.pressed = b.alt && !bot.alt; i.alt.down = bot.alt = !!b.alt; } }
  if (me.leap.up) { if (you.mode !== 'free') me.leap.stop(); else { if (i.use.pressed || i.act.pressed) me.leap.down(); i = { ...i, act: IDLE, use: IDLE, alt: IDLE, choose: 0 }; } }      // in the air or up on something: the other keys wait until he is down. Up on something E and Space take him down, and the line at the bottom says so
  if (yard.working && build.pass?.keys) i = build.pass.keys(i);      // at the cut E presses the saw down: nobody else reads it then
  pick.step(i, i.yaw); folks.step(H, i); { const bad = yard.working && !me.on && you.mode === 'free' ? mh.troubles?.mark(you) : null; pick.note = bad && Math.hypot(bad[0] - me.state.x, bad[2] - me.state.z) < 10 ? { x: bad[0], y: bad[1], z: bad[2], say: 'Step off the work first. It waits for you' } : null; }
  bog.step(H, me.on ? i : null); marks.ruts.damp = wetNow(); me.state.mire = /barrow$/.test(me.state.carry || me.state.tool || '') ? 1 - 0.4 * Math.min(1, bog.softAt(me.state.x, me.state.z)) : 1;
  scrap?.step(i); wrap?.step(i); if (ready) { if (guest) ready.hear(duo.now.cm, H); else ready.step(H); const r = ready.state; if (r.mode !== readyWas) { readyWas = r.mode; life.set({ things: r.mode === 'wait' ? [{ x: r.x, z: r.z, hx: 4.1, hz: 13.5, rot: r.h }] : [] }); } } if (CB && !guest) truck.become(CB.co.use.truck), haul.trailer.become(CB.co.use.trailer); backDoor(); haul.step(i); yard.step(H, i); temp?.step(); kit.step(i); if (!E.point && (E.on || !atFeet(plain))) gates.step(i); kit.last(i, !!atFeet(plain)); haul.after(); help.update(); if (!guest) help.slip(H, mh, cam, how.level); mh.busy = yard.working && !build.pass?.free; mh.step(H, i, view.yaw); wrap?.after(); if (E.point) grabs.rest(H); crash.level = how.level; crash.step(H, mh, duo, Math.hypot(i.mx, i.my) > 0.3); knocks.step(H); duo?.post(H);
  if (i.honk.pressed && !me.on) emit('horn', { who: 'player', x: me.state.x, y: 5, z: me.state.z }); CR?.step(H, i); hotwire.step(H, i, fence, build);
}
/** He keeps a post plumb for somebody who sets it: what the name plate and the sign on the post read then (fence/now/postsigns.js). null: he doesn't, or it is a big post, or the page has the jobs as they were. */
let held = null, heldOf = null; const holding = () => { const W = vary.on && beatOn && yard.working && !build.pass && build.help ? duo?.with : null; return W?.on && /^set\d/.test(W.c || '') && W.cp >= 0 && !bigPost(fence.posts[W.cp]) ? (heldOf === fence ? held : (heldOf = fence, held = makeHeld(fence)))(W, fence.t || 0) : null; };
function frame(real) {
  const dt = mh.warp(real); picMs = real * 1000;
  acc = Math.min(acc + dt, 0.1); while (acc >= H - 1e-7) { step(); acc -= H; } const a = clamp(acc / H); time += dt; U.uTime.value += dt;
  driveview.aim({ fence, pass: yard.working ? build.pass : null, others: duo?.others }); toolview.aim({ fence, pass: build.pass, others: duo?.others, grip: steel.grip }); const kick = away ? 0 : mh.draw(dt, a); if (kick) view.shake(kick); const L = mh.lens(real, view.yaw, cam.aspect), look = input.takeLook(); if (me.on?.boom && !me.on.pounds && !input.eye && !(me.on.bit.depth > 0.05)) look.x = look.y = 0; look.hand = !!(look.x || look.y); tellView(real); view.zoom = L.zoom; look.x += L.x; look.y += L.y; if (build.done) finished += dt;
  const framed = yard.working && !!build.pass && !build.pass.free && !build.pass.walks && (!build.pass.now || build.pass.frame) && !build.going && (!duo || you.mode === 'free') && !me.on && !build.done; view.hint = framed ? shotOf(build.pass) : null; if (framed && build.kickNow > kicked + 0.04) view.shake(build.kickNow * 0.7); kicked = build.kickNow;
  shots.update(dt, look, { pass: false, aim: yard.aim, finish: build.done && !shots.glided && finished > 0.2 });
  boxes?.draw(); crash.draw(); noise.step(dt); if (ready) { readyView.draw(dt); readyClock(); } folks.draw(dt); spill.update(dt); standing.update(cam, dt); steel.update(dt, { player: me.state, pass: build.pass, others: duo?.others }); tear?.update(dt); duo?.draw(cam); kit.draw(dt); toolview.update(dt, { fence, pass: build.pass, others: duo?.others, strung: steel.strung }); driveview.update(dt, { fence, pass: yard.working ? build.pass : null, others: duo?.others }); pullrig.update(dt, fence); const mine = holding(); fx.update(dt, cam, build.pass, mine); marks.update(dt); dust.update(dt); beacon.update(dt, me.state); daylight(dt); cam.updateMatrixWorld(); town.update(cam); life.listen((cam.position.x + me.state.x) / 2, (cam.position.z + me.state.z) / 2, Math.atan2(cam.matrixWorld.elements[8], cam.matrixWorld.elements[10])); life.update(dt, cam); wrap?.draw(); pick.draw(dt, input.device === 'touch'); toolglow.draw(dt, playing && !build.done); if (sections) lightUp(); if (zones && playing) zones.draw(dt); hud.update(dt, { playing, finished, glided: shots.glided });
  const now = yard.working && build.pass ? build.pass.now || null : null; closeup.update(dt, now, G.fps); plate.update(dt, now || mine?.now || null, closeup.rect); rumble.update(dt, now);
  gl.info.reset(); gl.render(scene, cam); closeup.draw();
}
let raf = 0, n = 0, ft = 0, worst = 0, slow = 0;
const loop = (now) => { raf = requestAnimationFrame(loop); const real = now - last, dt = Math.max(0.001, Math.min(0.1, real / 1000 || 0.016)); last = now; frame(dt); n++; ft += real; worst = Math.max(worst, real); if (ft > 500) { const r = gl.info.render; G.fps = n * 1000 / ft; slow = closeup.open ? slow : playing && set.high && !set.mine && G.fps < 40 ? slow + 1 : 0; if (slow > 11) { slow = 0; set.high = false; quality(); hud.say('Graphics set to low to keep it smooth. G sets it back', 5); } if (!$('stats').hidden) $('stats').textContent = `${G.fps.toFixed(0)} frames a second\n${worst.toFixed(0)} ms slowest\n${r.calls} draws, ${(r.triangles / 1000).toFixed(0)}k triangles\n${presslog.text()}`.trimEnd(); n = ft = worst = 0; } };
const go = () => { cancelAnimationFrame(raf); if (!document.hidden && !Q.has('still')) { last = performance.now(); raf = requestAnimationFrame(loop); } }; document.addEventListener('visibilitychange', go);

const another = () => { closeTown(); Q.set('seed', newSeed() % 1000000); for (const k of ['go', 'at']) Q.delete(k); location.href = `?${Q}`; }; hud.newTown = duo ? () => duo.next() : another;
// the next yard in this town: he drives there from here. Nobody left who fits: a new neighbourhood
let nextKey = null; const toYard = (at) => { const from = leave(S, truck); if (duo) return duo.next(at, seed, from); Q.set('at', at); Q.set('go', '1'); Q.set('from', from); location.href = `?${Q}`; };
hud.another = () => (nextKey ? toYard(nextKey) : hud.newTown()); hud.nextYard = () => (nextKey = nextAt(S, seed, Object.keys(book.done), want, lastThree())) && `${S.sites.find((l) => l.key === nextKey).num} ${S.name}`;
hud.standing = Object.keys(book.done).length;
/** The fence is finished: it goes in the town's book, and here is who is left on the street. */
hud.street = () => { book.save(S.at, fence, build.money, project); const done = Object.keys(book.done); return { done: done.length, money: book.money, left: offers(S, seed, done, lastThree()) }; };
hud.pick = (at) => { if (!duo) for (const k of ['shape', 'height', 'colour', 'weight', 'kind', 'style', 'stain', 'old', 'posts', 'gate', 'hot', 'bend']) Q.delete(k); toYard(at); };
addEventListener('keydown', (e) => { if (e.repeat || e.ctrlKey) return; if (e.code === 'KeyG') graphics(); else if (e.code === 'KeyF') $('stats').hidden = !$('stats').hidden; else if (e.code === 'KeyN' || (CR && e.code === 'KeyB')) bKey(); });
/** B in Career: the board, the shop, the yard crew. N in Quick Build: the finished card again, or a new neighbourhood. On a controller both are Share. */
function bKey() { if (CR) CR.key(); else if (!hud.again()) hud.askNew(hud.newTown); }
function graphics() { set.high = !set.high; set.mine = true; try { localStorage.setItem('ph3d.gfx', set.high ? 'high' : 'low'); } catch { /* private window */ } quality(); hud.say(`Graphics: ${set.high ? 'high' : 'low'}`, 1.6); }
$('stats').hidden = Q.get('stats') !== '1';
const start = async () => {
  if (yard.groundFor(how.level)) steel.soilView?.();
  gl.domElement.focus(); if (!bot) { try { gl.domElement.requestPointerLock()?.catch?.(() => {}); } catch { /* drag to look instead */ } }
  fence.hard = how.level; haul.attach({ help, calm: !how.level, scene, level: how.level, you: () => you }); haul.toss = (v, up) => mh.toss?.(you, v, up); if (haul.load) haul.load.goose = hud.goose; try { await stir(); } catch (e) { console.warn('Knockdowns are off:', e); if (duo && !duo.playing) duo.begin(mh, you, 0); } playing = true; hud.start();
};

// ── Career: the next Project in the same page. The old fence stays standing; everything that belonged to its yard is put away ──
async function switchTo(...a) { try { return await change(...a); } finally { moving = false; } }      // whatever goes wrong on the way, he can use his hands again
async function change(lot, J, R) {
  moving = true; lifts.away();
  const from = S.at, kept = build.done, stays = !kept && CR.stays(S.at, project) && (build.progress > 0 || !!CB.co.sites[S.at]); if (stays) { yard.clear(); standing.keep(fence, steel, S.at); } else if (kept) standing.keep(fence, steel); else steel.dispose(); standing.drop(lot.key); tear?.dispose(); temp?.dispose(); gates.dispose?.(); wrap?.dispose(); wrap = null; ready?.clear(); yard.dispose?.();
  for (const c of help.crew) c.person.obj.removeFromParent(); haul.load?.dispose(); haul.shed?.dispose?.(); haul.load = null; haul.shed = null; away = true; if (mh.dispose) mh.dispose(); mh = await makeMayhem({ level: 0 }); away = false; you = mh.you(me);
  const unseen = stays && duo?.guest && !build.progress; if (unseen) standing.drop(from);      // the friend came in later: this page only knows what stands there from the company's book
  crash.makeRoom(() => false); CAREER.aim(S, lot, world); if (unseen) for (const [at, f] of CAREER.halfBuilt(CB, S)) if (at === from) standing.half(f, at); C = S.customer; project = J; job = jobSeed(S, seed);
  yard = makeYard({ S, world, me, auger, loader, ex, seed: job, duo, project: J, keep: true, digger: CR.digger(J) }); looseFrom(); build = yard.build; fence = yard.fence; repoint();
  haul.retarget(yard, R?.(S.truck)); lifts.retarget(yard); steel = createFenceView({ scene, renderer: gl, fence, ground: yard.ground, dress, seed: job }); life.set({ fence });
  help = makeHelp({ S, yard, world, truck, auger, seed: job }); scene.add(...help.crew.map((c) => c.person.obj)); help.crew.forEach((c) => mh.crew(c)); duo?.retarget({ yard, build, fence, help }); CR.wake(lot.key, yard); shots = makeShots({ cam, view, world, build, me, folk: () => [me.state, ...help.crew.map((c) => c.state || c.st).filter(Boolean)] });
  kit.dispose(); kit = makeTools({ scene, me, yard, haul, truck, place, duo, mix, loaded: CB ? () => CB.co.tools.loaded : null, levels, byHand: () => !!yard.byHand?.(), water: (x, z) => wrap?.water(x, z) ?? true, say: (s) => hud.say(s, 3) }); toolview.clear(); driveview.clear(); pullrig.clear(); dust.retarget({ fence, build }); marks.retarget({ yard, fence }); marks.crew(help.crew); crash.makeRoom(offWork(fence, yard.lay.spots)); knocks.reset();
  hud.retarget(yard); tear = makeTear({ scene, gl, fence, dress, env: steel.envMap, seed: job, me, trailer, world, mh: () => mh, you: () => you, duo, build }); yard.onWall = onWall; yard.offWall = offWall; finished = 0; kicked = 0;
  gates = makeGates({ fence, me, yard, redo: (r, wait) => yard.redo(r, wait), can: () => !duo || !build.done }); build.auto = !!bot || Q.get('auto') === '1'; temp = makeTemp({ fence, yard, haul, trailer: haul.trailer, mh: () => mh, level: () => how.level, me, duo, seed: job });
  if (playing) { fence.hard = how.level; haul.attach({ help, calm: !how.level, scene, level: how.level, you: () => you }); haul.toss = (v, up) => mh.toss?.(you, v, up); if (haul.load) haul.load.goose = hud.goose; try { await stir(); } catch (e) { console.warn('Knockdowns are off:', e); if (duo && !duo.playing) duo.begin(mh, you, 0); } }
  steel.relight(gl, warmth()); lit = -9; moving = false; return kept;
}
const CR = CAREER ? CAREER.makeCareer({ boot: CB, standing, weather, ready, lifts, gl, S, world, scene, truck, auger, loader, ex, me, haul, hud, view, input, life, get kit() { return kit; }, marks, get help() { return help; }, get yard() { return yard; }, get build() { return build; }, get fence() { return fence; }, get how() { return how; }, get playing() { return playing; }, get folks() { return folks; }, get mh() { return mh; }, get you() { return you; }, switchTo, bot, duo }) : null; if (duo) duo.career = CR; CR?.wake(S.at, yard);
folks = makeFolks({ career: !!CR, get co() { return CR?.co; }, get hired() { return CR?.co?.crew; }, /** Who of them was at work here before he came: play/gang.js. */ get keen() { return CR?.keen; }, /** The crew on its own: { lots }, see play/outplay.js. */ get outs() { return CR?.outs; }, away: (id) => !!CR?.co?.out?.some((o) => o.men.includes(id)), get pick() { return pick; }, shout: emit, get mood() { return CR?.mood || null; }, get truckId() { return CR?.co?.use?.truck; }, truck, S, life, me, haul, hud, cam, scene, world, duo, seed, y: place.y, get yard() { return yard; }, get build() { return build; }, get fence() { return fence; }, get level() { return how.level; }, get help() { return help; }, get kit() { return kit; }, get mh() { return mh; } });      // the customer, the neighbours, the kid's ball
const G = window.PH = { closeup, plate, rumble, presslog, boxes, noise, folks, ready, bog, weather, WX, get sections() { return sections; }, get wrap() { return wrap; }, driveview, pullrig, hotwire, get tools() { return kit; }, toolglow, get temp() { return temp; }, get gates() { return gates; }, duo, book, standing, THREE, S, scene, cam, gl, me, truck, auger, loader, ex, lift, lifts, trailer, haul, get yard() { return yard; }, get build() { return build; }, get fence() { return fence; }, view, get shots() { return shots; }, input, world, town, sky, hud, life, sound, get help() { return help; }, crash, knocks, spill, get beacon() { return beacon; }, dust, marks, zones, get steel() { return steel; }, toolview, get tear() { return tear; }, get career() { return CR; }, get wrap() { return wrap; }, get mh() { return mh; }, get you() { return you; }, get pick() { return pick; }, get grabs() { return grabs; }, get scrap() { return scrap; }, E, frame, step, set, fps: 0, start, another, get hour() { return hour; },
  key(code, down = true) { dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code, bubbles: true })); },
  run(sec, keys = [], each = null) { for (const k of keys) G.key(k); for (let i = 0; i < sec * 60; i++) { frame(H); if (each?.(i / 60)) break; } for (const k of keys) G.key(k, false); } };
await gl.compileAsync(scene, cam); frame(1 / 60); frame(1 / 60); view3d.style.visibility = ''; go(); setTimeout(startKit, 60); whenKit(() => closeup.warm());      // the kit comes in behind the start card (shared/kit.js)
  if (how.level && !guest) setTimeout(loadPhysics, 600);
if (duo) {
  const mate = () => { const e = document.querySelector('.mate'), f = $('friend'); if (f) f.hidden = !parent.PHLINK.room; if (e) e.textContent = CR && !parent.PHLINK.linked ? '' : duo.hereWords; }; duo.onMate = mate;
  duo.onGo = async (level, at, call, day) => { how = LEVELS.find((l) => l.id === level) || LEVELS[1]; if (CR) { await CR.follow(call); CR.news(day); } if (at) me.jump(...at); duo.restore(); hud.hideCard(); await start(); if (!input.locked) hud.say('Click the picture to look around with the mouse', 5); };
  duo.whileHidden((dt) => { acc = Math.min(acc + dt, 0.5); while (acc >= H - 1e-7) { step(); acc -= H; } life.state.update(dt); }); if (guest && CR) CR.wait(); else if (guest) hud.wait(duo.pal.name); else (CR || hud).intro(start); duo.ready(); mate();
} else if (CR) CR.intro(start); else if (Q.get('go') === '1') { hud.hideCard(); start().then(() => { if (!input.locked && !bot) hud.say('Click the picture to look around with the mouse', 5); }); } else hud.intro(start);

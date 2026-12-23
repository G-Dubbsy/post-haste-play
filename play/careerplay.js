// play/careerplay.js — Career K1 on the page: the morning at the shop, the board, the machine on the trailer, the next call
// without a reload, the shop to go back to, sundown and the end-of-day card. The book and the clock are play/career.js.
//   boot()                   before the town is drawn: the company, today's board, every call's yard dressed, the curbs cleared
//   parkAt(B, world)         where the truck stands in the morning: at the shop's curb
//   aim(S, lot, world)       the street's customer is now this lot (its curb is where the truck parks)
//   makeCareer(X)            the rest, once the page is built. X: what main.js has (getters for the Project in hand)
// One player for now: friend.html never opens it (the card says so).
import * as THREE from 'three';
import { makeStreet, siteOf, lineOf } from '../gen/street.js';
import { dressProject } from '../gen/project.js';
import { sortSolids } from '../gen/solids.js';
import { lotToWorld } from '../gen/lot.js';
import { newSeed } from '../gen/rand.js';
import { clearBehind } from './curb.js';
import { pack } from './town.js';
import { KINDS } from './spots.js';
import { loadCompany, newCompany, saveCompany, morning, finish, bank, endDay, tick, sundown, leftToday, routeTo, curbOf, carsInWay, clockWords, DAY, MACHINES } from './career.js';
import { BIG, STEPPED, LEVELS, TOP, ROOM, roomOf, toolsFor, kindsOfCall, buyTool, upTool, levelOf, nextOf, titleOf, loadTool, packFor, timesOf } from './toolrules.js';
import { makePics } from './toolpics.js';
import { SKINS } from '../shared/skins.js';
import { emit } from '../shared/bus.js';

const LS = (() => { try { return localStorage; } catch { return null; } })(), seed6 = () => newSeed() % 1000000, $ = (id) => document.getElementById(id);
const cash = (v) => `${Math.round(v) < 0 ? '-' : ''}$${Math.abs(Math.round(v)).toLocaleString('en-CA')}`, { hypot, atan2, abs } = Math;

export function boot() {
  const co = loadCompany(LS) || newCompany(seed6()); let day = morning(co, seed6);
  if (!leftToday(co, day.calls).length) { endDay(co); day = morning(co, seed6); }      // the whole board was done but the day never ended: a new morning
  saveCompany(co, LS);
  const left = leftToday(co, day.calls), first = left.find((c) => c.at === co.today.at) || left[0], S = makeStreet(day.seed, first.at), shop = S.sites.find((l) => l.shop);
  for (const c of left) { const lot = S.sites.find((l) => l.key === c.at); dressProject(lot === S.customer ? S : siteOf(S, lot), c.J); }      // every call's sheds, pools and trees, before the town is drawn
  const lots = [shop, ...left.map((c) => S.sites.find((l) => l.key === c.at))], gone = new Set(carsInWay(S, lots));
  if (gone.size) { S.cars = S.cars.filter((c) => !gone.has(c)); S.solids = S.solids.filter((o) => !gone.has(o.of)); } sortSolids(S);
  return { co, day, calls: day.calls, seed: day.seed, S, shop, first, project: first.J, book: { done: co.done, money: co.money } };
}
export function parkAt(B, world) { const T = curbOf(B.shop); clearBehind({ truck: T }, world); return T; }
export function aim(S, lot, world) { S.customer = lot; S.at = lot.key; S.line = lineOf(lot); S.num = lot.num; S.truck = curbOf(lot); clearBehind(S, world); }

export function makeCareer(X) {
  const { boot: B, S, world, scene, truck, auger, loader, ex, me, haul, hud } = X, co = B.co, calls = B.calls, shop = B.shop, rigs = [auger, loader, ex], hs = shop.house;
  const trailer = haul.trailer; if (co.wear) { truck.wear = co.wear.truck; trailer.wear = co.wear.trailer; }      // yesterday's dents and mud are still on it
  const calm = () => !X.how.level, save = () => { co.wear = { truck: truck.wear, trailer: trailer.wear }; return saveCompany(co, LS); }, lotOf = (at) => S.sites.find((l) => l.key === at), left = () => leftToday(co, calls);
  let handSaid = false, phase = 'morning', current = null, banked = null, seen = false, inBox = false, saveT = 5, dusk = null, pickAt = B.first.at, machine = co.machine;
  // ── where each machine lives on the shop's apron ──
  const homeOf = new Map(); for (const [m, lx, lz, fx, fz] of [[auger, hs.x0 + 9, -11, hs.x0 + 9, -6], [loader, hs.x0 + 29, -11, hs.x0 + 34, -11], [ex, hs.x0 + 19.5, -13, hs.x0 + 19.5, -8]]) { const [x, z] = lotToWorld(shop, lx, lz), [a, b] = lotToWorld(shop, fx, fz); homeOf.set(m, [x, z, atan2(-(a - x), -(b - z))]); }
  const park = (m) => { if (m.bit) m.bit.depth = -0.6; m.place(...homeOf.get(m)); }, atShop = (m) => { const h = homeOf.get(m); return hypot(m.state.x - h[0], m.state.z - h[1]) < 45; };
  park(auger); const rigOf = (id) => rigs.find((m) => m.kind === id) || auger, digsM = (m) => !!m && (m === auger || m === ex), nameOf = (m) => m.name || 'auger';
  const curb = curbOf(shop); clearBehind({ truck: curb }, world); const mark = [curb.x, 4, curb.z, 'Shop'];
  // ── the shop's parking box: orange on the road, like the one at a Project (play/drive.js) ──
  const box = { x: curb.x, z: curb.z, h: curb.heading, hl: 34, hw: 9 }, g = new THREE.Group(), fill = new THREE.MeshBasicMaterial({ color: '#ff8a1e', transparent: true, opacity: 0.16, depthWrite: false, toneMapped: false }), line = new THREE.MeshBasicMaterial({ color: '#ffb02e', transparent: true, opacity: 0.8, depthWrite: false, toneMapped: false });
  { const f = new THREE.Mesh(new THREE.PlaneGeometry(box.hw * 2, box.hl * 2).rotateX(-Math.PI / 2), fill); f.position.y = 0.06; g.add(f); for (const [w, d, x, z] of [[box.hw * 2, 0.5, 0, box.hl], [box.hw * 2, 0.5, 0, -box.hl], [0.5, box.hl * 2, box.hw, 0], [0.5, box.hl * 2, -box.hw, 0]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), line); m.position.set(x, 0.07, z); g.add(m); } }
  g.position.set(box.x, 0, box.z); g.rotation.y = box.h; g.renderOrder = 2; g.visible = false; scene.add(g);
  const inShopBox = () => { const t = truck.state, dx = t.x - box.x, dz = t.z - box.z, c = Math.cos(box.h), s = Math.sin(box.h); return abs(dx * c - dz * s) < box.hw + 3 && abs(dx * s + dz * c) < box.hl + 6; };
  const route = (T) => routeTo(S, { x: truck.state.x, z: truck.state.z, heading: truck.state.heading }, T);
  const busy = () => !!current && !X.build.done, begun = () => busy() && (X.build.progress > 0 || !!X.build.pass);      // some work is in the ground: standing in the yard is not begun
  // ── the money: a finished fence is paid into the company at once; what comes or goes after that is too ──
  function settle() { if (!current) return; const Bd = X.build; if (Bd.done && banked === null) { finish(co, current.at, pack(X.fence, current.J), Bd.money); banked = Bd.money; if (haul.cargo) co.machine = haul.cargo.kind; save(); } else if (banked !== null && Bd.money !== banked) { bank(co, Bd.money - banked); banked = Bd.money; } }
  /** Nothing that digs came along, and nothing is on its way: the holes are dug by hand (fence/passes/handdig.js). */
  // no post of this Project within 160 ft of the machine. Every post counts: a farm's first side runs a long way past its first post
  const farOff = (d) => X.fence.posts.every((p) => hypot(d.state.x - p.mx, d.state.z - p.mz) > 160);
  const noDigger = () => { if (phase !== 'work' || haul.drive.on || !X.fence.sides.length || (digsM(haul.cargo) && haul.onDeck(haul.cargo)) || digsM(me.on)) return false; return [auger, ex].every(farOff); };
  /** Can this call be taken now? '' yes, or why not. */
  function why(c) {
    if (co.done[c.at] !== undefined) return 'Done'; if (sundown(co, calm())) return 'The sun is down'; if (busy()) return `Finish ${current.num} ${S.name} first`;
    const m = haul.cargo, on = m && haul.onDeck(m);
    if (!c.digs && on) return `${c.J.spec?.temp ? 'Panels fill the trailer' : 'No holes on that one'}: leave the ${nameOf(m)} at the shop first`;
    if (m && !on && !atShop(m) && (me.on !== m || !c.digs)) return c.digs ? `Get the ${nameOf(m)} back on the trailer first` : `Take the ${nameOf(m)} back to the shop first`;
    return '';
  }
  // ── the big tools: what the company owns, and which of them are on the truck (play/toolrules.js) ──
  const kindsAt = (c) => kindsOfCall(c.J), missing = (c) => { const L = toolsFor(kindsAt(c)).filter((id) => !BIG[id].always && !co.tools.loaded.includes(id)); return L.length ? `<br>Slow without ${L.map((id) => BIG[id].the).join(', ')}` : ''; };
  const atSite = (id) => { const s = X.kit?.list.get(id)?.s; return busy() && !!s && s !== 'a'; };
  /** The colour of a level in the shop: the same as the tool itself. */
  const tint = (lv) => (lv < 0 ? '#8a4b3a' : lv ? SKINS[lv].paint : '#9c5a2e'), pct = (v) => `${Math.round(v * 100)}%`;
  /** How fast it goes, as a bar in the colour of its level, and behind it in pale how fast the next one would. */
  const speed = (now, lv, n) => `<span class="speed" style="display:block;position:relative;height:9px;border-radius:5px;overflow:hidden;background:rgba(60,60,60,.16)">${n ? `<i style="position:absolute;inset:0 auto 0 0;width:${pct(n.speed)};background:${tint(n.lv)};opacity:.38"></i>` : ''}<i style="position:absolute;inset:0 auto 0 0;width:${pct(now)};background:${tint(lv)}"></i></span>`;
  const pics = makePics(X.gl), low = (s) => s[0].toLowerCase() + s.slice(1);
  /** What the bad ones cost on this Project, in minutes. */
  const lateWords = () => { const L = Object.entries(X.kit?.late || {}).filter(([, s]) => s > 3), t = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`; if (!L.length) return ''; return `<p class="late">Slow tools cost you <b>${t(L.reduce((a, [, s]) => a + s, 0))}</b> on this one: ${L.map(([id, s]) => `${co.tools.own.includes(id) && (BIG[id].always || co.tools.loaded.includes(id)) ? low(titleOf(id, levelOf(co.tools, id))) : `no ${low(BIG[id].name)}`} ${t(s)}`).join(', ')}.</p>`; };
  /** A tile for each: its picture and level, how fast it is, the next step with its price and one button for it, and one to put it on the truck. */
  function toolRow() {
    const T = co.tools, full = roomOf(T.loaded), WORK = { drive: 'driving posts', set: 'setting posts', mesh: 'pulling mesh', fwire: 'page wire', rail: 'cutting the last rail', stringer: 'stringers', board: 'boards', tops: 'post tops' }, off = 'disabled style="opacity:.5;padding:9px 5px;font-size:13px;white-space:nowrap;flex:1"', pad = 'style="padding:9px 5px;font-size:13px;white-space:nowrap;flex:1"';
    const tile = (id) => {
      const b = BIG[id], lv = levelOf(T, id), own = lv >= 0, n = nextOf(T, id), on = own && T.loaded.includes(id), site = busy() && own && (on || b.always) && atSite(id), fits = full + b.room <= ROOM, now = own ? LEVELS[lv].speed : b.bare;
      const up = !n ? '<span style="flex:1;font-weight:800;color:#a87400;align-self:center">The best there is</span>' : site ? `<button ${off}>It is at the Project</button>` : `<button class="up" ${co.money < n.price ? off : `data-up="${id}" style="padding:9px 5px;font-size:13px;white-space:nowrap;flex:1;background:#e8641c;color:#fff"`}>${own ? 'Move up' : 'Buy'}, ${cash(n.price)}</button>`;
      const load = !own || b.always ? '' : `<button class="${on ? 'on' : ''}" ${site || (!on && !fits) ? off : `data-tool="${id}" ${pad}`}>${on ? 'On the truck' : fits ? 'Load it' : 'No room'}</button>`;
      return `<div class="tile" data-tile="${id}" style="flex:1 1 190px;max-width:226px;background:${lv === TOP ? '#fbe7ac' : '#efe7d3'};border-radius:12px;padding:8px 10px;text-align:left;font-size:13px;line-height:1.3;display:flex;flex-direction:column;gap:4px"><div style="display:flex;gap:8px;align-items:center;min-height:50px"><img data-pic="${id}:${own ? lv : 1}" alt="" style="width:75px;height:50px;${own ? '' : 'opacity:.45'}"><span><b>${own ? titleOf(id, lv) : b.name}</b></span></div><span>${own ? `Level ${lv} of ${TOP}. Speed ${pct(now)}` : `Not yours yet. By hand ${pct(now)}`}</span>${speed(now, own ? lv : -1, n)}<span style="color:#55626c">${n ? `Next: <b>${n.name}</b>, speed ${pct(n.speed)}` : 'Full speed'}<br>For ${b.for.map((k) => WORK[k]).join(', ')}${b.room > 1 ? `. Room ${b.room}` : ''}</span><div style="display:flex;gap:6px;margin-top:auto">${up}${load}</div></div>`;
    };
    return `<p><b>Big tools.</b> On the truck: room ${full} of ${ROOM}. The come-along always rides along.</p><div class="row" id="tools">${STEPPED.map(tile).join('')}</div>`;
  }
  /** A tool went up: its picture big in the middle for a moment, with a sound. Gold stays longer. Any key or click ends it. */
  let shown = null; function moment(id, lv, was) {
    shown?.(); const gold = lv === TOP, d = document.createElement('div'), c = tint(lv), secs = gold ? 3.4 : 1.7, sec = document.createElement('style'); d.id = 'levelup'; d.dataset.level = lv; d.style.cssText = `position:fixed;inset:0;z-index:40;display:grid;place-items:center;overflow:hidden;background:rgba(14,20,26,.86);animation:luFade ${secs}s both;cursor:pointer`;
    sec.textContent = '@keyframes luFade{0%{opacity:0}8%{opacity:1}82%{opacity:1}100%{opacity:0}}@keyframes luPop{0%{transform:scale(.3) rotate(-14deg)}60%{transform:scale(1.12) rotate(3deg)}100%{transform:none}}@keyframes luTurn{to{transform:rotate(50deg)}}@keyframes luBar{from{width:var(--a)}to{width:var(--b)}}';
    d.innerHTML = `<div style="position:absolute;width:150vmax;height:150vmax;left:calc(50% - 75vmax);top:calc(50% - 75vmax);background:repeating-conic-gradient(${c}${gold ? 'aa' : '55'} 0 9deg,transparent 9deg 18deg);-webkit-mask:radial-gradient(circle,#000 ${gold ? 12 : 8}%,transparent ${gold ? 46 : 30}%);mask:radial-gradient(circle,#000 ${gold ? 12 : 8}%,transparent ${gold ? 46 : 30}%);animation:luTurn ${secs}s linear both"></div><div style="position:relative;text-align:center;color:#fff;text-shadow:0 2px 10px rgba(0,0,0,.7)"><img src="${pics.of(id, lv)}" alt="" style="width:min(${gold ? 520 : 390}px,70vw);display:block;margin:0 auto;filter:drop-shadow(0 12px 22px rgba(0,0,0,.5));animation:luPop .5s both"><div style="font:italic 900 ${gold ? 54 : 40}px/1.05 'Arial Black',Impact,sans-serif;${gold ? 'color:#ffd23c' : ''}">${gold ? 'GOLD!' : `Level ${lv}: ${LEVELS[lv].name}`}</div><div style="font-weight:700;font-size:21px;margin:6px 0 10px">${BIG[id].name}. ${gold ? 'Full speed, the best there is' : timesOf(was, LEVELS[lv].speed)}</div><div style="width:300px;height:14px;border-radius:7px;background:rgba(255,255,255,.25);margin:0 auto;overflow:hidden"><div style="--a:${pct(was)};--b:${pct(LEVELS[lv].speed)};height:100%;background:${lv === 4 ? '#f2f6fa' : c};animation:luBar .8s .3s both"></div></div></div>`;
    d.append(sec); document.body.append(d); emit(gold ? 'levelGold' : 'levelUp', {}); const end = () => { clearTimeout(t); d.remove(); removeEventListener('keydown', end); if (shown === end) shown = null; }, t = setTimeout(end, secs * 1000); shown = end; d.onclick = end; addEventListener('keydown', end);
  }
  /** The buttons on the tiles, and the pictures, which come once the card is up. */
  const wireTools = (el, again) => {
    pics.fill(el);
    for (const b of el.querySelectorAll('[data-up]')) b.onclick = () => { const id = b.dataset.up, had = co.tools.own.includes(id), was = had ? LEVELS[levelOf(co.tools, id)].speed : BIG[id].bare, lv = had ? upTool(co, id) : buyTool(co, id) && levelOf(co.tools, id); if (lv) { X.kit?.refresh(); save(); } again(!lv ? '' : `${titleOf(id, lv)}: ${had ? 'yours' : co.tools.loaded.includes(id) || BIG[id].always ? 'bought and on the truck' : 'bought. No room on the truck for it yet'}`); if (lv) moment(id, lv, was); };
    for (const b of el.querySelectorAll('[data-tool]')) b.onclick = () => { if (loadTool(co, b.dataset.tool)) { X.kit?.refresh(); save(); } again(''); };
  };
  const callBtn = (c, attr) => { const w = why(c); return `<button class="pick${c.at === pickAt && attr === 'data-pick' ? ' on' : ''}" ${w ? 'disabled style="opacity:.5"' : `${attr}="${c.at}"`}>${c.num} ${c.street}<small>${c.kind}, ${c.feet} ft, about ${cash(c.pays)}${w ? '' : missing(c)}${w && w !== 'Done' ? `<br>${w}` : ''}</small></button>`; };
  const head = () => `<p class="big">Day ${co.day}${calm() ? '' : `, ${clockWords(co.today.hour)}`}. ${cash(co.money)} in the company</p>`;
  const card = (html, more = '') => { const el = $('card'); el.innerHTML = `<div class="sheet${more}">${html}</div>`; el.classList.remove('gone'); document.exitPointerLock?.(); return el; };
  const cardUp = () => !$('card').classList.contains('gone');
  const close = () => { hud.hideCard(); X.input?.lock?.(); };
  // ── the morning: the board, the machine, the level, Start ──
  function intro(start) {
    const pack1 = () => { const c = calls.find((q) => q.at === pickAt); co.tools.loaded = packFor(co.tools.own, kindsAt(c)); }; pack1();      // the yard crew loads what this call uses. Change it as you like
    const draw = () => {
      const c = calls.find((q) => q.at === pickAt), el = card(`<h1>POST HASTE</h1><p class="big">Career: a day at the shop</p>${head()}${B.day.moved ? '<p>The company moved to a new part of town: every address on the last street has its fence.</p>' : ''}<p><b>Today's calls.</b> Pick one:</p><div class="row calls">${left().map((q) => callBtn(q, 'data-pick')).join('')}</div>
        ${c.digs ? `<p><b>On the trailer:</b></p><div class="row" id="mach">${MACHINES.map((m) => `<button class="pick${m.id === machine ? ' on' : ''}" data-m="${m.id}">${m.name}<small>${m.note}</small></button>`).join('')}</div>` : c.J.spec?.temp ? '<p>Temp fence: the trailer is full of panels, bases, clamps and sandbags. No machine.</p>' : `<p>Every post on this one is driven: no holes, so no machine on the trailer.${c.J.spec?.driven === 'machine' ? ' The one with the post pounder is dropped off there.' : ''}</p>`}
        ${toolRow()}<p>The yard crew loads the material. Come back to the shop any time to swap the machine or top up the load.</p><div class="row" id="dial"></div><div class="row"><button class="go">Start the day</button><button class="pal" onclick="location.href='index.html'">Quick Build instead</button></div>
        <p class="keys">Career is one player for now: a friend cannot join a Career day yet.<br><b>B</b> today's board &nbsp; <b>WASD</b> move &nbsp; <b>mouse</b> look &nbsp; <b>Space</b> work &nbsp; <b>E</b> get in and out &nbsp; <b>Esc</b> free the mouse</p>`, ' day');
      hud.onIntro?.($('dial')); for (const b of el.querySelectorAll('[data-pick]')) b.onclick = () => { pickAt = b.dataset.pick; pack1(); draw(); }; wireTools(el, draw); for (const b of el.querySelectorAll('[data-m]')) b.onclick = () => { machine = b.dataset.m; draw(); };
      const go = el.querySelector('.go'); go.onclick = async () => { go.onclick = null; go.textContent = 'Loading the trailer…'; await begin(start); }; go.focus();
    };
    draw(); api.draw = draw;
  }
  async function begin(start) {
    const c = calls.find((q) => q.at === pickAt), m = c.digs ? rigOf(machine) : null; co.machine = machine; haul.carry(m, park); X.kit?.refresh();
    if (c.at !== S.customer.key) await X.switchTo(lotOf(c.at), c.J, route); else { haul.retarget(X.yard, route(S.truck)); if (digsM(m)) X.yard.digWith?.(m); }
    current = c; banked = null; phase = 'work'; co.today.at = c.at; save(); hud.hideCard();
    const t = truck.state; me.jump(t.x, t.z, t.heading); me.state.mode = 'truck'; haul.look(t.heading); await start(); haul.look(t.heading); hud.say(`Day ${co.day}. Drive to ${c.num} ${S.name}`, 5);
  }
  // ── the next call, in the same page ──
  async function take(at) {
    const c = calls.find((q) => q.at === at); if (!c || why(c)) return false; settle(); hud.hideCard();
    const m = haul.cargo; await X.switchTo(lotOf(at), c.J, route); if (digsM(m) && haul.onDeck(m)) X.yard.digWith?.(m);
    current = c; banked = null; seen = false; co.today.at = at; save(); hud.say(`Next: ${c.num} ${S.name}. Follow the arrow`, 5); return true;
  }
  function board() {
    if (phase !== 'work') return; const L = left(), el = card(`<h2>Today's board</h2>${head()}${L.length ? `<div class="row next">${L.map((q) => callBtn(q, 'data-at')).join('')}</div>` : '<p>No more calls today. Back to the shop and call it a day.</p>'}<div class="row"><button class="stay">Close</button></div>`);
    for (const b of el.querySelectorAll('[data-at]')) b.onclick = () => take(b.dataset.at); el.querySelector('.stay').onclick = close;
  }
  // ── at the shop: swap the machine, top up, the board, call it a day ──
  function topUp() { const L = haul.load; if (!L) return 0; let n = 0; for (const k of KINDS) { const need = L.spots.reduce((a, sp) => a + Math.max(0, (sp.want[k] || 0) - (sp.used[k] || 0) - (sp.have[k] || 0)), 0) - (L.onTruck[k] || 0); if (need > 0) { L.onTruck[k] = (L.onTruck[k] || 0) + need; n += need; } } L.refresh(); return n; }
  function shopCard(note = '') {
    const m = haul.cargo, on = m && haul.onDeck(m), temp = !!X.fence.spec.temp && busy(), here = rigs.filter((q) => q !== (on ? m : null) && atShop(q) && me.on !== q);
    const swap = temp ? '<p>Panels fill the trailer for this one: no machine.</p>' : `<p><b>On the trailer:</b> ${on ? `the ${nameOf(m)}` : 'no machine'}</p><div class="row">${here.map((q) => `<button class="pick" data-m="${q.kind}">${on ? 'Swap for the' : 'Load the'} ${nameOf(q)}</button>`).join('')}${on ? `<button class="pick" data-m="none">Leave the ${nameOf(m)} here</button>` : ''}</div>`;
    const el = card(`<h2>At the shop</h2>${head()}${note ? `<p><b>${note}</b></p>` : ''}${swap}${toolRow()}<div class="row">${busy() && haul.load ? '<button class="pick" id="top">Top up the load</button>' : ''}<button class="pick" id="wash">Wash and repair<small>Truck and trailer. Free for now</small></button>${!busy() && left().length && !sundown(co, calm()) ? '<button class="pick" id="brd">Today\'s board</button>' : ''}<button class="pick" id="end">Call it a day${begun() ? '<small>The fence you started is dropped, unpaid</small>' : ''}</button></div><div class="row"><button class="stay">Back on the road</button></div>`);
    for (const b of el.querySelectorAll('[data-m]')) b.onclick = () => { const q = b.dataset.m === 'none' ? null : rigOf(b.dataset.m); haul.carry(q, park); if (digsM(q)) X.yard.digWith?.(q); if (q) co.machine = q.kind; save(); shopCard(q ? `The crew put the ${nameOf(q)} on the trailer` : 'Machine parked'); };
    wireTools(el, shopCard); const t = el.querySelector('#top'); if (t) t.onclick = () => { const n = topUp(); shopCard(n ? `${n} more pieces on the truck` : 'The truck already has everything this one needs'); };
    el.querySelector('#wash').onclick = () => { const worn = [truck, trailer].some((q) => { const w = q.wear; return w.mud + w.wheels + w.dust + Object.values(w.dents).reduce((s, v) => s + v, 0) > 0.02; }); if (worn) { for (const q of [truck, trailer]) { q.wash(); q.repair(); } save(); } shopCard(worn ? 'Washed, straightened and painted' : 'It is already clean and straight'); };
    const b = el.querySelector('#brd'); if (b) b.onclick = board; const e = el.querySelector('#end'); if (e) e.onclick = over; el.querySelector('.stay').onclick = close;
  }
  // ── sundown, or called it a day at the shop: the small card, then the next morning ──
  function over() {
    if (phase === 'over') return; settle(); phase = 'over'; dusk = [api.hour(), hud.clockNote()]; const d = endDay(co); save();
    const el = card(`<h2>Day ${d.day} is done</h2><table><tr><td>Projects done</td><td>${d.n}</td></tr><tr><td>Earned today</td><td>${cash(d.earned)}</td></tr><tr><td>In the company</td><td>${cash(d.money)}</td></tr></table>${d.late ? '<p>Worked late to finish the last one.</p>' : ''}<p>The company is saved. Your fences stay up in town.</p><div class="row"><button class="go">Next morning</button></div>`);
    const b = el.querySelector('.go'); b.onclick = () => { location.href = 'index.html?career=1'; }; b.focus();
  }
  const api = {
    intro, board, draw: null, get phase() { return phase; }, get current() { return current; }, co, calls, homeOf, shopCard, take, over, topUp, box,
    hour: () => (dusk ? dusk[0] : calm() ? 13 : Math.min(co.today.hour, DAY.end)),
    /** The machine the work at this Project waits for. */
    digger: () => (digsM(haul.cargo) ? haul.cargo : auger),
    key() { if (phase === 'work' && !haul.drive.on) board(); },
    step(dt) {
      X.yard.byHand ||= noDigger; if (phase !== 'work') return; const h0 = co.today.hour; tick(co, dt, calm()); if (co.today.late) co.today.hour = Math.min(co.today.hour, DAY.end);
      if (!calm() && h0 < DAY.low && co.today.hour >= DAY.low) hud.say('An hour of daylight left', 4); settle();
      if (sundown(co, calm())) { if (begun()) { if (!co.today.late) { co.today.late = true; hud.say('Sundown. Finish this one and the day is done', 5); } } else if ((!X.build.done || seen || !current) && !cardUp()) { over(); return; } }
      g.visible = !haul.drive.on; const inb = inShopBox() && me.on === truck && abs(truck.state.speed) < 1.5 && !haul.drive.on; if (inb && !inBox) { inBox = true; shopCard(); } else if (!inShopBox()) inBox = false;
      if ((saveT -= dt) <= 0) { saveT = 5; save(); }
    },
  };
  X.view.tall = () => { const m = haul.cargo; return !!m && m !== auger && haul.onDeck(m); };
  // ── what the HUD shows for Career: the clock, the shop, the board ──
  hud.clockNote = () => (dusk ? dusk[1] : calm() ? `Day ${co.day}` : `${clockWords(co.today.hour)}${co.today.late ? ', working late' : ''}`);
  hud.digger = () => X.yard.rig?.() || auger;
  hud.career = (K) => {
    if (phase !== 'work' || haul.drive.on) return null; const onT = me.on === truck;
    if (!busy()) return onT ? { h: left().length && !sundown(co, calm()) ? `${K('B', "Today's board")} &nbsp; Drive back to the shop` : 'Drive back to the shop to call it a day', mark } : null;
    if (X.build.hands && !X.build.pass && X.build.plan?.kind === 'dig' && !inShopBox()) { if (onT) return { h: `No machine here to dig with. Back to the shop for the auger or the mini excavator, or dig by hand`, mark, loud: true }; if (!handSaid) { handSaid = true; hud.say('No machine here: dig by hand, or drive back to the shop for one', 6); } return null; }
    if (X.yard.waiting && !inShopBox()) { const d = X.yard.rig?.() || auger; if (!(d === haul.cargo && haul.onDeck(d)) && me.on !== d && (onT || (!me.on && !me.state.near && !me.state.carry && !haul.nearRamps && !haul.nearRear)) && farOff(d)) return { h: 'No machine here to dig with. Back to the shop for the auger or the mini excavator', mark, loud: true }; }
    return null;
  };
  hud.resultsTail = () => {
    seen = true; settle(); const L = left(), slow = lateWords(); if (sundown(co, calm())) return `${slow}<p>Paid into the company: ${cash(co.money)} in it now. The sun is down.</p><div class="row"><button class="go">End the day</button><button class="stay">Close</button></div>`;
    return `${slow}<p>Paid into the company: ${cash(co.money)} in it now. ${L.length ? `${L.length} more ${L.length === 1 ? 'call' : 'calls'} today.` : 'That was the last call today.'}</p>${L.length ? `<div class="row next">${L.map((q) => callBtn(q, 'data-at')).join('')}</div>` : ''}<div class="row"><button class="go">Back to the shop</button><button class="stay">Walk around</button></div>`; };
  hud.pick = (at) => { take(at).then((ok) => { if (!ok) board(); }); };
  hud.another = () => { hud.hideCard(); if (!sundown(co, calm())) hud.say('Back to the shop: follow the arrow', 4); };
  return api;
}

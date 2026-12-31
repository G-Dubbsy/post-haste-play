// play/gang.js: the hired crew. Point at a man, pick a job for him from the list (play/orders.js), and he has it: one step on one side, one step all round, or whatever comes next.
// He walks there, gets what he needs on the way and does it at his own pace with his own hands (fence/hired.js), so the fence goes up as he works and the bad ones hang there.
//
//   const G = makeGang(X, { say, ask })      X: what play/folks.js has, and X.hired: Career's list (co.crew), or null
//   G.step(dt)  G.pointed(key, input)  G.choices()  G.pack()  G.unpack(list)  G.order(i, [step, side])  G.at(i)
//   a man of the list: { id, name, speed, accuracy, care }, the last three from 0 to 1. ?crew=2 in the address: two of them to try, in any Project
// One worker to a hole or a stretch, and players first: what a player is at he never touches, and he drops what a player takes. The host runs them; the others see the same men on
// the crew's own line (duo/wire.js) and the same fence, and get who is at what here. No three.js, so dev/gang-yard.mjs runs it.
import { makeHands, jobsOf, leftOf, stepsOf, STEPS, STEP } from '../fence/hired.js';
import { sideClear } from '../fence/old.js';
import { stepFor } from '../fence/passes/drive.js';
import { byMachine } from '../fence/driven.js';
import { stream } from '../gen/rand.js';
import { E } from '../shared/press.js';
import { lookOf } from './outmen.js';

const { hypot, max, min, round } = Math, clamp = (v) => max(0, min(1, Number(v) || 0));
/** To try it without Career. */
export const TRY = [{ id: 't1', name: 'Shorty', speed: 0.85, accuracy: 0.9, care: 0.9 }, { id: 't2', name: 'Stretch', speed: 0.55, accuracy: 0.5, care: 0.5 }, { id: 't3', name: 'Rusty', speed: 0.3, accuracy: 0.1, care: 0.1 }];
/** Guesses. near: how close you point at him from. pace: walking, the slowest and the quickest, feet a second. trip: how many posts he takes along. again: how often he looks for something to do, seconds. hear: how long he stands and listens. set: seconds to set a post in the pounder. rut: how deep his wheelbarrow goes into the lawn, a careful man and a careless one. */
export const GANG = { near: 9, most: 6, pace: [4.6, 7.6], trip: 3, again: 0.8, spill: 0.3, left: 0.12, lying: 3, machine: 6, hear: 9, rut: [0.12, 0.8], set: 0.9 }, H = 1 / 60;
/** Not a step of the fence but a standing order: he keeps a post in the pounder until there is none left for it (play/load.js, pound). */
const LOAD = 'load';
const NEEDS = { set: ['posts', 'concrete'], drive: ['posts'], rail: ['pipe'], mesh: ['mesh'], stringer: ['pipe'], board: ['panel'], fset: ['posts'], fbrace: ['panel'], fwire: ['mesh'], base: ['posts'], tpanel: ['panel'], clamp: ['mesh'], bag: ['concrete', 'pipe'] }, NONE = [];
const CARRY = { dig: 'shovel', set: 'mixbarrow', drive: 'posts', rail: 'sticks', mesh: 'mesh', ties: 'twister', rings: 'hogrings', stringer: 'lumber', board: 'boards', tops: 'saw', fset: 'fposts', fbrace: 'frails', fwire: 'fmesh', fclip: 'hammer', fhot: 'pliers', base: 'tfeet', tpanel: 'gate', clamp: 'tbucket', bag: 'tbag' };

/** Where a man is while he is out with the other truck: far from everything. */
const OFF = -4000;
export function makeGang(X, { say, ask }) {
  const boss = !X.duo?.guest, url = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('crew'), test = url === null ? NONE : TRY.slice(0, max(0, min(TRY.length, Number(url) || 1)));
  let men = [], help0 = null, build0 = null, heard = null, R = stream(X.seed, 'gang'); const list = () => { const L = X.hired; return (Array.isArray(L) && L.length ? L : test).slice(0, GANG.most); };
  const ready = () => !!X.mh && !!X.mh.M === X.level > 0, f = () => X.fence, B = () => X.build, wait = (secs = 6) => ({ do: 'idle', secs });

  function hire(man) {
    const i = men.length, c = X.help.hire(i, lookOf(man)), n = X.help.crew.length; X.scene?.add(c.person.obj); const body = boss ? c : X.duo.crew(X.help.crew)[n - 1]; X.mh.crew(body, `crew${n}`);
    const g = { i, body, tag: `H${i}`, name: String(man.name || 'The new one'), man, c, n, order: null, u: null, leg: '', t: 0, have: 0, tool: false, owed: {}, lying: 0, skip: new Map(), pick: 0, open: '', heard: 0, told: '', w: 0 };
    if (boss) { g.H = makeHands({ fence: f(), man, st: c.state, free: X.yard.room?.free || null, seed: X.seed * 13 + i * 7 + 5, shout: X.shout, used: (k, side) => { g.have--; X.haul?.load?.men?.used(k, side); }, pay: (d) => { for (const k in d) g.owed[k] = (g.owed[k] || 0) + d[k]; } }); rest(g); } men.push(g); return g;
  }
  const rec = (g) => X.mh?.people?.find((p) => p.id === `crew${g.n}`), up = (g) => { const p = rec(g); return !p || (p.mode === 'free' && !p.pair && !p.barrow); };
  /** Nothing to do: he stands about near the pile. */
  const rest = (g) => { const [x, z] = X.help.roam(1.6, 9); g.c.give([{ go: [x, z], pace: 4.5 }, wait(20 + g.i * 3), { go: X.help.roam(1.6, 9), pace: 4.5 }, wait(15)]); };

  // ── Who is at what ──
  /** What the players are at: { c, cp, ho, big }, one for each of them who is really at work. */
  const players = () => { const L = [], w = B().wire; if (w?.w) L.push({ ...w, big: B().pass?.kind === 'dig' }); for (const { pal: p } of X.duo?.mates || []) if (p.w) L.push({ c: p.c, cp: p.cp, ho: p.ho, big: p.mode !== 'walk' }); return L; };
  const byPlayer = (u) => players().some((w) => { const q = B().task?.(w.c); if (piecemeal(u)) return w.cp === u.cp || (!!q && ((w.cp < 0 && q.kind === u.kind && (u.run ? q.run === u.run : q.side === u.side)) || (!!u.brace && q.run?.id === u.brace.run))); return u.run ? q?.run === u.run : w.cp === u.post.id || w.ho === u.post.id || (u.kind === 'dig' && q?.kind === 'dig' && q.side === u.side && w.big); });      // big: he digs with a machine, and that wants the whole side
  const byMate = (g, u) => men.some((m) => m !== g && m.u && (u.brace || m.u.brace ? m.u.cp === u.cp || (u.brace || m.u.brace).run === (u.run || m.u.run)?.id : piecemeal(u) || piecemeal(m.u) ? m.u.cp === u.cp : u.run ? m.u.run === u.run : m.u.post === u.post));
  /** Wood by the bay, temp fence by the spot, a brace at a time: so two men can be on one stretch. */
  const piecemeal = (u) => !!(u.bay || u.spot || u.brace || u.kind === 'tops' || u.kind === 'fset');
  /** A machine stands on it. */
  const parked = (u) => (X.me?.machines || NONE).some((m) => { const s = m.state; if (!s || abs2(s) > 1e7) return false; if (u.post || piecemeal(u)) return hypot(s.x - u.x, s.z - u.z) < GANG.machine; const d = u.side, k = max(u.run.s0, min(u.run.s0 + u.run.len, (s.x - d.ax) * d.ux + (s.z - d.az) * d.uz)); return hypot(d.ax + d.ux * k - s.x, d.az + d.uz * k - s.z) < GANG.machine; });
  const abs2 = (s) => s.x * s.x + s.z * s.z;
  /** There is one step ladder: whoever drives a post that needs it has it. */
  const ladder = (g, u) => u.kind === 'drive' && stepFor(f(), u.post, false) > 0 && (men.some((m) => m !== g && m.u?.kind === 'drive') || players().some((w) => w.c?.startsWith('drive')));
  /** What it still waits for: a kind of material that is neither in the box of that side nor lying near, or null. */
  const lacks = (u, g) => {
    const L = X.haul?.load; if (!L || !NEEDS[u.kind]) return null; if (u.spot) return !L.men || !u.spot.k || (g.have > 0 && g.haveOf === u.spot.k) || L.men.from(u.spot.k, g.c.state) ? null : u.spot.k; const P = piece(u), k = L.short?.(P, spot(u)); if (k) return k; const a = L.arm; if (!a || !needs(u).includes(a.k)) return null; const b = box(u); return b?.have && !(b.have[a.k] > 0) ? a.k : null;      // what is in a player's arms is his
  };
  const piece = (u) => ({ kind: u.kind, side: u.side, run: u.run || null }), needs = (u) => (u.kind === 'drive' && f().spec.farm ? ['pipe'] : NEEDS[u.kind] || NONE), carryOf = (u) => (u.kind === 'drive' && f().spec.farm ? 'tposts' : CARRY[u.kind]), spot = (u) => (u.post || u.bay || u.brace ? { x: u.x, z: u.z, post: u.post, bay: u.bay, brace: u.brace, cp: u.cp } : null), box = (u) => X.yard.lay.spots.find((b) => b.sides?.includes(u.side.i)) || X.yard.lay.spots[0] || null;

  // ── A job for him ──
  /** The next piece of what he was sent to do, or null. why: what keeps him. */
  function next(g) {
    const K = stepsOf(f()), [k0, s0] = g.order, sd = s0 >= 0 ? f().sides[s0] : null, p = g.c.state; let b = null, bs = 1e9; g.why = '';
    (k0 ? [k0] : K).forEach((k) => {
      const crowd = men.filter((m) => m !== g && m.u?.kind === k).length; for (const u of jobsOf(f(), k, sd)) {
        if (g.skip.get(u.id) > g.t || byPlayer(u) || byMate(g, u)) continue; const s = hypot(u.x - p.x, u.z - p.z) + (k0 ? 0 : K.indexOf(k) * 22 + crowd * 30) + (u.run && !u.begun ? 1 : 0); if (s >= bs) continue;
        const l = lacks(u, g); if (l) { g.why ||= l; continue; } if (parked(u)) { g.why ||= 'machine'; continue; } if (ladder(g, u)) { g.why ||= 'ladder'; continue; } b = u; bs = s;
      }
    }); return b;
  }
  const PD = () => { const P = X.haul?.load?.pound; return P?.on && !P.away ? P : null; }, left = (g) => { const [k, s] = g.order; if (k === LOAD) return PD()?.left || 0; const sd = s >= 0 ? f().sides[s] : null; return (k ? [k] : stepsOf(f())).reduce((n, v) => n + leftOf(f(), v, sd), 0); };
  /** In front of it, on the yard's side where there is room. */
  const before = (u) => { if (u.spot) return [u.spot.x, u.spot.z]; const { nx, nz } = u.side, free = (k) => !f().freeAt || f().freeAt(u.x + nx * k, u.z + nz * k), k = free(2.4) || !free(-2.4) ? 2.4 : -2.4; return [u.x + nx * k, u.z + nz * k]; };
  /** On his way there and not getting there: a bin or a pile in the way. A few feet off is near enough to begin; no way at all, or a minute and a half gone: something else first. */
  function slow(g, dt) {
    const p = g.c.state; g.walk += dt; g.lost = g.c.lost ? g.lost + dt : 0; g.by = g.fed && hypot(p.x - g.goal[0], p.z - g.goal[1]) < 5 ? g.by + dt : 0;
    if (g.by > 2) { g.by = 0; g.c.give([{ work: (d) => work(g, d), carry: carryOf(g.u) }, wait(99)]); } else if (g.lost > 25 || g.walk > 90) { g.skip.set(g.u.id, g.t + 45); drop(g); g.c.give([wait(1)]); }
  }
  function send(g, u) {
    const pace = GANG.pace[0] + (GANG.pace[1] - GANG.pace[0]) * clamp(g.man.speed), carry = carryOf(u), L = [], one = !u.run || piecemeal(u), of = u.spot ? u.spot.k : u.kind, M = u.spot && X.haul?.load?.men; if (g.haveOf !== of) { hand(g); g.haveOf = of; } g.u = u; g.leg = 'walk'; g.goal = before(u); g.walk = g.lost = g.by = 0;
    if (u.kind === 'dig' && !g.tool) { const a = B().kit?.at; if (a) L.push({ go: [a[0], a[1]], pace }, { do: 'stoop', secs: 1.1, face: [a[0] + 1, a[1]] }); g.tool = true; }
    if (M) { const a = of && !(g.have > 0) && M.from(of, g.c.state); if (a) L.push({ go: [a.x, a.z], pace }, { do: 'set', secs: 1.1, face: [a.x + 1, a.z] }, { work: () => { g.have = M.take(of, GANG.trip, g.c.state); if (!g.have) drop(g); return true; } }); }      // temp fence: off the trailer, out of the box or off the grass, whichever is nearest
    else if (NEEDS[u.kind] && !(one && g.have > 0) && !u.begun) { const b = box(u); if (b) { L.push({ go: [b.x, b.z], pace }, { do: 'set', secs: 1.2, face: [b.x + 1, b.z] }); g.have = GANG.trip; } }
    g.fed = false; g.c.give([...L, { work: () => (g.fed = true) }, { go: g.goal, carry, pace }, { work: (dt) => work(g, dt), carry }, wait(99)]);
  }
  /** He is there. True: this piece is over, one way or the other. */
  function work(g, dt) {
    const u = g.u; if (!u) return true; const st = g.c.state;
    if (g.leg === 'walk') {
      const still = jobsOf(f(), u.kind, u.side).some((v) => v.id === u.id); if (!still || byPlayer(u) || lacks(u, g)) { drop(g); return true; }
      g.to = g.H.begin(u); if (!u.near && hypot(g.to[0] - st.x, g.to[1] - st.z) > 7) { u.near = true; g.H.stop(); g.goal = [...g.to]; g.walk = g.lost = g.by = 0; g.c.give([{ go: g.goal, carry: carryOf(u), pace: GANG.pace[1] }, { work: (d) => work(g, d), carry: carryOf(u) }, wait(99)]); return false; }      // half done already: it goes on at the far end, so he walks there first
      X.haul?.load?.begin?.(piece(u), spot(u)); if (NEEDS[u.kind] && !u.begun && !u.spot) g.have--; g.leg = 'step'; g.w = 1;
    }
    if (g.leg === 'step') {      // the last few feet, to where the work begins
      const dx = g.to[0] - st.x, dz = g.to[1] - st.z, d = hypot(dx, dz), v = 5.5 * dt; st.carry = carryOf(u); if (d <= v || d > 30) { if (d <= 30) [st.x, st.z] = g.to; g.leg = 'at'; st.speed = 0; } else { st.x += dx / d * v; st.z += dz / d * v; st.speed = 5.5; st.pose = 'walk'; st.heading = Math.atan2(-dx, -dz); } return false;
    }
    const r = g.H.step(dt); if (r === 'on') return false; g.w = 0; if (r === 'done') finished(g, u); else { g.thrown = (g.thrown || 0) + 1; g.skip.set(u.id, g.t + (r === 'stuck' ? 60 : 2)); } g.u = null; g.leg = ''; g.wait = 0; return true;
  }
  /** Hands off, and off he goes: a player has it now, or he was sent somewhere else. */
  function drop(g) { unload(g); if (g.leg === 'at' || g.leg === 'step') g.H.stop(); g.u = null; g.leg = ''; g.w = 0; g.wait = 0; }
  /** A man who does not care leaves things behind: concrete beside the hole, a tool in the grass. Never in the next man's way on the line itself. */
  function finished(g, u) {
    const slack = 1 - clamp(g.man.care), M = X.mh?.M, sd = u.side, k = R.range(2.6, 4.2), x = u.x + sd.nx * k + sd.ux * R.range(-1.5, 1.5), z = u.z + sd.nz * k + sd.uz * R.range(-1.5, 1.5), a = R.next(), b = R.next(); if (!M || (f().freeAt && !f().freeAt(x, z))) return;
    if (u.kind === 'set' && a < slack * GANG.spill) M.barrows?.addSplat?.(x, z, null, 1.1 + slack * 0.5); else if (g.lying < GANG.lying && b < slack * slack * GANG.left) { g.lying++; X.mh.add(u.kind === 'dig' ? 'shovel' : u.kind === 'set' ? 'sack' : u.kind === 'rail' ? 'stick' : 'bucket', { x, z, heading: R.range(-3, 3) }); }
  }
  const what = () => { const S = f().spec; return S.temp ? 't' : S.farm ? 'f' : S.wood ? 'w' : ''; };
  const words = (o) => { if (!o) return 'take a break'; const [k, s] = o; if (k === LOAD) return 'load the pounder'; const on = s >= 0 ? `side ${s + 1}` : 'all round'; return !k ? 'whatever comes next' : `${STEP[k].say.toLowerCase()}, ${on}`; };
  /** What he has left over of temp fence goes back on the trailer: there is just enough of it. */
  function hand(g) { if (g.have > 0 && g.haveOf && f().spec.temp) X.haul?.load?.men?.back(g.haveOf, g.have); g.have = 0; }
  function give(g, o) { drop(g); hand(g); g.order = o; g.wait = 0; g.skip.clear(); g.told = ''; if (!o) { say(g, 'rest'); rest(g); } else { g.c.give([wait(3)]); say(g, 'fetch'); } }

  function host(dt) {
    const owed = !B().pass; for (const g of men) {
      g.t += dt; if (X.away?.(g.man.id)) { if (!g.off) { drop(g); hand(g); g.order = null; g.off = true; g.c.give([wait(99)]); } g.c.state.x = OFF; g.c.state.z = OFF; continue; } if (g.off) { g.off = false; [g.c.state.x, g.c.state.z] = X.help.roam(1.6, 9); rest(g); }
      if (!g.keen && X.keen?.has(g.man.id)) { g.keen = true; give(g, ['', -1]); }      // he was at it here before you came: he carries on
      if (owed) { for (const k in g.owed) B()[k] = (B()[k] || 0) + g.owed[k]; if (Object.keys(g.owed).length) g.owed = {}; }      // a player's own piece of work is paid by what comes in while he is at it, so this waits until he is done
      const p = rec(g); if (p) p.working = g.w === 1 && p.mode === 'free'; if (!g.order) continue; if (B().done) { drop(g); g.order = null; rest(g); continue; }
      if (!up(g) && !(g.u && byPlayer(g.u))) continue;      // he ducks, laughs or lies in the grass: he goes on with it, unless he landed too far from it (work)
      if (g.order[0] === LOAD) { if (loading(g, dt)) continue; }
      else if (g.u) { if (byPlayer(g.u)) { drop(g); g.c.give([wait(1)]); } else if (g.leg === 'walk') slow(g, dt); continue; }
      if ((g.wait = (g.wait || 0) - dt) > 0) continue; g.wait = GANG.again; const u = g.order[0] === LOAD ? null : next(g); if (u) { g.told = ''; g.idle = false; send(g, u); continue; }
      if (!left(g)) { hand(g); say(g, 'over'); g.order = null; rest(g); continue; }
      const why = g.why === 'machine' ? 'parked' : g.why === 'ladder' ? 'ladder' : !g.why && f().posts.some((p) => p.state !== 'set' && byMachine(f(), p)) ? 'rig' : g.why ? `no_${GANG_SAY[`no_${what()}${g.why}`] ? what() : ''}${g.why}` : f().old && f().sides.some((s) => !sideClear(f().old, s.i)) ? 'old' : 'later'; if (g.told !== why) { g.told = why; say(g, why); } if (!g.idle) { g.idle = true; g.c.give([{ go: X.help.roam(1.6, 9), pace: 5 }, wait(99)]); }      // out of the others' way
    }
    B().hired = men.map(sayAt);
  }
  /** One of them as the others need him: what he is at (duo/work.js). */
  const sayAt = (g) => { const u = g.u, q = u && B().tasks.find((t) => t.kind === u.kind && (u.run && t.run ? t.run === u.run && (u.j === undefined || t.from === undefined || (u.j >= t.from && u.j < t.to)) : t.side === u.side)); const e = g.c?.state || g.c?.st || rec(g) || {}; return { on: true, hired: true, name: g.name, x: e.x ?? 1e9, z: e.z ?? 1e9, w: g.w, c: q?.id || '', cp: u && g.w && u.kind !== 'dig' ? u.cp : -1, ho: u?.post && g.w && u.kind === 'dig' ? u.post.id : -1, r: u?.run && g.w && !piecemeal(u) ? u.run.id : -1, ca: round(10 * clamp(g.man.care)) / 10, o: g.order ? words(g.order) : '' }; };

  // ── What you can ask of him ──
  /** The list for this man, the first one what most people want. [[step or '', side or -1] or null: a break]. */
  function offers(g) {
    if (!f() || B().done) return NONE; const at = X.me.state, L = [], K = stepsOf(f()), rig = PD()?.left > 0; if (K.some((k) => leftOf(f(), k))) L.push(['', -1]); else if (!rig) return NONE; if (rig) L.push([LOAD, -1]);
    for (const k of K) { const J = jobsOf(f(), k); if (!J.length) continue; const S = [...new Set(J.map((u) => u.side))].map((s) => [s, min(...J.filter((u) => u.side === s).map((u) => hypot(u.x - at.x, u.z - at.z)))]).sort((a, b) => a[1] - b[1]); for (const [s] of S) L.push([k, s.i]); if (S.length > 1) L.push([k, -1]); }
    if (g.order || g.busy) L.push(null); return L;
  }
  /** The same in two steps, for the screen: first what, then where. row: { say, o: the order } or { say, step, more } or { say, back }. */
  function rows(g) {
    const O = offers(g); if (g.open) { const S = O.filter((o) => o && o[0] === g.open); if (S.length) return [...S.map((o) => ({ say: o[1] < 0 ? 'All round' : `Side ${o[1] + 1}`, o })), { say: 'Back', back: true }]; g.open = ''; g.pick = 0; }
    const L = [], had = new Set(); for (const o of O) { if (!o) L.push({ say: 'Take a break', o: null }); else if (!o[0]) L.push({ say: 'Whatever comes next', o }); else if (o[0] === LOAD) L.push({ say: 'Load the pounder', o }); else if (!had.has(o[0])) { had.add(o[0]); const n = O.filter((q) => q && q[0] === o[0]).length; L.push(n > 1 ? { say: STEP[o[0]].say, step: o[0], more: true } : { say: `${STEP[o[0]].say}, side ${o[1] + 1}`, o }); } } return L;
  }
  function take(g, r) { g.pick = 0; g.heard = 0; if (r.step || r.back) { g.open = r.step || ''; return; } g.open = ''; if (boss) G.order(g.i, r.o); else ask({ man: g.i, o: r.o }); }
  let on = null, dev = '';
  const G = {
    get men() { return men; }, at: (i) => { const o = men[i]?.c.person.obj; return o ? { x: o.position.x, z: o.position.z, y: o.position.y } : null; }, words,
    order(i, o) { const g = men[i]; if (!boss || !g || B().done) return; if (!o) return give(g, null); const [k, s] = o; if (k === LOAD) { if (PD()) give(g, [LOAD, -1]); return; } if ((k && !STEPS.includes(k)) || !(s === -1 || f().sides[s])) return; give(g, [k, s]); },
    step(dt) {
      if (X.help !== help0 || B() !== build0) { help0 = X.help; build0 = B(); men = []; R = stream(X.seed, 'gang'); }      // Career: another Project
      if (!X.help || !ready()) return; f().gang ||= () => men.map((g) => g.body.state);      // who holds a panel (fence/tempview.js)
      const L = boss ? [...men.map((g) => g.man), ...list().filter((m) => !men.some((g) => g.man === m || (m.id !== undefined && g.man.id === m.id)) && !X.away?.(m.id))].slice(0, GANG.most) : heard || NONE;
      // whoever is here stays in his place in the line. Sent out with the other truck (play/out.js): he comes in when he is back
      while (men.length < L.length) hire(L[men.length]); if (boss) host(dt); else { men.forEach((g, i) => { g.busy = !!L[i]?.o; }); B().hired = L; }
    },
    /** The circle is on him: he stands still to listen, and Q and R go through the list. */
    pointed(key, input) {
      const g = men.find((m) => key === `folk:man${m.i}`); on = null; for (const m of men) if (m !== g) { m.pick = 0; m.open = ''; m.heard = 0; } if (!g) return; const L = rows(g), n = L.length; if (!n) return; on = g; dev = input?.device || dev;
      if ((g.heard += H) < GANG.hear) { if (boss) G.hear(g.i, X.me.state); else if ((g.asked = (g.asked || 0) - H) <= 0) { g.asked = 0.5; ask({ hear: g.i }); } }
      if (!input?.choose) return; g.heard = 0; g.pick = (g.pick + input.choose + n) % n; input.choose = 0; input.alt.pressed = input.swap.pressed = false;
    },
    /** He stops walking for a moment and looks at whoever has something to say. */
    hear(i, at) { const s = men[i]?.c.state; if (s && at) { s.hear = 0.7; s.hearX = at.x; s.hearZ = at.z; } },
    /** What is on the screen now (play/orders.js), and a finger on one of its rows. */
    get menu() { if (!on) return null; const L = rows(on); return L.length ? { name: on.name, title: on.open ? STEP[on.open].say : '', i: min(on.pick, L.length - 1), rows: L, touch: dev === 'touch' } : null; }, tap(n) { const g = on, r = g && rows(g)[n]; if (r) take(g, r); },
    choices() {
      if (!E.point) return NONE; const s = X.me.state, L = []; for (const g of men) { const p = G.at(g.i); if (!p || !up(g) || hypot(p.x - s.x, p.z - s.z) > GANG.near) continue; const O = rows(g); if (!O.length) continue; g.pick = min(g.pick, O.length - 1); const r = O[g.pick];
        L.push({ key: `folk:man${g.i}`, x: p.x, z: p.z, y: 7, last: true, say: `${g.name}: ${r.say.toLowerCase()}`, do: () => take(g, r) }); } return L;
    },
    /** Who pushes a wheelbarrow of concrete, on every page: its look (play/toolview.js) and what its wheel does to the lawn (view/marks.js). deep: a careless man takes it full tilt over the wet grass. */
    get carts() { return men.map((g, i) => { const s = g.body.state, q = B()?.hired?.[i], push = s.carry === 'mixbarrow'; return { key: `gang${i}`, person: g.c.person, state: s, push, on: push || !!q?.c?.startsWith('set'), deep: GANG.rut[0] + (GANG.rut[1] - GANG.rut[0]) * (1 - clamp(q?.ca ?? g.man.care)) }; }); },
    /** Who drives a post, on every page: the pounder in his hands goes by it (play/driveview.js). He never has a ladder of his own: the one on the host's page is shown to everybody. */
    get drives() { return men.map((g, i) => { const s = g.body.state, q = B()?.hired?.[i], p = q?.w && q.c?.startsWith('drive') && q.cp >= 0 ? f().posts[q.cp] : null, up1 = p?.state === 'post'; s.lad = 0; return { key: `gang${i}`, person: g.c.person, state: s, pass: p ? { kind: 'drive', post: q.cp, side: f().sides[p.sd ?? 0], byHand: false, phase: !up1 ? 'walk' : s.pose === 'climb' ? 'climb' : s.pose !== 'pound' ? 'walk' : p.drop > 0.01 ? 'stand' : (f().t || 0) - (p.jolt ?? -99) < 1.2 ? 'pound' : 'hold' } : null }; }); },
    pack: () => men.map((g) => ({ ...sayAt(g), on: 1, hired: 1 })), unpack(l) { heard = Array.isArray(l) ? l : null; },
  };
  void round; return G;

  // ── He loads the pounder ──
  /** Whoever has one in his hands lays it down where he stands, and he is no longer on his way with it. */
  function unload(g) { const D = g.ld, P = X.haul?.load?.pound; g.ld = null; if (!P) return; if (D?.n > 0) P.lay(g.c.state.x, g.c.state.z, g.c.state.heading, D.n); P.got[g.tag] = P.hand[g.tag] = 0; }
  /** One step of it. False: nothing for him to do now, and the rest of host() says why. He gets a few (GANG.trip), walks to the machine with them, sets one in as soon as it is empty and stands, and stays beside it with the rest. Then the next few. */
  function loading(g, dt) {
    const P = PD(), p = g.c.state, pace = GANG.pace[0] + (GANG.pace[1] - GANG.pace[0]) * clamp(g.man.speed); g.why = ''; if (!P?.left) { unload(g); return false; } let D = g.ld;
    if (!D) {      // is there one more to get? Not when the one in the machine and the ones that are on their way are the last
      if ((g.wait = (g.wait || 0) - dt) > 0) return true; const want = min(GANG.trip, P.need - P.due(g.tag)), a = want > 0 ? P.from(p) : null; g.wait = GANG.again;
      if (!a) { if (want > 0) { g.why = 'posts'; g.wait = 0; return false; } if (!g.idle) { g.idle = true; const q = P.beside(p); g.c.give([{ go: [q[0], q[1]], pace }, wait(99)]); } return true; }
      g.idle = false; g.told = ''; P.got[g.tag] = want; D = g.ld = { a, t: 0, has: false, n: 0, side: -1, to: null, again: 0, here: false }; g.c.give([{ go: [a.x, a.z], pace }, { do: 'set', secs: 1.1, face: [a.x + 1, a.z] }, { work: () => { if (g.ld !== D) return true; D.n = P.hand[g.tag] = P.got[g.tag] = P.take(D.a, want); D.has = D.n > 0; D.t = 0; if (!D.has) { unload(g); g.wait = 0.5; } return true; } }, wait(99)]); return true;
    }
    if ((D.t += dt) > 75) { unload(g); g.wait = 4; g.c.give([wait(3)]); return true; }      // no way there: he lays it down and starts again
    if (!D.has) return true; const [x, z, i] = P.beside(p, D.side), d = hypot(x - p.x, z - p.z); D.side = i; D.again -= dt;
    if (P.there(p, d, 2.6)) {
      if (P.empty && P.still) { D.t = 0; if (!D.sets) g.c.give([{ do: 'set', secs: 99, face: P.at() }]); if ((D.sets = (D.sets || 0) + dt) < GANG.set) return true; D.sets = 0; if (!P.put()) { D.here = false; return true; } P.hand[g.tag] = P.got[g.tag] = --D.n; if (D.n > 0) { if (!g.put) say(g, 'loaded'); g.put = (g.put || 0) + 1; D.t = 0; g.c.give([{ do: 'idle', secs: 999, carry: P.looks(D.n), face: P.at() }]); return true; } D.has = false; unload(g); g.wait = 0.8; g.c.give([wait(9)]); if (!g.put || R.next() < 0.2) say(g, 'loaded'); g.put = (g.put || 0) + 1; return true; }
      D.t = 0; if (D.sets) { D.sets = 0; D.here = false; } if (!D.here) { D.here = true; g.c.give([{ do: 'idle', secs: 999, carry: P.looks(D.n), face: P.at() }]); } return true;      // there is one in it: he stands by with the next
    }
    if (D.sets) { D.sets = 0; D.here = true; }
    if (!D.to || ((D.here || hypot(x - D.to[0], z - D.to[1]) > 2) && D.again <= 0)) { D.to = [x, z]; D.here = false; D.again = 0.7; g.c.give([{ go: D.to, carry: P.looks(D.n), pace }, { do: 'idle', secs: 999, carry: P.looks(D.n), face: P.at() }]); } return true;
  }
}
/** What they say (play/folks.js). */
export const GANG_SAY = {
  rest: ['Break time', 'About time', 'You got it'], over: ['That is all of it', 'Done. What is next?', 'All done here'], old: ['The old fence is still in the way', 'I can start when the old fence is out'], later: ['Nothing to do there yet. I will wait', 'I am ready when you are'], parked: ['There is a machine in the way'], ladder: ['I need the ladder. Somebody has it'],
  rig: ['The rest of the posts want the machine. That one is yours', 'Somebody has to drive the wood posts with the machine first', 'You drive that machine, and I can load it for you'], no_panel: ['Nothing here to put up. Bring me some'], no_gate: ['No gate here'],
  no_tposts: ['No bases left for me'], no_tpanel: ['I need a panel'], no_tmesh: ['Who has the clamps?'], no_tconcrete: ['I need sandbags over here'], no_tpipe: ['No braces left for the corners'], no_fpanel: ['I need a brace rail'], no_fmesh: ['No roll of wire here yet'], no_fpipe: ['No line posts here'], no_wpipe: ['I need 2x4s over here'], no_wpanel: ['No boards here yet'],
  no_posts: ['We are out of posts here'], no_concrete: ['No concrete here'], no_pipe: ['I need pipe over here'], no_mesh: ['No mesh here yet'],
};

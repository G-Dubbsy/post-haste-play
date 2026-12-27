// actors/leap.js: off the ground on his own legs. One button: up onto what he stands at, else a jump. Down again by walking off.
//
//   const leap = makeLeap({ st, world, emit, surface });      st: the agreed player (actors/player.js), which steps it
//   leap.decks      what he can stand on that is not simply the top of a solid: [{ kind, at(x, z) -> height or null, state: { x, z, heading, speed }, owns(solid), front }]
//   leap.may()      may he now (play/main.js)       leap.onNo()  his hands are full      leap.onSay(what)  'splash', 'tumble', 'high'
//   leap.up         he is off the ground: nothing else works until he is down            leap.hint     { kind, say } or null: what the button would do here
//   leap.down()     up on something: he climbs down beside it, facing it (E or Space, play/main.js). false: there is no room, or it is moving
//   leap.stop()     put him on the ground now (knocked down, set somewhere else, into a machine)
// Feet over the grass are st.fly, which the other computers get already. Nobody is ever hurt: a landing from high up that he did not time is a roll, and he laughs about it.
const { sin, cos, abs, min, max, hypot, PI } = Math, clamp = (v, a = 0, b = 1) => max(a, min(b, v)), smooth = (t) => { t = clamp(t); return t * t * (3 - 2 * t); }, wrap = (a) => Math.atan2(sin(a), cos(a));
/** jump: ft/s up, 5.5 ft high. rest, more, most: the trampoline by itself, what a timed press adds, and the highest (10.5 ft over the mat). keep: what is left of a bounce he did not time.
 *  early, late: seconds round the landing that count as timed. hard: ft/s, a landing faster than this is a roll, unless he pressed within `roll` seconds before it. */
export const LEAP = { g: 32.2, jump: 18.8, rest: 9, more: 5.5, most: 26, keep: 0.72, early: 0.24, late: 0.12, hard: 25, roll: 0.35, step: 0.35, ease: 9, body: 0.85 };
/** The real heights of things the street only knows as solid. rise: a roof, that much higher along the middle. wet: nothing to stand on. */
const TOP = { trampoline: { h: 2.95, bounce: true, say: 'Get on the trampoline' }, shed: { h: 6.4, rise: 2.5, say: 'Climb onto the shed' }, workshop: { h: 9, rise: 3.4, say: 'Climb onto the roof' }, pool: { h: 0.5, wet: true }, roundPool: { h: 3.8, wet: true } };
const SAY = { truck: 'Climb onto the truck', bed: 'Climb into the truck bed', trailer: 'Climb onto the trailer', deck: 'Climb onto the deck', porch: 'Climb onto the porch', fence: 'Jump over' };
const SMALL = new Set(['none', 'bag', 'bucket', 'toolbox', 'shovel', 'pliers', 'ties', 'hammer', 'tape', 'paint', 'ratchet', 'hogrings', 'twister']), HEAVY = new Set(['mixbarrow', 'pounder', 'driver']);

export function makeLeap({ st, world, emit, surface = () => 'grass' }) {
  let mode = null, y = 0, vy = 0, v0 = 1, t = 0, tap = -9, landed = -9, hit = 0, on = null, base = null, job = null, loc = null, look = 0, hint = null; const list = [], inside = new Set(), over = new Set(), used = {};
  const thick = (s) => (s.r != null ? s.r >= 1 : min(s.hx, s.hz) >= 0.6);
  /** How high he has to be to pass over it. */
  const high = (s) => { const d = L.decks.find((q) => q.owns?.(s)); return d ? d.over : s.tall ?? TOP[s.tag]?.h ?? (!thick(s) || s.tag === 'deck' || (s.top ?? 9) < 5.4 ? s.top ?? 9 : 20); };
  const stands = (s) => (TOP[s.tag] && !TOP[s.tag].wet) || s.tag === 'deck' || !!s.up;
  const within = (s, x, z, pad) => { const dx = x - s.x, dz = z - s.z; if (s.r != null) return hypot(dx, dz) < s.r + pad; const c = cos(s.rot || 0), n = sin(s.rot || 0); return abs(dx * c - dz * n) < s.hx + pad && abs(dx * n + dz * c) < s.hz + pad; };
  const roof = (s, x, z) => { const T = TOP[s.tag]; if (!T?.rise) return high(s); const dx = x - s.x, dz = z - s.z, lz = dx * sin(s.rot || 0) + dz * cos(s.rot || 0); return T.h + T.rise * (1 - min(1, abs(lz) / s.hz)); };
  const near = (x, z) => { list.length = 0; world?.slide(x, z, 0.1, (s) => { list.push(s); return true; }); return list; };
  /** What is under him at x, z that is not higher than y: { h, s or deck }, or null for the grass. */
  function floor(x, z, top) {
    let best = null; for (const s of near(x, z)) if (stands(s) && within(s, x, z, 0.2)) { const h = roof(s, x, z); if (h <= top + 0.4 && h > (best?.h ?? 0)) best = { h, s, T: TOP[s.tag] || {} }; }
    for (const d of L.decks) { const h = d.at(x, z); if (h != null && h > 0.3 && h <= top + 0.4 && h > (best?.h ?? 0)) best = { h, deck: d, T: {} }; } return best;
  }
  /** For world.slide: what is no obstacle to him up here. What he sinks into on the way down eases him out sideways, it does not throw him. */
  function skip(s) { if (inside.has(s)) return true; if (base && (s === base.s || base.deck?.owns?.(s)) && within(s, st.x, st.z, LEAP.body)) { if (y < base.h - 0.5) sink(s); return true; } if (high(s) <= y + LEAP.step) { over.add(s); return true; } if (over.has(s)) { over.delete(s); if (within(s, st.x, st.z, LEAP.body)) { sink(s); return true; } } return false; }
  function sink(s) { inside.add(s); if (TOP[s.tag]?.wet && within(s, st.x, st.z, 0)) { emit('step', { surface: 'grass', wet: true, x: st.x, y: 0, z: st.z, q: 1, gain: 1.6 }); L.onSay?.('splash'); } }
  const bulky = () => { const c = st.carry, p = st.prop; return (!!c && !SMALL.has(c)) || HEAVY.has(p); };

  /** What he stands at and could get up on, or the fence he could jump. */
  function ahead() {
    const ux = -sin(st.heading), uz = -cos(st.heading); let fence = null;
    for (let d = 1.1; d < 3; d += 0.35) {
      const x = st.x + ux * d, z = st.z + uz * d, put = (k, h, o, more) => { const tx = st.x + ux * (d + more), tz = st.z + uz * (d + more), mine = (s) => s === o.s || !!o.deck?.owns?.(s) || high(s) <= y + LEAP.step; return world?.crosses(st.x, st.z, tx, tz, (s) => !!s.rail || mine(s)) || !world.free(tx, tz, 0.7, mine) ? null : { kind: k, h, x: tx, z: tz, T: TOP[o.s?.tag] || {}, ...o }; };
      for (const D of L.decks) { if (abs(D.state.speed || 0) > 3) continue; let more = 0.9, h = D.at(x + ux * more, z + uz * more); if (h == null || h - y < 0.6 || h - y > 9.8) continue; const g = put(D.kind, h, { deck: D }, more); if (g) return g; }
      for (const s of near(x, z)) {
        if (!within(s, x, z, 0)) continue; if (stands(s)) { const more = TOP[s.tag]?.bounce ? 1.8 : 0.9, h = roof(s, x + ux * more, z + uz * more), g = h - y > 0.6 && h - y < 9.8 && put(TOP[s.tag] ? s.tag : s.tag === 'porch' ? 'porch' : 'deck', h, { s }, more); if (g) return g; }
        else if (!thick(s) || s.tag === 'fence') fence ||= /fence|gate|old/i.test(s.tag || '') ? { kind: 'fence', h: high(s), s } : null;
      }
    } return fence;
  }
  function jump(v) { mode = 'air'; vy = v0 = v; tap = -9; base = on; on = null; emit('whoosh', { who: 'you', x: st.x, y: 3, z: st.z, q: 0.4 }); }
  function press() {
    if (bulky()) { L.onNo?.(); return; } const a = ahead(); if (a) used[a.kind] = (used[a.kind] || 0) + 1;
    if (a && a.kind !== 'fence') { mode = 'climb'; job = { ...a, x0: st.x, z0: st.z, y0: y, t: 0, T: 0.35 + 0.09 * (a.h - y) }; on = base = a; st.vx = st.vz = 0; emit('step', { surface: 'concrete', x: st.x, y: 2, z: st.z, q: 0.7 }); return; }
    if (a && a.h > LEAP.jump ** 2 / 2 / LEAP.g + y + LEAP.step - 0.1) L.onSay?.('high'); jump(LEAP.jump);
  }
  function land(f, speed) {
    y = f?.h || 0; const timed = t - tap;
    if (f?.T.bounce) { const v = timed < LEAP.early ? min(LEAP.most, max(speed, LEAP.rest) + LEAP.more) : max(LEAP.rest, speed * LEAP.keep); on = base = f; landed = t; hit = max(speed, LEAP.rest); vy = v0 = v; tap = -9; emit('boing', { x: st.x, y: 3, z: st.z, q: clamp(v / LEAP.most, 0.2, 1) }); return; }
    on = base = f; mode = f ? 'on' : null; vy = 0; loc = null;
    if (speed > LEAP.hard && timed > LEAP.roll) { const v = hypot(st.vx, st.vz), k = v > 1 ? 1 / v : 0; mode = 'roll'; job = { t: 0, ux: k ? st.vx * k : -sin(st.heading), uz: k ? st.vz * k : -cos(st.heading) }; emit('thud', { what: 'body', x: st.x, y: 1, z: st.z, q: 0.6 }); L.onSay?.('tumble'); return; }
    st.pose = 'idle'; emit('step', { surface: f ? 'concrete' : surface(st.x, st.z), x: st.x, y, z: st.z, q: clamp(speed / 22, 0.3, 1) });
  }
  /** The nearest free grass round what he stands on: beside him first, never the other side of a fence when there is another way. */
  function beside() {
    const mine = (s) => s === on?.s || !!on?.deck?.owns?.(s) || high(s) <= y + LEAP.step; for (const strict of [true, false]) for (let r = 1; r < 16; r += 0.5) for (let i = 0; i < 16; i++) {
      const a = st.heading + (i % 2 ? 1 : -1) * ((i + 1) >> 1) * PI / 8, x = st.x - sin(a) * r, z = st.z - cos(a) * r; if (world && !world.free(x, z, LEAP.body + 0.05)) continue; if (floor(x, z, 99) || (strict && world?.crosses(st.x, st.z, x, z, (s) => !!s.rail || mine(s)))) continue; return [x, z];
    } return null;
  }
  function move(dx, dz) { const nx = st.x + dx, nz = st.z + dz, r = world ? world.slide(nx, nz, LEAP.body, skip) : { x: nx, z: nz }, x = r.x, z = r.z; if (world?.crosses(st.x, st.z, x, z, skip, true)) return; st.x = x; st.z = z; }

  const L = {
    decks: [], may: null, onNo: null, onSay: null, used, get up() { return mode !== null; }, get y() { return y; }, get mode() { return mode; }, get on() { return on; }, get hint() { return hint; }, ahead,
    down() { if (mode !== 'on' || abs(on?.deck?.state.speed || 0) > 3) return false; const p = beside(); if (!p) return false; job = { down: true, x: p[0], z: p[1], x0: st.x, z0: st.z, y0: y, h: 0, t: 0, T: 0.35 + 0.05 * y }; st.heading = Math.atan2(p[0] - st.x, p[1] - st.z); mode = 'climb'; hint = null; loc = null; st.vx = st.vz = 0; return true; },
    /** For walk(): what he passes over. null on the ground. */ get skip() { return mode || inside.size ? skip : null; },
    stop() { if (mode || inside.size) { mode = null; y = vy = 0; on = base = job = loc = hint = null; inside.clear(); over.clear(); st.fly = 0; st.tip = 0; if (['hop', 'climb', 'windmill', 'riseFront', 'duck', 'laugh'].includes(st.pose)) st.pose = 'idle'; } },
    /** Before he walks. True: he does not walk this step, this moves him. */
    pre(dt, input) {
      t += dt; L.ride(); const go = !!input.leap?.pressed; if (go) tap = t;
      if (mode === 'climb') { const J = job; J.t += dt; const k = J.t / J.T, m = J.down ? smooth(k / 0.6) : k < 0.62 ? 0 : smooth((k - 0.62) / 0.38); y = J.y0 + (J.h - J.y0) * smooth(J.down ? (k - 0.3) / 0.7 : k / 0.78); st.x = J.x0 + (J.x - J.x0) * m; st.z = J.z0 + (J.z - J.z0) * m; st.vx = st.vz = 0; st.speed = 0; st.pose = 'climb'; st.gas = y; st.fly = y; if (k >= 1) { st.gas = 0; st.pose = 'idle'; if (J.down) land(null, 6); else if (TOP[J.s?.tag]?.bounce) { mode = 'air'; vy = v0 = LEAP.rest; } else { mode = 'on'; loc = null; } } return true; }
      if (mode === 'roll') {
        const J = job; J.t += dt; st.vx = st.vz = 0; st.speed = 0;
        if (J.t < 0.45) { const v = 13 * (1 - J.t / 0.45); move(J.ux * v * dt, J.uz * v * dt); st.pose = 'windmill'; st.tip = -1.1 * sin(PI * 0.5 * J.t / 0.45); st.gas = 0; }
        else if (J.t < 1.55) { st.tip = 0; st.pose = 'riseFront'; st.gas = min(1, (J.t - 0.45) / 1.1); }
        else { st.gas = 0; st.pose = 'laugh'; if (J.t > 2.6 || hypot(input.mx, input.my) > 0.2 || go) { st.pose = 'idle'; mode = on ? 'on' : null; if (!mode) st.fly = 0; } } st.fly = y; return true;
      }
      if (mode === 'air') { if (go && on?.T?.bounce && t - landed < LEAP.late) { vy = v0 = min(LEAP.most, hit + LEAP.more); tap = -9; landed = -9; } hint = null; return false; }
      const may = !st.path && !st.busy && (!L.may || L.may()); if (!may) { hint = null; return false; } if (go) { hint = null; press(); return mode === 'climb'; }
      if ((look -= dt) <= 0) { look = 0.12; const a = bulky() ? null : ahead(); hint = a && (used[a.kind] || 0) < 2 && !(a.kind === 'fence' && (a.h > 5.4 + y || a.h < 2)) ? { kind: a.kind, say: TOP[a.kind]?.say || SAY[a.kind] } : null; } return false;
    },
    /** After he walked: up and down, and what he stands on. */
    post(dt) {
      if (inside.size) for (const s of [...inside]) { if (!within(s, st.x, st.z, LEAP.body) || world.slide(st.x, st.z, LEAP.body, (q) => q !== s).hit !== s) { inside.delete(s); continue; } const r = world.slide(st.x, st.z, LEAP.body, (q) => q !== s), dx = r.x - st.x, dz = r.z - st.z, l = hypot(dx, dz) || 1, k = min(1, LEAP.ease * dt / l); st.x += dx * k; st.z += dz * k; }
      if (!mode) return;
      if (mode === 'on') {
        const f = floor(st.x, st.z, y), D = on?.deck; if (D && D.front != null && loc && !(f?.deck === D)) { const s = D.state, dx = st.x - s.x, dz = st.z - s.z, S = sin(s.heading), C = cos(s.heading), lx = dx * C - dz * S, lz = dx * S + dz * C; if (lz < D.front && lz > D.front - 1.5) { const q = D.front + 0.05; st.x = s.x + lx * C + q * S; st.z = s.z - lx * S + q * C; return; } }      // the cab, or the load at the front of the trailer
        if (!f || f.h < y - 0.7) { base = on; mode = 'air'; vy = 0; v0 = 6; on = null; } else { if (f.deck !== D) loc = null; on = base = f; y = f.h; vy = 0; if (f.deck?.low) st.pose = 'duck'; else if (st.pose === 'duck') st.pose = 'idle'; }
      }
      if (mode === 'air') {
        vy -= LEAP.g * dt; const was = y; y += vy * dt; if (vy <= 0) { const f = floor(st.x, st.z, was); if (f && y <= f.h) { land(f, -vy); } else if (y <= 0) land(null, -vy); }
        if (mode === 'air') { const u = clamp((v0 - vy) / (2 * v0)); st.pose = vy < -14 && v0 > 20 ? 'windmill' : 'hop'; st.gas = u; }
      }
      if (mode !== 'air' && st.gas && mode !== 'roll') st.gas = 0; st.fly = mode ? y : 0; if (!mode) { over.clear(); on = base = null; y = 0; }
    },
    /** After the machines moved: what he stands on takes him along. */
    ride() {
      const D = mode === 'on' && on?.deck; if (!D) { loc = null; return; } const s = D.state;
      if (loc && loc.D === D) { const S = sin(s.heading), C = cos(s.heading); if (abs(s.x - loc.x) + abs(s.z - loc.z) + abs(wrap(s.heading - loc.h)) > 1e-5) { const S0 = sin(loc.h), C0 = cos(loc.h), dx = st.x - loc.x, dz = st.z - loc.z, lx = dx * C0 - dz * S0, lz = dx * S0 + dz * C0; st.x = s.x + lx * C + lz * S; st.z = s.z - lx * S + lz * C; st.heading = wrap(st.heading + wrap(s.heading - loc.h)); } }
      loc = { D, x: s.x, z: s.z, h: s.heading };
    },
  };
  return L;
}

/** The truck and the trailer as places to stand. full(): is there a pallet in the box? Then, or when the box has a cover on it, he goes up on top. */
export function rigDecks({ truck, trailer, full = () => false }) {
  const local = (x, z) => { const s = truck.state, dx = x - s.x, dz = z - s.z, S = sin(s.heading), C = cos(s.heading); return [dx * C - dz * S, dx * S + dz * C]; }, rack = () => truck.spec.rack + 0.45, open = () => !truck.spec.shut && !full();
  const mine = (s) => s === truck.solid, tow = (s) => !!s.tow, on = ([front, back, half], x, z) => { const [a, b] = local(x, z); return abs(a) < half && b > front && b < back; }, floor = () => truck.spec.floor || [4.6, 9.9, 2.75], rails = () => truck.spec.rails || [-3.1, 9.9, 2.9], T = () => trailer.spec || { front: -8.6, back: 7.4, deck: 2 };      // each truck and trailer its own (actors/trucks.js, trailers.js)
  return [
    { kind: 'bed', low: true, get front() { return floor()[0]; }, get over() { return rack(); }, state: truck.state, owns: mine, at(x, z) { return open() && on(floor(), x, z) ? truck.spec.bed : null; } },
    { kind: 'truck', get over() { return rack(); }, state: truck.state, owns: mine, at(x, z) { return on(rails(), x, z) ? rack() : null; } },
    { kind: 'trailer', get front() { return T().front + 3; }, get over() { return T().deck; }, state: trailer.state, owns: tow, at(x, z) { const { lz } = trailer.local(x, z); return lz > T().front + 3 && lz < T().back + 0.1 ? trailer.lift(x, z) : null; } },
  ];
}

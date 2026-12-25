// fence/farm.js: farm fence as plain data. Page wire about 4 ft high on driven posts, wood posts at the ends, tube gate. No three.js.
//
// How it is built, and in what order (every number here is a guess until the owner has looked at it: NEXT-farm.md):
//   dig      the big round posts and the brace posts are dug (fence/passes/dig.js or handdig.js)
//   fset     the post goes in the hole FIRST, then the dirt goes back a layer at a time, each one tamped with the digging bar. No concrete
//   drive    the line posts are driven: steel T-posts, and a wood one every so often (fence/passes/drive.js; the rows ftee and fwood of fence/driven.js)
//   fbrace   the brace: a rail between the end post and the brace post, and a wire across it, twisted tight
//   fwire    page wire: stapled to the first post, rolled out on the ground, stood up, stretched with the come-along
//   fclip    staples with the hammer on wood posts, clips with the fence pliers on T-posts
//   gate     the tube gate on its pins, and the chain
//   fhot     last on every stretch, on a Project that has one (spec.hot): an insulator on each post, one hot wire along the top, wound tight
//   fplug    the very last thing: somebody plugs it in at the energizer (plugAt). From then on the whole fence is live
// Everything that is fastened to a post starts with the top wire (his answer, 2026-12-21).
//
// Post   p.ft   'big'   end, corner or gate post: dug, terminal
//               'brace' the second post of a brace: dug, terminal (it goes as deep), kind 'brace'
//               'wood'  a driven round wood line post      'tee' a driven steel T-post
//        p.firm 0..1    how well it was tamped (dug ones)   p.lay 0..3 layers tamped   p.tip 1 = lying on the grass by its hole, 0 = standing in it
//        p.fast 0..3    staples or clips on it, p.fq how good
//        states: 'mark' -> 'hole' -> 'post' -> 'set' (dug), 'stake' -> 'post' -> 'set' (driven, p.driven, the same names as chain link)
// Brace  f.braces[i] = { i, run, side, end, a, b, dir, state, lift, sp, sq, tw, q }
//        a: the big post, b: the brace post (ids). end: 0 the start of the run, 1 the far end. dir: +1 when b is further along the run than a
//        state 'none' -> 'rail' (up and spiked) -> 'done' (twisted) , or 'skip' (left off), 'pop' (it let go). lift 0..1 the rail coming up off the grass,
//        sp 0..2 ends spiked, sq how good, tw 0..1.3 how tight the wire is, q 0..1 all of it
// Wire   run.mesh, the same record chain link uses: state none | rolling | limp | pull | snap | tight, from 0 | 1 (which end it starts at),
//        rolled ft, T the pull. More: up 0..1 how far down the line it has been stood up (it lies on the grass until then), tied 0..1 how good the
//        staples at the first post are, off 0..  ft the loose roll is ahead of you when it got away, over 0/1 the roll has fallen over, way what it is
//        stretched with (WAYS), picked by whoever stretches it
// Plug   f.live 1 = plugged in. Whoever is still at work on the fence gets a zap, and nobody can work on it until it is unplugged again (duo/work.js). f.plugPaid: it pays once
// Hot    run.hot 0 none, 2 wound tight    run.hotq how good    p.ins 1 = its insulator is on

const { max, min, ceil, round, abs } = Math;

export const FARM = {
  high: 4, wireLow: 0.15,                       // the top wire, and how far the bottom wire is off the grass
  bay: 13, woodEvery: 5,                        // T-posts at most this far apart, and every so many of them is a wood post
  brace: 8, braceY: 3.35, braceMin: 34,         // the brace post stands this far from the end post; the rail sits this high; a run shorter than this gets one brace, not two
  od: { big: 0.62, brace: 0.5, wood: 0.42, tee: 0.12, rail: 0.36 },      // how thick, in feet
  top: { big: 5, brace: 4.6, wood: 4.5, tee: 4.55 },                     // how high above the grass
  wires: 9, stay: 1, deep: { line: 3, wood: 3, term: 3 },      // 3 ft, all of them (his answer, 2026-12-21)
  roll: 330, rollR: 0.95,                       // feet of wire on a roll, and how thick a full roll is
};

/** The spec fence/model.js builds with. */
export const farmSpec = ({ hot = true } = {}) => ({ hot: !!hot, height: FARM.high, colour: 'galv', weight: 'light', farm: true, driven: true, bay: FARM.bay, depth: { ...FARM.deep }, hole: { line: 0.42, term: 0.5 }, od: { line: 0.12, term: 0.62, rail: 0.36 }, wire: 0.05, gateGap: 0.25 });

/** Where the posts of one run stand, feet from its start: [{ at, ft, kind }] without the first one. The last one is the end of the run. */
export function farmCuts(L) {
  const B = FARM.brace, two = L >= FARM.braceMin, a = L > B + 6 ? B : 0, b = two ? L - B : L, n = max(1, ceil((b - a) / FARM.bay - 0.02)), out = [];
  if (a) out.push({ at: a, ft: 'brace', kind: 'brace' });
  for (let j = 1; j < n; j++) { const wood = j % FARM.woodEvery === 0 || (n > 5 && n <= FARM.woodEvery && j === round(n / 2)); out.push({ at: a + (b - a) * j / n, ft: wood ? 'wood' : 'tee', kind: 'line' }); }
  if (two) out.push({ at: b, ft: 'brace', kind: 'brace' }); out.push({ at: L, ft: 'big', kind: null }); return out;
}
/** The braces of a fence, once its posts are there. */
export function farmBraces(f) {
  const out = []; for (const r of f.runs) { if (r.gate) continue; const ps = r.posts.map((i) => f.posts[i]), n = ps.length - 1, add = (end, a, b, dir) => out.push({ i: out.length, run: r.id, side: r.side, end, a: a.id, b: b.id, dir, state: 'none', lift: 0, sp: 0, sq: 0, tw: 0, q: 0 });
    if (n > 1 && ps[1].ft === 'brace') add(0, ps[0], ps[1], 1); if (n > 2 && ps[n - 1].ft === 'brace') add(1, ps[n], ps[n - 1], -1); } return out;
}
export const bracesOf = (f, side) => (f.braces || []).filter((b) => b.side === side.i);
/** How much of the pull the brace at this end of a run takes, 0..1. A run too short for a brace of its own leans on the other one. */
export function braceHold(f, run, end) { const bs = (f.braces || []).filter((b) => b.run === run.id), b = bs.find((k) => k.end === end) || bs[0]; return b ? (b.state === 'done' ? 0.35 + 0.65 * b.q : b.state === 'rail' ? 0.2 : 0) : 0.5; }
export const braceAt = (f, run, end) => (f.braces || []).find((b) => b.run === run.id && b.end === end) || null;
/** Degrees the end post goes over when the wire is stretched to T with that much holding it. */
export const giveOf = (hold, firm, T) => max(0, T - 0.25) * (1 - hold) * (9 + 5 * (1 - (firm ?? 1)));
/** The two ends of the brace rail and of the brace wire, in feet above the grass. */
export const braceY = { rail: FARM.braceY, wireLow: 0.35, wireHigh: FARM.braceY };

/** How high each horizontal wire of the page wire is, bottom first: close together at the bottom, wider at the top. */
export function wireHeights(n = FARM.wires, lo = FARM.wireLow, hi = FARM.high) { const out = []; let sum = 0; for (let i = 0; i < n - 1; i++) sum += 1 + i * 0.16; let y = lo; for (let i = 0; i < n; i++) { out.push(y); y += (hi - lo) * (1 + i * 0.16) / sum; } return out; }
/** How far a wire hangs in the middle of a bay, in feet: h 0..1 up the fence. T the pull it was left at. */
export function wireSag(M, len, h = 1) { const T = M.state === 'limp' || M.state === 'rolling' ? 0 : min(1.05, M.T || 0); return max(0, 1 - T) ** 1.3 * 0.75 * (0.35 + 0.65 * h) * min(1.2, len / 13); }
/** Where the roll stands once the wire is nailed to the first post: this much is pulled off it to reach. Nobody who starts to push it, and no friend beside him, has his legs in it. */
export const rollOut = (len) => min(2.9, len * 0.4);
/** Where the wire lies while it is rolled out: its near edge this far in from the posts. The roll is the 4 ft beyond that. */
export const LAY_IN = 1.2;
/** The roll as it lies on the grass, seen from above, while it is rolled out: { s feet along the run's own way, o feet in from the posts, r thick, half its width }. fence/farmview.js draws it there. null: it is not on the grass standing up. */
export const rollAt = (run) => { const M = run.mesh; if (M?.state !== 'rolling' || M.over || M.off > 0) return null; const d = max(rollOut(run.len), M.rolled || 0), r = rollR(FARM.roll - d), m = d + r * 0.25; return { s: run.s0 + (M.from ? run.len - m : m), o: LAY_IN + FARM.high / 2, r, half: (FARM.high - FARM.wireLow) / 2 }; };
/** How thick the roll is with this many feet still on it. */
export const rollR = (left) => max(0.34, FARM.rollR * Math.sqrt(max(0, min(1, left / FARM.roll))) );
/** Which side of the posts the wire hangs on: 1 = the inside (the stock side), where all the work is done from. */
export const WIRE_SIDE = 1;

/** What the wire can be stretched with. The player picks one each time.
 *  pull: how fast it goes tight, the come-along is the slowest from start to finish      run: seconds it keeps pulling after you let go      rig: seconds to hook it up      back: from the end post to the middle of it, feet */
export const WAYS = [
  { id: 'come', name: 'come-along', note: 'slowest, easy to stop', pull: 0.45, run: 0, rig: 1.3, back: 0 },
  { id: 'skid', name: 'skid steer', note: 'faster', pull: 1.6, run: 0.1, rig: 2, back: 11 },
  { id: 'truck', name: 'truck', note: 'fastest, and hard to stop', pull: 2.6, run: 0.2, rig: 2, back: 17 },
];
export const wayOf = (M) => WAYS.find((w) => w.id === M?.way) || WAYS[0];
/** Where a machine stands to pull the wire at this end of a run: straight out from the end post, or as near to that as there is room for (long: how much of the way out it takes). { x, z, h, dx, dz } */
export function pullSpot(f, run, end, back, long = back + 12) {
  const sd = f.sides[run.side], p = f.posts[run.posts[end ? run.posts.length - 1 : 0]], a0 = Math.atan2(end ? sd.uz : -sd.uz, end ? sd.ux : -sd.ux);
  const seg = (x, z, r) => { const s = f.sides[r.side], k = max(r.s0, min(r.s0 + r.len, (x - s.ax) * s.ux + (z - s.az) * s.uz)); return Math.hypot(s.ax + s.ux * k - x, s.az + s.uz * k - z); };
  const room = (a) => { let bad = 0; for (let d = 7; d <= long; d += 2) { const x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d; if (f.freeAt) for (const w of [-3, 0, 3]) if (!f.freeAt(x - Math.sin(a) * w, z + Math.cos(a) * w)) bad += 3; for (const r of f.runs) if (r !== run && !r.gate && seg(x, z, r) < 5.5) bad++; if (seg(x, z, run) < 5 && d > 9) bad++; } return bad; };
  let best = a0, bs = 1e9; for (const o of [0, 0.3, -0.3, 0.6, -0.6, 0.9, -0.9, 1.2, -1.2]) { const s = room(a0 + o) + abs(o) * 0.5; if (s < bs) { bs = s; best = a0 + o; } }
  const dx = Math.cos(best), dz = Math.sin(best); return { x: p.x + dx * back, z: p.z + dz * back, h: Math.atan2(-dx, -dz), dx, dz };
}
/** How high the hot wire is over the grass: just over the page wire, on its insulators. */
export const HOT = { y: 4.32, off: 0.2 };

/** Where the energizer with its plug stands: just inside the line by a gate post, clear of what is in the yard. From the fence alone, so everybody has it in the same place. { x, z, nx, nz, ux, uz, side, run } */
export function plugAt(f, clear = null) {
  if (f.plug && !clear) return f.plug; const list = [], gates = new Set(f.runs.filter((r) => r.gate).flatMap((r) => r.posts));
  for (const r of f.runs) if (!r.gate && r.len > 9) for (const [id, s] of [[r.posts[0], 4], [r.posts.at(-1), r.len - 4]]) { const sd = f.sides[r.side], k = r.s0 + s; list.push({ x: sd.ax + sd.ux * k + sd.nx * PLUG_IN, z: sd.az + sd.uz * k + sd.nz * PLUG_IN, nx: sd.nx, nz: sd.nz, ux: sd.ux, uz: sd.uz, side: r.side, run: r.id, w: gates.has(id) ? 0 : 1 }); }
  list.sort((a, b) => a.w - b.w); return (f.plug = (clear && list.find((o) => clear(o.x, o.z))) || list[0] || null);
}
export const PLUG_IN = 4.2;      // feet inside the line: out of the way of the work, and not close enough to the wire to touch it
/** A live fence bites whoever works on it. Not the one with his hands on the plug, and not a machine: digging and the post pounder on wheels go on. */
export const shocks = (kind) => !/^(dig|handdig|drivem|fplug|funplug)$/.test(kind);
/** Is there any hot wire up yet: before that there is nothing to plug in. */
export const strungHot = (f) => f.runs.some((r) => r.hot === 2);

// ── the work, in the order it goes ──
export const FARM_KINDS = ['fset', 'fbrace', 'fwire', 'fclip', 'fhot'];
export const FARM_KIND = new Set([...FARM_KINDS, 'fplug', 'funplug']);
export const FARM_WORDS = { fset: 'Stand the wood posts and tamp them', fbrace: 'Brace the ends', fwire: 'Roll out and stretch the wire', fclip: 'Staple and clip the wire', fhot: 'Run the hot wire along the top', fplug: 'Plug in the hot wire', funplug: 'Unplug the hot wire' };
export const FARM_THE = { fset: 'the wood posts', fbrace: 'the braces', fwire: 'the wire', fclip: 'the staples and clips', fhot: 'the hot wire', fplug: 'plugging it in', funplug: 'the plug' };
export const FARM_DOING = { fset: 'tamping posts', fbrace: 'on a brace', fwire: 'on the wire', fclip: 'stapling', fhot: 'on the hot wire', fplug: 'plugging in the hot wire', funplug: 'unplugging the hot wire' };

export const FARM_NAMES = { fset: 'Wood posts', fbrace: 'Braces', fwire: 'Page wire', fclip: 'Staples', fhot: 'Hot wire', fplug: 'Plug it in', funplug: 'Unplug it' };
export const FARM_TIPS = {
  // the driving work's own tip is too long with both kinds of posts named in it (play/hud.js)
  fdriven: 'No holes for the line posts: tap <b>Space</b>to stand one up, hold it to drive. <b>A</b><b>D</b>keep it plumb. Let go when the ring meets the grass',
  fset: 'The post goes in the hole first: hold <b>Space</b>and let go at the ring. Then shovel the dirt back and tamp every layer with the bar. <b>A</b><b>D</b>keep it plumb',
  fbrace: 'Every end gets a brace: a rail, two spikes an end, and a wire twisted tight across it. Without one the end post goes over when the wire is stretched', fwire: 'Staple it to the first post, walk the roll down the line, stand the wire up and stretch it. The roll picks up speed: ease off to hold it back',
  fhot: 'An insulator on every post: tap <b>Space</b>on the ring. Then wind the wire tight. Somebody plugs it in at the very end',
  fplug: 'Tap <b>Space</b>as the ring closes. Once it is plugged in the fence is live: whoever is still working on it gets a zap',
  fclip: 'Start at the top. Wood posts take staples: tap <b>Space</b>on the ring. T-posts take clips: hold <b>Space</b>and let go on the ring',
};

const posts = (f, ids) => ids.map((i) => f.posts[i]);
export const dugOnes = (f, side) => [...new Set(posts(f, side.posts))].filter((p) => !p.driven);
export const drivenOnes = (f, side) => [...new Set(posts(f, side.posts))].filter((p) => p.driven);
/** Is this piece of work finished? q: { kind, side, run }. Read off the fence, so both players agree. */
export function farmDone(f, q) {
  switch (q.kind) {
    case 'fset': return dugOnes(f, q.side).every((p) => p.state === 'set');
    case 'fbrace': return bracesOf(f, q.side).every((b) => b.state === 'done' || b.state === 'skip');
    case 'fwire': return q.run.mesh.state === 'tight';
    case 'fclip': return !!q.run.tied;
    case 'fhot': return q.run.hot === 2;
    case 'fplug': return !!f.live; case 'funplug': return !f.live;
    default: return false;
  }
}
/** May it start? The fence decides, not a list: a brace needs its two posts, the wire needs every post of its run. */
export function farmReady(f, q) {
  if (farmDone(f, q)) return false;
  switch (q.kind) {
    case 'fset': return dugOnes(f, q.side).some((p) => p.state === 'hole' || p.state === 'post');
    case 'fbrace': return bracesOf(f, q.side).some((b) => openBrace(b) && f.posts[b.a].state === 'set' && f.posts[b.b].state === 'set');
    case 'fwire': return posts(f, q.run.posts).every((p) => p.state === 'set') && !(f.braces || []).some((b) => b.run === q.run.id && b.state === 'rail');
    case 'fclip': return q.run.mesh.state === 'tight';
    case 'fhot': return !!q.run.tied;
    case 'fplug': return strungHot(f); case 'funplug': return true;
    default: return false;
  }
}
export const openBrace = (b) => b.state === 'none' || b.state === 'rail' || b.state === 'pop';
/** Put away what the last push of the roll left: a straight look at how even the line stands, for the score. */
export const leanDeg = (p) => abs(p.lean || 0) + (p.pull ? p.pull.deg : 0);

/** What it is, in plain words, for the Project card. */
export const farmWords = (feet, gate, hot = true) => `${round(feet)} ft of page wire farm fence, 4 ft high, wood posts at the ends, driven posts between, ${hot ? 'a hot wire along the top, ' : ''}${gate}`;

/** What has to come off the truck, in the six kinds every load has (play/spots.js): posts = the dug wood posts, pipe = the driven line posts,
 *  panel = brace rails with their wire, mesh = rolls of page wire (one a run), gate = the tube gate. No concrete. Staples and clips ride with the wire. */
export function farmNeeds(f) {
  const none = () => ({ posts: 0, concrete: 0, pipe: 0, mesh: 0, gate: 0, panel: 0 }), need = f.sides.map(none), seen = new Set(), runNeed = [];
  f.sides.forEach((s, i) => { for (const id of s.posts) if (!seen.has(id)) { seen.add(id); need[i][f.posts[id].driven ? 'pipe' : 'posts']++; } for (const k of s.runs) { const r = f.runs[k], n = runNeed[k] = { pipe: 0, mesh: r.gate ? 0 : 1, gate: r.gate ? 1 : 0, panel: 0 }; need[i].mesh += n.mesh; need[i].gate += n.gate; } need[i].panel += bracesOf(f, s).length; });
  return { need, runNeed, padN: f.sides.map(() => ({ posts: 0 })) };
}

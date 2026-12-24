// fence/passes/strip.js — taking the old chain link apart: snip the ties, roll the mesh up, take the rail down. No three.js.
//
// makeSnip: walk the old fence and tap on every tie still on it; at a line post hold to unwind its five. A tie you walk past
//   stays on, and the roll hangs up on it later.
// makeRoll: hold Space and walk: the mesh rolls up behind you. A/D keep the roll straight. It stops at a tie nobody cut.
//   Two players: one snips, the other rolls behind him, and the roll waits at the snips.
// makeUnrail: tap the ring to knock each stick loose at its cap with the hammer off your belt, then hold to lower it. Let go too soon and it drops: on your
//   foot, or on whoever is under it.
// O is the old fence (fence/old.js). ctx.fence is the new one: its walls (fence/route.js) count the old mesh while it stands.
import { clamp, lane, brake, wob, stride, tapped, pullTo, nextTo, AWAY } from './common.js'; import { standOn } from '../route.js';
import { beatQ, firstQ, fallQ, beatBands, fallBands, note, row, LETGO } from '../grade.js';
import { addScrap } from '../old.js';

const LANE = 1.9, HAND = 0.7, ZIP = 0.5;
/** Which end to start from: the one nearer to where he stands. */
const nearEnd = (O, run, st) => { if (!st) return false; const sd = O.sides[run.side], k = (st.x - sd.ax) * sd.ux + (st.z - sd.az) * sd.uz - run.s0; return k > run.len / 2; };
/** Run feet <-> lane feet. */
const toLane = (run, rev, s) => (rev ? run.len - s : s);
/** Where every tie still on a run sits, in run feet: { s, bay, k } and the line posts still wound: { s, post }. */
export function tiesOn(O, run) {
  const out = []; run.bays.forEach((id, j) => { const b = O.bays[id], n = b.ties.length + 1; b.ties.forEach((q, k) => { if (q > 0) out.push({ s: run.at[j] + b.len * (k + 1) / n, bay: b, k }); }); });
  run.posts.forEach((id, j) => { const p = O.posts[id]; if (!p.terminal && p.ties > 0) out.push({ s: run.at[j], post: p }); }); return out.sort((a, b) => a.s - b.s);
}

export function makeSnip(ctx, O, run, live = null) {
  const f = ctx.fence, foot = !!ctx.foot?.(), side = O.sides[run.side], H = O.spec.height;
  const P = { kind: 'snip', run, side, old: O, progress: 0, done: false, beats: [], i: 0, beat: null, t: 0, zip: null, hand: -2, live: !!live };
  let L = null, rev = false, slow = 0, from = 0;
  function setup(st) {
    rev = run.snipRev ?? nearEnd(O, run, st); run.snipRev = rev; L = lane(O, side, rev, run.s0, run.s0 + run.len); P.lane = L;
    P.beats = tiesOn(O, run).map((o) => ({ ...o, kind: o.post ? 'post' : 'tie', s: toLane(run, rev, o.s) })).sort((a, b) => a.s - b.s);
    for (const b of P.beats) { b.w = b.kind === 'post' ? 0.95 : 0.7; b.q = -1; } P.beat = foot && st ? nextTo(P.beats, L.along(st)) : P.beats[0] || null; P.count = P.beats.length; from = P.beat ? P.beat.s : 0; if (!P.beat) { P.done = true; P.progress = 1; }
  }
  P.enter = (st) => { if (!L) setup(st); standOn(f, L, st, LANE); return L.at(clamp(from - HAND - 0.6, 1.0, L.len - 0.6), L.st * LANE); };
  const score = (b, q) => {
    if (foot && !(q > 0)) return; b.q = q; P.i++; P.beat = foot ? nextTo(P.beats, b.s) : P.beats[P.i] || null; P.progress = P.i / Math.max(1, P.beats.length);      // on his own feet a tie he missed is just still there
    if (q > 0) { if (b.kind === 'tie') b.bay.ties[b.k] = 0; else b.post.ties = 0; }      // cut: it flops
  };
  P.update = (dt, { input, player }) => {
    if (!L) setup(player); if (P.done) return; O.t = f.t || O.t;
    P.t += dt; slow = Math.max(0, slow - dt); if (!foot) P.hand = L.along(player) + HAND; else if (!P.zip) P.beat = nextTo(P.beats, P.hand > -2 ? P.hand : L.along(player), P.beat);
    player.mode = 'walk'; player.pose = 'tie'; player.carry = 'pliers';
    const v = 4.3 + 3.0 * ctx.flow();
    if (foot && !P.zip && P.beat) P.hand = stride(P, L, player, v, HAND, P.beat.s); else player.path = L.path(0.6, L.len - 0.6, L.st * LANE, foot || P.zip ? 0 : P.i === 0 ? brake(from + 0.05 - P.hand, 8) : slow > 0 ? v * 0.5 : v);
    if (P.zip) {                                                  // unwinding the five on a line post
      const z = P.zip, p = z.b.post; z.k += dt / (ZIP / (1 + 0.5 * ctx.flow()));
      while (z.n < Math.floor(z.k * 5) && z.n < 5) { z.n++; p.ties = 5 - z.n; ctx.emit('tie', { x: p.x, y: H * (1 - z.n / 5.4), z: p.z, q: 0.3, zip: z.n }); ctx.kick(0.05); }
      if (z.k >= 1 || (!input.act?.down && z.k > 0.12 && !(foot && P.i === 0))) { const q = z.q * (0.35 + 0.65 * clamp(z.n / 5)); P.zip = null; if (z.n < 5) p.ties = Math.max(1, 5 - z.n); b0(z.b, z.n >= 5 ? q : 0); if (z.n >= 5) ctx.hit(q, 6, { x: p.x, y: H + 1, z: p.z }, true); else ctx.miss(0.35, 'let go too soon'); }
      return;
    }
    const b = P.beat;
    if (b) {
      const err = P.hand - b.s, [x, z] = L.at(b.s); P.err = err;
      if (input.act?.pressed || P.grab) {
        if (foot ? tapped(ctx, P, input, err, b.w) : err > -b.w * 1.3) { const q = P.i > 0 ? beatQ(err, b.w) : firstQ(err, b.w); if (b.kind === 'post') { P.zip = { b, k: 0, n: 0, q }; ctx.grade(q, { x, y: H + 1, z }); } else { score(b, q); ctx.emit('tie', { x, y: H, z, q: 0.35 }); ctx.hit(q, 2.5, { x, y: H + 0.7, z }); ctx.kick(0.05); } }
        else if (!foot) { slow = 0.2; ctx.miss(0.5); }
      } else if (!foot && P.i > 0 && (err > b.w || (L.along(player) > L.len - 1 && (P.end = (P.end || 0) + dt) > 1.1))) { score(b, 0); ctx.miss(); ctx.emit('digNote', { text: 'Missed a tie. The mesh will hang up on it', who: ctx.who ? 'pal' : 'you' }); }
    }
    if (!P.beat && !P.zip) { run.snipped = true; P.done = true; P.progress = 1; }
  };
  const b0 = (b, q) => score(b, q);
  P.pause = () => !P.zip;
  P.guide = () => { const b = P.beat; if (!b || !L) return { x: 0, z: 0, label: '' }; const [x, z] = L.at(b.s); return { x, z, y: H, label: b.kind === 'post' ? 'Hold: unwind the post' : 'Snip', err: P.err, bands: beatBands(b.w), ring: true, hold: b.kind === 'post', on: true }; };
  P.cam = () => { if (!L) return null; const [x, z] = L.at(P.hand + 1.6); return { dist: 8.5, height: H + 1.8, yaw: -0.56 * L.st, look: { x, y: H - 0.9, z }, k: 3 }; };
  Object.defineProperty(P, 'waits', { get: () => P.i === 0 });
  return P;
}

/** live: { snipping() the other one is still cutting this run } */
export function makeRoll(ctx, O, run, live = null) {
  const f = ctx.fence, aim = ctx.aim, foot = !!ctx.foot?.(), side = O.sides[run.side], H = O.spec.height, M = run.mesh;
  const P = { kind: 'roll', run, side, old: O, progress: 0, done: M.state === 'none', phase: 'roll', m: 0, d: 0, t: 0, hung: null, bayQ: [], live: !!live };
  let L = null, rev = false, bayAt = 0, sumD = 0, nD = 0;
  function setup(st) {
    const cutting = live?.snipping?.() || (!run.snipped && run.snipRev !== undefined); rev = M.state === 'rolling' ? M.from === 0 : aim ? !!aim.rev : cutting ? !!run.snipRev : nearEnd(O, run, st);
    L = lane(O, side, rev, run.s0, run.s0 + run.len); P.lane = L; if (M.state === 'rolling') P.m = run.len - M.rolled;
    const at = rev ? run.at.map((s) => run.len - s).reverse() : run.at.slice(); P.bays = at; bayAt = Math.max(0, at.findIndex((s) => s > P.m + 0.01) - 1);
  }
  P.enter = (st) => { if (!L) setup(st); standOn(f, L, st, 2.3); return L.at(clamp(P.m - 0.5, 0.4, L.len - 0.5), L.st * 2.3); };
  /** The next tie still on, ahead of the roll. */
  const snag = () => { for (const o of tiesOn(O, run)) { const s = toLane(run, rev, o.s); if (s > P.m - 0.05 && s < P.m + 0.5) return o; } return null; };
  P.update = (dt, { input, player }) => {
    if (!L) setup(player); if (P.done) return; O.t = f.t || O.t; P.t += dt;
    const act = foot || !!input.act?.down, mx = input.mx || 0, k = L.along(player);
    player.mode = 'walk'; player.pose = 'pull'; player.carry = null; player.facing = 0;
    P.hung = snag();
    if (P.hung) {
      player.path = L.path(0.3, L.len - 0.3, L.st * 2.3, 0); P.walks = false; P.err = null;
      if (input.act?.pressed) { const o = P.hung; if (o.post) o.post.ties = 0; else o.bay.ties[o.k] = 0; const [x, z] = L.at(P.m); ctx.emit('tie', { x, y: H, z, q: 0.2 }); ctx.miss(0.7, null); P.bayQ[bayAt] = Math.min(P.bayQ[bayAt] ?? 1, 0.55); P.cuts = (P.cuts || 0) + 1; }
      return;
    }
    if (foot) {                                                   // it rolls up behind him as he walks: along the posts it rolls straight
      if (!P.on1) { if (!pullTo(P, player, ...L.at(clamp(P.m - 0.4, 0.3, L.len), L.st * 2.3), dt)) return; P.on1 = true; }
      const r = (player.x - L.ox) * L.rx + (player.z - L.oz) * L.rz - L.st * 2.3; P.d = clamp(r, -1.6, 1.6); player.path = null; player.top = 4.8 + 2.4 * ctx.flow(); P.walks = true; P.want = () => { const [x, z] = L.at(L.len + 1.2, L.st * 2.3); return { x, z, h: Math.atan2(-L.ux, -L.uz) }; };
      if (Math.abs(r) > AWAY - 2 || k < P.m - AWAY || k > P.m + AWAY) { P.quit = true; return; } const push = wob(run.id + 3, P.t * 0.7) * 0.7 * clamp((player.speed || 0) / 4) * dt; player.x += L.rx * push; player.z += L.rz * push; sumD += Math.abs(P.d) * dt; nD += dt;
    } else {
    // the roll drifts off line by itself; A/D bring it back
    P.d += (wob(run.id + 3, P.t * 0.7) * 1.25 + mx * 2.6) * dt * (act ? 1 : 0.2); P.d = clamp(P.d, -1.6, 1.6); sumD += Math.abs(P.d) * dt; nD += dt;
    const v = act ? 4.4 + 2.4 * ctx.flow() : 0; player.path = L.path(0.3, L.len + 1.5, L.st * 2.3, brake(P.m + 0.6 - k + 6, v)); }
    const home = foot && P.m > 0.3 && k > run.len - 2.8 && P.m > run.len - 4;      // in a corner the next side stops him two feet short: the last of it comes along by itself
    if (act && (!foot || home || k - 0.6 > P.m)) { P.m = clamp(Math.max(P.m, home ? Math.max(P.m + 4.5 * dt, Math.min(k - 0.6, P.m + 0.4)) : foot ? Math.min(k - 0.6, P.m + 0.4) : k - 0.6), 0, run.len); M.state = 'rolling'; M.from = rev ? 0 : 1; M.rolled = Math.max(0, run.len - P.m); M.rollD = P.d * 0.8; M.slack = 0; if ((P.stepT = (P.stepT || 0) - dt) <= 0) { P.stepT = 0.38; const [x, z] = L.at(P.m); ctx.emit('meshStep', { x, y: 1, z, q: 0.6 }); } }
    while (bayAt < P.bays.length - 1 && P.m >= P.bays[bayAt + 1] - 0.05) { const q = clamp((P.bayQ[bayAt] ?? 1) * (1 - clamp((nD ? sumD / nD : 0) - 0.25) * 0.9)); P.bayQ[bayAt] = q; sumD = nD = 0; const [x, z] = L.at(P.m); ctx.hit(q, 6, { x, y: H, z }); bayAt++; }
    P.progress = P.m / run.len;
    if (P.m >= run.len - 0.25) {
      M.state = 'none'; M.rolled = 0; run.rail.wire = 0; P.done = true; P.progress = 1; run.rolled = true;
      const [x, z] = L.at(run.len + 0.9, -L.st * 1.3); addScrap(O, { k: 'roll', side: run.side, x, z, h: Math.atan2(-side.nx, -side.nz), len: H, r: Math.min(0.62, Math.sqrt(0.16 ** 2 + run.len * 0.0085)), q: P.bayQ.length ? P.bayQ.reduce((a, b) => a + b, 0) / P.bayQ.length : 1 });
      ctx.emit('unroll', { x, y: 1, z, q: 0.6 }); ctx.kick(0.25);
    }
  };
  P.pause = () => true;
  P.guide = () => {
    if (!L) return { x: 0, z: 0, label: '' }; const [x, z] = L.at(P.m);
    if (P.hung) return { x, z, y: H, label: '', key: ['Space', live?.snipping?.() ? 'hung up. Wait for the snips, or tap to cut it' : 'hung up on a tie. Tap to cut it'] };
    return { x, z, label: Math.abs(P.d) > 0.75 ? (P.d > 0 ? 'Steer left' : 'Steer right') : P.m < 0.5 && !foot ? 'Hold Space and walk' : foot ? 'Walk, and it rolls up' : 'Roll it up', err: P.d, live: [row('Straight', P.d, fallBands(0.25, 1.11))] };
  };
  P.cam = () => { if (!L) return null; const [x, z] = L.at(P.m + 3); return { dist: 13, height: 5.8, yaw: -0.6 * L.st, look: { x, y: 2, z }, k: 2.4 }; };
  return P;
}

export function makeUnrail(ctx, O, run, live = null) {
  const f = ctx.fence, foot = !!ctx.foot?.(), side = O.sides[run.side], H = O.spec.height, R = run.rail;
  const P = { kind: 'unrail', run, side, old: O, progress: 0, done: !R.sticks.some((s) => s.home), phase: 'walk', beats: [], i: 0, beat: null, hand: -2, low: 0, t: 0, live: !!live };
  let L = null, rev = false, from = 0, slow = 0, cutAt = -9;
  function setup(st) {
    rev = nearEnd(O, run, st); L = lane(O, side, rev, run.s0, run.s0 + run.len); P.lane = L;
    P.beats = R.sticks.filter((s) => s.home).map((s) => ({ stick: s, s: toLane(run, rev, (s.s0 + s.s1) / 2), w: 0.9, q: -1 })).sort((a, b) => a.s - b.s); P.beat = foot && st ? nextTo(P.beats, L.along(st)) : P.beats[0] || null; P.count = P.beats.length; from = P.beat ? P.beat.s : 0; if (!P.beat) { P.done = true; P.progress = 1; }
  }
  P.enter = (st) => { if (!L) setup(st); standOn(f, L, st, LANE); return L.at(clamp(from - HAND - 1, 0.8, L.len - 0.6), L.st * LANE); };
  const pt = (s, y = 0, r = 0) => { const [x, z] = L.at(s, r); return { x, y, z }; };
  function down(b, q, dropped) {
    const st = b.stick, [x, z] = L.at(b.s, -L.st * 0.6); st.y = null; b.q = q; P.i++; P.beat = foot ? nextTo(P.beats, b.s) : P.beats[P.i] || null; P.progress = P.i / P.beats.length; P.phase = 'walk'; P.low = 0;
    addScrap(O, { k: 'rail', side: run.side, x, z, h: Math.atan2(-side.ux, -side.uz), len: st.s1 - st.s0, r: O.spec.od.rail / 2, q });
    if (dropped) { ctx.emit('railJoin', { x, y: 0.3, z, q: 0.9 }); ctx.emit('tearHit', { x0: x - side.ux * 5, z0: z - side.uz * 5, x1: x + side.ux * 5, z1: z + side.uz * 5, r: 1.6, by: 'rail', from: H * (1 - P.dropAt) }); ctx.kick(0.5); ctx.miss(); }
    else { ctx.emit('railStep', { x, y: 0.2, z, q: 0.5 }); }
    if (!P.beat) { R.to = 0; R.fin = false; run.unrailed = true; P.done = true; P.progress = 1; }
  }
  P.update = (dt, { input, player }) => {
    if (!L) setup(player); if (P.done) return; O.t = f.t || O.t; P.t += dt; slow = Math.max(0, slow - dt); if (!foot) P.hand = L.along(player) + HAND; else if (P.phase !== 'lower') P.beat = nextTo(P.beats, P.hand > -2 ? P.hand : L.along(player), P.beat);
    player.mode = 'walk'; player.carry = null; const b = P.beat; if (!b) return;
    if (P.phase === 'lower') {                                    // hold: it comes down hand over hand. The ring closes as it nears the grass
      const cut = P.t - cutAt < 0.32; player.pose = cut ? 'tie' : 'rail'; player.carry = cut ? 'hammer' : null; player.path = L.path(0.4, L.len - 0.4, L.st * LANE, 0);
      if (input.act?.down) P.low += dt * (1.05 + 0.4 * ctx.flow()); b.stick.y = H * (1 - Math.min(1, P.low)) - 0.07;
      P.err = (Math.min(1, P.low) - 1) * 3.2;
      if (P.low >= 1.3) { const q = fallQ(0.3, 0.05, 0.4, LETGO); ctx.hit(q, 6, pt(b.s, 1)); down(b, q, false); return; }
      if (foot && P.i === 0 && !input.act?.down && P.low < 0.62) { P.low = Math.max(0, P.low - dt); return; }      // the first one waits in his hands until he holds the key
      if (!input.act?.down) { if (P.low < 0.62) { P.dropAt = P.low; note('too soon'); ctx.hit(0.15, 6, pt(b.s, 1)); down(b, 0.15, true); ctx.emit('digNote', { text: 'Clang! Let go too soon. It came down on your foot', who: ctx.who ? 'pal' : 'you' }); } else { const q = fallQ(P.low - 1, 0.05, 0.4, LETGO); ctx.hit(q, 6, pt(b.s, 1)); down(b, q, false); } }
      return;
    }
    player.pose = 'tie'; player.carry = 'hammer'; const v = 4.0 + 2.6 * ctx.flow();
    if (foot) P.hand = stride(P, L, player, v, HAND, b.s); else player.path = L.path(0.4, L.len - 0.4, L.st * LANE, P.i === 0 ? brake(from + 0.05 - P.hand, 8) : slow > 0 ? v * 0.5 : v);
    const err = P.hand - b.s; P.err = err;
    if (input.act?.pressed || P.grab) {
      if (foot ? tapped(ctx, P, input, err, b.w) : err > -b.w * 1.3) { const q = P.i > 0 ? beatQ(err, b.w) : firstQ(err, b.w); b.knock = q; b.stick.home = false; b.stick.y = H - 0.07; b.stick.hit = f.t; P.phase = 'lower'; P.low = 0; cutAt = P.t; const p = pt(b.s, H); ctx.emit('hammer', { ...p, q: 0.5 + 0.5 * q }); ctx.hit(q, 4, { ...p, y: H + 0.8 }); ctx.kick(0.12); }
      else if (!foot) { slow = 0.2; ctx.miss(0.5); }
    } else if (!foot && P.i > 0 && err > b.w * 1.6) { b.knock = 0.2; b.stick.home = false; b.stick.y = H - 0.07; P.phase = 'lower'; P.low = 0; ctx.miss(); }      // walked past: you still have to get it down
  };
  P.pause = () => P.phase === 'walk';
  P.guide = () => {
    const b = P.beat; if (!b || !L) return { x: 0, z: 0, label: '' }; const [x, z] = L.at(b.s);
    if (P.phase === 'lower') { const now = P.low >= 0.8 && P.low < 1.2; return { x, z, y: Math.max(0.4, b.stick.y ?? 1), ring: true, err: (P.low - 1) * 3.2, bands: fallBands(0.05, 0.4, 3.2), hold: true, ...(now ? { label: 'Let go!' } : { key: ['Space', 'hold to lower it. Let go when the ring closes'] }) }; }
    return { x, z, y: H, label: 'Knock it loose', err: P.err, bands: beatBands(b.w), ring: true, on: true };
  };
  P.cam = () => { if (!L) return null; const [x, z] = L.at(P.hand + 1.4); return { dist: 9.5, height: H + 1.6, yaw: -0.5 * L.st, look: { x, y: H - 1.2, z }, k: 3 }; };
  Object.defineProperty(P, 'waits', { get: () => P.i === 0 && P.phase === 'walk' });
  return P;
}

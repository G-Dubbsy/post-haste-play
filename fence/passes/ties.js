// fence/passes/ties.js — tie it off, in time with your steps. No three.js.
//
// A tie every 2' on the top rail, then the line post: hold ACT and zip down it. Four taps and a hold.
// Clean hits in a row speed you up. A miss just leaves that tie off, and the mesh hangs there to show it.
// Loose mesh won't hold still while you tie it.
// Since 2026-12-26 (fence/vary.js): no closing circle. Walk along and twist each tie with a quick tap left and a tap right, and rattle left and right down a post. How quick
// the taps follow each other is the grade. In the groove, and with ?vary=0, it is the one tap in time and the hold again.
import { clamp, lane, brake, stride, tapped, wentBy } from './common.js'; import { standOn } from '../route.js';
import { beatQ, firstQ, beatBands } from '../grade.js'; import { lowOf, highOf } from '../model.js'; import { VARY, how, count, twistQ, makeSides, SIDES } from '../vary.js'; import { handy } from '../now/grammar.js'; import { makeTiesNow } from './now/ties.js';

const LANE = 1.9, HAND = 0.7, ZIP = 0.42;

/** Where every tie is, feet from the end he started at. */
export const tiesAt = (f, run, rev) => tieList(f, run, rev).map((o) => o.s);
/** The same, and what each is: { s, bay: which bay of the run, of: how many make up that bay's ties, k: which tie of the bay, or post: which post of the run }. */
export const tieList = (f, run, rev) => { const at = rev ? run.at.map((s) => run.len - s).reverse() : run.at, a = []; for (let j = 0; j < at.length - 1; j++) { const len = at[j + 1] - at[j], n = Math.max(1, Math.round(len / f.spec.tie)); const m = at.length - 2, last = j === m; for (let k = 0; k < n; k++) a.push({ s: at[j] + len * k / n, bay: rev ? m - j : j, of: n + (last ? 1 : 0), ...(k ? { k: rev ? n - 1 - k : k - 1 } : { post: rev ? m + 1 - j : j }) }); if (last) a.push({ s: run.len, bay: rev ? 0 : j, of: n + 1, post: rev ? 0 : m + 1 }); } return a; };
export function makeTies(ctx, run, rev = false) {
  const N = handy(ctx, run) && makeTiesNow; if (N) return N(ctx, run, rev);
  const foot = !!ctx.foot?.(), f = ctx.fence, side = f.sides[run.side], L = lane(f, side, rev, run.s0, run.s0 + run.len), H = highOf(f, run), H0 = lowOf(f, run), tall = H - H0;
  const posts = run.posts.map((i) => f.posts[i]), bays = run.bays.map((i) => f.bays[i]), beats = [];
  if (rev) { posts.reverse(); bays.reverse(); }
  const old = run.tieRev === rev && run.tieQ?.length ? run.tieQ : null, i0 = old ? old.length : 0; if (!old) { run.tieQ = []; run.tieRev = rev; }
  const at = rev ? run.at.map((s) => run.len - s).reverse() : run.at;
  bays.forEach((b, j) => {
    beats.push({ kind: 'post', s: at[j], post: posts[j], bay: b });
    const n = Math.max(1, Math.round(b.len / f.spec.tie)); if (!old) b.ties = Array(n - 1).fill(-1);
    for (let k = 1; k < n; k++) beats.push({ kind: 'tie', s: at[j] + b.len * k / n, bay: b, k: rev ? n - 1 - k : k - 1 });
  });
  beats.push({ kind: 'post', s: run.len, post: posts[posts.length - 1], bay: bays[bays.length - 1] });
  for (const b of beats) { const T = b.bay.tension; b.loose = clamp(T < 1 ? (0.97 - T) * 2.4 : 0); b.w = (b.kind === 'post' ? 0.95 : 0.66) * (1 - 0.35 * b.loose); b.q = -1; }
  const P = { kind: 'ties', run, side, progress: 0, done: false, beats, i: 0, beat: beats[0], t: 0, zip: null, hand: -2 };
  let slow = 0; const sides = makeSides(), D = VARY.tie; P.tw = null; if (old) { old.forEach((q, i) => { beats[i].q = q; }); P.i = i0; P.beat = beats[i0] || null; P.progress = i0 / beats.length; }
  const from = beats[Math.min(i0, beats.length - 1)].s;

  P.enter = (st) => { standOn(f, L, st, LANE); return L.at(clamp(from - HAND, 1.2, L.len - 0.6), L.st * LANE); };

  const score = (b, q) => {
    b.q = q; P.i++; run.tieQ.push(q); P.tw = null; P.beat = beats[P.i] || null; P.progress = P.i / beats.length;
    if (b.kind === 'tie') b.bay.ties[b.k] = q; else b.post.tied = q;
    const mine = beats.filter((x) => x.bay === b.bay);
    if (mine.every((x) => x.q >= 0)) { const y = b.bay; y.tieQ = mine.reduce((a, x) => a + x.q, 0) / mine.length; y.q = clamp(0.22 * (y.railQ ?? 0) + 0.45 * (y.meshQ ?? 0) + 0.33 * y.tieQ); }
  };
  P.update = (dt, { input, player }) => {
    if (P.done) return;
    P.t += dt; slow = Math.max(0, slow - dt); if (!foot) P.hand = L.along(player) + HAND;
    player.mode = 'walk'; player.pose = 'tie'; player.carry = 'twister';      // the bottom wire is hog-ringed on the walk back (rings.js)
    const w = P.tw || P.zip ? P.how : (P.how = how(ctx, 'tie')), full = w === 'full', quick = f.perk?.ties ?? 1, v = (4.1 + 3.0 * ctx.flow()) * quick * (full ? (foot ? D.walk : D.crew) : w === 'short' ? D.short : 1);      // what he has begun he finishes the same way
    if (foot && !P.zip && P.beat) P.hand = stride(P, L, player, v, HAND, P.beat.s, beats[P.i - 1]?.s); else player.path = L.path(0.9, L.len - 0.9, L.st * LANE, foot ? 0 : P.zip ? 0.9 : P.i === i0 ? brake(from + 0.05 - P.hand, 8) : slow > 0 ? v * 0.5 : v);
    if (!foot && P.i === i0 && !P.zip && P.hand > from + (from < 1.2 ? (P.back ? 1.9 : 4) : P.back ? 0.8 : 1)) { P.back = true; player.path = { ...L.path(L.len + 2, 0.9, -L.st * LANE, 9), auto: true }; return; }
    if (P.zip) {                                                  // down the post, five ties in a breath
      const z = P.zip, p = z.b.post; z.k += dt / (ZIP / (1 + 0.5 * ctx.flow())) * (f.perk?.ties ?? 1);
      while (z.n < Math.floor(z.k * 5) && z.n < 5) { z.n++; ctx.emit('tie', { x: p.x, y: H0 + tall * (1 - z.n / 5.4), z: p.z, q: z.q, zip: z.n }); ctx.kick(0.07); }
      if (run.up) p.tu = Object.assign([...(p.tu || [])], { [run.up - 1]: z.n }).map((v) => v || 0); else p.ties = z.n;      // tu: the same, for the heights over the first
      if (z.k >= 1 || (!input.act?.down && z.k > 0.12)) {
        const q = z.q * (0.35 + 0.65 * clamp(z.n / 5)); P.zip = null; score(z.b, q);
        ctx.hit(q, p.terminal ? 12 : 9, { x: p.x, y: H + 1, z: p.z }, z.n >= 5); count(ctx, 'tie', q);
      }
      return;
    }
    if (full && P.beat) { twist(dt, input, player, v); return end(); }
    if (foot && !P.zip) for (let n = 0; n < 3 && P.beat && wentBy(P, input, P.beat.w); n++) { const o = P.beat, [x, z] = L.at(o.s); score(o, 0); ctx.hit(0, 3, { x, y: H + 0.7, z }, true); }
    const b = P.beat;
    if (b) {
      b.s1 = b.s + (b.loose > 0.12 ? Math.sin(P.t * 6.3 + b.s) * 0.5 * b.loose : 0);
      const err = P.hand - b.s1, [x, z] = L.at(b.s); P.err = err;
      if (input.act?.pressed) {
        if (foot ? tapped(ctx, P, input, err, b.w) : err > -b.w * 1.3) {
          const q = foot || P.i > i0 ? beatQ(err, b.w) : firstQ(err, b.w);
          if (b.kind === 'post') { P.zip = { b, k: 0, n: 0, q }; ctx.grade(q, { x, y: H + 1, z }); }
          else { score(b, q); ctx.emit('tie', { x, y: H, z, q }); ctx.hit(q, 3, { x, y: H + 0.7, z }); count(ctx, 'tie', q); ctx.kick(0.06); }
        } else if (!foot) { slow = 0.2; ctx.miss(0.5); }                      // swung at air
      } else if (!foot && P.i > i0 && (err > b.w || (L.along(player) > L.len - 1 && (P.end = (P.end || 0) + dt) > 1.1))) { score(b, 0); ctx.miss(); ctx.emit('tie', { x, y: H, z, q: 0 }); }
    }
    end();
  };
  const end = () => { if (!P.beat && !P.zip) { run.tied = true; P.done = true; P.progress = 1; } };
  /** Left and right. A tie takes two taps and he keeps walking. A post takes four, and he stands still for it. */
  function twist(dt, input, player, v) {
    const reach = D.reach, err = () => P.hand - P.beat.s, close = () => Math.abs(err()) < (!foot && P.i === i0 ? 4 : reach) && (!foot || P.reach), tap = sides(input, close() || !!P.tw, dt);
    if (tap && foot && !P.tw && P.begun && !P.waits) for (let n = 0; n < 3 && P.beat && wentBy(P, { act: { pressed: true } }, reach / 1.3); n++) { const o = P.beat, [x, z] = L.at(o.s); score(o, 0); ctx.hit(0, 3, { x, y: H + 0.7, z }, true); }
    const b = P.beat; if (!b) return; const [x, z] = L.at(b.s), post = b.kind === 'post'; let T = P.tw; b.s1 = b.s; P.err = err();
    if (T && foot && Math.abs(P.err) > 3) T = P.tw = null;      // he walked away from it half done
    if (T) { T.t += dt; if (foot) player.top = D.slow; if (post) player.path = L.path(0.9, L.len - 0.9, L.st * LANE, foot ? 0 : 0.9); else if (!foot) player.path.max = Math.min(player.path.max, D.slow); }
    if (tap && (T ? tap !== T.side : close())) {
      if (!T) T = P.tw = { n: 0, of: post ? D.post : D.taps, side: 0, t: 0, sum: 0 }; else T.sum += T.t;
      T.n++; T.side = tap; T.t = 0; P.last = P.t; ctx.kick(0.05); if (T.n >= T.of) { P.begun = true; P.took = -9; P.easy = false; P.from = null; }      // the first one keeps his hands on it till it is done
      if (post) { const p = b.post, n = Math.round(T.n * 5 / T.of); ctx.emit('tie', { x: p.x, y: H0 + tall * (1 - n / 5.4), z: p.z, q: 0.7, zip: n, rate: 1.25 }); if (run.up) p.tu = Object.assign([...(p.tu || [])], { [run.up - 1]: n }).map((k) => k || 0); else p.ties = n; }
      else if (T.n < T.of) ctx.emit('tie', { x, y: H, z, q: 0.4, twist: T.n, rate: 1.5 });
      if (T.n >= T.of) { const q = twistQ(T.sum / (T.n - 1), b.loose); score(b, q); if (!post) ctx.emit('tie', { x, y: H, z, q }); ctx.hit(q, post ? (b.post.terminal ? 12 : 9) : 3, { x, y: H + (post ? 1 : 0.7), z }); count(ctx, 'tie', q); }
    } else if (!foot && !T && P.i > i0 && (err() > reach || (L.along(player) > L.len - 1 && (P.end = (P.end || 0) + dt) > 1.1))) { score(b, 0); ctx.miss(); ctx.emit('tie', { x, y: H, z, q: 0 }); }
    void v;
  }
  P.pause = () => !P.zip && !(P.tw && P.beat?.kind === 'post');
  P.guide = () => { const b = P.beat; if (!b) return { x: 0, z: 0, label: '' }; const [x, z] = L.at(b.s1 ?? b.s); if (P.how === 'full') { const T = P.tw; return { x, z, y: b.kind === 'post' && T ? H0 + tall * (1 - T.n / (D.post + 0.4)) : H, label: '', on: true, vary: { k: 'twist', side: T?.side || 0, n: T?.n || 0, of: b.kind === 'post' ? D.post : D.taps, near: Math.abs(P.err ?? 9) < D.reach }, key: [SIDES, b.kind === 'post' ? 'quick, left and right, all the way down the post' : 'quick, left and right, to twist the tie'] }; } return { x, z, y: H, label: b.kind === 'post' ? 'Hold: down the post' : 'Tap', err: P.err, bands: beatBands(b.w), close: clamp(1 + (P.err ?? -9) / 2), ring: true, hold: b.kind === 'post', on: true }; };
  P.cam = () => { const [x, z] = L.at(P.hand + 1.6); return { dist: 8, height: H + 1.6, yaw: -0.56 * L.st, look: { x, y: H - 0.9, z }, k: 3 }; };
  Object.defineProperty(P, 'waits', { get: () => P.i === i0 });       // the one that waits for you
  P.lane = L;
  return P;
}

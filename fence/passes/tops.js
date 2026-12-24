// fence/passes/tops.js — wood fence: cut every post of a side to the line and cap it. No three.js.
//
// Walk to each post (that part walks by itself). The saw comes down the post from its rough top: tap ACT as the blade meets the
// line (the ring). The offcut drops, and he screws the cap on with the impact driver. Early and the post stands proud of its neighbours; late and it is cut low.
// Too early (above the ring) or gone past it: the saw comes back up and you try again, for a little less.
// On the post: wcut = 1 once cut and capped, wch = how far off the line in inches (+ high), wtq = how good.
import { clamp, lane, brake, mine, handOn, shaky } from './common.js';
import { beatQ, beatBands, tighten } from '../grade.js';
import { standOn } from '../route.js';
import { cutAt, rawTop } from '../wood.js';

const LANE = 1.9, SLIDE = 1.15, PAY = 8;

export function makeTops(ctx, side, rev = false) {
  const f = ctx.fence, L = lane(f, side, rev), all = side.posts.map((i) => f.posts[i]); if (rev) all.reverse();
  const todo = all.filter((p) => !p.wcut && mine(ctx, p)), H = f.spec.height, top = rawTop(f.spec), line = cutAt(f.spec);
  const P = { kind: 'tops', wood: true, side, progress: 1 - todo.length / Math.max(1, all.length), done: !todo.length, phase: 'walk', post: todo[0] || null, t: 0, err: null, saw: top };
  let spot = 1, n = 0, wait = 0, travel = 0, tries = 0, off = 0; const sawIn = () => (ctx.has?.('saw') === false ? 'handsaw' : 'saw');
  const along = (p) => L.along(p);
  P.enter = (st) => { standOn(f, L, st, LANE); return L.at(clamp(P.post ? along(P.post) : L.along(st), 0.3, L.len - 0.3), L.st * LANE); };
  const next = () => { n++; P.post = todo[n] || null; P.progress = 1 - (todo.length - n) / all.length; P.phase = 'walk'; if (!P.post) { P.done = true; P.progress = 1; } };

  P.update = (dt, { input, player }) => {
    if (P.done) return; P.t += dt; const p = P.post, act = input.act || {}; P.err = null; player.mode = 'walk';
    if (P.phase === 'walk') {
      if (p.wcut) return next(); const d = along(p) - 0.9 - L.along(player); player.pose = 'idle'; player.carry = null;
      player.path = d >= 0 ? { ...L.path(-4, L.len + 4, L.st * LANE, brake(d + 0.05, 8)), auto: true } : { ...L.path(L.len + 4, -4, -L.st * LANE, brake(0.05 - d, 8)), auto: true };
      if (Math.abs(d) < 0.4) { P.phase = 'cut'; travel = 0; tries = 0; wait = 0.2; } return;
    }
    player.path = { ax: player.x, az: player.z, bx: p.x, bz: p.z, side: 0, max: 0 };
    if (off > 0) { player.pose = 'tie'; player.carry = sawIn(); if ((off -= dt) <= 0) { P.phase = 'cap'; wait = 0.4; ctx.emit('screw', { x: p.x, y: line + 0.1, z: p.z, q: 0.6, cap: true }); } return; }      // the offcut drops, then the cap
    if (wait > 0) { wait -= dt; player.pose = P.phase === 'cap' ? 'tie' : 'idle'; if (P.phase === 'cap') player.carry = 'impact'; return; }
    if (P.phase === 'cap') return next();
    if (P.phase === 'cut') {                                     // the blade comes down the post to the line
      player.pose = 'tie'; player.carry = sawIn(); travel += dt * (0.8 + 0.35 * ctx.flow()) * (ctx.pace?.('tops') ?? 1); const HD = handOn(ctx, 'tops'); spot = HD.spot; P.err = travel - SLIDE + shaky(HD, p.id * 7 + 5, P.t, 0.22); P.saw = line - (top - line) * P.err / SLIDE;      // a rusty saw jumps about on the post
       p.wsaw = P.saw;
      if (act.pressed && P.err > -0.4) {
        const tap = beatQ(P.err, 0.22, spot), less = 1 - 0.15 * Math.min(2, tries), q = tap * less; p.wch = Math.round(clamp(-P.err * (top - line) / SLIDE * 12, -3, 3) * 10) / 10; p.wcut = 1; p.wtq = q; p.wsaw = null;
        ctx.hit(tap, PAY, { x: p.x, y: H + 1.2, z: p.z }, false, less); ctx.emit(ctx.has?.('saw') === false ? 'handSaw' : 'saw', { x: p.x, y: line, z: p.z, q }); ctx.kick(0.1); off = 0.2;
      } else if (act.pressed || P.err > 0.4) { tries++; travel = 0; ctx.miss(0.7); wait = 0.2; p.wsaw = null; }      // too soon, or the blade went past the line: back up and come again
      return;
    }
  };
  P.guide = () => {
    const p = P.post; if (!p) return { x: 0, z: 0, label: '' }; const at = { x: p.x, z: p.z, y: line };
    if (P.phase === 'walk') return { ...at, label: 'To the next post' }; if (P.err == null) return { ...at, label: '' };
    return { ...at, ring: true, err: P.err, bands: tighten(beatBands(0.22), spot), key: ['Space', 'tap as the saw meets the line'] };
  };
  P.cam = () => { const p = P.post; return p && P.phase !== 'walk' ? { dist: 8, height: H + 1.5, yaw: -0.6 * L.st, look: { x: p.x, y: line - 0.3, z: p.z }, k: 3 } : { dist: 11, height: H + 3, yaw: -0.4 * L.st, look: null, k: 2.4 }; };
  P.pause = () => { if (P.post) P.post.wsaw = null; return true; };
  P.lane = L;
  return P;
}

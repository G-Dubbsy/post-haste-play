// fence/passes/handdig.js: the post holes of a side dug by hand, for when no machine came along (Career). No three.js.
//
// You walk the line from mark to mark. Hold ACT and the clamshell goes down, bites and lifts; in rock, brick, roots and stiff clay you are
// on the digging bar, and that is slower still. It is always plumb and near enough on the mark: slow is the price. A hole left half
// dug keeps its depth, for you or for the auger (fence/passes/dig.js carries on with it the same way).
// A player on his own feet digs one hole and is let go of: he walks to the next mark himself (one, below). Everybody else goes along the line as before.
import { clamp, brake, lane } from './common.js';
import { setLeanRight, refit, depthOf, isTall } from '../model.js';
import { rowQ } from '../grade.js';
import { HAND } from '../../play/toolrules.js';
import { groundOf } from '../vary.js';
import { handy } from '../now/grammar.js'; 

const { hypot } = Math, BACK = 1.15, HOUSE = 13, BAR = new Set(['rock', 'brick', 'root', 'stiff']);

/** from: the mark to begin at (the one you stand at). After that it is always the nearest one left on this side. can(p): may this one be dug yet (the old fence is out of the way there). */
export function makeHandDig(ctx, side, from = null, can = () => true, { taken = () => '', keeps = () => true } = {}) {      // taken, keeps: as in dig.js, one player to a hole
  const foot = !!ctx.foot?.(), f = ctx.fence, L = lane(f, side), mine = side.posts.map((i) => f.posts[i]), left = () => mine.filter((p) => p.state === 'mark' && can(p)), count = left().length, free = () => left().filter((p) => !taken(p));
  const P = { kind: 'handdig', side, lane: L, progress: count ? 0 : 1, done: !count, phase: 'walk', post: (from && left().includes(from) ? from : free()[0]) || null, count, t: 0, depth: 0, target: 1, bar: false }; const one = handy(ctx, { up: mine.some(isTall) });
  let round = false, beat = 0, first = P.post, last = from; const next = () => { const a = free(); return (from && last ? a.sort((p, q) => hypot(p.mx - last.mx, p.mz - last.mz) - hypot(q.mx - last.mx, q.mz - last.mz)) : a)[0] || null; };
  const along = (p) => (p.mx - L.ox) * L.ux + (p.mz - L.oz) * L.uz;
  /** He stands before the mark looking down the line, or past it looking back when it is close to the house: the camera stands behind him, and must not stand in the wall. */
  const stand = (p) => { const s = along(p); return s < HOUSE ? [s + BACK, -1] : [s - BACK, 1]; };
  P.enter = () => { const p = P.post || mine[0]; return L.at(stand(p)[0], 0); };
  const start = (p) => {
    const g = p.ground, h = p.hole?.part ? p.hole : { x: p.mx, z: p.mz, depth: 0, lean: 0, wide: 0, pile: 0, open: false }; h.part = false; p.hole = h; P.hole = h; P.depth = h.depth; P.target = depthOf(f, p); P.phase = 'dig'; beat = 0; void g;
    ctx.emit('step', { surface: 'dirt', x: h.x, y: 0, z: h.z });
  };
  const finish = () => {
    const p = P.post, h = P.hole, q = HAND.q; Object.assign(h, { depth: P.target, wide: 0.12, pile: P.target * 1.1, lean: 0, open: true }); setLeanRight(p, 0, L.ux, L.uz); h.leanDir = p.leanDir;
    p.depth = P.target; p.off = 0; p.state = 'hole'; p.x = Math.round(h.x * 1000) / 1000; p.z = Math.round(h.z * 1000) / 1000; for (const r of f.runs) if (r.posts.includes(p.id)) refit(f, r); p.digQ = h.q = p.q = q;
    ctx.emit('hole', { x: h.x, y: 0, z: h.z, q, soil: p.ground.soil, terminal: p.terminal }); ctx.hit(q, p.terminal ? 30 : 20, { x: h.x, y: 2.2, z: h.z });
    if (one) { P.phase = 'walk'; P.progress = 1 - left().length / count; P.done = true; return; } last = P.post; P.post = next(); P.phase = 'walk'; P.depth = 0; P.progress = 1 - left().length / count; first = null; if (!P.post) { P.done = true; P.progress = 1; } else if (f.old) round = true;
  };
  P.update = (dt, { input, player }) => {
    if (P.done) return; P.t += dt; const p = P.post, act = !!input.act?.down; player.mode = 'walk'; player.gas = 0; if (!p) { P.done = true; return; } if (p.state !== 'mark' || (taken(p) && (P.phase !== 'dig' || !keeps()))) { if (one) { P.done = true; return; } last = p; P.post = next(); P.phase = 'walk'; if (!P.post) { P.done = true; P.progress = 1; } return; }
    const [to, way] = stand(p); if (round) { round = false; ctx.walk?.go(player, L.at(to, 0)); return; }      // what is left of the old fence may stand between two marks: round it, not through it
    const s = L.along(player), d = to - s;
    if (P.phase === 'walk') {
      player.pose = 'carry'; player.carry = 'clamshell'; player.facing = 1; const v = brake(Math.abs(d) + 0.05, 7);
      player.path = d >= 0 ? { ...L.path(-4, L.len + 4, 0, v), auto: true } : { ...L.path(L.len + 4, -4, 0, v), auto: true };
      if (Math.abs(d) < 0.25) { player.facing = way; if (act || p !== first || foot) start(p); } return;      // the first one waits for you
    }
    player.path = L.path(-4, L.len + 4, 0, 0); player.facing = way; const g = p.ground, band = g.bands.find((b) => P.depth >= b.d0 && P.depth < b.d1), bar = P.bar = !!band && BAR.has(band.kind); player.carry = bar ? 'bar' : 'clamshell';
    if (!act) { player.pose = 'carry'; return; }
    player.pose = bar ? 'pry' : 'clam'; player.gas = clamp(P.depth / 4); P.depth += dt * (bar ? HAND.hard : HAND.feet / (g.hand || 1)) * (1 + 0.25 * ctx.flow());
    const h = P.hole; h.depth = Math.min(P.depth, P.target); h.wide = 0.12; h.pile = P.depth * 1.1;
    if ((beat -= dt) <= 0) { beat = bar ? 0.95 : 0.85; if (bar) { ctx.emit('rock', { x: h.x, y: 0.1, z: h.z, q: 0.35 }); ctx.kick(0.08); } else { ctx.emit('dirt', { x: h.x, y: 0.3, z: h.z, q: 0.7, soil: g.soil, color: g.dirt }); ctx.emit('shovel', { x: h.x, y: 0.3, z: h.z, q: 0.7 }); } }
    if (P.depth >= P.target) { player.gas = 0; finish(); }
  };
  /** Stepped off: the hole keeps its depth. */
  P.pause = () => { if (P.phase === 'dig' && P.hole) { Object.assign(P.hole, { part: true, pl: 0, ml: 0, bites: 0, spot: 0 }); P.phase = 'walk'; first = P.post; } return true; };
  P.guide = () => {
    const p = P.post; if (!p) return { x: 0, z: 0, label: '' }; const gd = groundOf(p), at = { x: p.mx, z: p.mz, ground: gd && { ...gd, x: p.mx, z: p.mz } };
    if (P.phase === 'walk') return { ...at, label: p === first ? 'Dig the first hole' : 'To the next mark' };
    return { ...at, on: true, label: '', key: ['Space', `hold to dig${P.bar ? ' with the bar' : ''}, ${Math.round(clamp(P.depth / P.target) * 100)}%`], live: [rowQ('By hand', HAND.q)], sofar: HAND.q };
  };
  P.cam = () => (P.phase !== 'dig' || !P.post ? { dist: 12, height: 6.4, yaw: -0.3 * L.st, look: null, k: 2.4 } : { dist: 9.5, height: 5, yaw: (stand(P.post)[1] < 0 ? Math.PI - 0.5 : -0.5) * L.st, look: { x: P.post.mx, y: 1.8, z: P.post.mz }, k: 2.8 });      // looking back at the house, the camera comes round with him
  Object.defineProperty(P, 'waits', { get: () => P.phase === 'walk' && P.post === first });
  return P;
}

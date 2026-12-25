// fence/passes/slide.js: the work on a cantilever slide gate (fence/slide.js says what comes when). No three.js.
//   makeFit   rollers, catches, stop: a fitting slides along the post, a tap as it crosses its ring
//   makeHang  the frame sways on the forks: a tap as it swings past the rollers. More hands beside it, or a frame that is lined up well: it sways less
//   makeGMesh walk along the frame and tie the mesh on, a tie every few feet
//   makeRoll  level it (W S, Space), then hold Space to push it open, let go before the stop, and the same back again
import { clamp, lane, stride, tapped, wentBy, brake, EARLY } from './common.js';
import { beatQ, fallQ, beatBands, fallBands, row } from '../grade.js';
import { SLIDE, partsOf, fittings, fitted, bitsOf, tiesOnGate, slideQ, lineUp, carrier } from '../slide.js';

const PAY = { fit: 9, hang: 22, tie: 4, level: 25, open: 18, shut: 25 }, TRAVEL = 2.3, R = 2.3, SWAY = 1.05;

/** Up to the post he does this at, on the side he stands: a couple of feet by himself, further only for the players that are walked. True when he is there. */
function goTo(P, ctx, player, post, dt, off = R) {
  const sd = P.side, at = (player.x - post.x) * sd.nx + (player.z - post.z) * sd.nz, k = (ctx.auto?.() ? 1 : at < 0 ? -1 : 1) * off, x = post.x + sd.nx * k, z = post.z + sd.nz * k, dx = x - player.x, dz = z - player.z, d = Math.hypot(dx, dz);
  P.slid = (P.slid || 0) + dt; if (d < 0.5 || (P.slid > 1.3 && !ctx.auto?.())) { P.slid = 0; return true; }
  player.path = { ax: player.x - dx / d, az: player.z - dz / d, bx: x + dx / d * 0.02, bz: z + dz / d * 0.02, side: 0, max: brake(d + 0.05, 8), auto: true }; player.facing = 1; return false;
}
const face = (player, p) => { player.path = { ax: player.x, az: player.z, bx: p.x, bz: p.z, side: 0, max: 0 }; };
const enterAt = (sd, p) => [p.x + sd.nx * R, p.z + sd.nz * R];
/** One more thing on it that was worth this much. */
const worth = (leaf, q) => { leaf.sq = Math.round(((leaf.sq || 0) + q) * 100) / 100; leaf.sn = (leaf.sn || 0) + 1; };

/** kind: 'sroll' or 'scatch'. He is at one post (ctx.aim); a player who is walked does them all. */
export function makeFit(ctx, run, kind) {
  const f = ctx.fence, side = f.sides[run.side], leaf = run.leaf, key = bitsOf(leaf, kind), all = fittings(f, run, kind).filter((o) => !fitted(leaf, kind, o)), H = f.spec.height, mine = ctx.aim?.post ? all.filter((o) => o.post === ctx.aim.post) : all;
  const P = { kind, run, side, progress: 0, done: !mine.length, phase: 'walk', err: null, y: 0, t: 0 }; let j = 0, travel = 0, wait = 0;
  const cur = () => mine[j], bit = () => cur()?.bits.find((q) => !((leaf[key] || 0) & q.b)); P.enter = () => (cur() ? enterAt(side, cur().post) : null);
  P.update = (dt, { input, player }) => {
    if (P.done) return; P.t += dt; player.mode = 'walk'; const o = cur(), p = o.post, q = bit(); P.err = null; if (!q) { j++; P.phase = 'walk'; if (j >= mine.length) { P.done = true; P.progress = 1; } return; }
    if (P.phase === 'walk') { player.pose = 'carry'; player.carry = 'ratchet'; if (goTo(P, ctx, player, p, dt)) { P.phase = 'fit'; travel = 0; wait = 0.25; } return; }
    face(player, p); player.pose = 'tie'; player.carry = 'ratchet'; if (wait > 0) { wait -= dt; return; }
    const dir = q.y > H / 2 ? 1 : -1; travel += (1.4 + 0.7 * ctx.flow()) * dt; P.err = travel - TRAVEL; P.y = q.y + dir * P.err; P.bit = q.b; P.post = p; P.progress = (j + 0.5) / mine.length;
    if ((input.act?.pressed && travel > EARLY) || P.err > 0.6) { const g = beatQ(P.err, 0.4); leaf[key] = (leaf[key] || 0) | q.b; worth(leaf, g); ctx.emit('railStep', { x: p.x, y: q.y, z: p.z, q: g }); ctx.emit('ratchet', { x: p.x, y: q.y, z: p.z, q: g }); ctx.kick(0.14); ctx.hit(g, PAY.fit, { x: p.x, y: H + 1.4, z: p.z }); travel = 0; wait = 0.35; P.bit = 0; }
  };
  if (ctx.foot?.()) P.pause = () => true;
  P.guide = () => { const o = cur(), p = o?.post || mine.at(-1).post, q = bit(), at = { x: p.x, z: p.z, y: P.y || 3, label: '' }; return P.err === null || !q ? at : { ...at, ring: true, err: P.err, bands: beatBands(0.4), key: ['Space', `tap on the ring: ${q.word}`] }; };
  P.cam = () => { const p = cur()?.post || mine.at(-1).post; return { dist: 12, height: H + 2, yaw: 0.8, look: { x: p.x, y: H * 0.5, z: p.z }, k: 2.4 }; };
  P.lane = lane(f, side, false, run.s0, run.s0 + run.len); return P;
}

export function makeHang(ctx, run) {
  const f = ctx.fence, side = f.sides[run.side], leaf = run.leaf, G = partsOf(f, run), H = f.spec.height, foot = !!ctx.foot?.(), P = { kind: 'shang', run, side, progress: (leaf.hs || 0) / 2, done: leaf.hs === 2, phase: 'walk', err: null, t: 0, hands: 0 }; let ph = 0, wait = 0, age = 0;
  const post = () => (leaf.hs ? G.rear : G.front); P.enter = () => enterAt(side, post());
  P.update = (dt, { input, player }) => {
    if (P.done) return; P.t += dt; player.mode = 'walk'; const p = post(); P.err = null; const m = carrier(f), at = m ? lineUp(f, run, m) : null; if (foot && !at?.ok) { P.quit = true; return; }      // it was driven off again
    if (P.phase === 'walk') { player.pose = 'idle'; player.carry = null; if (goTo(P, ctx, player, p, dt, 2.7)) { P.phase = 'guide'; wait = 0.3; ph = -2.2; } return; }
    face(player, p); player.pose = 'set'; player.carry = null; if (wait > 0) { wait -= dt; return; } age += dt;
    // swaying past the rollers and back. Every pair of hands beside it takes some of it out, and so does a driver who had it lined up
    P.hands = ctx.hands?.(p, SLIDE.near) || 0; const off = at ? Math.abs(at.side) : 0.4, wide = SWAY * (0.4 + 0.6 * G.len / 36) * (1 + 0.35 * off) / (1 + 0.55 * P.hands); ph += dt * (1.5 + 0.5 * off) / (1 + 0.25 * P.hands); P.err = Math.sin(ph) * wide; leaf.wob = P.err;
    if (input.act?.pressed && age > EARLY) {
      const q = beatQ(P.err, 0.42); if (q < 0.3) { ctx.miss(0.6, 'missed the rollers'); ctx.kick(0.3); ctx.emit('railStep', { x: p.x, y: 3, z: p.z, q: 0.1 }); age = -0.4; return; }      // it bumped the post: have another go
      leaf.fx = Math.round(off * 10) / 10; leaf.hs = (leaf.hs || 0) + 1; worth(leaf, q); worth(leaf, q); ctx.emit('postDrop', { x: p.x, y: 3, z: p.z, q, gate: true }); ctx.kick(0.6); ctx.hit(q, PAY.hang, { x: p.x, y: H + 1.4, z: p.z }); P.progress = leaf.hs / 2; leaf.wob = 0; age = 0;
      if (leaf.hs === 2) { leaf.state = 'hung'; leaf.swing = 0; leaf.sag = (G.front.id % 2 ? 1 : -1) * (4 + 4 * (1 - q) + 0.8 * off); P.done = true; } else if (foot) P.done = true; else P.phase = 'walk';
    }
  };
  if (foot) P.pause = () => { leaf.wob = 0; return true; };
  P.guide = () => { const p = post(), at = { x: p.x, z: p.z, y: H * 0.55, label: '' }; return P.err === null ? at : { ...at, ring: true, err: P.err, bands: beatBands(0.42), key: ['Space', `tap as the frame swings onto the rollers${P.hands ? '' : '. Somebody beside it would steady it'}`] }; };
  P.cam = () => { const p = post(); return { dist: 17, height: H + 4, yaw: 0.8, look: { x: p.x, y: H * 0.5, z: p.z }, k: 2.4 }; };
  P.lane = lane(f, side, false, run.s0, run.s0 + run.len); return P;
}

export function makeGMesh(ctx, run) {
  const f = ctx.fence, side = f.sides[run.side], leaf = run.leaf, G = partsOf(f, run), H = f.spec.height, foot = !!ctx.foot?.(), T = tiesOnGate(f, run), rev = G.d < 0, L0 = lane(f, side, rev, rev ? G.nose - T.at(-1) - 0.3 : G.nose, rev ? G.nose : G.nose + T.at(-1) + 0.3), W = 0.8, HAND = 0.7;
  const L = { ...L0, ox: L0.ox + side.nx * SLIDE.off, oz: L0.oz + side.nz * SLIDE.off }; L.at = (s, r = 0) => [L.ox + L.ux * s + L.rx * r, L.oz + L.uz * s + L.rz * r]; L.along = (p) => (p.x - L.ox) * L.ux + (p.z - L.oz) * L.uz; L.ofPost = L.along; L.path = (a, b, right, max) => ({ ax: L.ox + L.ux * a, az: L.oz + L.uz * a, bx: L.ox + L.ux * b, bz: L.oz + L.uz * b, side: right, max });
  const beats = T.map((s, i) => ({ kind: 'tie', s, w: W, q: i < (leaf.gm || 0) ? 1 : -1 })), P = { kind: 'smesh', run, side, beats, i: leaf.gm || 0, t: 0, hand: -2, progress: (leaf.gm || 0) / T.length, done: (leaf.gm || 0) >= T.length }; P.beat = beats[P.i] || null; const i0 = P.i;
  P.enter = () => L.at(clamp((P.beat?.s || 0) - HAND, -0.4, L.len), L.inR * 1.9);
  const score = (q) => { const b = P.beat, [x, z] = L.at(b.s); b.q = q; P.i++; leaf.gm = P.i; worth(leaf, q); P.beat = beats[P.i] || null; P.progress = P.i / T.length; ctx.emit('tie', { x, y: H * 0.8, z, q }); ctx.kick(0.07); return { x, y: H + 0.8, z }; };
  P.update = (dt, { input, player }) => {
    if (P.done) return; P.t += dt; player.mode = 'walk'; player.pose = 'tie'; player.carry = 'twister'; const v = (4.4 + 3 * ctx.flow()) * (f.perk?.ties ?? 1); if (!foot) P.hand = L.along(player) + HAND;
    if (foot && P.beat) P.hand = stride(P, L, player, v, HAND, P.beat.s, beats[P.i - 1]?.s); else player.path = L.path(-0.6, L.len + 0.4, L.inR * 1.9, v);
    if (foot) for (let n = 0; n < 3 && P.beat && wentBy(P, input, P.beat.w); n++) ctx.hit(0, PAY.tie, score(0), true);
    const b = P.beat; if (b) { const err = P.err = P.hand - b.s; if (input.act?.pressed) { if (foot ? tapped(ctx, P, input, err, W) : err > -W * 1.3) { const q = beatQ(err, W); ctx.hit(q, PAY.tie, score(q)); } } else if (!foot && err > W && (P.i > i0 || err > 3)) { score(0); ctx.miss(); } }
    if (!P.beat) { P.done = true; P.progress = 1; }
  };
  if (foot) P.pause = () => true;
  P.guide = () => { const b = P.beat; if (!b) return { x: side.ax, y: H, z: side.az, label: '' }; const [x, z] = L.at(b.s), n = beats[P.i + 1], [nx, nz] = n ? L.at(n.s) : [x, z]; return { x, y: H * 0.8, z, label: '', ring: true, err: P.err ?? -2, bands: beatBands(W), next: n ? { x: nx, y: H * 0.8, z: nz } : null, key: ['Space', 'tap at every tie'] }; };
  P.cam = () => { const [x, z] = L.at(clamp(P.hand + 2, 0, L.len)); return { dist: 14, height: H + 2, yaw: 0.85 * L.inR, look: { x, y: H * 0.5, z }, k: 2.4 }; };
  P.lane = L; return P;
}

/** Level it and roll it. Hung badly before (leaf.redo): the same again, for less. */
export function makeRoll(ctx, run) {
  const f = ctx.fence, side = f.sides[run.side], leaf = run.leaf, G = partsOf(f, run), H = f.spec.height, foot = !!ctx.foot?.(), bay = f.bays[run.bays[0]], far = run.len - 0.6, less = leaf.redo ? 0.4 : 1;
  const P = { kind: 'gate', slide: true, run, side, progress: 0, done: leaf.state === 'shut', phase: 'walk', err: null, tilt: leaf.sag || 0, t: 0, v: 0, qs: [0, 0, 0] }; let vel = 0, wait = 0, age = 0, x = (leaf.swing || 0) * far;
  P.enter = () => enterAt(side, G.front); const top = { y: H + 1.4 }, pay = (i, q, base, p) => { P.qs[i] = q; ctx.hit(q, base * less, { x: p.x, z: p.z, ...top }, false, less); };
  /** Where its nose is now. */
  const nose = () => { const [a, b] = G.at(G.nose + G.d * x, SLIDE.off); return { x: a, z: b }; };
  /** Off level, or on posts that lean, it runs stiff: so much of the push is lost, and it jerks. */
  const stiff = () => clamp(Math.abs(P.tilt) / 9 + 0.5 * (1 - Math.min(G.front.setQ ?? 1, G.rear.setQ ?? 1)), 0, 0.75);
  P.update = (dt, { input, player }) => {
    if (P.done) return; P.t += dt; player.mode = 'walk'; const act = input.act || {}; P.err = null;
    if (P.phase === 'walk') { player.pose = 'idle'; player.carry = null; if (goTo(P, ctx, player, G.front, dt, 3)) { P.phase = 'level'; wait = 0.3; x = 0; } return; }
    face(player, P.phase === 'level' ? G.front : nose()); if (wait > 0) { wait -= dt; player.pose = 'idle'; return; }
    if (P.phase === 'level') {
      const my = input.my || 0; player.pose = 'set'; player.carry = 'ratchet'; vel += (-my * 8 - vel) * Math.min(1, dt * 7); P.tilt = clamp(P.tilt + vel * dt + (my ? 0 : 0.35 * dt), -12, 12); leaf.sag = P.tilt; P.err = -Math.abs(P.tilt) * 0.16; P.progress = 0.35 * clamp(1 - Math.abs(P.tilt) / 10);
      if (act.pressed) { const q = fallQ(P.tilt, 0.6, 6); pay(0, q, PAY.level, G.front); leaf.lv = 1; ctx.emit('ratchet', { x: G.front.x, y: H * 0.8, z: G.front.z, q }); ctx.kick(0.15); P.phase = 'open'; P.v = 0; wait = 0.5; } return;
    }
    const open = P.phase === 'open', left = open ? far - x : x, k = stiff(), jerk = k > 0.25 && Math.sin(x * 2.4) > 0.55 ? 1 - k : 1, push = act.down && left > 0.02; player.pose = push ? 'set' : 'idle'; player.carry = null;
    P.v = push ? P.v + (SLIDE.roll * (1 - 0.5 * k) * jerk - P.v) * Math.min(1, dt * 1.6) : Math.max(0, P.v - SLIDE.stop * (1 + k) * dt); x += (open ? 1 : -1) * P.v * dt; leaf.swing = clamp(x / far); age += dt;
    // where it would come to rest if he let go now, feet past the stop: over 0 it bangs into it
    P.err = P.v * P.v / (2 * SLIDE.stop * (1 + k)) - left; P.progress = (open ? 0.4 : 0.7) + 0.28 * clamp(1 - left / far);
    if (left - P.v * dt <= 0.02 || (P.v < 0.05 && left < 0.8 && !act.down)) {      // it is there: how hard did it meet the stop?
      const hard = left <= 0.05 + P.v * dt ? P.v : 0, q = fallQ(Math.max(0, hard - SLIDE.soft), 0.25, 3.4), p = nose(); if (hard > SLIDE.soft) ctx.kick(0.4); x = open ? far : 0; leaf.swing = open ? 1 : 0; P.v = 0; leaf.hit = f.t; ctx.emit('railJoin', { x: p.x, y: 3, z: p.z, q, latch: !open });
      pay(open ? 1 : 2, q, open ? PAY.open : PAY.shut, p); if (open) { P.phase = 'back'; wait = 0.7; return; }
      const level = P.qs[0], all = slideQ(f, run, level, (P.qs[1] + P.qs[2]) / 2); Object.assign(leaf, { state: 'shut', swing: 0, want: 0, q: all, sag: P.tilt }); bay.q = P.q = all; P.phase = 'shut'; P.done = true; P.progress = 1;
    }
  };
  if (foot) P.pause = () => { leaf.swing = 0; x = 0; return true; };
  P.guide = () => {
    const p = P.phase === 'open' || P.phase === 'back' ? nose() : G.front, at = { x: p.x, z: p.z, y: H * 0.55, label: '' }; if (P.err === null) return at;
    if (P.phase === 'level') { const b = fallBands(0.6, 6, 0.16), n = nose(); return { x: n.x, z: n.z, y: H * 0.6, label: '', ring: true, err: P.err, bull: P.tilt * 0.16, bands: b, live: [row('Level', P.tilt, fallBands(0.6, 6))], hold: Math.abs(P.tilt) < 1.2, key: ['W S', 'raise or lower the nose of the gate'], or: ['Space', 'tighten the rollers when it hangs level'] }; }
    const now = P.v > 1 && P.err > -1.2, back = P.phase === 'back'; return { ...at, ring: true, err: Math.min(0.9, P.err * 0.25), bands: fallBands(0.1, 0.9), hold: true, ...(now ? { label: 'Let go!' } : { key: ['Space', back ? 'hold to roll it shut. Let go so it meets the catch softly' : 'hold to roll it open. Let go before the end stop'] }) };
  };
  P.cam = () => { const [a, b] = G.at(G.nose + G.d * run.len * 0.75, 0); return { dist: 30, height: H + 9, yaw: 0.7, look: { x: a, y: H * 0.4, z: b }, k: 2 }; };
  P.lane = lane(f, side, false, run.s0, run.s0 + run.len); return P;
}
/** The one for this kind of work. */
export const slidePass = (ctx, run, kind) => (kind === 'shang' ? makeHang(ctx, run) : kind === 'smesh' ? makeGMesh(ctx, run) : kind === 'gate' ? makeRoll(ctx, run) : makeFit(ctx, run, kind));
/** All of it in the one order, for whoever is walked (fence/build.js). */
export const slideOrder = (run) => ['sroll', 'shang', 'scatch', 'smesh', 'gate'].map((k) => (c) => slidePass(c, run, k));

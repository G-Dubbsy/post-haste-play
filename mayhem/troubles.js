// mayhem/troubles.js — the yard fights back (M3): a groundhog, a sprinkler and its mud, the dog with your glove, and the goose (goose.js).
// The host works all of it out; the friend's computer only gets serialize() and draws it. No three.js here.
//
// When: the director below. Nothing until the first hole is dug, one new one at a time, a quiet stretch after each, none
// near the end, and when the last tie is on they all pack it in. Nothing here ever touches a post that is already set.
// How you fix it: E (plug, shut, grab, trade) or H (shoo). While you are doing fence work you can't be knocked over, but
// trouble slows your hands (pace) until somebody deals with it.
import { H } from './world.js';
import { clamp, lerp, wrap } from './people.js';
import { emit } from '../shared/bus.js';
import { insideBy } from '../fence/model.js';
import { makeGoose } from './goose.js';
import { makeDelivery } from './delivery.js';

const { sin, cos, abs, min, max, hypot, atan2, PI } = Math;
const r1 = (v) => Math.round(v * 10) / 10, r2 = (v) => Math.round(v * 100) / 100, head = (dx, dz) => atan2(-dx, -dz);

export const TROUBLE_KINDS = ['groundhog', 'sprinkler', 'dog', 'goose'];
const SPRAY = 13.5;                                                            // how far the water reaches

export function makeTroubles(M, yard = null) {
  const F = M.folk, { W } = M, R = M.rng;
  const ctx = { inside: [0, -64], tap: null, roam: null, fence: null, dog: null, pile: null, side: null, going: null, done: null, ...(yard || {}), auto: !!yard, kinds: [...TROUBLE_KINDS] };
  const gh = { active: false, mounds: [], head: -1, pop: 0, phase: 'down', wait: 0, h: 0, ttl: 0, tun: null, out: null, scare: 0, by: null, dug: 0 };
  const sp = { active: false, on: false, x: 0, z: 0, tap: [0, 0], ang: 0, mudR: 0, maxR: 11, wet: 0, ttl: 0 };
  const dg = { active: false, phase: 'idle', x: 0, z: 0, h: 0, v: 0, hasGlove: false, hasStick: false, victim: null, dodges: 0, wind: 1, ttl: 0, barkT: 0, goal: null, goalT: 0 };
  const state = { gh, sp, dg, gs: null };

  const players = () => F.list.filter((p) => p.kind === 'you' && F.here(p)), far = (p, x, z) => hypot(p.st.x - x, p.st.z - z);
  const nearest = (x, z, list) => { let b = null, bd = 1e9; for (const p of list) { const d = far(p, x, z); if (d < bd) { bd = d; b = p; } } return [b, bd]; };
  const slide = (x, z, r) => (M.world ? M.world.slide(x, z, r) : { x, z, hit: null }), fits = (x, z, r) => !M.world || M.world.free(x, z, r);

  /** Each trouble gets its own bit of lawn. */
  const apart = (x, z) => !(ctx.boxes || []).some((b) => hypot(b.x - x, b.z - z) < 12) && !(sp.active && hypot(sp.x - x, sp.z - z) < 17) && !(gh.active && gh.mounds.some((m) => !m.plugged && hypot(m.x - x, m.z - z) < 11));
  /** Open lawn, off the lanes you work in, nobody standing on it. ok: one more thing it has to be. */
  function openSpot(r = 1.6, off = 8, ok = null) {
    let last = null;
    for (let i = 0; i < 60; i++) {
      let p; if (ctx.roam) p = ctx.roam(r); else { const a = R.range(0, PI * 2), d = R.range(4, 24); p = [ctx.inside[0] + cos(a) * d, ctx.inside[1] + sin(a) * d]; if (!fits(p[0], p[1], r)) continue; }
      last = p; if (F.list.some((q) => F.here(q) && far(q, p[0], p[1]) < (q.kind === 'you' ? off : 3.5)) || (ok && !ok(p)) || (i < 45 && r > 1.5 && !apart(p[0], p[1]))) continue; return p;
    }
    return last || [ctx.inside[0] + 4, ctx.inside[1] + 4];
  }
  /** Beside the line you're on, `ahead` feet further along than you are, `inn` feet into the yard. */
  function byLine(ahead, inn, r, off) {
    const f = ctx.fence; if (!f) return null; let i = ctx.side?.() ?? 0; const me = players()[0];
    for (let n = 0; n < f.sides.length; n++, i = (i + 1) % f.sides.length) {
      const s = f.sides[i], at = n || !me ? 4 : clamp((me.st.x - s.ax) * s.ux + (me.st.z - s.az) * s.uz, 0, s.len);
      for (const k of n ? [14, 24, 34] : [ahead, ahead + 7, ahead - 7, -ahead, -ahead - 8]) for (const o of [inn, inn + 2.5, inn + 5]) {
        const a = at + k; if (a < 7 || a > s.len - 7) continue; const x = s.ax + s.ux * a + s.nx * o, z = s.az + s.uz * a + s.nz * o;
        if (!insideBy(f, x, z, inn - 0.5) || !fits(x, z, r) || (ctx.pile && hypot(x - ctx.pile[0], z - ctx.pile[1]) < 9) || F.list.some((q) => F.here(q) && far(q, x, z) < (q.kind === 'you' ? off : 5)) || !apart(x, z)) continue; return [x, z];
      }
    }
    return null;
  }

  // ── When ── ctx.cast is who turns up on this Project, in order (play/cast.js), and that's all of them. Without one: all four, round and round.
  let deck = [], over = false, left = ctx.cast ? [...ctx.cast] : null, gap = left ? R.range(10, left.length > 1 ? 32 : 60) : M.level >= 0.8 ? 14 : 26;
  const full = () => M.level >= 0.8, maxActive = () => (M.level <= 0 ? 0 : full() && !ctx.tight ? 2 : 1);
  const activeCount = () => (gh.active ? 1 : 0) + (sp.on ? 1 : 0) + (dg.active ? 1 : 0) + (state.gs?.active ? 1 : 0);
  const busyNow = (k) => ({ groundhog: gh.active, sprinkler: sp.active, dog: dg.active, goose: !!state.gs?.active })[k];
  function draw() {
    if (left) { const i = left.findIndex((k) => !busyNow(k)); return i < 0 ? null : left.splice(i, 1)[0]; }
    if (!deck.length) deck = R.shuffle([...ctx.kinds]); const i = deck.findIndex((k) => !busyNow(k)); return i < 0 ? null : deck.splice(i, 1)[0];
  }
  function direct() {
    if (M.level <= 0 || !ctx.auto || over) return;
    if (ctx.done?.()) { over = true; packUp(); return; }
    if (ctx.going && !ctx.going()) return; const n = activeCount(); if (n >= maxActive() || (left && !left.length)) return;
    gap -= H * (n ? 0.75 : 1); if (gap > 0) return;
    const k = draw(); if (k) spawn(k); gap = left ? R.range(28, full() ? 60 : 80) : full() ? R.range(26, 38) : R.range(42, 62);
  }
  /** The fence is finished: everybody stops being a nuisance, and nobody vanishes while you look at them. */
  function packUp() {
    if (gh.active && !gh.out) { gh.phase = 'down'; gh.ttl = 0; } if (sp.on) sp.on = false; if (dg.active) giveUp(); if (gs.active && gs.mode !== 'flee') { if (gs.mode === 'far') gs.active = false; else goose.leave(null, 'done'); }
  }

  // ── 1. The groundhog ── up, looks round, down, and the next one's over there.
  function spawnGroundhog(o = {}) {
    for (const m of gh.mounds) m.plugged = true; while (gh.mounds.length > 6) gh.mounds.shift();
    Object.assign(gh, { active: true, head: -1, pop: 0, phase: 'down', wait: 0, ttl: full() ? 80 : 65, tun: null, out: null, scare: 0, by: null, dug: 0 });
    const spots = o.spots || [byLine(9, 9.5, 1.6, 7) || openSpot(1.6, 9)]; for (const [x, z] of spots) { gh.dug++; gh.mounds.push({ id: nextM++, x, z, plugged: false, hole: -1 }); } come(gh.mounds.length - spots.length); return gh;
  }
  let nextM = 1;
  function come(i) { const m = gh.mounds[i]; Object.assign(gh, { head: i, phase: 'up', wait: R.range(4.5, 7), scare: 0, tun: null }); emit('ghPop', { x: m.x, y: 0.4, z: m.z, q: 0.85 }); }
  /** Under the lawn to somewhere else: you can see the ground lift where he goes. */
  function burrow() {
    const from = gh.mounds[gh.head], open = gh.mounds.map((m, i) => [m, i]).filter(([m]) => !m.plugged && m !== from && m.hole < 0);
    const holes = full() && ctx.fence ? ctx.fence.posts.filter((p) => p.state === 'hole' && p.hole?.open && p.hole.depth > 2 && !F.list.some((q) => far(q, p.x, p.z) < 8)) : [];
    let to; if (holes.length && R.chance(0.35)) { const p = R.pick(holes); to = { id: nextM++, x: p.x, z: p.z, plugged: false, hole: p.id }; gh.mounds.push(to); }
    else if (open.length < (full() ? 3 : 2) && gh.dug < (full() ? 5 : 3)) { const [x, z] = openSpot(1.6, 8, (p) => { const d = hypot(p[0] - from.x, p[1] - from.z); return d > 8 && d < 20 && !gh.mounds.some((m) => hypot(m.x - p[0], m.z - p[1]) < 4.5); }); gh.dug++; to = { id: nextM++, x, z, plugged: false, hole: -1 }; gh.mounds.push(to); }
    else to = open.length ? R.pick(open)[0] : !from.plugged ? from : null;
    if (!to) return leaveTown(from, gh.by); if (from.hole >= 0) from.plugged = true;
    if (to === from) return come(gh.head); const d = hypot(to.x - from.x, to.z - from.z); gh.tun = { ax: from.x, az: from.z, bx: to.x, bz: to.z, i: gh.mounds.indexOf(to), t: 0, dur: d / 13, x: from.x, z: from.z }; gh.phase = 'under';
  }
  /** Out he comes like a cork, and off he goes. */
  function leaveTown(m, by, bonked = false) {
    const [x0, z0] = ctx.inside, a = atan2(m.x - x0, m.z - z0) + R.range(-0.5, 0.5); gh.phase = 'out'; gh.tun = null; gh.pop = 1; gh.out = { x: m.x, z: m.z, y: 0.4, vy: bonked ? 24 : 18, h: head(sin(a), cos(a)), roll: 0, dx: sin(a), dz: cos(a), t: 0, down: false };
    if (by) M.count.trouble('groundhog', by); emit('ghOut', { who: by || null, x: m.x, y: 1, z: m.z, q: bonked ? 1 : 0.7, bonk: bonked ? 1 : 0 });
  }
  function plugMound(p, id) {
    const i = gh.mounds.findIndex((m) => (id != null ? m.id === id : far(p, m.x, m.z) < 5.5) && !m.plugged); if (!gh.active || gh.out || i < 0) return false; const m = gh.mounds[i]; if (far(p, m.x, m.z) > 8) return false;
    m.plugged = true; gh.by = p.id; emit('ghPlug', { who: p.id, x: m.x, y: 0.3, z: m.z, q: 0.9 }); if (p.kind === 'you') M.kick = max(M.kick, 0.22);
    if (gh.head === i && gh.pop > 0.35 && gh.phase !== 'under') { leaveTown(m, p.id, true); return true; }               // right on his head
    if (!gh.mounds.some((q) => !q.plugged) && gh.phase !== 'under') leaveTown(m, p.id); return true;
  }
  function stepGroundhog() {
    if (!gh.active) return; gh.ttl -= H; const m = gh.mounds[gh.head];
    if (gh.out) {
      const o = gh.out; o.t += H; if (!o.down) { o.vy -= 46 * H; o.y += o.vy * H; o.roll += 11 * H; o.x += o.dx * 5 * H; o.z += o.dz * 5 * H; if (o.y <= 0) { o.y = 0; o.down = true; o.roll = 0; o.t = 0; emit('thud', { what: 'groundhog', x: o.x, y: 0.3, z: o.z, q: 0.25 }); } }
      else if (o.t > 0.45) { const r = slide(o.x + o.dx * 15 * H, o.z + o.dz * 15 * H, 0.6); if (r.hit) { const k = o.dx; o.dx = -o.dz * 0.9 + r.nx * 0.4; o.dz = k * 0.9 + r.nz * 0.4; const l = hypot(o.dx, o.dz) || 1; o.dx /= l; o.dz /= l; } o.x = r.x; o.z = r.z; o.h = head(o.dx, o.dz); }
      if (o.down && o.t > 3.2) { emit('ghPlug', { x: o.x, y: 0.2, z: o.z, q: 0.4 }); gh.active = false; gh.out = null; gh.pop = 0; } return;
    }
    if (gh.phase === 'up') {
      gh.pop = min(1, gh.pop + H * 4); gh.wait -= H; const [p, d] = nearest(m.x, m.z, F.list.filter((q) => F.here(q) && F.standing(q))); if (p && d < 32) gh.h = head(p.st.x - m.x, p.st.z - m.z);
      if (m.hole >= 0) { const q = ctx.fence?.posts[m.hole]; if (!q || q.state !== 'hole') { m.plugged = true; gh.phase = 'down'; } else if (gh.pop >= 1 && gh.wait > 0 && q.hole.depth > 1.8) { q.hole.depth -= 0.07 * H; } }      // kicks a bit back in: that post will stand a touch high
      gh.scare = p && d < 5.5 && hypot(p.vx, p.vz) > 1 ? gh.scare + H : max(0, gh.scare - H); if (gh.scare > 0.5 || (p && d < 2) || gh.wait <= 0 || gh.ttl <= 0) gh.phase = 'down';
    } else if (gh.phase === 'down') {
      gh.pop = max(0, gh.pop - H * 6); if (gh.pop > 0) return; if (gh.ttl <= 0) { gh.active = false; for (const q of gh.mounds) q.plugged = true; return; }
      if (gh.mounds.some((q) => !q.plugged)) burrow(); else leaveTown(m, gh.by);
    } else if (gh.phase === 'under') { const t = gh.tun; t.t += H; const k = min(1, t.t / t.dur); t.x = lerp(t.ax, t.bx, k) + sin(k * 14) * 0.5; t.z = lerp(t.az, t.bz, k) + cos(k * 11) * 0.5; if (k >= 1) { if (gh.mounds[t.i].plugged) { gh.head = t.i; gh.phase = 'down'; gh.tun = null; } else come(t.i); } }
    for (const p of F.list) {                                                   // a boot in a burrow, at a run
      if (!F.canFall(p) || p.working || p.mode !== 'free' || p.tripIn > 0 || p.y + (p.st.fly || 0) > 0.1) continue; const v = hypot(p.vx, p.vz); if (v < 9.5) continue;
      const q = gh.mounds.find((b) => !b.plugged && b.hole < 0 && far(p, b.x, b.z) < 0.9); if (!q) continue; p.tripIn = 1.4; F.stumble(p, p.vx * 0.85, p.vz * 0.85, { dur: 0.6, by: 'groundhog' }); emit('dirt', { who: p.id, x: q.x, y: 0.3, z: q.z, q: 0.6 });
    }
  }

  // ── 2. The sprinkler ── water all over, mud that spreads and lets go of your boots, and a red tap at the end of the hose.
  function spawnSprinkler(o = {}) {
    const [x, z] = o.at || byLine(12, 13, 1.6, 9) || openSpot(2, 8), t = o.tap || ctx.tap || [x - 9, z - 9];
    Object.assign(sp, { active: true, on: true, x, z, tap: [t[0], t[1]], ang: 0, mudR: 2.5, maxR: full() ? 12.5 : 10, wet: 1, ttl: 70 }); emit('sprinklerOn', { x, y: 1.2, z, q: 0.85 }); return sp;
  }
  function shutTap(p) { if (!sp.on || far(p, ...sp.tap) > 9) return false; sp.on = false; M.count.trouble('sprinkler', p.id); if (p.kind === 'you') M.kick = max(M.kick, 0.12); emit('tapShut', { who: p.id, x: sp.tap[0], y: 1.8, z: sp.tap[1], q: 0.8 }); return true; }
  function stepSprinkler() {
    if (!sp.active) return;
    if (sp.on) {
      sp.ttl -= H; sp.ang = (sp.ang + H * 2.1) % (PI * 2); sp.mudR = min(sp.maxR, sp.mudR + H * 0.42); sp.wet = 1; if (sp.ttl <= 0) sp.on = false;
      for (const p of F.list) {                                                 // the water goes round, and you're in the way
        if (p.soakIn > 0) { p.soakIn -= H; continue; } if (!F.here(p)) continue; const dx = p.st.x - sp.x, dz = p.st.z - sp.z, d = hypot(dx, dz); if (d > SPRAY || d < 0.5) continue; const off = abs(wrap((atan2(dz, dx) - sp.ang + 2.1 * 1.15 * d / SPRAY) * 2)) / 2; if (off > 0.1 + 0.6 / d) continue;       // two arms, half a turn apart
        p.soakIn = 1.1; p.wet = 1; emit('soak', { who: p.id, x: p.st.x, y: 4.2, z: p.st.z, q: 0.8 }); if (p.kind === 'you') M.kick = max(M.kick, 0.1);
      }
    } else { sp.wet -= H / 45; if (sp.wet <= 0) { sp.wet = 0; sp.active = false; return; } }
    if (sp.wet < 0.2) return;
    for (const p of F.list) {
      if (!F.canFall(p) || p.working || p.mode !== 'free' || p.tripIn > 0 || p.y + (p.st.fly || 0) > 0.1 || far(p, sp.x, sp.z) > sp.mudR * 0.96) continue; const v = hypot(p.vx, p.vz); if (v < 10.5) continue;
      const dx = p.vx / v, dz = p.vz / v; p.tripIn = 1.6; p.mud.front = min(1, p.mud.front + 0.35); p.mud.back = min(1, p.mud.back + 0.35); p.mud.n++;
      if (full() && R.chance(0.45)) F.knock(p, { v: [dx * v * 1.25, 5.2, dz * v * 1.25], spin: [-dz * 5.4, p.rng.range(-2, 2), dx * 5.4], by: 'mud', how: 'mud', speed: v });                                          // feet go first
      else F.stumble(p, dx * v * 1.35, dz * v * 1.35, { dur: 1.05, by: 'mud' });                                                                                                               // arms going, still travelling
      emit('slip', { who: p.id, x: p.st.x, y: 0.3, z: p.st.z, q: 0.9 });
    }
  }

  // ── 3. The dog ── he doesn't want the glove. He wants you to want it.
  function ensureSticks() { let n = 0; for (const t of W.things.values()) if (t.kind === 'stick' && !t.gone) n++; for (; n < 2; n++) { const [x, z] = openSpot(1.2, 5); W.add('stick', { x, z, heading: R.range(-3, 3) }); } }
  function spawnDog(o = {}) {
    ensureSticks(); const v = o.victim || R.pick(players()) || F.list[0]; let at = o.at; if (!at && ctx.dog && v && hypot(ctx.dog.x - v.st.x, ctx.dog.z - v.st.z) < 60) at = [ctx.dog.x, ctx.dog.z]; at ||= openSpot(1.5, 12);
    Object.assign(dg, { active: true, phase: 'approach', x: at[0], z: at[1], h: ctx.dog?.h || 0, v: 0, hasGlove: false, hasStick: false, victim: v?.id || 'you', dodges: 0, wind: 1, ttl: 70, barkT: 0.6, goal: null, goalT: 0 }); if (ctx.dog) ctx.dog.mode = 'glove'; emit('bark', { x: dg.x, y: 1.5, z: dg.z, q: 0.8 }); return dg;
  }
  function endDog() { Object.assign(dg, { active: false, hasGlove: false, hasStick: false, phase: 'idle', victim: null }); const d = ctx.dog; if (d?.mode === 'glove' && !M.remote) Object.assign(d, { mode: 'idle', mt: 0, until: 1, path: null, goal: null, target: null, spot: null }); }
  function finishDog(p, traded) { if (traded) p.st.carry = null; Object.assign(dg, { hasGlove: false, hasStick: traded, phase: 'traded', ttl: traded ? 5 : 1.6 }); M.count.trouble('dog', p.id); emit('gloveBack', { who: p.id, traded: traded ? 1 : 0, x: dg.x, y: 1.5, z: dg.z, q: 0.9 }); }
  /** Nobody came. He drops it and finds something else. */
  function giveUp() { if (dg.hasGlove) emit('gloveBack', { who: dg.victim, bored: 1, x: dg.x, y: 1.5, z: dg.z, q: 0.5 }); dg.hasGlove = false; dg.phase = 'traded'; dg.ttl = 1.5; }
  function dogInteract(p) {
    if (!dg.active || !dg.hasGlove) return false; const d = far(p, dg.x, dg.z); if (p.st.carry === 'stick' && d < 9.5) { finishDog(p, true); return true; } if (d > 6.5 || p.st.carry) return false;
    if (dg.wind > 0.4 && dg.dodges < 2) { const k = R.chance(0.5) ? 1 : -1, dx = (dg.x - p.st.x) / (d || 1), dz = (dg.z - p.st.z) / (d || 1); dg.dodges++; dg.goal = [dg.x + dx * 6 - dz * k * 11, dg.z + dz * 6 + dx * k * 11]; dg.goalT = 0.9; dg.juke = 0.9; dg.wind -= 0.25; emit('bark', { x: dg.x, y: 1.5, z: dg.z, q: 0.9 }); emit('whoosh', { who: p.id, x: dg.x, y: 2, z: dg.z, q: 0.5 }); return true; }      // this way, no, that way
    finishDog(p, false); return true;
  }
  function trot(o, tx, tz, speed, turn, r) {
    const dx = tx - o.x, dz = tz - o.z, d = hypot(dx, dz); if (d < 0.4) { o.v *= Math.exp(-H * 10); return d; } o.h = wrap(o.h + clamp(wrap(head(dx, dz) - o.h) * min(1, H * 11), -turn * H, turn * H)); o.v += (min(speed, d * 5) - o.v) * min(1, H * 9);
    const q = slide(o.x - sin(o.h) * o.v * H, o.z - cos(o.h) * o.v * H, r), went = hypot(q.x - o.x, q.z - o.z); o.x = q.x; o.z = q.z; o.stuck = o.v > 3 && went < o.v * H * 0.3 ? (o.stuck || 0) + H : 0; return d;
  }
  function stepDog() {
    if (!dg.active) return; dg.ttl -= H; dg.barkT -= H; if (dg.ttl <= 0) { if (dg.hasGlove) giveUp(); else endDog(); return; }
    const v = F.list.find((p) => p.id === dg.victim && F.here(p)) || players()[0]; if (!v) { endDog(); return; }
    if (dg.phase === 'approach') { const d = trot(dg, v.st.x, v.st.z, 17, 8, 0.9); if (d < (F.driving(v) ? 6.5 : 3.2)) { dg.victim = v.id; dg.hasGlove = true; dg.phase = 'chase'; dg.goal = openSpot(1.5, 12); dg.goalT = 2.2; emit('gloveSteal', { who: v.id, x: dg.x, y: 1.5, z: dg.z, q: 0.95 }); if (v.kind === 'you') M.kick = max(M.kick, 0.15); } }
    else if (dg.phase === 'chase') {
      const [p, d] = nearest(dg.x, dg.z, players()); dg.goalT -= H; dg.juke = max(0, (dg.juke || 0) - H); const chased = d < 11, treat = p.st.carry === 'stick', [cx, cz] = ctx.inside;
      dg.wind = clamp(dg.wind + (chased && !treat && hypot(p.vx, p.vz) > 5 ? -0.24 : 0.16) * H, 0, 1);                                                                   // he tires before you do
      if (dg.juke > 0) trot(dg, ...dg.goal, 19, 12, 0.9);
      else if (treat && d < 26) { if (d > 6) trot(dg, p.st.x, p.st.z, 8, 8, 0.9); else { dg.v *= Math.exp(-H * 8); dg.h = wrap(dg.h + clamp(wrap(head(p.st.x - dg.x, p.st.z - dg.z) - dg.h), -5 * H, 5 * H)); } }     // is that a stick?
      else if (chased) { if (!dg.goal || dg.goalT <= 0 || dg.stuck > 0.15) { const ax = (dg.x - p.st.x) / (d || 1), az = (dg.z - p.st.z) / (d || 1), out = min(1, hypot(dg.x - cx, dg.z - cz) / 30), k = R.range(-0.9, 0.9); dg.goal = [dg.x + (ax * cos(k) - az * sin(k)) * 12 + (cx - dg.x) * out * 0.9, dg.z + (az * cos(k) + ax * sin(k)) * 12 + (cz - dg.z) * out * 0.9]; dg.goalT = 0.7; dg.stuck = 0; } trot(dg, ...dg.goal, lerp(8.5, 15.8, dg.wind), 9, 0.9); }
      else { const ax = (dg.x - p.st.x) / (d || 1), az = (dg.z - p.st.z) / (d || 1), a = sin(M.time * 0.7) * 0.8; trot(dg, p.st.x + (ax * cos(a) - az * sin(a)) * 12.5, p.st.z + (az * cos(a) + ax * sin(a)) * 12.5, 9, 7, 0.9); if (d < 15 && dg.v < 2) dg.h = wrap(dg.h + clamp(wrap(head(p.st.x - dg.x, p.st.z - dg.z) - dg.h), -5 * H, 5 * H)); }                        // come on then
      if (dg.barkT <= 0) { dg.barkT = R.range(2.4, 4.2); emit('bark', { x: dg.x, y: 1.5, z: dg.z, q: 0.7 }); }
    } else { const [cx, cz] = ctx.inside, a = M.time * 1.6; trot(dg, cx + cos(a) * 13, cz + sin(a) * 13, dg.hasStick ? 15 : 7, 8, 0.9); }
    if (ctx.dog) Object.assign(ctx.dog, { mode: 'glove', x: dg.x, z: dg.z, h: dg.h, v: dg.v, wag: 1, pant: 1 - dg.wind * 0.6, sit: 0, lie: 0, nose: 0, look: 0, lookUp: 0.2, up: 0, leg: 0, shake: 0, kick: 0 });
  }

  // ── 4. The goose ── see goose.js
  const goose = makeGoose({ M, ctx, far, nearest, players, slide, fits, trot, head }), { gs } = goose, shooGoose = goose.shoo, shooHint = goose.shooHint; state.gs = gs;
  // ── 5. Trucks in and out of the shop's yard ── see delivery.js
  const trucks = makeDelivery({ M, ctx, far, players }), { dv } = trucks; state.dv = dv;

  // ── Hands ──
  function interactable(p) {
    const s = p.st; if (p.mode !== 'free' || F.driving(p)) return null; const g = goose.offer(p) || trucks.offer(p); if (g) return g;
    if (dg.active && dg.hasGlove) { const d = far(p, dg.x, dg.z); if (s.carry === 'stick' && d < 8.5) return { k: 'dog', label: 'Trade the stick' }; if (!s.carry && d < 5) return { k: 'dog', label: 'Grab your glove' }; }
    if (s.carry) return null; if (sp.on && far(p, ...sp.tap) < 6.5) return { k: 'tap', label: 'Shut the tap' };
    if (gh.active && !gh.out) { let b = null, bd = 5.2; for (const m of gh.mounds) if (!m.plugged) { const d = far(p, m.x, m.z); if (d < bd) { bd = d; b = m; } } if (b) return { k: 'gh', id: b.id, label: b.hole >= 0 ? 'Chase him out' : 'Plug it' }; }
    return null;
  }
  /** Every one of them you could do something about from here, not just the first (play/pick.js). */
  function all(p) {
    const s = p.st, L = []; if (p.mode !== 'free' || F.driving(p)) return L; const g = goose.offer(p), t = trucks.offer(p), gs = state.gs, dm = trucks.line?.mid; if (g) L.push({ ...g, x: gs.x, z: gs.z, y: 5.4, r: 2 }); if (t && dm) L.push({ ...t, x: dm[0], z: dm[1], y: 5, r: 6 });
    if (dg.active && dg.hasGlove) { const d = far(p, dg.x, dg.z), o = { k: 'dog', x: dg.x, z: dg.z, y: 3.6, r: 1.6 }; if (s.carry === 'stick' && d < 8.5) L.push({ ...o, label: 'Trade the stick', say: 'Trade the stick for your glove' }); else if (!s.carry && d < 6) L.push({ ...o, label: 'Grab your glove', say: 'Get your glove back' }); }
    if (s.carry) return L; if (sp.on && far(p, ...sp.tap) < 6.5) L.push({ k: 'tap', label: 'Shut the tap', x: sp.tap[0], z: sp.tap[1], y: 4.4, r: 0.6 });
    if (gh.active && !gh.out) for (const m of gh.mounds) if (!m.plugged && far(p, m.x, m.z) < 5.2) L.push({ k: 'gh', id: m.id, label: m.hole >= 0 ? 'Chase him out' : 'Plug it', say: m.hole >= 0 ? 'Chase the groundhog out' : 'Plug the groundhog hole', x: m.x, z: m.z, y: 2.8, r: 1.4 });
    return L;
  }
  function interact(p, req = null) { const t = req || interactable(p); if (!t) return false; return t.k === 'gh' ? plugMound(p, t.id) : t.k === 'tap' ? shutTap(p) : t.k === 'dog' ? dogInteract(p) : t.k === 'goose' ? goose.whack(p) : t.k === 'truck' ? trucks.use(p) : false; }
  /** How fast your hands go while you work, 0..1. Read on both computers. */
  const pace = (p) => goose.pace(p) * (dg.active && dg.hasGlove && dg.victim === p.id ? 0.75 : 1) * (sp.on && far(p, sp.x, sp.z) < SPRAY ? 0.85 : 1);
  /** Where to point him: the thing that needs his hands. */
  function mark(p) {
    const g = goose.mark() || trucks.mark(); if (g) return g;
    if (dg.active && dg.hasGlove && dg.victim === p.id) { if (p.st.carry !== 'stick' && far(p, dg.x, dg.z) > 14) { let b = null, bd = 22; for (const t of W.things.values()) if (t.kind === 'stick') { const d = hypot(t.cur[0] - p.st.x, t.cur[2] - p.st.z); if (d < bd) { bd = d; b = t; } } if (b) return [b.cur[0], 2, b.cur[2], 'Stick']; } return [dg.x, 4.2, dg.z, 'Your glove']; }
    if (sp.on) return [sp.tap[0], 4.6, sp.tap[1], 'Tap'];
    if (gh.active && !gh.out) { const m = gh.phase === 'under' ? gh.mounds[gh.tun?.i] : gh.mounds[gh.head]; if (m) return [m.x, 4, m.z, 'Groundhog']; } return null;
  }
  /** A friend's link dropped. */
  function gone(p) { if (dg.active && dg.victim === p.id) { const q = players()[0]; if (q) dg.victim = q.id; } goose.gone(p); }

  function spawn(kind, o = {}) { return kind === 'groundhog' ? spawnGroundhog(o) : kind === 'sprinkler' ? spawnSprinkler(o) : kind === 'dog' ? spawnDog(o) : kind === 'goose' ? goose.spawn(o) : kind === 'truck' ? trucks.spawn(o) : null; }
  function step() { for (const p of F.list) if (p.wet > 0) p.wet -= H / 14; if (!M.remote) direct(); stepGroundhog(); stepSprinkler(); stepDog(); goose.step(); trucks.step(); }

  // ── For the friend ──
  function serialize(name = (id) => id) {
    const out = {}; if (gh.active || gh.mounds.length) { out.gh = { a: gh.active ? 1 : 0, i: gh.head, p: r2(gh.pop), y: r2(gh.h), f: gh.phase, m: gh.mounds.flatMap((q) => [q.id, r1(q.x), r1(q.z), q.plugged ? 1 : 0, q.hole]) }; if (gh.tun) out.gh.t = [r1(gh.tun.x), r1(gh.tun.z), gh.tun.i]; if (gh.out) out.gh.o = [r1(gh.out.x), r1(gh.out.y), r1(gh.out.z), r2(gh.out.h), r1(gh.out.roll)]; }
    if (sp.active) out.sp = { o: sp.on ? 1 : 0, x: r1(sp.x), z: r1(sp.z), tx: r1(sp.tap[0]), tz: r1(sp.tap[1]), r: r1(sp.mudR), w: r2(sp.wet), g: r2(sp.ang) };
    if (dg.active) out.dg = { ph: dg.phase, x: r1(dg.x), z: r1(dg.z), h: r2(dg.h), v: r1(dg.v), gl: dg.hasGlove ? 1 : 0, st: dg.hasStick ? 1 : 0, vi: name(dg.victim) };
    const g = goose.pack(name); if (g) out.gs = g; const d = trucks.pack(); if (d) out.dv = d;
    return Object.keys(out).length ? out : null;
  }
  const go = (o, x, z, h, k = 0.28) => { if (!(hypot(x - o.x, z - o.z) < 14)) { o.x = x; o.z = z; o.h = h; } else { o.x += (x - o.x) * k; o.z += (z - o.z) * k; o.h = wrap(o.h + wrap(h - o.h) * k); } };   // smooth between what the host says
  function applyRemote(tr, name = (id) => id) {
    const G = tr?.gh, S = tr?.sp, D = tr?.dg, B = tr?.gs;
    if (G) { Object.assign(gh, { active: !!G.a, head: G.i, pop: gh.pop + (G.p - gh.pop) * 0.4, h: G.y, phase: G.f, tun: G.t ? { x: G.t[0], z: G.t[1], i: G.t[2] } : null, out: G.o ? { x: G.o[0], y: G.o[1], z: G.o[2], h: G.o[3], roll: G.o[4] } : null }); if (gh.mounds.length * 5 !== G.m.length || G.m.some((v, i) => i % 5 === 3 && !!v !== gh.mounds[(i / 5) | 0]?.plugged) || gh.mounds.at(-1)?.id !== G.m.at(-5)) { gh.mounds = []; for (let i = 0; i < G.m.length; i += 5) gh.mounds.push({ id: G.m[i], x: G.m[i + 1], z: G.m[i + 2], plugged: !!G.m[i + 3], hole: G.m[i + 4] }); } } else { gh.active = false; gh.mounds = []; }
    if (S) { if (!sp.active || abs(wrap(S.g - sp.ang)) > 0.6) sp.ang = S.g; else if (S.o) sp.ang += H * 2.1 + wrap(S.g - sp.ang) * 0.03; Object.assign(sp, { active: true, on: !!S.o, x: S.x, z: S.z, tap: [S.tx, S.tz], mudR: S.r, wet: S.w }); } else sp.active = sp.on = false;
    if (D) { if (!dg.active) Object.assign(dg, { x: D.x, z: D.z, h: D.h }); go(dg, D.x, D.z, D.h); Object.assign(dg, { active: true, phase: D.ph, v: D.v, hasGlove: !!D.gl, hasStick: !!D.st, victim: name(D.vi) }); } else dg.active = dg.hasGlove = dg.hasStick = false;
    goose.unpack(B, name, go); trucks.unpack(tr?.dv, go);
  }
  return { state, ctx, bumpGoose: goose.bump, maxActive, activeCount, spawn, interactable, all, interact, shooGoose, shooHint, waveHint: trucks.waveHint, wave: trucks.wave, trucks, pace, mark, gone, step, serialize, applyRemote, SPRAY, get gap() { return gap; }, set gap(v) { gap = v; }, setYard(o) { Object.assign(ctx, o); } };
}

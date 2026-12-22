// mayhem/goose.js — the goose. Nobody sees her coming. You hear her: squawking somewhere down the street, getting closer.
// Then she runs in off the road, or comes over the roof, and somebody goes across the lawn.
//
// far (heard, not seen) -> run | swoop -> skid -> gloat -> stalk -> charge | nip -> ... until somebody deals with her, or she's bored.
// H, shout at her: sometimes she goes (quit). Sometimes she was only waiting for that: 'fight' (E, three good ones) or
// 'chase' (she runs, you run after her till her nerve is gone; stop and she turns round). The host rolls it, the friend gets serialize().
import { H } from './world.js';
import { clamp, lerp, wrap } from './people.js';
import { emit } from '../shared/bus.js';
import { tierOf } from './knock.js';

const { sin, cos, abs, min, max, hypot, atan2, PI } = Math, HIDE = { far: 1 };
export function makeGoose({ M, ctx, far, nearest, players, slide, fits, trot, head }) {
  const F = M.folk, R = M.rng, full = () => M.level >= 0.8, r1 = (v) => Math.round(v * 10) / 10, r2 = (v) => Math.round(v * 100) / 100;
  const gs = { active: false, mode: 'far', x: 0, y: 0, z: 0, h: 0, v: 0, vx: 0, vz: 0, vy: 0, wing: 0, neck: 0, t: 0, wait: 0, honkT: 0, hitCool: 0, shooCool: 0, who: null, how: 'run', temper: 'new', hp: 3, nerve: 1, ttl: 0, way: null, i: 0, hits: 0, shoos: 0, pecks: 0, goal: null, alone: 0, left: false, want: null, sore: null, bumpAt: -9 };
  const mood = (m, o) => { gs.mode = m; gs.t = 0; if (o) Object.assign(gs, o); }, note = (text, p) => { if (!p || p.id === 'you') emit('digNote', { text, who: 'you' }); };
  const ease = (wing, neck, k = 8) => { gs.wing += (wing - gs.wing) * min(1, H * k); gs.neck += (neck - gs.neck) * min(1, H * k); };
  const eyeOn = (p, k = 9) => { gs.h = wrap(gs.h + clamp(wrap(head(p.st.x - gs.x, p.st.z - gs.z) - gs.h) * min(1, H * 11), -k * H, k * H)); };
  const honk = (q, every) => { if (gs.honkT <= 0) { gs.honkT = every; emit('gooseHonk', { x: gs.x, y: 2 + gs.y, z: gs.z, q }); } };
  const open = (p) => p && F.here(p) && p.st.mode !== 'truck' && p.st.mode !== 'ride', victim = () => F.list.find((p) => p.id === gs.who && open(p)) || null, next = () => nearest(gs.x, gs.z, players().filter(open))[0];
  const road = () => ctx.street?.() || (() => { const a = R.range(0, PI * 2); return [ctx.inside[0] + cos(a) * 110, ctx.inside[1] + sin(a) * 110]; })();

  /** o: how 'run' | 'fly', who, temper 'quit' | 'fight' | 'chase', wait (s of squawking), at [x, z] (there already). */
  function spawn(o = {}) {
    const you = players().filter(open), crew = F.list.filter((p) => p.kind === 'crew' && open(p)), sore = !o.who && you.find((p) => p.id === gs.sore), v = o.who || sore || (full() && crew.length && R.chance(0.15) ? R.pick(crew) : R.pick(you.length ? you : F.list)); if (!v) return null;
    const how = o.how || (R.chance(0.5) ? 'run' : 'fly'); let from = road(); if (how === 'fly') { const a = R.range(0, PI * 2); from = [v.st.x + cos(a) * 130, v.st.z + sin(a) * 130]; }
    Object.assign(gs, { active: true, mode: 'far', x: from[0], z: from[1], y: how === 'fly' ? 34 : 0, v: 0, vx: 0, vz: 0, vy: 0, wing: 0, neck: 0, t: 0, wait: o.wait ?? R.range(3.5, 6.5), honkT: 0.1, hitCool: 0, shooCool: 0, who: v.id, how, temper: 'new', hp: full() ? 3 : 2, nerve: 1, ttl: full() ? 85 : 65, way: null, i: 0, hits: 0, shoos: 0, pecks: 0, goal: null, alone: 0, left: false, want: o.temper || null });
    if (sore) { gs.temper = 'fight'; gs.hp++; gs.sore = null; }                 // she came back for you
    if (o.at) { Object.assign(gs, { x: o.at[0], z: o.at[1], y: 0 }); mood('stalk'); } return gs;
  }
  /** Over there somewhere. Two players may stand apart: the noise sits on her side of the one she wants, near enough to hear. */
  function heard() { const v = victim() || players()[0]; if (!v) return; const dx = gs.x - v.st.x, dz = gs.z - v.st.z, d = hypot(dx, dz) || 1, k = min(d, lerp(75, 34, min(1, gs.t / gs.wait))); emit('gooseHonk', { x: v.st.x + dx / d * k, y: 9, z: v.st.z + dz / d * k, q: lerp(0.45, 1, min(1, gs.t / gs.wait)), far: 1 }); }
  function come() {
    const v = victim() || next(); if (!v) { gs.active = false; return; } gs.who = v.id;
    if (gs.how === 'run') { const w = ctx.path?.(gs.x, gs.z, v.st.x, v.st.z); if (w && w.length > 1) { mood('run', { way: w, i: 1 }); gs.h = head(w[1][0] - gs.x, w[1][1] - gs.z); return; } const a = R.range(0, PI * 2); gs.x = v.st.x + cos(a) * 130; gs.z = v.st.z + sin(a) * 130; gs.y = 34; }
    mood('swoop', { way: [gs.x, gs.z, v.st.x, v.st.z], vy: gs.y });
  }
  /** Feathers first. Returns false when he can't be knocked down right now. */
  function smack(q, dx, dz, air) {
    if (!F.canFall(q)) return false; const first = !gs.hits, k = full() ? (air ? 34 : first ? 29 : 21) : air ? 21 : 15, up = full() ? (air ? 15 : first ? 13 : 9) : air ? 9 : 7;
    if (!full() && gs.hits && R.chance(0.6)) { if (!F.stumble(q, dx * 13, dz * 13, { dur: 0.9, by: 'goose' })) return false; } else if (!F.knock(q, { v: [dx * k, up, dz * k], spin: [dz * 6.5, q.rng.range(-4, 4), -dx * 6.5], by: 'goose', how: 'goose', speed: k * 1.2 })) return false;
    gs.hits++; M.count.trouble('goose', q.id); if (q.kind === 'you') M.kick = max(M.kick, air ? 0.5 : 0.35); emit('gooseHit', { who: q.id, x: gs.x, y: 2 + gs.y, z: gs.z, q: 1 }); gs.hitCool = full() ? 6.5 : 9; gs.honkT = 0.3; if (gs.hits >= (full() ? 6 : 4)) gs.ttl = min(gs.ttl, 3); return true;
  }
  /** She's had enough: a run, wings going, and up over the houses. */
  function leave(by, why) {
    const c = ctx.inside, a = atan2(gs.x - c[0], gs.z - c[1]) + R.range(-0.5, 0.5); mood('flee', { goal: [gs.x + sin(a) * 200, gs.z + cos(a) * 200], vy: 0, left: true }); gs.h = head(sin(a), cos(a)); gs.honkT = 0;
    if (by) M.count.trouble('shoo', by.id); emit('gooseGone', { who: by?.id || null, why, x: gs.x, y: 2, z: gs.z, q: 1 }); if (by && why !== 'quit') ctx.pay?.(20, gs.x, gs.z, by);
    note(why === 'bored' ? 'She got bored and left' : why === 'fight' ? 'You beat a goose. +$20' : why === 'chase' ? 'She ran for it. +$20' : 'Off she goes', by);
  }

  // ── What you can do about it ──
  const SHY = { far: 1, swoop: 1, flee: 1, dazed: 1 }, shooHint = (p) => gs.active && !SHY[gs.mode] && p.mode === 'free' && gs.shooCool <= 0 && far(p, gs.x, gs.z) < (gs.mode === 'run' ? 22 : 18) && !(gs.temper !== 'new' && !p.working && !F.driving(p));
  function shoo(p) {
    if (!gs.active || SHY[gs.mode] || p.mode !== 'free' || gs.shooCool > 0 || far(p, gs.x, gs.z) > 24) return false; gs.shooCool = 1; gs.shoos++; gs.who = p.id; emit('gooseShoo', { who: p.id, x: gs.x, y: 2, z: gs.z, q: 0.95 });
    if (gs.temper === 'new') { const r = R.range(0, 1), t = gs.want || (r < 0.4 ? 'quit' : r < 0.72 ? 'fight' : 'chase'); if (t === 'quit') { leave(p, 'quit'); return true; } gs.temper = t; if (t === 'fight') { mood('hiss'); note('She is not scared of you. Fight her! E', p); } else { mood('dodge', { goal: null }); note('She is off round the yard. Chase her out!', p); } return true; }
    if (gs.temper === 'chase') { gs.nerve -= 0.15; mood('dodge', { goal: null }); } else if (gs.mode === 'charge' || gs.mode === 'nip') mood('hiss'); return true;
  }
  const reach = (p) => gs.active && !SHY[gs.mode] && gs.mode !== 'run' && p.mode === 'free' && !p.working && far(p, gs.x, gs.z) < (gs.mode === 'charge' ? 7.5 : 5.6), offer = (p) => (reach(p) ? { k: 'goose', label: gs.temper === 'chase' ? 'Boot her out' : 'Smack the goose' } : null);
  /** E, close enough: she goes head over tail. */
  function whack(p) {
    if (!reach(p)) return false; const d = far(p, gs.x, gs.z) || 1, dx = (gs.x - p.st.x) / d, dz = (gs.z - p.st.z) / d; p.st.heading = head(dx, dz); F.go(p, 'fist', 0.28); p.target = null;
    if (gs.temper === 'new') { gs.temper = 'fight'; note('Now you have done it', p); } if (gs.temper === 'fight') gs.hp--; else gs.nerve -= 0.5; gs.who = p.id;
    mood('dazed', { vx: dx * 24, vz: dz * 24, vy: 13, y: 0.1 }); if (p.kind === 'you') M.kick = max(M.kick, 0.3); emit('gooseWhack', { who: p.id, x: gs.x, y: 2.5, z: gs.z, q: 1, left: max(0, gs.hp) }); return true;
  }

  /** Hit by the truck, or run into. Head over tail, and now it's personal: she stays, she fights, and she'll be back for whoever did it. */
  function bump(vx, vz, who, tier) {
    if (!gs.active || SHY[gs.mode] || gs.y > 2 || M.time - gs.bumpAt < 1.6) return false; const s = hypot(vx, vz) || 1, k = tier === 'launch' ? min(38, s * 0.95) : 16; gs.bumpAt = M.time; if (who) { gs.who = who; gs.sore = who; } gs.temper = 'fight'; gs.hp = max(gs.hp, full() ? 4 : 3); gs.ttl = max(gs.ttl, 55); gs.hitCool = 0;
    mood('dazed', { vx: vx / s * k, vz: vz / s * k, vy: tier === 'launch' ? 17 : 11, y: 0.1 }); emit('gooseWhack', { who, x: gs.x, y: 2.5, z: gs.z, q: 1, left: gs.hp }); emit('gooseHonk', { x: gs.x, y: 2, z: gs.z, q: 1 }); if (who) note('You hit the goose. She saw your face', F.list.find((p) => p.id === who)); return true;
  }

  function step() {
    if (!gs.active) return; gs.t += H; gs.ttl -= H; for (const k of ['honkT', 'hitCool', 'shooCool']) if (gs[k] > 0) gs[k] -= H;
    if (gs.mode === 'far') {                                                    // a better moment: somebody with his arms full, or at least not on his knees at a post
      if (gs.honkT <= 0) { gs.honkT = lerp(1.5, 0.6, min(1, gs.t / gs.wait)); heard(); } const v = victim(); if (gs.t > gs.wait && (gs.t > gs.wait + 9 || (v && !v.working && v.mode === 'free' && !F.driving(v)))) come(); return;
    }
    if (gs.mode === 'flee') {
      ease(1, 0.3, 10); honk(0.8, 0.6); gs.v = min(26, gs.v + 26 * H); if (gs.t > 0.8) { gs.vy = min(15, gs.vy + 16 * H); gs.y += gs.vy * H; } const dx = -sin(gs.h), dz = -cos(gs.h); if (gs.y < 7) { const q = slide(gs.x + dx * gs.v * H, gs.z + dz * gs.v * H, 0.7); gs.x = q.x; gs.z = q.z; if (q.hit && gs.t > 0.15) gs.vy = max(gs.vy, 13), gs.y += 0.1; } else { gs.x += dx * gs.v * H; gs.z += dz * gs.v * H; }
      if (gs.y > 70 || gs.t > 8) gs.active = false; return;
    }
    if (gs.mode === 'dazed') {
      gs.vy -= 40 * H; gs.y += gs.vy * H; ease(1, 0.2, 14); const q = slide(gs.x + gs.vx * H, gs.z + gs.vz * H, 0.8); gs.x = q.x; gs.z = q.z; if (gs.y <= 0) { gs.y = 0; gs.vy = 0; gs.vx *= Math.exp(-H * 7); gs.vz *= Math.exp(-H * 7); } gs.v = 0;
      if (gs.t > 1.25) { gs.y = 0; const by = victim(); if (gs.hp <= 0) leave(by, 'fight'); else if (gs.nerve <= 0) leave(by, 'chase'); else if (gs.temper === 'chase') mood('dodge', { goal: null }); else mood('hiss'); } return;
    }
    if (gs.ttl <= 0 && gs.mode !== 'run' && gs.mode !== 'swoop' && gs.mode !== 'skid') { leave(null, 'bored'); return; }
    if (gs.mode === 'run') {                                                    // off the road, round the house, flat out
      honk(1, 0.4); ease(1, 1, 12); const w = gs.way, v = victim(); let [tx, tz] = w[gs.i]; gs.h = wrap(gs.h + clamp(wrap(head(tx - gs.x, tz - gs.z) - gs.h), -12 * H, 12 * H)); gs.v = min(25, gs.v + 60 * H);
      const d = hypot(tx - gs.x, tz - gs.z), s = min(d, gs.v * H); gs.x += (tx - gs.x) / (d || 1) * s; gs.z += (tz - gs.z) / (d || 1) * s; if (d < 1.2) gs.i++;
      if (v && far(v, gs.x, gs.z) < 24 && clear(v)) { mood('charge'); emit('gooseCharge', { who: v.id, x: gs.x, y: 2, z: gs.z, q: 1 }); } else if (gs.i >= w.length || gs.t > 12) mood('stalk'); return;
    }
    if (gs.mode === 'swoop') {
      const w = gs.way, v = victim(), T = 3, k = gs.t / T; if (v && k < 0.8) { w[2] = v.st.x; w[3] = v.st.z; } honk(1, 0.35); const ox = gs.x, oz = gs.z, dx = w[2] - w[0], dz = w[3] - w[1], L = hypot(dx, dz) || 1; gs.wing = 1; gs.neck = 1.05;
      gs.x = w[0] + dx * k; gs.z = w[1] + dz * k; gs.y = k < 1 ? 1.2 + 33 * (1 - k) ** 1.7 : 1.2; gs.h = head(dx, dz); gs.v = min(48, hypot(gs.x - ox, gs.z - oz) / H);
      if (k > 0.9 && v && far(v, gs.x, gs.z) < 2.9) { const hit = smack(v, dx / L, dz / L, true); mood('skid', { vx: dx / L * 20, vz: dz / L * 20, hit }); return; } if (k > 1.06) mood('skid', { vx: dx / L * 30, vz: dz / L * 30, hit: false }); return;
    }
    if (gs.mode === 'skid') {
      gs.y = max(0, gs.y - 5 * H); gs.vx *= Math.exp(-H * 2.6); gs.vz *= Math.exp(-H * 2.6); const q = slide(gs.x + gs.vx * H, gs.z + gs.vz * H, 0.9); gs.x = q.x; gs.z = q.z; gs.v = hypot(gs.vx, gs.vz); ease(1, 0.4); if (gs.t > 0.75) { gs.y = 0; if (gs.hit) mood('gloat'); else { const v = next(); if (v) gs.who = v.id; mood('stalk'); } } return;
    }
    const by = M.mach?.list.find((q) => { const s = q.m.state, dx = gs.x - s.x, dz = gs.z - s.z; return abs(s.speed) > 2.5 && tierOf(s.speed, M.level) === 'aside' && abs(dx * cos(s.heading) - dz * sin(s.heading)) < q.hx + 1 && abs(dx * sin(s.heading) + dz * cos(s.heading)) < max(q.hz, q.front || 0) + 1; });
    if (by && gs.mode !== 'aside') { const s = by.m.state, k = (gs.x - s.x) * cos(s.heading) - (gs.z - s.z) * sin(s.heading) < 0 ? -1 : 1, q = slide(gs.x + cos(s.heading) * k * 13, gs.z - sin(s.heading) * k * 13, 1); mood('aside', { goal: [q.x, q.z] }); }      // slow: she steps out of the way. Fast: bump() (mayhem/street.js)
    if (gs.mode === 'aside') { trot(gs, ...gs.goal, 20, 12, 0.9); ease(1, 0.6); honk(1, 0.5); if (gs.t > 0.9) mood('stalk'); return; }
    if (gs.mode === 'gloat') { gs.v *= Math.exp(-H * 10); ease(1, -0.5); honk(0.9, 0.6); if (gs.t > 1.5) mood(gs.temper === 'chase' ? 'dodge' : 'stalk', { goal: null }); return; }      // wings up: did you see that
    if (gs.mode === 'dodge') {                                                 // catch me
      const [p, d] = nearest(gs.x, gs.z, players().filter(open)); if (!p) { mood('stalk'); return; } ease(0.75, 0.5); honk(0.8, 0.9); const on = d < 20 && !p.working && hypot(p.vx, p.vz) > 5; gs.alone = on ? 0 : gs.alone + H; if (on) gs.nerve -= H * 0.17; else gs.nerve = min(1, gs.nerve + H * 0.03); gs.goalT = (gs.goalT || 0) - H;
      if (gs.nerve <= 0) { leave(p, 'chase'); return; } if (gs.alone > 4.5) { gs.alone = 0; gs.who = p.id; mood('charge'); emit('gooseCharge', { who: p.id, x: gs.x, y: 2, z: gs.z, q: 1 }); return; }
      if (d > 24) { eyeOn(p); gs.v *= Math.exp(-H * 6); return; }
      if (!gs.goal || gs.goalT <= 0 || gs.stuck > 0.15) { const ax = (gs.x - p.st.x) / (d || 1), az = (gs.z - p.st.z) / (d || 1), c = ctx.inside, out = min(1, hypot(gs.x - c[0], gs.z - c[1]) / 34), k = R.range(-1, 1); gs.goal = [gs.x + (ax * cos(k) - az * sin(k)) * 13 + (c[0] - gs.x) * out * 0.9, gs.z + (az * cos(k) + ax * sin(k)) * 13 + (c[1] - gs.z) * out * 0.9]; gs.goalT = 0.6; gs.stuck = 0; } trot(gs, ...gs.goal, lerp(11, 17.5, gs.nerve), 10, 0.85); return;
    }
    const q = victim() || next(); if (!q) { gs.v = 0; ease(0, 0); return; } gs.who = q.id; const l = far(q, gs.x, gs.z) || 1;
    if (gs.mode === 'hiss') { gs.v *= Math.exp(-H * 10); ease(0.8, 0.95); eyeOn(q); if (gs.honkT <= 0) { gs.honkT = 1.2; emit('gooseHiss', { x: gs.x, y: 2, z: gs.z, q: 0.9 }); } if (gs.t > 0.85 && gs.hitCool <= 0) charge(q); else if (gs.t > 2.5) mood('stalk'); return; }
    if (gs.mode === 'stalk') {                                                 // round you, looking for the gap
      const a = atan2(gs.z - q.st.z, gs.x - q.st.x) + 0.55, r = q.mode === 'free' ? 12.5 : 9; if (l > 16) trot(gs, q.st.x, q.st.z, 13, 8, 0.9); else { trot(gs, q.st.x + cos(a) * r, q.st.z + sin(a) * r, 6.5, 8, 0.9); if (gs.v < 1.5) eyeOn(q, 5); }
      ease(0.35, 0.8); if (gs.honkT <= 0) { gs.honkT = R.range(1.1, 1.9); emit('gooseHiss', { x: gs.x, y: 2, z: gs.z, q: 0.8 }); } if (gs.t > 1.2 && gs.hitCool <= 0 && l < 24 && (q.mode === 'free' || q.working) && q.safe <= 0.35) charge(q); return;
    }
    if (gs.mode === 'charge') {                                                // she can't turn as fast as you: a step to the side and she's past
      ease(1, 1, 12); honk(1, 0.5); const still = q.working || F.driving(q), v = q.mode !== 'free' && !still ? 10 : full() ? 19.5 : 17.5, d = trot(gs, q.st.x, q.st.z, gs.t < 0.4 ? 5 : v + min(3, d0(q)), gs.t < 0.4 ? 13 : l > 12 ? 7 : 2.1, 0.85);
      if (still ? d < (q.st.mode === 'auger' ? 5.2 : 3) : d < 2.4) { if (still) { mood('nip', { pecks: 0 }); return; } const ux = (q.st.x - gs.x) / l, uz = (q.st.z - gs.z) / l, hit = smack(q, ux, uz, false); mood('skid', { vx: ux * 12, vz: uz * 12, hit }); return; }
      const past = cos(gs.h - head(q.st.x - gs.x, q.st.z - gs.z)) < -0.1; if (past && gs.t > 0.4 && !still) { gs.hitCool = 1.6; M.count.add('dodges'); mood('skid', { vx: -sin(gs.h) * 15, vz: -cos(gs.h) * 15, hit: false }); return; }
      if (gs.t > 5 || gs.stuck > 0.6) { gs.stuck = 0; gs.hitCool = 2; mood('stalk'); } return;
    }
    if (gs.mode === 'nip') {                                                   // you're holding a post. She isn't.
      if (l > 9 || (!q.working && !F.driving(q))) { mood('stalk'); return; } eyeOn(q); const want = q.st.mode === 'auger' ? 4.8 : 2.5; if (l > want + 0.4) trot(gs, q.st.x, q.st.z, 9, 9, 0.85); else gs.v *= Math.exp(-H * 10);
      const beat = (gs.t % 0.75) / 0.75; ease(0.8, beat < 0.3 ? 1.35 : 0.55, 16); if (gs.t > gs.pecks * 0.75 + 0.2) { gs.pecks++; if (q.kind === 'you') M.kick = max(M.kick, 0.16); emit('gooseNip', { who: q.id, x: q.st.x, y: 3, z: q.st.z, q: 0.7, metal: q.st.mode === 'auger' ? 1 : 0 }); }
      if (gs.pecks >= 5) { M.count.trouble('goose', q.id); gs.hitCool = 9; mood('gloat'); } return;
    }
    mood('stalk');
  }
  const d0 = (q) => max(0, hypot(q.vx || 0, q.vz || 0) - 9) * 0.5, charge = (q) => { mood('charge', { stuck: 0 }); gs.honkT = 0; emit('gooseCharge', { who: q.id, x: gs.x, y: 2, z: gs.z, q: 1 }); };
  /** Nothing solid between them. */
  function clear(q) { const dx = q.st.x - gs.x, dz = q.st.z - gs.z, n = Math.ceil(hypot(dx, dz) / 2); for (let i = 1; i < n; i++) if (!fits(gs.x + dx * i / n, gs.z + dz * i / n, 0.7)) return false; return true; }

  return {
    gs, spawn, step, shoo, shooHint, whack, offer, leave, bump,
    pace: (p) => (gs.active && gs.mode === 'nip' && gs.who === p.id ? 0.35 : 1),
    mark: () => (gs.active && gs.temper !== 'new' && gs.mode !== 'flee' ? [gs.x, 4.4, gs.z, 'Goose'] : null),
    gone(p) { if (gs.who === p.id) { gs.who = null; if (gs.mode === 'charge' || gs.mode === 'nip') mood('stalk'); } },
    pack: (name) => (gs.active ? { x: r1(gs.x), y: r1(gs.y), z: r1(gs.z), h: r2(gs.h), v: r1(gs.v), m: gs.mode, w: r2(gs.wing), nk: r2(gs.neck), te: gs.temper, vi: name(gs.who) || '', sc: gs.shooCool > 0 ? 1 : 0 } : null),
    unpack(B, name, go) { if (!B) { gs.active = false; return; } if (!gs.active) Object.assign(gs, { x: B.x, y: B.y, z: B.z, h: B.h }); go(gs, B.x, B.z, B.h); gs.y += (B.y - gs.y) * 0.28; gs.wing += (B.w - gs.wing) * 0.3; gs.neck += (B.nk - gs.neck) * 0.4; Object.assign(gs, { active: true, v: B.v, mode: B.m, temper: B.te, who: name(B.vi), shooCool: B.sc ? 0.2 : 0 }); },
  };
}
export const unseen = (gs) => !!HIDE[gs.mode];

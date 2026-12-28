// sound/index.js — the ears. Places sounds left, right, near and far, adds a short echo off
// the houses, keeps the whole mix comfortable, and plays whatever gets shouted on the bus.
//   const sound = createSound(); sound.unlock() on the first click or key.
//   sound.play('bite', { x, z, q }); const l = sound.loop('truck', { x, z, rate, load, speed }); l.set({...}); l.stop();
// M mutes. Nothing here changes the game.
// The jobs he walks (sound/now/*.js), over the bus:
//   note, chord        { rate: 2 ** (n / 12), exact: true }. Shout them BEFORE ctx.hit: the grade's own sound then steps back and the coins keep to once a bay
//   tie                { ..., quick: 1 } the short one, loud at once, dull under OKAY. With ring: 1 as well it is silent: ringShut is that sound
//   squeeze, ringShut  the second cuts the first off
//   sawRun             { x, z, load, hand }, every step while the saw runs. It stops by itself a quarter of a second after the last one, or at once on { stop: 1 }
//   clang              { cut: 1 } is the off-cut landing. Any other clang is what it always was (play/crew.js)
import { makeRng } from '../shared/rng.js';
import { on } from '../shared/bus.js';
import { HITS, LOOPS, makeHit, makeLayer } from './recipes.js';
import { REAL, loadReal, layer } from './real.js';
import { SR, clamp } from './dsp.js';
import { GRADES } from '../fence/grade.js';
import { lookOf } from '../shared/rust.js';
import { SKINS } from '../shared/skins.js';

const SURFACE = { grass: 'stepGrass', lawn: 'stepGrass', driveway: 'stepDrive', sidewalk: 'stepDrive', concrete: 'stepDrive', road: 'stepRoad', asphalt: 'stepRoad', dirt: 'stepDirt', gravel: 'stepDirt', wood: 'stepWood', deck: 'stepWood', porch: 'stepWood' };
const WORK = ['bite', 'rock', 'root', 'hole', 'postDrop', 'postSet', 'blow', 'pour', 'railStep', 'railJoin', 'meshStep', 'pull', 'meshSnap', 'tie', 'nail', 'saw', 'perfect', 'passDone', 'fenceDone'];
/** The noise of a company's own tools goes with their level: a poor one low and dull, a gold one crisp (shared/skins.js: tone, rough). */
const TOOL = { nail: 'nailer', saw: 'saw', bandSaw: 'bandsaw', pull: 'winch' }, toned = (n, d) => { const s = TOOL[n] && SKINS[lookOf(TOOL[n]) ?? -1]; return s ? { ...d, rate: (d.rate || 1) * s.tone, q: (d.q ?? 0.7) * (1 - 0.6 * s.rough) } : d; };
const FLAT = new Set(['levelUp', 'levelGold', 'money', 'perfect', 'passDone', 'fenceDone', 'gradeAwful', 'gradeBad', 'gradeOkay', 'gradeGood', 'jobOpen', 'jobDone', 'jobLater', 'tick', 'pieceMiss', 'note', 'chord']);        // meant for you, not for a spot in the yard
/** Heard over the work, not over the town (the town goes quiet when the mesh snaps tight). */
const BENCH = new Set([...WORK, 'money', 'jobOpen', 'jobDone', 'jobLater', 'tick', 'pieceMiss', 'note', 'chord', 'tieQuick', 'tieDull', 'squeeze', 'ringShut', 'clang', 'slap', 'pawl']);
const SELF = new Set(['money', 'perfect', 'tie', 'clang', 'bandSaw', 'hackSaw', 'ringShut', 'squeeze', 'note', 'chord', 'pieceMiss']);        // these have a line of their own below
const SAME = 0.05, COINS = 3;          // seconds: what still counts as the same press, and how often the coins are heard on a run
export const HIT_NAMES = Object.keys(HITS), LOOP_NAMES = Object.keys(LOOPS);

/** Where a sound sits for someone at (lx, lz) facing h. Plain maths, so it can be checked. */
export function place(lx, lz, h, x, z, near) {
  const dx = x - lx, dz = z - lz, d = Math.hypot(dx, dz), side = d > 0.01 ? (dx * Math.cos(h) - dz * Math.sin(h)) / d : 0, ahead = d > 0.01 ? (-dx * Math.sin(h) - dz * Math.cos(h)) / d : 1;
  return { d, pan: clamp(side * Math.min(1, d / 5) * 0.85, -0.85, 0.85), gain: (1 / (1 + Math.pow(d / near, 1.7))) * (ahead < 0 ? 1 + ahead * 0.18 : 1), cut: Math.max(700, 17000 * Math.exp(-d / 190) * (ahead < 0 ? 1 + ahead * 0.35 : 1)), echo: 0.05 + 0.4 * (1 - Math.exp(-d / 130)) };
}

export function createSound({ ctx: given = null, key = 'KeyM', bus = true, seed = 5, real = true } = {}) {
  let ctx = null, G = null, vol = 0.8, muted = false, L = { x: 0, z: 0, h: 0 }, live = 0, warmAt = 0, got = null, saw = null, jaws = null, noteAt = -9, chordAt = -9, pieceAt = -9, coinsAt = -9;
  const R = makeRng(seed), takes = new Map(), beds = new Map(), loops = new Set(), engines = new Map(), last = new Map();
  try { muted = localStorage.getItem('ph3d.mute') === '1'; } catch { /* private window */ }

  // A front door, a car door and the motors are made while the game loads: the first person out and the first car by need them at once. The saw he cuts the rail with too: made at the press it held the picture up.
  const early = new Map(); if (!given) { for (const n of ['screenDoor', 'carDoor']) early.set(n, makeHit(R, n)); for (const n of ['car', 'diesel']) LOOPS[n].layers.forEach((_, i) => early.set(n + i, makeLayer(R, n, i))); LOOPS.sawRun.layers.forEach((_, i) => early.set(`sawRun${i}`, makeLayer(R, 'sawRun', i))); }
  const make = (name, o) => layer(R, name, makeHit(R, name, o), got), firstTake = (name) => (early.has(name) ? layer(R, name, early.get(name), got) : make(name));
  const toBuffer = (a) => { const b = ctx.createBuffer(1, a.length, SR); b.copyToChannel(a, 0); return b; };
  function build(c) {
    ctx = c; const g = (v, to) => { const n = ctx.createGain(); n.gain.value = v; n.connect(to); return n; };
    const shaper = ctx.createWaveShaper(), curve = new Float32Array(2049); for (let i = 0; i < 2049; i++) { const x = i / 1024 - 1, a = Math.abs(x); curve[i] = Math.sign(x) * (a < 0.7 ? a : 0.7 + 0.25 * Math.tanh((a - 0.7) / 0.25)); } shaper.curve = curve; shaper.connect(ctx.destination);   // last stop: can't clip
    const trim = g(0.62, shaper), comp = ctx.createDynamicsCompressor(); comp.threshold.value = -15; comp.knee.value = 12; comp.ratio.value = 3.5; comp.attack.value = 0.004; comp.release.value = 0.2; comp.connect(trim);
    const master = g(muted ? 0 : vol, comp), work = g(1, master), town = g(0.95, master), echoIn = ctx.createConvolver(), echoOut = g(0.5, master); echoIn.normalize = false; echoIn.buffer = echo(); echoIn.connect(echoOut);
    G = { master, work, town, echoIn };
    if (real) A.ready = loadReal(ctx).then((m) => { if (!m.size) return 0; got = m; for (const n of Object.keys(REAL)) takes.delete(n); warmAt = 0; A.warmUp?.(); return m.size; }).catch(() => 0);
  }
  /** Echo of a street: a few slaps off house fronts, then a short wash. Left and right differ. */
  function echo() {
    const n = Math.round(0.75 * SR), b = ctx.createBuffer(2, n, SR), E = makeRng(77);
    for (let c = 0; c < 2; c++) { const a = b.getChannelData(c); let lp = 0; for (let i = 0; i < n; i++) { const t = i / SR; lp += ((E.next() * 2 - 1) - lp) * (0.5 * Math.exp(-t * 3) + 0.06); a[i] = t < 0.02 ? 0 : lp * 0.055 * Math.exp(-t * 8.5) * Math.min(1, (t - 0.02) / 0.03); } for (let k = 0; k < 7; k++) { const t = E.range(0.032, 0.21), at = Math.round(t * SR), g = 0.34 * Math.exp(-t * 9) * (E.chance(0.5) ? 1 : -1); for (let i = 0; i < 90; i++) a[at + i] += g * Math.exp(-i / 16) * (1 - 0.6 * E.next()); } }
    return b;
  }
  function take(name) {
    let t = takes.get(name); if (!t) takes.set(name, t = []);
    const full = HITS[name].v; if (t.length < Math.min(full, 1)) t.push(toBuffer(firstTake(name)));
    let i = Math.floor(R.next() * t.length); if (t.length > 1 && i === last.get(name)) i = (i + 1) % t.length; last.set(name, i); return t[i];
  }
  const bed = (name, i) => { const k = name + i; let b = beds.get(k); if (!b) beds.set(k, b = toBuffer(early.get(k) || makeLayer(R, name, i))); return b; };
  /** Make a few more takes in spare moments, so nothing hitches when it is first needed. */
  function warm(ms = 5) {
    const t0 = performance.now(); if (!ctx) return false;
    for (let k = 0; k < HIT_NAMES.length; k++) { const name = HIT_NAMES[(warmAt + k) % HIT_NAMES.length], t = takes.get(name) || []; takes.set(name, t); if (t.length < HITS[name].v) { t.push(toBuffer(make(name))); warmAt = (warmAt + k + 1) % HIT_NAMES.length; if (performance.now() - t0 > ms) return true; } }
    for (const n of LOOP_NAMES) for (let i = 0; i < LOOPS[n].layers.length; i++) if (!beds.has(n + i)) { bed(n, i); return true; }
    return false;
  }

  function play(name, o = {}) {
    if (!ctx || !HITS[name] || ctx.state === 'suspended' && !given) return null;
    const H = HITS[name], here = o.x === undefined || FLAT.has(name), P = here ? { d: 0, pan: 0, gain: 1, cut: 18000, echo: 0.06 } : place(L.x, L.z, L.h, o.x, o.z, o.near || H.near), q = o.q ?? 0.7;
    const vol1 = P.gain * (o.gain ?? 1) * (0.88 + 0.24 * R.next()); if (vol1 < 0.004 || live > 46) return null;
    const t = (o.when ?? ctx.currentTime) + Math.min(0.25, P.d / 1125), s = ctx.createBufferSource(), g = ctx.createGain(), f = ctx.createBiquadFilter(), p = ctx.createStereoPanner(), e = ctx.createGain();
    s.buffer = o.fresh ? toBuffer(make(name, o.fresh)) : take(name); s.playbackRate.value = (o.rate ?? 1) * (FLAT.has(name) || o.exact ? 1 : 1 + R.bell() * 0.05);
    g.gain.value = vol1; f.type = 'lowpass'; f.frequency.value = P.cut * (0.75 + 0.35 * q); f.Q.value = 0.4; p.pan.value = P.pan; e.gain.value = P.echo * (name === 'meshSnap' ? 2.2 : 1);
    s.connect(f); f.connect(g); g.connect(p); p.connect(BENCH.has(name) ? G.work : G.town); g.connect(e); e.connect(G.echoIn); s.start(t); live++;
    s.onended = () => { live--; for (const n of [s, g, f, p, e]) n.disconnect(); };
    if (name === 'meshSnap') { const a = G.town.gain; a.setTargetAtTime(0.35, t, 0.03); a.setTargetAtTime(0.95, t + 1.1, 0.5); }       // the street holds its breath
    s.out = g; return s;
  }
  /** Let go of one that is still sounding, with no click. */
  const hushed = (s) => { if (!s) return; const t = ctx.currentTime; s.out.gain.setTargetAtTime(0, t, 0.012); try { s.stop(t + 0.07); } catch { /* it was over already */ } };

  function loop(name, o = {}) {
    const D = LOOPS[name]; let dials = { rate: 0.3, load: 0.5, speed: 0, gain: 1, ...o }, N = null, dead = false, pd = null, pt = 0, dop = 1;
    const start = () => {
      if (!ctx || N || dead) return; const p = ctx.createStereoPanner(), f = ctx.createBiquadFilter(), out = ctx.createGain(), e = ctx.createGain(); f.type = 'lowpass'; f.Q.value = 0.4; out.gain.value = 0; e.gain.value = 0.1;
      f.connect(out); out.connect(p); p.connect(name === 'auger' || name === 'concrete' || name === 'unroll' || name === 'sawRun' ? G.work : G.town); if (!D.wide) { out.connect(e); e.connect(G.echoIn); }
      N = { p, f, out, e, layers: D.layers.map((_, i) => { const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = bed(name, i); s.loop = true; g.gain.value = 0; s.connect(g); g.connect(f); s.start(ctx.currentTime, R.next() * s.buffer.duration); return { s, g }; }) }; apply(true);
    };
    const apply = (snap) => {
      if (!N) return; const t = ctx.currentTime, k = snap ? 0.03 : 0.07, P = D.wide || dials.x === undefined ? { d: 0, pan: 0, gain: 1, cut: 18000, echo: D.wide ? 0 : 0.06 } : place(L.x, L.z, L.h, dials.x, dials.z, dials.near || D.near);
      if (!D.wide && dials.x !== undefined) { if (pd !== null && t > pt + 0.015) { const v = clamp((P.d - pd) / (t - pt), -90, 90); dop += (1 / (1 + v / 1125) - dop) * 0.25; } if (pd === null || t > pt + 0.015) { pd = P.d; pt = t; } }
      N.out.gain.setTargetAtTime(P.gain * dials.gain, t, k); N.p.pan.setTargetAtTime(P.pan, t, k); N.f.frequency.setTargetAtTime(P.cut, t, k); N.e.gain.setTargetAtTime(P.echo, t, k);
      D.layers.forEach((l, i) => { N.layers[i].g.gain.setTargetAtTime(Math.max(0, l.g(dials)), t, k); N.layers[i].s.playbackRate.setTargetAtTime(clamp(l.r(dials) * dop, 0.25, 3), t, k * 1.4); });
    };
    const H = { name, set(x) { Object.assign(dials, x); if (N) apply(); else start(); return H; }, again: () => { if (N) apply(); else start(); }, stop(fade = 0.12) { if (dead) return; dead = true; loops.delete(H); if (N) { const t = ctx.currentTime, M = N; M.out.gain.cancelScheduledValues(t); M.out.gain.setTargetAtTime(0, t, fade / 3); M.layers.forEach((l, i) => { l.s.stop(t + fade * 1.6); if (!i) l.s.onended = () => { for (const n of [M.p, M.f, M.out, M.e]) n.disconnect(); }; }); N = null; } } };
    loops.add(H); start(); return H;
  }

  function unlock() {
    if (!ctx) { const C = globalThis.AudioContext || globalThis.webkitAudioContext; if (!C) return; build(new C({ latencyHint: 'interactive', sampleRate: SR })); for (const l of loops) l.again(); const idle = globalThis.requestIdleCallback ? (f) => requestIdleCallback(f, { timeout: 400 }) : (f) => setTimeout(f, 30); let busy = false; const more = () => { if (warm()) idle(more); else busy = false; }; A.warmUp = () => { if (!busy) { busy = true; idle(more); } }; A.warmUp(); }
    if (ctx.state === 'suspended' && !globalThis.document?.hidden) ctx.resume();
  }
  const A = {
    unlock, play, loop, warm,
    listener(x, z, heading) { L.x = x; L.z = z; L.h = heading; if (ctx) for (const l of loops) l.again(); for (const [who, e] of engines) if (ctx && ctx.currentTime - e.t > 0.5) { e.l.stop(0.5); engines.delete(who); } if (saw && ctx.currentTime - saw.t > 0.25) { saw.l.stop(0.12); saw = null; } },
    volume(v) { vol = clamp(v, 0, 1); if (G && !muted) G.master.gain.setTargetAtTime(vol, ctx.currentTime, 0.03); },
    mute(b = !muted) { muted = !!b; try { localStorage.setItem('ph3d.mute', muted ? '1' : '0'); } catch { /* private window */ } if (G) G.master.gain.setTargetAtTime(muted ? 0 : vol, ctx.currentTime, 0.02); A.onmute?.(muted); return muted; },
    get real() { return got ? got.size : 0; }, get muted() { return muted; }, get context() { return ctx; }, get master() { return G?.master; }, get live() { return live; }, get loops() { return loops.size; },
  };

  if (given) build(given);
  const off = [];
  if (bus) {
    const now = () => (ctx ? ctx.currentTime : 0), just = (t) => now() - t < SAME, loudBy = (d) => d.gain ?? 0.7 + 0.4 * (d.q ?? 0.7);
    // How that one went: one of five (fence/grade.js). With a note under it, it steps back and keeps its pitch, so the two are in tune. Without one, `run` PERFECTs in a row climb.
    off.push(on('grade', (d) => { const sung = just(noteAt); play(GRADES[d.step].sound, { gain: sung ? 0.6 : 0.95, rate: d.step === 4 && d.run > 1 && !sung ? 2 ** (Math.min(7, d.run - 1) / 12) : 1 }); }));
    for (const n of WORK) if (!SELF.has(n)) off.push(on(n, (d) => play(d.wood && HITS[`${n}Wood`] ? `${n}Wood` : n, { ...toned(n, d), gain: 0.7 + 0.4 * (d.q ?? 0.7) })));
    off.push(on('tie', (d) => { if (!d.quick) return play('tie', { ...d, gain: 0.7 + 0.4 * (d.q ?? 0.7) }); if (!d.far) pieceAt = now(); if (!d.ring) play((d.q ?? 0.7) < 0.5 ? 'tieDull' : 'tieQuick', { ...d, gain: loudBy(d) * (d.zip ? 0.75 : 1) }); }));
    off.push(on('note', (d) => { noteAt = pieceAt = now(); play('note', d); })); off.push(on('chord', (d) => { noteAt = chordAt = now(); play('chord', d); })); off.push(on('pieceMiss', (d) => { pieceAt = now(); play('pieceMiss', d); }));
    off.push(on('squeeze', (d) => { const s = play('squeeze', d); if (!d.far) { hushed(jaws); jaws = s; } })); off.push(on('ringShut', (d) => { if (!d.far) { hushed(jaws); jaws = null; pieceAt = now(); } play('ringShut', { ...d, gain: loudBy(d) }); }));
    for (const n of ['bandSaw', 'hackSaw']) off.push(on(n, (d) => { if (!saw || d.far || Math.hypot(d.x - saw.x, d.z - saw.z) > 1.5) play(n, toned(n, d)); }));        // his own saw is already running below. A crew man's, somewhere else, is heard
    off.push(on('clang', (d) => { if (d.cut) play('clang', { ...d, gain: loudBy(d) }); }));
    off.push(on('sawRun', (d) => { if (!ctx) return; if (d.stop) { saw?.l.stop(0.08); saw = null; return; } const o = { load: 0, ...d, tone: d.hand ? 1 : toned('bandSaw', {}).rate || 1 }; if (saw) saw.l.set(o); else saw = { l: loop('sawRun', o) }; saw.x = d.x; saw.z = d.z; saw.t = ctx.currentTime; }));
    off.push(on('onBeat', (d) => play('tie', { ...d, gain: 0.55, rate: 1.35 })));      // a press right on the beat of the pounder (fence/passes/drive.js)
    off.push(on('money', (d) => { if (!(d.amount >= 0) || (just(pieceAt) && !just(chordAt) && now() - coinsAt < COINS)) return; coinsAt = now(); play('money', { gain: just(noteAt) ? 0.4 : 1, fresh: { n: clamp(Math.round(2 + Math.sqrt(d.amount || 25) / 3), 3, 11) } }); }));
    off.push(on('step', (d) => play(d.wet ? 'splash' : SURFACE[d.surface] || 'stepGrass', { ...d, gain: d.gain ?? 1 })));
    for (const n of HIT_NAMES) if (!WORK.includes(n) && !SELF.has(n) && !n.startsWith('grade')) off.push(on(n, (d) => play(n, toned(n, d))));
    off.push(on('engine', (d) => { if (!ctx) return; const who = d.who || 'truck'; let e = engines.get(who); if (!e) engines.set(who, e = { l: loop(LOOPS[who] ? who : 'truck', d), t: 0 }); e.t = ctx.currentTime; e.l.set({ load: 0.3, ...d }); }));
  }
  if (globalThis.document && !given) {
    const k = (e) => { if (key && e.code === key && !e.repeat && !/INPUT|TEXTAREA/.test(e.target?.tagName || '')) A.mute(); }, v = () => { if (!ctx) return; if (document.hidden) ctx.suspend(); else ctx.resume(); };
    addEventListener('keydown', k); document.addEventListener('visibilitychange', v); off.push(() => { removeEventListener('keydown', k); document.removeEventListener('visibilitychange', v); });
  }
  A.dispose = () => { off.forEach((f) => f()); for (const l of [...loops]) l.stop(); ctx?.close?.(); };
  return A;
}

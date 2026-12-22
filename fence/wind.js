// fence/wind.js — wind on temp fence. No three.js. The host runs it (play/temp.js), the checks run it here.
//
// A panel standing in its bases but not clamped or bagged is a sail. Gusts come every few seconds; each panel feels the gust times
// how many of its ends nothing holds (fence/temp.js loose). Pushed past TIP for long enough, it goes over: b.pan 0, b.fell 1,
// and whoever stands where it lands is knocked down (play/temp.js). A panel next to it, across a joint with no clamp and no bag,
// goes with it a moment later. A clamp done badly (clq under LOOSE) holds nothing in the wind and rattles.
// One panel goes over in a gust, and the next free one with it: not the whole line at once.
//   level 0 calm: a breeze that never blows one over.   0.45 some: only a panel with both ends free goes.   1 full: one free end is enough.
// W.step(dt, { held(p) }) -> list of what happened: { fell: bay }, { gust: strength }, { rattle: post }.
import { loose, panelsAt, settle, TEMP } from './temp.js';
import { makeRng } from '../shared/rng.js';

const { max, min, sin } = Math;
export const TIP = 0.55, LONG = 0.6, CHAIN = 0.35;

export function makeWind(f, level = 0.45, seed = 1) {
  const R = makeRng(seed * 7 + 3), W = { level, g: 0, t: 0, next: 6 + R.range(0, 6), gust: null, falls: 0, chain: [] };
  const H = (f.spec.height || 6) / 6;
  W.step = (dt, { held = null } = {}) => {
    const out = [], k = W.level; W.t += dt;
    if (k <= 0.01) { W.g = 0.12 + 0.06 * sin(W.t * 0.7); }
    else {
      if (!W.gust && (W.next -= dt) <= 0) { W.gust = { t: 0, len: 1.6 + R.range(0, 1.6), peak: k * (0.75 + R.range(0, 0.55)) * 1.05 }; W.went = !R.chance(k >= 0.99 ? 0.6 : 0.4); W.pick = R.next(); out.push({ gust: W.gust.peak }); }
      let env = 0; if (W.gust) { const u = W.gust.t / W.gust.len; env = u < 0.3 ? u / 0.3 : u < 0.7 ? 1 : max(0, (1 - u) / 0.3); W.gust.t += dt; if (u >= 1) { W.gust = null; W.next = (k >= 0.99 ? 12 : 16) + R.range(0, 12); W.went = false; } }
      W.g = 0.1 * k + 0.05 * sin(W.t * 1.3) + (W.gust ? W.gust.peak : 0) * env;
    }
    const calm = k <= 0.01;
    let over = [];
    for (const b of f.bays) {
      if (b.gate) continue;
      if (b.pan !== 1) { b.push = 0; b.wob = 0; continue; }
      const n = loose(f, b, held), push = W.g * H * (n / 2);
      b.wob = n ? min(1, push / TIP) * sin(W.t * 7 + b.i) : 0;
      if (!calm && n && push > (k < 0.99 && n < 2 ? 9 : TIP)) b.push = (b.push || 0) + dt; else b.push = max(0, (b.push || 0) - dt * 2);
      if (b.push > LONG) over.push(b);
    }
    if (over.length && !W.went) { W.went = true; fall(over[Math.floor((W.pick || 0) * over.length)], out); }      // one goes over in a gust (not every gust), and takes the next free one with it
    for (const c of [...W.chain]) if ((c.t -= dt) <= 0) { W.chain.splice(W.chain.indexOf(c), 1); if (c.b.pan === 1 && loose(f, c.b, held)) fall(c.b, out, c.dir, true); }
    if (!calm && W.gust) for (const p of f.posts) if (p.cl === 1 && (p.clq ?? 1) < TEMP.LOOSE && panelsAt(f, p).some((b) => b.pan === 1) && R.chance(dt * 6 * W.g)) out.push({ rattle: p });
    return out;
  };
  /** Over it goes, away from the wind's side (the wind blows from inside out, or the other way: d), and the next free one after it (only the next: last). */
  function fall(b, out, dir = null, last = false) {
    const d = dir ?? (sin(W.t * 0.37 + b.i) > 0 ? 1 : -1); b.pan = 0; b.fell = 1; b.fdir = d; b.push = 0; b.wob = 0; b.sq = 0; W.falls++; out.push({ fell: b });
    const run = f.runs[b.run];
    for (const pid of last ? [] : (d > 0 ? [b.b, b.a] : [b.a, b.b])) { if (W.chain.length) break; const p = f.posts[pid]; if (p.cl === 1 && (p.clq ?? 1) >= TEMP.LOOSE) continue; if (p.bag === 1 || p.br === 1) continue; for (const o of panelsAt(f, p)) if (o !== b && o.pan === 1 && !W.chain.some((c) => c.b === o)) W.chain.push({ b: o, t: CHAIN, dir: d }); }
    if (run?.panel) run.panel.fin = false;
    for (const pid of [b.a, b.b]) { const p = f.posts[pid]; if (p.cl === 1 && !panelsAt(f, p).every((o) => o.pan === 1)) { p.cl = 0; p.clT = 0; } }      // a clamp on a panel that went over comes off with it
    settle(f);
  }
  /** Where a fallen panel lies: its middle, the way it went over, how far it reaches (its height). */
  W.lies = (b) => { const a = f.posts[b.a], c = f.posts[b.b], sd = f.sides[f.runs[b.run].side], h = f.spec.height || 6; return { x: (a.x + c.x) / 2 + sd.nx * b.fdir * h / 2, z: (a.z + c.z) / 2 + sd.nz * b.fdir * h / 2, nx: sd.nx * b.fdir, nz: sd.nz * b.fdir, h, a, c }; };
  return W;
}

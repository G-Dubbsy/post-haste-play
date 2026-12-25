// fence/aged.js: what the nights do to a fence that is finished, by how it was built. The town remembers: a perfect one stays straight and clean, a sloppy one leans, waves and hangs loose
// the next morning and gets worse for a few days. Only on the copy that stands in town (play/town.js): the one he is building is never touched, and nothing here costs or pays anything.
//
//   agedBy(f, nights)      changes f and gives it back. nights 0: as it was built. The same text and the same nights give the same fence on every screen. No three.js, no dice.
import { fwd, headingOf } from './model.js';

/** Numbers to change. first: how much of it shows after one night, slow: nights for most of the rest. post: degrees a REALLY BAD one goes over, most: and never further. heave: inches up or down. rail: inches a bay of top rail
 *  waves. mesh: how much pull the mesh loses. slump: feet it hangs down where the ties let go. green: the mesh was pulled this many seconds after the post went in (as long as the concrete looks dark, fence/view.js), and end: the degrees that end post comes over. */
export const AGED = { first: 0.6, slow: 3, post: 9, most: 15, heave: 5, rail: 5, mesh: 0.4, slump: 1.2, green: 25, end: 7, panel: 5, board: 9, temp: 2.6, gate: 12 };
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), num = (v, d) => (Number.isFinite(v) ? v : d);
/** 0 for PERFECT, a trace for GOOD, about half for OKAY, 1 for REALLY BAD. */
export const loose = (q) => clamp((0.92 - num(q, 1)) / 0.62);

/** The end posts of a stretch that were still in wet concrete when its mesh was pulled: [post, 1 at the start or -1 at the far end]. */
export function greenEnds(f, r) { const M = r.mesh; return M && Number.isFinite(M.snapT) ? [[f.posts[r.posts[0]], 1], [f.posts[r.posts[r.posts.length - 1]], -1]].filter(([p]) => p.setT !== undefined && !p.driven && !p.plate && !p.cured && M.snapT - p.setT <= AGED.green) : []; }

export function agedBy(f, nights) {
  if (!(nights > 0) || !f.posts?.length) return f;
  const t = AGED.first + (1 - AGED.first) * (1 - Math.exp(-(nights - 1) / AGED.slow)), g = 1 - Math.exp(-nights / AGED.slow), salt = Math.abs(f.posts[0].x * 3.1 + f.posts[0].z * 1.7) % 97;
  const h = (n) => { const x = Math.sin((n + salt) * 127.1) * 43758.5453; return x - Math.floor(x); };
  /** Push a post over by so many degrees that way, on top of how it leans already. */
  const over = (p, deg, x, z) => { const [a, b] = fwd(p.leanDir || 0), l = num(p.lean, 0), u = a * l + x * deg, v = b * l + z * deg, n = Math.hypot(u, v); if (n < 0.05) return; p.lean = Math.min(Math.max(AGED.most, l), n); p.leanDir = headingOf(u, v); };
  const bad = f.posts.map((p) => (p.plate || p.temp || p.state !== 'set' ? 0 : loose(p.setQ ?? p.q)));
  for (const h of f.strays || []) h.pile = 0;
  for (const p of f.posts) {
    p.rake = 1; p.wet = 0; if (p.hole) p.hole.pile = Math.min(p.hole.pile || 0, 0.3);      // the grass is raked and the concrete is dry
    const b = bad[p.id]; if (!b) continue; const sd = f.sides.find((s) => s.posts.includes(p.id)); if (!sd) continue; const [lx, lz] = fwd(p.leanDir || 0), on = num(p.lean, 0) > 0.8, k = h(p.id) < 0.5 ? -1 : 1, s = (h(p.id + 50) - 0.5) * 1.4, n = Math.hypot(1, s);
    over(p, b * t * AGED.post * (0.6 + 0.4 * h(p.id + 9)), on ? lx : (sd.ux * k + sd.nx * s) / n, on ? lz : (sd.uz * k + sd.nz * s) / n); p.high = num(p.high, 0) + b * t * AGED.heave * (h(p.id + 23) - 0.6);
  }
  for (const r of f.runs) {
    const sd = f.sides[r.side], M = r.mesh;
    if (r.gate) { if (r.leaf) r.leaf.sag = num(r.leaf.sag, 0) + (r.leaf.slide && r.leaf.sag < 0 ? -1 : 1) * loose(r.leaf.q) * t * AGED.gate; continue; }
    // the mesh was pulled while the concrete at the end was still wet: the pull brings that post over, a little more every night, and the mesh goes slack with it
    let let0 = 0; for (const [p, k] of greenEnds(f, r)) { over(p, AGED.end * g, sd.ux * k, sd.uz * k); let0 += 0.12 * g; }
    const mq = r.bays.reduce((a, i) => a + num(f.bays[i].meshQ, 1), 0) / r.bays.length;
    if (M?.state === 'tight') M.T = Math.max(0.35, num(M.T, 1) - AGED.mesh * loose(mq) * t - let0);
    r.bays.forEach((id, j) => {
      const b = f.bays[id], pb = Math.max(bad[r.posts[j]] || 0, bad[r.posts[j + 1]] || 0), way = h(id + 70) < 0.3 ? 1 : -1;
      if (r.rail) {
        b.sag = num(b.sag, 0) + way * AGED.rail * t * (0.55 * pb + 0.45 * loose(b.railQ)) * (0.5 + 0.5 * h(id + 31));
      }
      if (b.ties?.length) { let gone = 0; b.ties = b.ties.map((q, i) => { if (!(q >= 0)) return q; const l = loose(q); if (q === 0 || h(id * 13 + i) < l * l * t * 1.1) { gone++; return 0; } return q; }); b.slump = AGED.slump * t * (gone / b.ties.length) * (0.7 + 0.3 * h(id + 5)); }
      if (r.temp) b.wob = num(b.wob, 0) + (h(id + 3) < 0.5 ? -1 : 1) * AGED.temp * t * loose(0.55 * num(b.sq, 1) + 0.45 * Math.min(num(f.posts[b.a].clq, 1), num(f.posts[b.b].clq, 1)));
      else if (r.panel && !r.wood) b.droop = way * AGED.panel * t * loose(b.q);
      if (b.ws) b.ws = b.ws.map((v, i) => v + (h(id * 7 + i) - 0.5) * 6 * t * Math.max(pb * 0.6, loose(b.wsq)));
      if (b.wb) b.wb = b.wb.map((v, i) => { const m = i % 3, k = (i / 3) | 0, l = loose(b.bn?.[k]); if (!l || !m) return v; const s = h(id * 31 + k) - 0.5; return m === 1 ? v + s * 2 * AGED.board * l * t : l > 0.8 && s > 0.2 ? v - 5 * t : v; });      // a badly nailed board swings over, a really bad one drops
    });
  }
  return f;
}

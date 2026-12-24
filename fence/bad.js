// fence/bad.js: the bad ones (fence/grade.js BAD and REALLY BAD) that are still on the fence, one by one. A bad tie, ring, clip, nail or screw stays where it went, so nobody is
// stopped by it: it shows (fence/badview.js), it counts, and whoever wants to can point at it and do it again (fence/passes/fix.js). Read straight from the fence. No three.js.
//
//   badOnes(fence, side)   [{ id, n, kind, side, run?, x, y, z, q, base, say, pose, carry, redo(q) }]    redo: a better one took its place
import { GRADES } from './grade.js';
import { tieList } from './passes/ties.js';
import { ringList, RING_Y } from './passes/rings.js';
import { barbAt } from './passes/barb.js';
import { railAt } from './passes/rail.js';
import { bayQ, bayFull } from './passes/board.js';
import { BRACKETS } from './passes/panel.js';
import { rowsAt, boardsIn } from './wood.js';
import { bent } from './model.js';

export const isBad = (q) => q !== undefined && q !== null && q < GRADES[2].from;
const some = (a) => !!a?.some(isBad), mean = (a) => a.reduce((s, v) => s + v, 0) / a.length, clamp = (v) => Math.min(1, Math.max(0, v)), KIND = ['ties', 'rings', 'barb', 'rail', 'board', 'panel', 'stringer', 'plate', 'staple', 'ins'];
/** What a bay is still worth of an earlier step, once the ring and the barbed wire took their share of it. */
const after = (run, ring = true) => (ring && run.ringed ? 0.92 : 1) * (run.barb?.fin ? 0.86 : 1), lift = (b, d) => { if (b.q !== undefined) b.q = clamp(b.q + d); };
/** A new list, so the link between two computers sees the change (duo/fencesync.js). */
const put = (a, i, q) => { const n = a.slice(); n[i] = q; return n; };

export function badOnes(f, side) {
  const out = [], S = f.spec, H = S.height, add = (kind, no, run, i, x, y, z, q, o) => out.push({ id: `${kind}${no}.${i}`, n: 10000 + KIND.indexOf(kind) * 100000 + no * 1000 + i, kind, side, run, x, y, z, q, ...o });
  if (S.temp) return out;
  for (const id of side.runs) {
    const run = f.runs[id]; if (run.gate || run.dn === 1 || run.up) continue; const at = (s, rev = false) => { const k = run.s0 + (rev ? run.len - s : s); return [side.ax + side.ux * k, side.az + side.uz * k]; }, bays = run.bays.map((i) => f.bays[i]);
    if (some(run.rail?.done) && !S.farm) {
      const R = run.rail, L = railAt(f, run, R.rev), k = (s) => { const v = R.rev ? run.len - s : s; let j = 0; while (j < bays.length - 1 && v > run.at[j + 1] + 0.01) j++; return j; };
      R.done.forEach((q, i) => {
        if (!isBad(q) || L[i] === undefined) return; const [x, z] = at(L[i], R.rev), cap = run.posts.map((p) => f.posts[p]).find((p) => Math.hypot(p.x - x, p.z - z) < 1); add('rail', id, run, i, x, H, z, q, { base: cap && !cap.terminal ? 9 : 13, say: cap ? 'Seat the rail here again' : 'Seat this joint again', pose: 'rail', carry: 'rail', redo(v) {
          const j = k(Math.max(0, L[i] - 0.02)), b = bays[j]; R.done = put(R.done, i, v); const h = L.map((s, n) => (R.done[n] !== undefined && k(Math.max(0, s - 0.02)) === j ? R.done[n] : null)).filter((n) => n !== null), was = b.railQ ?? 0; b.railHits = h; b.railQ = mean(h); b.sag = (1 - b.railQ) * 2.6 * (b.i % 2 ? 1 : -0.6) - bent(f, run, b.i); if (cap) cap.capQ = v; if (b.tieQ !== undefined) lift(b, 0.22 * (b.railQ - was) * after(run));
          const st = R.sticks.find((o) => Math.abs(o.s0 - L[i]) < 0.1); if (st) st.q = v;
        } });
      });
    }
    if (some(run.tieQ)) { const L = tieList(f, run, !!run.tieRev); run.tieQ.forEach((q, i) => { const o = L[i]; if (!isBad(q) || !o) return; const [x, z] = at(o.s, run.tieRev), b = f.bays[run.bays[o.bay]], p = o.post === undefined ? null : f.posts[run.posts[o.post]]; add('ties', id, run, i, x, H, z, q, { base: p ? 9 : 3, say: p ? 'Tie this post again' : 'Do this tie again', pose: 'tie', carry: 'twister', redo(v) { run.tieQ = put(run.tieQ, i, v); if (p) { p.tied = v; p.ties = 5; } else b.ties = put(b.ties, o.k, v); if (b.tieQ !== undefined) { const d = (v - q) / o.of; b.tieQ += d; lift(b, 0.33 * d * after(run)); } } }); }); }
    if (some(run.ringQ)) { const L = ringList(f, run, !!run.ringRev); run.ringQ.forEach((q, i) => { const o = L[i]; if (!isBad(q) || !o) return; const [x, z] = at(o.s, run.ringRev), b = f.bays[run.bays[o.bay]]; add('rings', id, run, i, x, RING_Y, z, q, { base: 3, say: 'Do this hog ring again', pose: 'stoop', carry: 'hogrings', redo(v) { run.ringQ = put(run.ringQ, i, v); lift(b, 0.08 * (v - q) / o.of * after(run, false)); } }); }); }
    if (some(run.barb?.q)) { const B = run.barb, n = run.posts.length; B.q.forEach((q, i) => { if (!isBad(q)) return; const j = Math.floor(i / 3), [x, z] = at(barbAt(run, B.rev, i), B.rev); add('barb', id, run, i, x, H + 0.3 + (i % 3) * 0.3, z, q, { base: i % 3 === 2 ? 8 : 5, say: 'Clip this strand again', pose: 'tie', carry: 'pliers', redo(v) { B.q = put(B.q, i, v); if (B.fin) { const p = B.rev ? n - 1 - j : j; for (const b of [bays[p - 1], bays[p]]) if (b) lift(b, 0.14 * (v - q) / 6); } } }); }); }
    bays.forEach((b, j) => {
      const mid = (a, c, k) => [a.x + (c.x - a.x) * k, a.z + (c.z - a.z) * k], A = f.posts[run.posts[j]], C = f.posts[run.posts[j + 1]];
      if (some(b.bn)) boardsIn(S, b.len).forEach((o, i) => { const q = b.bn[i]; if (!isBad(q) || !(b.wb?.[i * 3] < 99)) return; const [x, z] = at(run.at[j] + o.s); add('board', b.i, run, i, x, H * 0.62, z, q, { base: 36 / Math.max(1, b.wb.length / 3), say: 'Nail this board again', pose: 'tie', carry: 'nailer', redo(v) { b.bn = put(b.bn, i, v); const w = b.wb.slice(), k = v > 0.9 ? 0 : v > 0.7 ? 0.35 : 0.6; w[i * 3] *= k; w[i * 3 + 1] *= k; w[i * 3 + 2] *= k; b.wb = w; if (bayFull(b)) b.q = bayQ(b); } }); });
      if (some(b.pn)) b.pn.forEach((q, i) => { if (!isBad(q)) return; const far = (BRACKETS[i][0] === 1) !== !!b.wf, [x, z] = mid(A, C, far ? 1 - 0.25 / b.len : 0.25 / b.len); add('panel', b.i, run, i, x, 0.25 + BRACKETS[i][1] * (H - 0.6), z, q, { base: 4, say: 'Screw this bracket again', pose: 'tie', carry: 'impact', redo(v) { b.pn = put(b.pn, i, v); b.pq += (v - q) * 0.35 / 4; if (b.pan >= 3) b.q = clamp(b.pq * (1 - 0.25 * Math.min(1, Math.abs(b.ptilt || 0) / 6))); } }); });
      if (some(b.wn)) { const R = rowsAt(S); b.wn.forEach((q, i) => { if (!isBad(q)) return; const [x, z] = mid(A, C, b.wf ? 1 - 0.2 / b.len : 0.2 / b.len); add('stringer', b.i, run, i, x, R[i] ?? 2, z, q, { base: 3, say: 'Nail this end again', pose: 'tie', carry: 'nailer', redo(v) { b.wn = put(b.wn, i, v); b.wsq = clamp((b.wsq || 0) + 0.35 * (v - q) / Math.max(1, b.ws?.length || 1)); if (bayFull(b)) b.q = bayQ(b); } }); }); }
    });
    if (S.farm) run.posts.forEach((i, j) => {
      const p = f.posts[i], next = [run.bays[j - 1], run.bays[j]].filter((v) => v !== undefined).map((v) => f.bays[v]), tee = p.ft === 'tee', hot = run.hot === 2 ? 0.92 : 1;
      if (some(p.fl)) p.fl.forEach((q, k) => { if (!isBad(q)) return; add('staple', p.id, run, k, p.x, (tee ? [3.5, 1.1] : [3.8, 2.2, 0.7])[k] ?? 2, p.z, q, { base: tee ? 5 : 4, say: tee ? 'Do this clip again' : 'Do this staple again', pose: 'tie', carry: tee ? 'pliers' : 'hammer', redo(v) { p.fl = put(p.fl, k, v); const d = mean(p.fl) - (p.fq ?? 0.8); p.fq = mean(p.fl); if (run.tied) for (const b of next) { b.tieQ = (b.tieQ ?? 0.8) + d / 2; lift(b, 0.25 * d * hot); } } }); });
      if (isBad(p.iq)) add('ins', p.id, run, 0, p.x, 4.2, p.z, p.iq, { base: 6, say: 'Put this insulator on again', pose: 'tie', carry: tee ? 'pliers' : 'hammer', redo(v) { const d = 0.7 * (v - p.iq) / run.posts.length; p.iq = v; if (run.hot === 2) { run.hotq = (run.hotq ?? 0.8) + d; for (const b of bays) lift(b, 0.08 * d); } } });
    });
  }
  for (const i of side.posts) { const p = f.posts[i]; if (p.sd !== undefined && p.sd !== side.i) continue; if (some(p.nq)) p.nq.forEach((q, k) => { if (isBad(q)) add('plate', p.id, null, k, p.x + (k % 2 ? 0.25 : -0.25), 0.2, p.z + (k > 1 ? 0.25 : -0.25), q, { base: 3, say: 'Tighten this nut again', pose: 'stoop', carry: 'impact', redo(v) { p.nq = put(p.nq, k, v); if (p.setQ !== undefined) p.q = p.setQ = clamp(p.setQ + (v - q) / 18); } }); }); }
  return out;
}

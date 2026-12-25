// duo/folksync.js: the neighbours on the street, the same ones on both computers. The host's are the real ones. The friend's page draws what it is told,
// so when one of you sends somebody flying, the other one sees the same somebody go. Only people near either player are sent.
const { round, hypot, atan2, sin, cos } = Math, r1 = (v) => round(v * 10) / 10, r2 = (v) => round(v * 100) / 100, turn = (a) => r2(Math.atan2(Math.sin(a), Math.cos(a))), PH = ['fly', 'down', 'rise', 'fist'], NEAR = 300;

/** out: the packet the host is filling (duo/wire.js). */
/** Which way somebody looks from where he faces, in twelfths of a radian: to whoever it is, not to whoever sits at the other computer. */
const lookOf = (p) => { const a = atan2(-(p.lookAt.x - p.x), -(p.lookAt.z - p.z)) - p.h; return round(atan2(sin(a), cos(a)) * 12); };
export function tellFolk(out, life, near, tab) {
  const A = life.people, m = out.meta.fk = {}; for (const p of A.people) {
    if (p.hidden || !near.some((q) => hypot(p.x - q.x, p.z - q.z) < NEAR)) continue; const id = p === A.kid ? 'K' : p === A.customer ? 'C' : p === A.mowHand ? 'M' : p.id, o = m[id] = { r: p.role, s: p.seed, p: p.pose };
    if (p.carry) o.c = p.carry; if (p.dog) o.d = [p.dog.kind, p.dog.col, p.dog.sniff > 0 ? 1 : 0]; if (p.lookAt) o.l = lookOf(p); if (p.cast) o.n = p.cast; if (p.fall) o.f = PH.indexOf(p.fall.phase) + 1; if (p.hips) o.h = 1;
    out.track(`f${id}`, [r2(p.x), r2(p.z), turn(p.h), r1(p.v), r2(p.y), r2(p.foot || 0), r2(p.lean || 0), r1(p.steer || 0)]); if (p.dog) out.track(`e${id}`, [r2(p.dog.x), r2(p.dog.z), turn(p.dog.h), r1(p.dog.v), r2(p.dog.y || 0)]);
    if (p.fall) { const f = p.fall; out.track(`F${id}`, [r2(f.hy), turn(f.th), r2(f.sit), r2(f.arm), r2(f.loose)]); }
  }
  const H = life.herd; if (H) H.cows.forEach((c, i) => out.track(`w${i}`, H.pack(c)));      // the cows (life/herd.js)
  const w = A.window; if (w) out.meta.fw = [w.want, w.side, w.wave]; const D = []; life.T.homes.forEach((h, i) => { if (A.doors.get(h)?.want) D.push(i); }); out.meta.fo = D.join();
  const l = A.mowHand.mow, q = l?.mower; if (q) { out.meta.fl = [A.lawns.indexOf(l), l.row, l.dir, l.state, l.dir0 || 0]; out.track('f0', [r2(q.x), r2(q.z), turn(q.h), q.on || 0, r2(q.load || 0), r2(l.at)]); } if (tab) out.meta.fs = [tab.sorry, tab.things, tab.cost];
}
/** The friend's side: people.update from now on only listens. */
export function hearFolk({ track, now, time }, life) {
  life.opt.herdFrom = (H, dt) => { H.listen(dt); H.cows.forEach((c, i) => { const a = track(`w${i}`)?.T.at(time()); if (a) H.unpack(c, a, dt); }); };
  const A = life.people, own = A.update, who = new Map(), first = { K: A.kid, C: A.customer, M: A.mowHand }; let on = false;
  A.update = (dt, W) => {
    const all = now.fk; if (!all) { if (!on) own(dt, W); return; } if (!on) { on = true; A.people.length = 0; for (const d of A.doors.values()) d.want = 0; }
    const at = (k) => track(k)?.T.at(time()); for (const id in all) {
      const o = all[id], a = at(`f${id}`); if (!a) continue; let p = who.get(id); if (!p) { p = first[id] || { id: Number(id) }; Object.assign(p, { role: o.r, seed: o.s, hidden: false, mode: 'stroll', path: null, fall: null, look: 0, wave: 0, r: 1.1, carry: null, dog: null, spin: p.spin || 0, x: a[0], z: a[1] }); who.set(id, p); A.people.push(p); }
      const v = dt > 0 ? 1 / dt : 0; p.vx = (a[0] - p.x) * v; p.vz = (a[1] - p.z) * v; [p.x, p.z, p.h, p.v, p.y, p.foot, p.lean, p.steer] = a; p.pose = o.p; p.carry = o.c || null; p.cast = o.n; if (o.l === undefined) { p.lookAt = null; p.lk = undefined; } else { const w = o.l / 12, d = p.lk === undefined ? 0 : atan2(sin(p.lk - w), cos(p.lk - w)); p.lk = w + d * Math.max(0, 1 - dt * 9); p.lookAt = { x: p.x - sin(p.h + p.lk) * 20, z: p.z - cos(p.h + p.lk) * 20 }; } p.hips = o.h || 0; if (p.bike) p.spin += p.v * dt;
      if (o.d) { const b = at(`e${id}`), d = p.dog ||= { kind: o.d[0], col: o.d[1], gait: 0, sniff: 0, x: a[0], z: a[1], h: a[2], v: 0, y: 0 }; if (b) { [d.x, d.z, d.h, d.v, d.y] = b; d.gait += d.v * dt; } d.sniff = o.d[2]; }
      if (o.f) { const b = at(`F${id}`), f = p.fall ||= { hy: 3.1, th: 0, sit: 0, arm: 0, loose: 0 }; f.phase = PH[o.f - 1]; if (b) [f.hy, f.th, f.sit, f.arm, f.loose] = b; } else if (p.fall) { p.fall = null; track(`F${id}`).clear(); }
    }
    for (const [id, p] of who) if (!all[id]) { who.delete(id); A.people.splice(A.people.indexOf(p), 1); p.hidden = true; p.fall = null; for (const k of ['f', 'e', 'F']) track(k + id).clear(); }
    const w = A.window, q = now.fw; if (w && q) { [w.want, w.side, w.wave] = q; w.peek += (w.want - w.peek) * Math.min(1, dt * 2.4); w.look = 0; }
    const open = new Set(String(now.fo || '').split(',').filter(Boolean).map(Number)); life.T.homes.forEach((h, i) => { if (open.has(i)) A.doorOf(h).want = 1; else if (A.doors.has(h)) A.doors.get(h).want = 0; }); for (const d of A.doors.values()) d.open += Math.max(-dt * 2, Math.min(dt * 2.6, d.want - d.open));
    const L = now.fl, l = L && A.lawns[L[0]], m = L && at('f0'); if (l && m) { l.row = L[1]; l.dir = L[2]; l.state = L[3]; if (L[4]) l.dir0 = L[4]; l.at = m[5]; const M = l.mower ||= { rev: 0 }; [M.x, M.z, M.h, M.on, M.load] = m; A.mowHand.mow = l; if (A.mowHand.mode === 'wait') A.mowHand.mode = 'mow'; }
  };
}
/** How the lists are played back (duo/wire.js trackFor). */
export const FOLK = { w: { turn: [2] }, f: { turn: [2] }, e: { turn: [2] }, F: { turn: [1] } };

// play/hose.js: the rule for a hose that lies on the grass (?point=1). One end is fast at the tap. Whoever holds it has it at one point: what lies
// between the tap and his hand comes after when it runs tight, the free end past his hand trails behind him, and what isn't pulled on stays where it
// lies. It never gets longer than it is, and nothing moves it but a hand. No three.js, so dev/hose-check.mjs runs it. play/wrap.js lays and draws it.
//
//   const h = makeHose(pts, { slide });     pts: [[x, z], ...], the first one is the tap. slide(x, z) -> [x, z] out of a wall
//   h.pts             where it lies now, one every h.s feet
//   h.near(x, z)      { d, k, x, z }: how far, and the nearest place on it
//   h.move(k, x, z)   the hand that holds it at k goes to x, z. false: it does not reach that far, and nothing moved
//   posts() -> [[x, z], ...]     what stands up out of the grass: it never goes through one. Pulled against it, it bends round it and catches there
//   h.caught          the last move was round a post
const { hypot, min, max, ceil } = Math, STEP = 1.25, TURN = 1.15, LAG = 1.4, GIVE = 1.015, POST = 0.24;      // feet from one point to the next. How close two points either side of a third come: it turns round, it doesn't fold flat. How far his hand may be from it when it is tight and he turns. How much longer it is than it was laid. How close to the middle of a post it lies

export const lengthOf = (p) => { let n = 0; for (let i = 1; i < p.length; i++) n += hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return n; };
/** How far (x, z) is from a hose, a list of [x, z], and where on it that is. */
export function nearOn(p, x, z) {
  let d = 1e9, k = 0, u = 0, v = 0; for (let i = 0; i < p.length - 1; i++) { const [ax, az] = p[i], ex = p[i + 1][0] - ax, ez = p[i + 1][1] - az, t = min(1, max(0, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1))), q = hypot(ax + ex * t - x, az + ez * t - z); if (q < d) { d = q; k = t > 0.5 ? i + 1 : i; u = ax + ex * t; v = az + ez * t; } }
  return { d, k, x: u, z: v };
}

/** Did the piece from a to b go over c on its way to A to B? */
const inTri = (cx, cz, a, b, d) => { const s = (p, q) => (q[0] - p[0]) * (cz - p[1]) - (q[1] - p[1]) * (cx - p[0]), u = s(a, b), v = s(b, d), w = s(d, a); return (u >= 0 && v >= 0 && w >= 0) || (u <= 0 && v <= 0 && w <= 0); };
const swept = (c, a, b, A, B) => inTri(c[0], c[1], a, b, A) !== inTri(c[0], c[1], b, B, A);

export function makeHose(line, { slide = (x, z) => [x, z], posts = null } = {}) {
  const laid = lengthOf(line), n = max(4, ceil(laid / STEP)), s = laid / n, most = s * GIVE, len = laid * GIVE, last = n; let P = [];
  for (let i = 0, j = 1, from = 0; i <= n; i++) { const at = i * s; let l = hypot(line[j][0] - line[j - 1][0], line[j][1] - line[j - 1][1]); while (at > from + l + 1e-6 && j < line.length - 1) { from += l; j++; l = hypot(line[j][0] - line[j - 1][0], line[j][1] - line[j - 1][1]); } const t = min(1, (at - from) / (l || 1)); P.push([line[j - 1][0] + (line[j][0] - line[j - 1][0]) * t, line[j - 1][1] + (line[j][1] - line[j - 1][1]) * t]); }
  /** Bring q to within one step of p, along the straight line between them. Nothing happens while it is loose. */
  const pull = (q, p, r = s) => { const dx = q[0] - p[0], dz = q[1] - p[1], d = hypot(dx, dz); if (d <= r) return false; q[0] = p[0] + dx / d * r; q[1] = p[1] + dz / d * r; return true; };
  const out = (q) => { const w = slide(q[0], q[1]); q[0] = w[0]; q[1] = w[1]; };
  const h = {
    get pts() { return P; }, set pts(v) { P = v.map((q) => [q[0], q[1]]); }, s, len, near: (x, z) => nearOn(P, x, z),
    caught: false,
    move(k, x, z) {
      const near = []; let hung = false; if (posts) { let x0 = x, x1 = x, z0 = z, z1 = z; for (const [u, v] of P) { x0 = min(x0, u); x1 = max(x1, u); z0 = min(z0, v); z1 = max(z1, v); } for (const c of posts()) if (c[0] > x0 - 1 && c[0] < x1 + 1 && c[1] > z0 - 1 && c[1] < z1 + 1) near.push(c); }
      /** Round the posts: a piece that went over one goes back to the side it was on. Answers how many did. test: only look. */
      const round = (Q, moved, test = false) => {
        let n = 0; for (const c of near) for (let i = 0; i < last; i++) {
          if (!moved.has(i) && !moved.has(i + 1)) continue; const A = Q[i], B = Q[i + 1]; if (min(A[0], B[0], P[i][0], P[i + 1][0]) > c[0] + POST || max(A[0], B[0], P[i][0], P[i + 1][0]) < c[0] - POST || min(A[1], B[1], P[i][1], P[i + 1][1]) > c[1] + POST || max(A[1], B[1], P[i][1], P[i + 1][1]) < c[1] - POST) continue;
          const over = swept(c, P[i], P[i + 1], A, B); if (test) { if (over) n++; continue; }
          const ex = B[0] - A[0], ez = B[1] - A[1], t = min(1, max(0, ((c[0] - A[0]) * ex + (c[1] - A[1]) * ez) / (ex * ex + ez * ez || 1))), mx = A[0] + ex * t, mz = A[1] + ez * t, d = hypot(mx - c[0], mz - c[1]); if (!over && d >= POST * 0.7) continue;
          const px = P[i][0], pz = P[i][1], qx = P[i + 1][0] - px, qz = P[i + 1][1] - pz, u = min(1, max(0, ((c[0] - px) * qx + (c[1] - pz) * qz) / (qx * qx + qz * qz || 1))); let ox = px + qx * u - c[0], oz = pz + qz * u - c[1], l = hypot(ox, oz); if (l < 1e-4) continue;
          if (!over && l >= POST) { ox = mx - c[0]; oz = mz - c[1]; l = d || 1; } const to = over ? POST : min(POST, max(l, d)); const gx = c[0] + ox / l * to - mx, gz = c[1] + oz / l * to - mz, a = i === k || i === 0 ? 0 : 1 - t, b = i + 1 === k ? 0 : t, w = a * (1 - t) + b * t; if (w < 1e-3) continue;
          if (a) { A[0] += gx * a / w; A[1] += gz * a / w; moved.add(i); } if (b) { B[0] += gx * b / w; B[1] += gz * b / w; moved.add(i + 1); } n++; hung = true;
        } return n;
      };
      const [tx, tz] = P[0]; if (hypot(x - tx, z - tz) > k * s * 1.004) return false; const Q = P.map((q) => [q[0], q[1]]), moved = new Set([k]); Q[k] = [x, z];
      // the free end
      for (let i = k + 1; i <= last && pull(Q[i], Q[i - 1]); i++) { moved.add(i); out(Q[i]); } if (near.length) for (let it = 0; it < 6 && round(Q, moved); it++) for (let i = k + 1; i <= last; i++) if (pull(Q[i], Q[i - 1])) { moved.add(i); out(Q[i]); }
      // from the hand to the tap and back again, till every bit of it is where it can be
      let ok = false; for (let it = 0; it < 24 && !ok; it++) {
        for (let i = k - 1; i > 0 && pull(Q[i], Q[i + 1]); i--) { moved.add(i); out(Q[i]); }
        for (let i = 1; i < k && pull(Q[i], Q[i - 1]); i++) { moved.add(i); out(Q[i]); }
        ok = !near.length || !round(Q, moved) || it === 23; for (let i = 1; i <= k && ok; i++) ok = hypot(Q[i][0] - Q[i - 1][0], Q[i][1] - Q[i - 1][1]) <= (near.length ? most * 1.03 : most);
      }
      h.caught = hung; if (!ok || (near.length && round(Q, moved, true))) return false;
      for (let i = k + 1; i <= last; i++) if (hypot(Q[i][0] - Q[i - 1][0], Q[i][1] - Q[i - 1][1]) > most) pull(Q[i], Q[i - 1]);
      // where it doubles back it lies in a bend: the point at the turn goes a little to the side, if there is slack for it
      for (const i of moved) {
        if (i < 1 || i >= last || i === k) continue; const a = Q[i - 1], b = Q[i + 1], c = Q[i], w = hypot(a[0] - b[0], a[1] - b[1]); if (w > s * TURN) continue; const j = i + 1 === k || i + 1 > last - 1 ? i - 1 : i + 1; if (j < 1 || j === k) continue; const o = j === i + 1 ? a : b, m = Q[j]; let ux = m[0] - o[0], uz = m[1] - o[1], l = hypot(ux, uz);
        if (l < 0.05) { ux = c[1] - o[1]; uz = o[0] - c[0]; l = hypot(ux, uz) || 1; } const e = min(0.06, (s * TURN - w)), nx = m[0] + ux / l * e, nz = m[1] + uz / l * e, y = Q[j === i + 1 ? j + 1 : j - 1]; if (hypot(nx - c[0], nz - c[1]) <= s && (!y || hypot(nx - y[0], nz - y[1]) <= s)) { const v = slide(nx, nz); if (hypot(v[0] - nx, v[1] - nz) < 1e-6) { m[0] = nx; m[1] = nz; } }
      }
      if (near.length && round(Q, moved, true)) return false; P = Q; return true;
    },
  };
  return h;
}

/**
 * One step with the hose in his hand. p: him, { x, z }, where he has just walked to. was: [x, z] a step ago. reach: from him to his hand, [dx, dz].
 * Where it does not reach he is held back: he can still go round the tap at that distance, and back toward it. Answers 'held' when it was tight.
 */
export function drag(h, k, p, was, reach) {
  const go = (x, z) => { for (const f of [1, 0.4]) if (h.move(k, x + reach[0] * f, z + reach[1] * f)) { p.x = x; p.z = z; return true; } if (hypot(h.pts[k][0] - x, h.pts[k][1] - z) > LAG) return false; p.x = x; p.z = z; return true; };
  if (go(p.x, p.z)) return ''; const [ax, az] = h.pts[k - 1], [bx, bz] = h.pts[k], l = hypot(bx - ax, bz - az) || 1, ox = (bx - ax) / l, oz = (bz - az) / l, dx = p.x - was[0], dz = p.z - was[1], out = max(0, dx * ox + dz * oz) + 0.004;
  if (!go(was[0] + dx - ox * out, was[1] + dz - oz * out) && !go(...was)) { p.x = was[0]; p.z = was[1]; } return 'held';
}

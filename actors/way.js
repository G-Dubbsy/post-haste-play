// actors/way.js: the way round everything, for whoever walks by themselves. No three.js.
//
//   wayRound(world, ax, az, bx, bz)     the corners to walk by, [[x, z], ...]. Never through a standing fence or a wall: round the posts, through a gate (a shut one too:
//                                       whoever walks opens it, actors/crew.js) or an opening. .none is true when there is no way, and then it is just the far end
//   const s = lookFor(world, ...); s.next().value      the same a bit at a time: null until it is done
//   seen(x, z)                          is any player looking that way? eyes.list (play/main.js) gives [state, the way they look] for every player
const { hypot, min, max, abs, ceil, sin, cos } = Math;
export const eyes = { list: () => [] }, GATE = (s) => s.tag === 'yardgate';
export function seen(x, z) { for (const [p, yaw] of eyes.list()) { const fx = -sin(yaw), fz = -cos(yaw), dx = x - p.x + fx * 14, dz = z - p.z + fz * 14, d = hypot(dx, dz); if (hypot(x - p.x, z - p.z) < 14 || (d < 170 && dx * fx + dz * fz > d * 0.42)) return true; } return false; }
/** Can he walk straight there? What he stands against, and what he goes to, do not count. */
export function straight(world, ax, az, bx, bz, r = 0.8) { if (world.crosses(ax, az, bx, bz, GATE)) return false; const L = hypot(bx - ax, bz - az), ux = (bx - ax) / (L || 1), uz = (bz - az) / (L || 1); for (let d = 1.5; d < L - 1.5; d += 1) if (!world.free(ax + ux * d, az + uz * d, r, GATE, true)) return false; return true; }

export function wayRound(...a) { for (const w of lookFor(...a)) if (w) return w; }
export function* lookFor(world, ax, az, bx, bz) {
  let w = yield* grid(world, ax, az, bx, bz, 2, 1.1); if (w.none) w = yield* grid(world, ax, az, bx, bz, 1, 0.85); yield w;      // a narrow gate falls between the squares of the wide grid
}
function* grid(world, ax, az, bx, bz, C, R) {
  const pad = C > 1 ? 70 : 40, x0 = min(ax, bx) - pad, z0 = min(az, bz) - pad, W = ceil((abs(bx - ax) + pad * 2) / C), H = ceil((abs(bz - az) + pad * 2) / C), N = W * H, ok = new Uint8Array(N);
  const cx = (k) => x0 + ((k % W) + 0.5) * C, cz = (k) => z0 + (((k / W) | 0) + 0.5) * C, at = (x, z) => min(H - 1, max(0, ((z - z0) / C) | 0)) * W + min(W - 1, max(0, ((x - x0) / C) | 0));
  // 1: a man fits. 3: right by one of the ends, on this side of the fence
  const by = (x, z, u, v) => hypot(x - u, z - v) < 4 && !world.crosses(u, v, x, z, GATE), open = (k) => { if (!ok[k]) { const x = cx(k), z = cz(k); ok[k] = world.free(x, z, R, GATE, true) ? 1 : by(x, z, ax, az) || by(x, z, bx, bz) ? 3 : 2; } return ok[k] !== 2; }, hop = (k, m) => (ok[k] === 1 && ok[m] === 1) || !world.crosses(cx(k), cz(k), cx(m), cz(m), GATE);
  const s = at(ax, az), t = at(bx, bz), g = new Float32Array(N).fill(1e9), from = new Int32Array(N).fill(-1), shut = new Uint8Array(N), heap = []; ok[s] = ok[t] = 3;
  const est = (k) => hypot(cx(k) - bx, cz(k) - bz) / C, push = (k, f) => { heap.push([f, k]); let i = heap.length - 1; while (i) { const q = (i - 1) >> 1; if (heap[q][0] <= f) break; [heap[q], heap[i]] = [heap[i], heap[q]]; i = q; } };
  const pop = () => { const top = heap[0], end = heap.pop(); if (heap.length) { heap[0] = end; let i = 0; for (;;) { let c = i * 2 + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= heap[i][0]) break; [heap[c], heap[i]] = [heap[i], heap[c]]; i = c; } } return top[1]; };
  g[s] = 0; push(s, est(s)); let n = 0;
  while (heap.length && n++ < 40000) {
    const k = pop(); if (k === t) break; if (shut[k]) continue; shut[k] = 1; const i = k % W, j = (k / W) | 0; if (n % 400 === 0) yield null;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const p = i + a, q = j + b, m = q * W + p; if ((!a && !b) || p < 0 || q < 0 || p >= W || q >= H || shut[m] || !open(m) || (a && b && (!open(j * W + p) || !open(q * W + i))) || !hop(k, m)) continue; const c = g[k] + (a && b ? 1.414 : 1); if (c < g[m]) { g[m] = c; from[m] = k; push(m, c + est(m)); } }
  }
  if (from[t] < 0 && s !== t) { const out = [[bx, bz]]; out.none = true; return out; }
  const pts = []; for (let k = t; k >= 0; k = from[k]) pts.push([cx(k), cz(k)]); pts.reverse(); pts[0] = [ax, az]; if (pts.length < 2) pts.push([bx, bz]); else pts[pts.length - 1] = [bx, bz];
  const sight = (p, q) => { if (world.crosses(p[0], p[1], q[0], q[1], GATE)) return false; const m = ceil(hypot(q[0] - p[0], q[1] - p[1])); for (let i = 0; i <= m; i++) if (!open(at(p[0] + (q[0] - p[0]) * i / m, p[1] + (q[1] - p[1]) * i / m))) return false; return true; };
  const out = []; let i = 0; while (i < pts.length - 1) { let j = i + 1; for (let k = min(pts.length - 1, i + 80); k > i + 1; k--) if (sight(pts[i], pts[k])) { j = k; break; } out.push(pts[j]); i = j; }
  return out;
}

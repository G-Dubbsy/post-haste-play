// play/round.js: the way round a wheelbarrow to its grips (?point=1). He can point at any side of it and press E: he steps round to the grips by himself, along
// open ground, and has it. No page and no three.js, so a check can try it by itself.
//
//   route(zone, from, to, open)     [[x, z], ...] to walk, the last one is `to`. null: there is no way round on this ground
//     zone: its outline (play/outline.js)    open(x, z, r): may he stand there?
import { far } from './outline.js';

const { hypot, ceil, min } = Math, AWAY = [1.35, 2.6];

export function route(Z, from, to, open) {
  const at = (u, v) => [Z.x + u * Z.c + v * Z.s, Z.z - u * Z.s + v * Z.c], N = [from, to]; for (const m of AWAY) for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const p = at(i * (Z.a + m), j * (Z.b + m)); if (open(p[0], p[1], 0.8)) N.push(p); }
  // straight from one to the other: open all along, and not through the thing itself. Where he stands now and between the handles he may be closer to it than on the way
  const ends = [far(Z, ...from), far(Z, ...to)], clear = (a, b) => { const A = N[a], B = N[b], d = hypot(B[0] - A[0], B[1] - A[1]), n = ceil(d / 0.3); for (let i = 0; i <= n; i++) { const k = i / n || 0, x = A[0] + (B[0] - A[0]) * k, z = A[1] + (B[1] - A[1]) * k, near = min(1.1, a < 2 && i * d / n < 3 ? ends[a] : 9, b < 2 && (n - i) * d / n < 3 ? ends[b] : 9) - 0.12; if (far(Z, x, z) < near || (i && !open(x, z, i > n - 3 && b === 1 ? 0.5 : 0.7))) return false; } return true; };
  const D = N.map((_, i) => (i ? 1e9 : 0)), P = N.map(() => -1), done = new Set();
  for (;;) { let a = -1; for (let i = 0; i < N.length; i++) if (!done.has(i) && D[i] < 1e9 && (a < 0 || D[i] < D[a])) a = i; if (a < 0) return null; if (a === 1) break; done.add(a); for (let b = 1; b < N.length; b++) { if (done.has(b)) continue; const d = D[a] + hypot(N[b][0] - N[a][0], N[b][1] - N[a][1]); if (d < D[b] && clear(a, b)) { D[b] = d; P[b] = a; } } }
  const L = []; for (let i = 1; i > 0; i = P[i]) L.unshift(N[i]); return L;
}

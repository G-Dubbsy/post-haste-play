// fence/route.js — how to walk somewhere without going through the fence. No three.js.
//
// Once a rail or mesh is up on a run, that run is a wall, and so is a gate that has been hung. The ways past it are round
// its ends, through the gate opening, or between posts with nothing on them yet. Standing posts are walked around too.
import { clamp } from './passes/common.js';
import { edges } from './around.js';

const { hypot, min, max, sqrt } = Math, WIDE = 0.8, OUT = 2.3;

/** What a person can't walk through: mesh. A top rail on its own he ducks under. */
export const fenced = (run) => !run.gate && !!run.mesh && run.mesh.state !== 'none' && (!run.farm || run.mesh.up > 0.5);      // panels: walls() takes them bay by bay. Page wire lying on the grass is stepped over
/** What a machine can't drive through. */
export const shut = (run) => (run.gate ? false : run.panel ? run.bays.length > 0 && !!run.panel.any : run.farm ? run.mesh.up > 0.02 : run.rail.to > 0 || !!run.rail.fin || run.mesh.state !== 'none');      // a hung gate opens: you walk through it
const ends = (f, run) => { const sd = f.sides[run.side], a = run.s0, b = run.s0 + run.len; return [sd.ax + sd.ux * a, sd.az + sd.uz * a, sd.ax + sd.ux * b, sd.az + sd.uz * b]; };

const toSeg = (px, pz, ax, az, bx, bz) => { const ux = bx - ax, uz = bz - az, l = ux * ux + uz * uz, k = l > 1e-9 ? clamp(((px - ax) * ux + (pz - az) * uz) / l) : 0; return hypot(ax + ux * k - px, az + uz * k - pz); };
function apart(ax, az, bx, bz, cx, cz, dx, dz) {
  const o = (px, pz, qx, qz, rx, rz) => (qx - px) * (rz - pz) - (qz - pz) * (rx - px);
  if (o(ax, az, bx, bz, cx, cz) * o(ax, az, bx, bz, dx, dz) < 0 && o(cx, cz, dx, dz, ax, az) * o(cx, cz, dx, dz, bx, bz) < 0) return 0;
  return min(toSeg(ax, az, cx, cz, dx, dz), toSeg(bx, bz, cx, cz, dx, dz), toSeg(cx, cz, ax, az, bx, bz), toSeg(dx, dz, ax, az, bx, bz));
}

/** Everything standing in the way, as [ax, az, bx, bz]. */
export function walls(f) {
  const out = f.runs.filter(fenced).map((r) => ends(f, r)); if (f.old) for (const r of f.old.runs) if (fenced(r)) out.push(ends(f.old, r)); for (const p of f.posts) if (p.state === 'set' || p.state === 'post') out.push([p.x, p.z, p.x, p.z]); for (const m of f.parked?.() || []) out.push(...edges(m)); for (const g of f.gapSegs || []) out.push(g); for (const r of f.runs) if (r.panel) r.bays.forEach((id, j) => { if (f.bays[id].pan > 0) { const sd = f.sides[r.side], a = r.s0 + r.at[j], e = r.s0 + r.at[j + 1]; out.push([sd.ax + sd.ux * a, sd.az + sd.uz * a, sd.ax + sd.ux * e, sd.az + sd.uz * e]); } }); if (f.house && f.points.length > 2) { const a = f.points[f.points.length - 1], b = f.points[0]; out.push([a[0], a[1], b[0], b[1]]); } return out;      // tied into the house: the house closes the loop
}
/** True when a straight walk from a to b goes through the fence, or rubs along it. */
export function blocked(W, ax, az, bx, bz) {
  for (const [cx, cz, dx, dz] of W) {
    const room = min(WIDE, toSeg(ax, az, cx, cz, dx, dz) - 0.03, toSeg(bx, bz, cx, cz, dx, dz) - 0.03), d = apart(ax, az, bx, bz, cx, cz, dx, dz);
    if (d < max(1e-6, room)) return true;
  } return false;
}

/** The shortest way from a to b: the corners to turn at, then b. free(x, z): is there room to stand (house, trees). null: no way. */
export function route(f, a, b, free = null) {
  const W = walls(f), line = (p, q) => { if (!free) return true; const l = hypot(q[0] - p[0], q[1] - p[1]), n = Math.ceil(l / 1.6); for (let i = 1; i < n; i++) { const k = i / n; if ((p === a && l * k < 2.5) || (q === b && l * (1 - k) < 2.5)) continue; if (!free(p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k)) return false; } return true; };
  if (!blocked(W, ...a, ...b) && line(a, b)) return [b];      // straight there, unless the fence or the house is in the way
  const N = [a, b], near = (x, z) => (!free || free(x, z)) && W.every((w) => toSeg(x, z, ...w) > WIDE), put = (x, z) => { if (near(x, z)) N.push([x, z]); };
  for (const m of f.parked?.() || []) for (let i = 0; i < 10; i++) { const h = i / 10 * Math.PI * 2; put(m.state.x + Math.cos(h) * 4.6, m.state.z + Math.sin(h) * 4.6); }      // round the parked machine
  for (const r of f.runs) {
    const [ax, az, bx, bz] = ends(f, r), sd = f.sides[r.side]; for (const [x, z] of [[ax, az], [bx, bz]]) for (let i = 0; i < 8; i++) { const h = i / 8 * Math.PI * 2 + 0.2; put(x + Math.cos(h) * OUT, z + Math.sin(h) * OUT); }
    if (fenced(r)) continue; for (let i = 0; i < r.bays.length; i++) { const s = (r.at[i] + r.at[i + 1]) / 2; for (const k of [-OUT, 0, OUT]) put(ax + sd.ux * s + sd.nx * k, az + sd.uz * s + sd.nz * k); }
  }
  const clear = (p, q) => !blocked(W, ...p, ...q) && line(p, q);
  const left = (i) => hypot(N[i][0] - b[0], N[i][1] - b[1]), cost = N.map(() => 1e9), from = N.map(() => -1), shutOff = N.map(() => false); cost[0] = 0;
  for (;;) {
    let i = -1, best = 1e8; for (let k = 0; k < N.length; k++) if (!shutOff[k] && cost[k] + left(k) < best) { best = cost[k] + left(k); i = k; } if (i < 0) return null;
    if (i === 1) { const out = []; for (let k = 1; k > 0; k = from[k]) out.unshift(N[k]); return out; } shutOff[i] = true;
    for (let k = 1; k < N.length; k++) { if (shutOff[k]) continue; const c = cost[i] + hypot(N[k][0] - N[i][0], N[k][1] - N[i][1]) + 0.2; if (c < cost[k] && clear(N[i], N[k])) { cost[k] = c; from[k] = i; } }
  }
}
/**
 * Which side of a run to work from. The inside, when he can walk straight to it. Shut out by mesh that is already up, he
 * does it from where he is, if there is room to walk the run out there. Sets L.st (fence/passes/common.js lane) and returns it.
 */
export function standOn(f, L, p, off = 2) {
  L.st = L.inR; if (!p) return L.st;
  if (p.own) { const r = (p.x - L.ox) * L.rx + (p.z - L.oz) * L.rz, k0 = clamp(((p.x - L.ox) * L.ux + (p.z - L.oz) * L.uz) / (L.len || 1)) * L.len, d = r < 0 ? -1 : 1, [x, z] = L.at(k0, d * off); if (Math.abs(r) > 0.3 && (!f.freeAt || f.freeAt(x, z))) L.st = d; return L.st; }      // he walked up to it himself: he works from the side he is on
  const W = walls(f), k = clamp(((p.x - L.ox) * L.ux + (p.z - L.oz) * L.uz) / (L.len || 1)) * L.len, s = clamp(k, min(1, L.len / 2), max(L.len - 1, L.len / 2));
  const straight = (d) => { const [x, z] = L.at(s, d * off); return !blocked(W, p.x, p.z, x, z); }, room = (d) => { for (let i = 0; i <= 5; i++) { const [x, z] = L.at(L.len * i / 5, d * off); if (f.freeAt && !f.freeAt(x, z)) return false; } return true; };
  if (!straight(L.inR) && room(-L.inR) && straight(-L.inR)) L.st = -L.inR; return L.st;
}
export const miles = (a, way) => { let d = 0, p = a; for (const q of way) { d += hypot(q[0] - p[0], q[1] - p[1]); p = q; } return d; };

/** Walks him there by himself. go(st, to), then step(dt, st) until it says he has arrived. */
export function makeWalk(f, free = null) {
  let way = null, i = 0, t = 0, far = 0, last = 0, look = 0, again = 0;
  const W = {
    get on() { return !!way; }, /** Far enough that the camera should go with him. */ get long() { return !!way && far > 13; },
    /** How far it is on foot. */
    dist(st, to) { const a = [st.x, st.z], w = route(f, a, to, free) || route(f, a, to); return w ? miles(a, w) : hypot(to[0] - a[0], to[1] - a[1]) + 60; },
    go(st, to) { const a = [st.x, st.z]; way = hypot(to[0] - st.x, to[1] - st.z) < 0.7 ? null : route(f, a, to, free) || route(f, a, to) || [to]; i = 0; t = 0; again = 0; far = way ? miles(a, way) : 0; last = far / 9 + 3; },
    stop() { way = null; },
    step(dt, st) {
      if (!way) return false; t += dt; let [x, z] = way[i], d = hypot(x - st.x, z - st.z); while (i < way.length - 1 && d < 0.8) { [x, z] = way[++i]; d = hypot(x - st.x, z - st.z); }
      if (t > last || (i === way.length - 1 && d < 0.35)) { if (t > last) { st.x = way.at(-1)[0]; st.z = way.at(-1)[1]; } way = null; st.path = null; return false; }
      if ((look -= dt) <= 0) { look = 0.15; if (again < 4 && blocked(walls(f), st.x, st.z, x, z)) { const n = again + 1, to = way.at(-1); W.go(st, to); again = n; if (!way) return false; [x, z] = way[0]; d = hypot(x - st.x, z - st.z); } }      // somebody hung a rail across his way since he set off
      const end = i === way.length - 1, top = far > 25 ? 15.5 : far > 13 ? 12 : 9;
      st.mode = 'walk'; st.carry = null; st.pose = 'idle'; st.facing = 0; st.path = { ax: st.x, az: st.z, bx: x, bz: z, side: 0, max: end ? min(top, sqrt(2 * 13 * d) + 0.8) : top, auto: true }; return true;
    },
  }; return W;
}

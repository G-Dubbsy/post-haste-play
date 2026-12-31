// duo/fencesync.js — keeps two copies of one fence the same. Each player changes his own copy at once; what changed goes
// over, and the host has the last word when both touched the same thing. No three.js.
import { diff, clone } from './tree.js';
import { refit } from '../fence/model.js';

const POST = ['state', 'x', 'z', 'depth', 'lean', 'leanDir', 'high', 'sh', 'off', 'fill', 'drop', 'cap', 'capQ', 'q', 'digQ', 'setQ', 'ties', 'tied', 'who', 'pl', 'ph', 'slide', 'wcut', 'wch', 'wtq', 'wsaw', 'cl', 'clq', 'bag', 'bagq', 'br', 'brq', 'firm', 'lay', 'tip', 'fast', 'fq', 'ins', 'fl', 'iq', 'nq', 'cured', 'tu', 'brace', 'redo'], BAY = ['rail', 'sag', 'mesh', 'tension', 'q', 'railQ', 'meshQ', 'tieQ', 'pan', 'ptilt', 'pbr', 'pq', 'lift', 'wt', 'wf', 'wsq', 'fell', 'fdir', 'sq', 'kept', 'bn', 'pn', 'wn'];      // wcut wch wtq wsaw, wt wf wsq ws wb: wood (fence/wood.js)      // pl ph slide: plated posts; pan ptilt pbr pq lift: panels (V5)      // cl clq bag bagq br brq, fell fdir sq, leaf tg hq wq cq chain: temp panels (fence/temp.js)
const MESH = ['state', 'from', 'rolled', 'rollD', 'slack', 'T', 'front', 'tremble', 'gap', 'up', 'tied', 'off', 'over', 'lift', 'way'], BRACE = ['state', 'lift', 'sp', 'sq', 'tw', 'q', 'back'], RAIL = ['to', 'wire', 'held', 'rev', 'fin'], LEAF = ['state', 'lift', 'drop', 'swing', 'q', 'sag', 'pins', 'py0', 'py1', 'from', 'redo', 'tens', 'lv', 'tst', 'tg', 'hq', 'wq', 'cq', 'chain', 'rb', 'cb', 'sq', 'sn', 'hs', 'fx', 'gm', 'wob'], STICK = ['s0', 's1', 'gap', 'home', 'q', 'over'];
const STRAY = ['x', 'z', 'depth', 'lean', 'wide', 'pile', 'open', 'part', 'pl', 'ml', 'bites', 'spot', 'soil', 'filled'];
const r3 = (v) => (typeof v === 'number' ? Math.round(v * 1000) / 1000 : v), pick = (o, ks) => { const r = {}; for (const k of ks) if (o[k] !== undefined && o[k] !== null) r[k] = r3(o[k]); return r; }, list = (a) => a.map(r3);
// these arrive in steps and are eased into. Not how high a driven post still stands: that drops with the blow (fence/passes/drive.js), and the blow comes in the same packet
const EASE = new Set(['high', 'depth', 'lean', 'fill', 'drop', 'rolled', 'rollD', 'T', 'front', 'gap', 'wire', 'lift', 'swing', 'mesh', 'rail', 'deg', 'tremble', 'py0', 'py1', 'sag', 'ptilt', 'slide', 'tens', 'tip', 'up', 'off', 'tw']);      // firm lay tip fast fq, mesh up tied off over lift, braces: farm fence (fence/farm.js)

/** like: another one of these for the same fence. The host has one for each friend: what one of them sends changes the fence, and the others hear of it as the host's own changes. */
export function makeFenceSync(f, { boss, like = null }) {
  // the moment something rang or snapped is on each computer's own clock, so it goes over as "just now"
  const bells = []; const bell = (o, k) => bells.push({ o, k, was: o[k] });
  f.posts.forEach((p) => bell(p, 'jolt')); for (const r of f.runs) { if (r.mesh) bell(r.mesh, 'snapT'); if (r.leaf) bell(r.leaf, 'hit'); }
  /** The whole fence as a tree. */
  const tree = () => ({
    p: Object.fromEntries(f.posts.map((p) => [p.id, { ...pick(p, POST), ...(p.hole ? { hole: pick(p.hole, ['x', 'z', 'depth', 'lean', 'leanDir', 'wide', 'pile', 'open', 'part', 'pl', 'ml', 'bites', 'spot', 'q']) } : {}), ...(p.pull ? { pull: pick(p.pull, ['deg', 'ux', 'uz']) } : {}) }])),
    ...(f.spec.hot ? { w: pick(f, ['live', 'plugPaid']) } : {}),
    ...(f.rig?.n !== undefined ? { g: pick(f.rig, ['n']) } : {}),      // is there a post in the pounder (duo/drivework.js)
    ...(f.braces ? { x: Object.fromEntries(f.braces.map((b) => [b.i, pick(b, BRACE)])) } : {}),
    s: Object.fromEntries(f.strays.map((h, i) => [i, pick(h, STRAY)])),
    b: Object.fromEntries(f.bays.map((b) => [b.i, { ...pick(b, BAY), t: list(b.ties), h: list(b.railHits || []), ...(b.ws ? { ws: list(b.ws), wb: list(b.wb || []) } : {}) }])),
    r: Object.fromEntries(f.runs.map((r) => [r.id, { ...(r.rail ? { rail: { ...pick(r.rail, RAIL), d: list(r.rail.done || []), s: Object.fromEntries(r.rail.sticks.map((s, i) => [i, pick(s, STICK)])) } } : {}), ...(r.mesh ? { mesh: { ...pick(r.mesh, MESH), d: Object.fromEntries(r.mesh.drift.map((v, i) => [i, r3(v)])) } } : {}), ...(r.leaf ? { leaf: pick(r.leaf, LEAF) } : {}), ...pick(r, ['tieRev', 'tied', 'ringRev', 'ringed', 'snipped', 'hot', 'hotT', 'hotq', 'dn']), ...(r.again ? { again: { ...r.again } } : {}), ...(r.barb ? { bq: list(r.barb.q), bv: !!r.barb.rev, bf: !!r.barb.fin } : {}), ...(r.panel ? { pf: !!r.panel.fin, pa: !!r.panel.any } : {}), ...(r.wood ? { wd: [r.wood.st ? 1 : 0, r.wood.bd ? 1 : 0] } : {}), tq: list(r.tieQ || []), rq: list(r.ringQ || []) }])),
  });
  let known = tree(); const bare = like?.bare || clone(known), eases = like?.eases || new Map(), mine = new Map(); let clock = 0;
  const stamp = (d, at) => { for (const k in d) { const v = d[k], p = `${at}/${k}`; if (v !== null && typeof v === 'object' && !Array.isArray(v)) stamp(v, p); else mine.set(p, clock); } };
  const rings = () => { const out = []; bells.forEach((q, i) => { const v = q.o[q.k]; if (v !== undefined && v !== q.was) { q.was = v; if (f.t - v < 1) out.push(i); } }); return out; };
  /** Put one value where it lives. Numbers that move are eased, so the picture does not step. */
  const set = (o, k, v) => { const key = eases.get(o); if (EASE.has(k) && typeof v === 'number' && typeof o[k] === 'number' && !(k === 'high' && o.driven) && Math.abs(o[k] - v) > 1e-6) { (key || eases.set(o, new Map()).get(o)).set(k, v); return; } key?.delete(k); o[k] = v; };
  const S = {
    bare, eases,
    /** What changed here since the last time. undefined: nothing. */
    take() { const held = []; for (const [o, m] of eases) for (const [k, v] of m) { held.push([o, k, o[k]]); o[k] = v; } const d = diff(known, tree()), b = rings(); for (const [o, k, v] of held) o[k] = v; if (d) stamp(d, ''); return d || b.length ? { d, b } : undefined; },
    /** Everything, for somebody who has just come in with a bare fence. */
    all() { S.settle(); known = tree(); return { d: diff(clone(bare), clone(known)), b: [], all: 1 }; },
    /** What the other one changed. */
    put({ d, b = [], all }) {
      let back = false;        // lists are kept as a copy: the fence adds to its own in place, and that has to show up as a change
      const walk = (D, K, at, fn) => { for (const k in D) { const v = D[k], p = `${at}/${k}`; if (v !== null && typeof v === 'object' && !Array.isArray(v)) { if (K[k] === undefined || typeof K[k] !== 'object') K[k] = {}; walk(v, K[k], p, (q, w) => fn([k, ...q], w)); } else { if (v === null) delete K[k]; else K[k] = Array.isArray(v) ? v.slice() : v; if (boss && at !== '/g' && clock - (mine.get(p) ?? -9) < 1) { back = true; continue; } fn([k], v); } } };      // back: the host had just changed it too. What the friend has now is in known, so the next take() tells him the host's, also when the host has nothing there. The post in the pounder (g) is not held back: only the host puts one in, so a friend's 0 is always the one that just went into the ground
      if (d) walk(d, known, '', (path, v) => put(path, v)); if (all) S.settle(); for (const i of b) { const q = bells[i]; q.o[q.k] = q.was = f.t; }
      return back;
    },
    step(dt) { clock += dt; if (like) return; const e = 1 - Math.exp(-dt * 24); for (const [o, m] of eases) { for (const [k, v] of m) { const g = v - o[k]; if (Math.abs(g) < 0.004) { o[k] = v; m.delete(k); } else o[k] += g * e; } if (!m.size) eases.delete(o); } },
    settle() { for (const [o, m] of eases) for (const [k, v] of m) o[k] = v; eases.clear(); }, tree,
    /** Are these two the same fence? Returns what differs. */
    compare(other) { S.settle(); return diff(clone(tree()), other); },
  };
  function put(path, v) {
    const [A, id, k, k2, k3] = path, val = v === null ? undefined : v;
    if (A === 'w') { if (id !== undefined) f[id] = val; return; }      // the plug of the hot wire
    if (A === 'g') { if (f.rig && (id === 'n' || v === null)) f.rig.n = val; return; }
    if (A === 'x') { const b = f.braces?.[id]; if (b && k !== undefined) set(b, k, val); return; }
    if (A === 's') { while (f.strays.length <= Number(id)) f.strays.push({ x: 0, z: 0, depth: 0, wide: 0, pile: 0 }); if (k !== undefined) set(f.strays[id], k, val); return; }
    if (A === 'p') { const p = f.posts[id]; if (k === 'x' || k === 'z') { p[k] = val; for (const r of f.runs) if (r.posts.includes(p.id)) refit(f, r); return; } if (k === 'hole') { if (k2 === undefined) p.hole = v === null ? null : v; else set(p.hole ||= {}, k2, val); } else if (k === 'pull') { if (k2 === undefined) { eases.delete(p.pull); p.pull = null; } else { p.pull ||= { deg: 0, ux: 0, uz: 0 }; set(p.pull, k2, val); } } else set(p, k, val); }
    else if (A === 'b') { const b = f.bays[id]; if (k === 't') b.ties = v || []; else if (k === 'h') b.railHits = v || []; else if (k === 'ws' || k === 'wb') b[k] = v || []; else set(b, k, val); }
    else { const r = f.runs[id]; if (k === 'tq') r.tieQ = v || []; else if (k === 'rq') r.ringQ = v || []; else if (k === 'bq') r.barb.q = v || []; else if (k === 'bv') r.barb.rev = !!val; else if (k === 'bf') r.barb.fin = !!val; else if (k === 'pf') r.panel.fin = !!val; else if (k === 'pa') r.panel.any = !!val; else if (k === 'wd') { r.wood.st = !!v?.[0]; r.wood.bd = !!v?.[1]; } else if (k === 'tieRev' || k === 'tied' || k === 'ringRev' || k === 'ringed' || k === 'snipped' || k === 'hot' || k === 'hotT' || k === 'hotq' || k === 'dn') r[k] = val; else if (k === 'again') { if (k2 !== undefined) (r.again ||= {})[k2] = val; } else if (k === 'leaf') set(r.leaf, k2, val); else if (k === 'mesh') { if (k2 === 'd') { if (v === null) r.mesh.drift.length = Math.min(r.mesh.drift.length, Number(k3)); else { while (r.mesh.drift.length < Number(k3)) r.mesh.drift.push(0); r.mesh.drift[k3] = v; } } else set(r.mesh, k2, val); }
      else if (k2 === 'd') r.rail.done = v || []; else if (k2 === 's') { const i = Number(k3); if (v === null && path[5] === undefined) r.rail.sticks.length = Math.min(r.rail.sticks.length, i); else { while (r.rail.sticks.length < i) r.rail.sticks.push({ s0: 0, s1: 0, gap: 1, home: false, q: 1, hit: -9 }); const s = (r.rail.sticks[i] ||= { s0: 0, s1: 0, gap: 1, home: false, q: 1, hit: -9 }), q = path[5]; if (q === 'home' && val && !s.home) s.hit = f.t; s[q] = val; } } else set(r.rail, k2, val); }
  }
  return S;
}

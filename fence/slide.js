// fence/slide.js: the cantilever slide gate: a frame that rolls sideways across a driveway with nothing on the ground under it. No three.js.
//
//   nose |============ the opening ============|==== the tail ====|      the frame, shut. It is as long as the opening and its tail together
//   catch post                            front roller post    rear roller post
//
// The two roller posts and the catch post stand in the fence line. The frame hangs on the inside of them, so when it opens it rolls back behind the fence.
// The order of the work (KINDS), each a piece of its own that anybody may do:
//   the big holes, the posts, their braces    like the big posts of a tall fence (fence/tall.js, sizes in GATEPOST, fence/model.js)
//   sroll    the rollers, a low one and a high one on each roller post
//   shang    the frame comes on the skid steer's forks to the orange outline, and somebody on foot takes it onto the front rollers, then the rear ones
//   scatch   the two catches on the catch post, and the end stop on the rear roller post
//   smesh    the mesh, tied on the frame
//   gate     level it, roll it open, roll it shut. Then it is a gate: E rolls it (play/gates.js, play/yard.js gateTick)
// What is on the leaf, over the link too (duo/fencesync.js): rb, cb: which fittings are on, a bit for each. sq: what they were worth, added up, sn: how many.
//   hs: rollers it is on, 0, 1 front, 2 both. fx: feet the forks were off to one side. gm: ties on the mesh. lv: 1 it was levelled. sag: how far off level. swing: 0 shut, 1 rolled open.
import { isTall } from './model.js';

/**
 * Every number a guess, for him to check.
 * widths: of the opening, feet (gen/project.js). long: how long the front has to be before the 30 ft one fits. A longer frame sways more on the forks (fence/passes/slide.js).
 * tail: how much of the opening the tail is long. off: feet from the line to the frame. low, top: feet over the ground of its bottom, and under the fence's height of its top.
 * tie: feet between the ties on its mesh. feet per second: roll, how fast it is pushed, stop, how fast it slows down by itself, soft: how fast it may meet the stop. run: how fast it opens by E.
 * out, side, square: how far the forks may be from the outline, toward it, sideways, and turned (radians). near: feet at which somebody beside a roller post steadies it.
 */
export const SLIDE = { widths: [20, 24, 30], long: 79, tail: 0.5, off: 0.92, low: 0.4, top: 0.25, tie: 4, roll: 6, stop: 2.6, soft: 1.5, run: 5, out: 3.2, side: 2.6, square: 0.3, near: 12, fork: 2.9 };
export const KINDS = new Set(['sroll', 'shang', 'scatch', 'smesh']);
export const S_WORDS = { sroll: 'Bolt the rollers on', shang: 'Guide the gate onto the rollers', scatch: 'Bolt the catches and the stop on', smesh: 'Tie the mesh on the gate' };
export const S_THE = { sroll: 'the rollers', shang: 'the gate frame', scatch: 'the catches', smesh: 'the mesh of the gate' };
export const S_DOING = { sroll: 'bolting the rollers on', shang: 'guiding the gate on', scatch: 'bolting the catches on', smesh: 'tying the mesh on the gate' };
export const BY_FORKS = 'Too heavy to carry. Bring the skid steer with its forks on and take it off the trailer';

export const isSlide = (r) => !!r?.leaf?.slide;
/** The slide gate of this fence, or null. */
export const slideOf = (f) => (f.slide === undefined ? null : f.runs[f.slide] || null);
/** Everything about where it is. s: feet along the side. d: which way it opens, 1 or -1. */
export function partsOf(f, r) {
  if (r.parts) return r.parts; const L = r.leaf, d = L.slide, sd = f.sides[r.side], front = f.posts[r.posts[d > 0 ? 1 : 0]], catcher = f.posts[r.posts[d > 0 ? 0 : 1]], rear = f.posts[L.tail], on = (p) => (p.mx - sd.ax) * sd.ux + (p.mz - sd.az) * sd.uz, sc = on(catcher), len = Math.abs(on(rear) - sc) + 0.7;
  const P = { sd, d, front, rear, catcher, sc, len, nose: sc + d * 0.35, at: (s, n = 0) => [sd.ax + sd.ux * s + sd.nx * n, sd.az + sd.uz * s + sd.nz * n] }; Object.defineProperty(r, 'parts', { value: P, configurable: true, enumerable: false }); return P;
}
/** How long the frame is, nose to tail. */
export const frameLen = (f, r) => partsOf(f, r).len - 0.35;
/** Where the middle of the frame is when it is shut: that is where the forks bring it. */
export function middle(f, r) { const P = partsOf(f, r), [x, z] = P.at(P.nose + P.d * frameLen(f, r) / 2, SLIDE.off); return { x, z, h: Math.atan2(P.sd.nx, P.sd.nz) }; }
/** A frame on somebody's forks: how far it is from its place. side: feet along the line, out: feet short of it (less than 0: past it), turn: radians. ok: near enough to take it on. */
export function lineUp(f, r, m) {
  const P = partsOf(f, r), c = middle(f, r), F = m.forks, t = F.tip(), dx = t.x - c.x, dz = t.z - c.z, turn = Math.atan2(Math.sin(m.state.heading - c.h), Math.cos(m.state.heading - c.h)), side = (dx * P.sd.ux + dz * P.sd.uz) * P.d, out = dx * P.sd.nx + dz * P.sd.nz;
  return { side, out, turn, high: F.y > 1.2, ok: Math.abs(side) < SLIDE.side && Math.abs(out) < SLIDE.out && Math.abs(turn) < SLIDE.square && F.y < 1.2 && Math.abs(m.state.speed || 0) < 1.5 };
}
/** The machine that has it on its forks, or null. */
export const carrier = (f) => (f.rigs?.() || []).find((m) => m.kind === 'loader' && m.tool === 'forks' && m.forks?.load?.k === 'gate') || null;

/** Is this fitting on? */
const has = (v, b) => ((v || 0) & b) === b;
/** The fittings of the two kinds that are bolted on: { key, post, bits: [{ b, y, word }] }. y: feet up. */
export function fittings(f, r, kind) {
  const P = partsOf(f, r), H = f.spec.height, lo = SLIDE.low + 0.1, hi = H - SLIDE.top - 0.15;
  return kind === 'sroll' ? [{ post: P.front, bits: [{ b: 1, y: lo, word: 'the low roller' }, { b: 2, y: hi, word: 'the high roller' }] }, { post: P.rear, bits: [{ b: 4, y: lo, word: 'the low roller' }, { b: 8, y: hi, word: 'the high roller' }] }]
    : [{ post: P.catcher, bits: [{ b: 1, y: H * 0.22, word: 'the low catch' }, { b: 2, y: H * 0.8, word: 'the high catch' }] }, { post: P.rear, bits: [{ b: 4, y: SLIDE.low + 0.9, word: 'the end stop' }] }];
}
export const bitsOf = (leaf, kind) => (kind === 'sroll' ? 'rb' : 'cb');
export const fitted = (leaf, kind, o) => o.bits.every((q) => has(leaf[bitsOf(leaf, kind)], q.b));
/** How many ties the mesh of the frame takes, and where, feet from the nose. */
export const tiesOnGate = (f, r) => { const l = frameLen(f, r), n = Math.round(l / SLIDE.tie); return Array.from({ length: n + 1 }, (_, i) => 0.3 + (l - 0.6) * i / n); };

/** Why it waits, in one line, or ''. ids: the posts it needs. */
function posts(f, a) {
  const L = a.filter((p) => p.state !== 'set'); if (L.length) return L.some((p) => p.state === 'mark') ? 'Dig and set the big gate posts first' : 'Set the big gate posts first';
  if (a.some((p) => isTall(p) && p.brace !== 2)) return 'The gate posts are braced. Give the concrete a minute to set'; return f.cure && a.some((p) => !p.cured) ? 'The concrete here cures overnight. The gate goes on tomorrow' : '';
}
export function slideWhy(f, r, kind, auto = false) {
  const P = partsOf(f, r), L = r.leaf; if (kind === 'sroll') return posts(f, [P.front, P.rear]);
  if (kind === 'shang') {
    const w = posts(f, [P.front, P.rear]); if (w) return w; if ((L.rb || 0) !== 15) return 'Bolt the rollers on both posts first'; if (auto) return ''; const m = carrier(f); if (!m) return 'Bring the gate frame first: the skid steer with its forks on takes it off the trailer';
    const o = lineUp(f, r, m); return o.ok ? '' : o.high ? 'Bring the forks down' : Math.abs(o.turn) >= SLIDE.square ? 'Turn the skid steer square to the opening' : Math.abs(o.out) >= SLIDE.out ? 'Drive the frame up to the orange outline' : Math.abs(o.side) >= SLIDE.side ? 'The frame is too far to one side. Line it up with the orange outline' : 'Stop the skid steer first';
  }
  if (kind === 'scatch') return posts(f, [P.catcher]); if (kind === 'smesh') return L.hs === 2 ? '' : 'Get the frame on its rollers first';
  if (L.hs !== 2) return posts(f, [P.front, P.rear, P.catcher]) || ((L.rb || 0) !== 15 ? 'Bolt the rollers on first' : 'Get the frame on its rollers first'); return (L.cb || 0) !== 7 ? 'Bolt the catches and the end stop on first' : (L.gm || 0) < tiesOnGate(f, r).length ? 'Tie the mesh on the gate first' : '';
}
export function slideDone(f, r, kind) { const L = r.leaf; return kind === 'sroll' ? (L.rb || 0) === 15 : kind === 'shang' ? L.hs === 2 : kind === 'scatch' ? (L.cb || 0) === 7 : (L.gm || 0) >= tiesOnGate(f, r).length; }
export function slidePart(f, r, kind) { const L = r.leaf, n = (v, m) => m.filter((b) => has(v, b)).length / m.length; return kind === 'sroll' ? n(L.rb, [1, 2, 4, 8]) : kind === 'shang' ? (L.hs || 0) / 2 : kind === 'scatch' ? n(L.cb, [1, 2, 4]) : Math.min(1, (L.gm || 0) / tiesOnGate(f, r).length); }
export const slideMoved = (r) => { const L = r.leaf; return `${L.rb || 0},${L.cb || 0},${L.hs || 0},${L.gm || 0},${Math.round((L.sag || 0) * 2)},${Math.round((L.swing || 0) * 20)}`; };
/** The spots of one of these (duo/points.js): { key, post, x, z, say }. */
export function slideSpots(f, r, kind) {
  const P = partsOf(f, r), L = r.leaf; if (kind === 'shang') { const p = (L.hs || 0) === 0 ? P.front : P.rear; return [{ key: p.id, post: p, say: L.hs ? 'Guide the tail onto the rear rollers' : 'Guide the gate onto the front rollers' }]; }
  if (kind === 'smesh') { const T = tiesOnGate(f, r), s = P.nose + P.d * (T[Math.min(L.gm || 0, T.length - 1)] ?? 0), [x, z] = P.at(s, SLIDE.off); return [{ key: 'm', x, z, say: L.gm ? 'Carry on: tie the mesh on the gate' : 'Tie the mesh on the gate' }]; }
  return fittings(f, r, kind).filter((o) => !fitted(L, kind, o)).map((o) => ({ key: o.post.id, post: o.post, say: kind === 'sroll' ? 'Bolt the rollers on this post' : o.bits.length > 1 ? 'Bolt the catches on this post' : 'Bolt the end stop on' }));
}
/** What it was worth when it rolled shut: the fittings, how the frame went on, the level and the roll, less for gate posts that lean. */
export function slideQ(f, r, level, roll) { const P = partsOf(f, r), L = r.leaf, bad = 1 - [P.front, P.rear, P.catcher].reduce((a, p) => a + (p.setQ ?? 1), 0) / 3, fit = L.sn ? L.sq / L.sn : 0.8; return Math.max(0, (fit * 0.3 + level * 0.45 + roll * 0.25) * (1 - 0.3 * Math.min(1, bad))); }

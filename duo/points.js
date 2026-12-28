// duo/points.js: the spots on the fence where a pair of hands is wanted. You do all the walking; duo/work.js lights up the spot you are at and
// Space starts it. Nobody walks you from one to the next: a spot takes hold of you for the last couple of feet, and lets go when it is done.
// Worked out from the fence itself every time, so it is the same for everybody on the Project, whatever order things get done in. No three.js.
//
//   const pts = makePoints({ fence, holes, marks, DW, WD, rev, st });   pts(q) -> [{ id, x, z, say, cp, post | bay, rev, begun }]
//   cp     what the others are told you have hold of: a post by its id, a bay by 1000 and its id. Two people never get the same one
//   rev    which way he works from there, along the side
//   begun  a stretch somebody started: this is where it goes on
import { undriven, rigOf, rigName } from '../fence/passes/drive.js';
import { byMachine } from '../fence/driven.js';
import { railAt } from '../fence/passes/rail.js';
import { railGoes } from '../fence/cure.js';
import { tiesAt } from '../fence/passes/ties.js';
import { ringsAt } from '../fence/passes/rings.js';
import { barbAt } from '../fence/passes/barb.js';
import { boardsIn, rowsAt } from '../fence/wood.js';
import { pullRev } from '../fence/around.js';
import { dugOnes, bracesOf, openBrace, plugAt } from '../fence/farm.js';
import { wrapClips } from '../fence/passes/farm.js';
import { badOnes } from '../fence/bad.js';
import { tiesOn } from '../fence/passes/strip.js';
import { NOW_NAMES } from '../fence/vary.js'; import { vary } from '../play/groove.js'; import { beatOn } from '../fence/now/grammar.js';
import { faceOf } from '../fence/model.js'; import { isSlide, slideSpots, partsOf } from '../fence/slide.js';

const { min, max } = Math;
/** A piece at a time: more than one of you can be at the same stretch, each at a piece of their own. */
export const PIECES = new Set(['dig', 'handdig', 'set', 'drive', 'plate', 'panel', 'tops', 'fset', 'fbrace', 'fclip', 'fhot', 'pull', 'fix', 'sroll', 'shang', 'scatch']);
/** One at a time, in the words of the label. */
export const HERE = { handdig: 'Dig this hole', set: 'Set this post', drive: 'Drive this post', plate: 'Bolt this post down', panel: 'Put this panel in', stringer: 'Put the stringers up here', tops: 'Cut this post top', gate: 'Hang the gate', fset: 'Stand this post up and tamp it', fbrace: 'Put this brace in', fclip: 'Fasten the wire to this post', fhot: 'Put the insulator on', fplug: 'Plug in the hot wire', funplug: 'Unplug the hot wire', pull: 'Pull this old post' };
/** How far from a spot Space still takes hold. */
export const REACH = 5.5, STAY = 0.8;

export function makePoints({ fence: f, holes, marks, st, rev = () => null, driving = () => [], clear = () => true, quiet = () => true }) {
  const rows = f.spec.wood ? rowsAt(f.spec).length : 0, posts = (sd) => sd.posts.map((i) => f.posts[i]), on = (sd, p) => (p.x - sd.ax) * sd.ux + (p.z - sd.az) * sd.uz;
  /** He works toward the far end from where he stands: past the post means he works back. */
  const past = (sd, x, z) => on(sd, st) > (x - sd.ax) * sd.ux + (z - sd.az) * sd.uz;
  const post = (q, kind, p, x = p.x, z = p.z) => ({ id: `${q.id}:${p.id}`, x, z, say: kind === 'handdig' && p.ground?.word ? `${HERE[kind]}, ${p.ground.word}` : HERE[kind], cp: p.id, post: p, rev: past(q.side, x, z) });
  const bay = (q, kind, j) => { const r = q.run, b = f.bays[r.bays[j]], sd = q.side, k = r.s0 + (r.at[j] + r.at[j + 1]) / 2, x = sd.ax + sd.ux * k, z = sd.az + sd.uz * k; return { id: `${q.id}:b${b.id ?? b.i ?? r.bays[j]}`, x, z, say: HERE[kind], cp: 1000 + r.bays[j], bay: b, rev: past(sd, x, z) }; };
  /** On a stretch: s feet from the end it is worked from, n feet to the yard side of the line. */
  const on1 = (q, R, s, n = 0, more = {}) => { const r = q.run, sd = q.side, k = r.s0 + (R ? r.len - s : s); return { id: `${q.id}:${R ? 'z' : 'a'}`, x: sd.ax + sd.ux * k + sd.nx * n, z: sd.az + sd.uz * k + sd.nz * n, rev: R, ...more }; };
  /** A stretch: where it goes on when somebody began it (n: how many are done), or either end of it. */
  const line = (q, n, R, at) => (n > 0 ? [on1(q, R, at(R, n), 0, { begun: true })] : [on1(q, false, at(false, 0)), on1(q, true, at(true, 0))]);
  /** The jobs he walks go by the name their plate has (play/jobplate.js), on the spot too. From the lift, and with ?beat=0 or ?vary=0, the words are what they were. */
  const walks = (q) => beatOn && vary.on && !q.run?.up, low = (w) => w[0].toLowerCase() + w.slice(1);
  const named = (q, job, L) => (walks(q) ? L.map((o) => (o && { ...o, say: `${o.begun ? `Carry on: ${low(NOW_NAMES[job])}` : NOW_NAMES[job]}, side ${q.side.i + 1}` })) : L);
  const ends = (q) => q.run.posts.slice(1, -1).map((i) => f.posts[i]), all = (O, r) => r.bays.reduce((a, i) => a + O.bays[i].ties.length, 0);
  const plug = (q, k) => { const p = plugAt(f); return p ? [{ id: `${q.id}:p`, x: p.x + p.nx * 1.2, z: p.z + p.nz * 1.2, say: HERE[k], rev: false }] : []; };
  /** Anywhere along it will do: the one nearest to him. */
  const near1 = (q, L, more = {}) => { if (!L.length) return []; const r = q.run, k = on(q.side, st) - r.s0; let b = L[0]; for (const s of L) if (Math.abs(s - k) < Math.abs(b - k)) b = s; return [{ ...on1(q, false, b, 0, more), id: `${q.id}:n` }]; };
  /** Two finished the last two of them at the same moment: neither saw it was the last. Put that right. */
  const FIX = {
    panel: (r) => { if (!r.panel.fin && r.bays.every((i) => f.bays[i].pan >= 3)) r.panel.fin = true; },
    stringer: (r) => { if (!r.wood.st && r.bays.every((i) => (f.bays[i].ws?.length || 0) >= rows)) r.wood.st = true; },
    fclip: (r) => { if (!r.tied && r.posts.slice(1, -1).every((i) => f.posts[i].fast >= 3)) wrapClips(f, r); },
  };
  const KIND = {
    handdig: (q) => marks(q).map((p) => post(q, 'handdig', p, p.mx, p.mz)),
    set: (q) => holes(q).map((p) => post(q, 'set', p)),
    drive: (q) => posts(q.side).filter((p) => p.driven && undriven(p) && !byMachine(f, p) && clear(p)).map((p) => post(q, 'drive', p, p.mx, p.mz)),
    drivem(q) {      // one machine, so one spot: at the machine, for the side it stands nearest to
      const R = rigOf(f, q.side), far = (k) => min(...posts(k.side).filter((p) => p.driven && undriven(p) && byMachine(f, p)).map((p) => Math.hypot(p.mx - R.x, p.mz - R.z)), 1e9); if (R.on) return []; let b = q, bd = far(q); for (const k of driving()) { const d = far(k); if (d < bd - 0.01) { bd = d; b = k; } }
      return b === q ? [{ id: 'rig', x: R.x, z: R.z, r: 8, say: `Get on the ${rigName(f)}`, rev: false }] : [];
    },
    rail: (q) => named(q, 'rail', line(q, q.run.rail.done?.length || 0, !!q.run.rail.rev, (R, n) => railAt(f, q.run, R)[n] ?? 0).filter((o) => railGoes(f, q.run, o.rev))),
    ties: (q) => named(q, 'ties', line(q, q.run.tieQ?.length || 0, !!q.run.tieRev, (R, n) => tiesAt(f, q.run, R)[n] ?? 0)),
    rings: (q) => named(q, 'rings', line(q, q.run.ringQ?.length || 0, !!q.run.ringRev, (R, n) => ringsAt(f, q.run, R)[n] ?? 0)),
    barb: (q) => line(q, q.run.barb.q.length, !!q.run.barb.rev, (R, n) => barbAt(q.run, R, n)),
    mesh(q) {
      const r = q.run, M = r.mesh, R = M.from === 1; if (M.state === 'rolling') return [on1(q, R, min(r.len, max(0, M.rolled - 1.5)), 1.5 * faceOf(f), { begun: true })]; if (M.state !== 'none') return named(q, 'mesh', [on1(q, R, r.len, 0.8 * faceOf(f), { begun: true })]);
      const a = pullRev(f, r, false), b = pullRev(f, r, true); return (a === b ? [a] : [a, b]).map((v) => on1(q, v, 0, faceOf(f)));      // only from an end that can be pulled from
    },
    board(q) {
      const r = q.run, v = rev(q), go = (R) => { const L = []; for (let j = q.from ?? 0; j < (q.to ?? r.bays.length); j++) { const b = f.bays[r.bays[j]], a = boardsIn(f.spec, b.len); a.forEach((o, k) => { if (!b.wb?.length || b.wb.length !== a.length * 3 || b.wb[k * 3] === 99) L.push(R ? r.len - r.at[j] - o.s : r.at[j] + o.s); }); } return L.length ? on1(q, R, min(...L), 0, { begun: r.bays.slice(q.from ?? 0, q.to ?? r.bays.length).some((i) => f.bays[i].pan > 0) }) : null; };
      return named(q, 'board', (v === null ? [go(false), go(true)] : [go(v)]).filter(Boolean));
    },
    panel: (q) => q.run.bays.map((i, j) => (f.bays[i].pan < 3 ? bay(q, 'panel', j) : null)).filter(Boolean),
    stringer: (q) => q.run.bays.map((i, j) => ((f.bays[i].ws?.length || 0) < rows ? bay(q, 'stringer', j) : null)).filter(Boolean),
    tops: (q) => posts(q.side).filter((p) => !p.wcut).map((p) => post(q, 'tops', p)),
    // a slide gate (fence/slide.js): its own spots, and at the end the front roller post
    ...Object.fromEntries(['sroll', 'shang', 'scatch', 'smesh'].map((k) => [k, (q) => slideSpots(f, q.run, k).map((o) => ({ id: `${q.id}:${o.key}`, x: o.post ? o.post.x : o.x, z: o.post ? o.post.z : o.z, say: o.say, rev: false, ...(o.post ? { cp: o.post.id, post: o.post } : { r: REACH }) }))])),
    gate: (q) => (isSlide(q.run) ? [{ id: `${q.id}:h`, x: partsOf(f, q.run).front.x, z: partsOf(f, q.run).front.z, r: REACH, rev: false, say: q.run.leaf.redo ? 'Level the gate again' : 'Level the gate and roll it' }] : null) || [{ ...on1(q, false, 1.5), id: `${q.id}:h`, say: q.run.leaf.redo ? 'Hang the gate again' : HERE.gate }],
    // farm fence
    fset: (q) => dugOnes(f, q.side).filter((p) => p.state === 'hole' || p.state === 'post').map((p) => post(q, 'fset', p)),
    fbrace: (q) => bracesOf(f, q.side).filter((b) => openBrace(b) && f.posts[b.a].state === 'set' && f.posts[b.b].state === 'set').map((b) => { const A = f.posts[b.a], Z = f.posts[b.b], i = f.braces.indexOf(b); return { id: `${q.id}:${i}`, x: (A.x + Z.x) / 2, z: (A.z + Z.z) / 2, say: b.state === 'pop' ? 'Twist this brace tight again' : HERE.fbrace, cp: 2000 + i, brace: b, rev: false }; }),
    fwire(q) { const r = q.run, M = r.mesh, R = !!M.from; if (M.state === 'none') return [on1(q, false, 1, 1), on1(q, true, 1, 1)]; if (M.state === 'rolling') return [on1(q, R, min(r.len, max(0.5, (M.rolled || 0) + (M.off || 0) - 2.4)), 3.1, { begun: true })]; return named(q, 'fwire', [on1(q, R, r.len, 1.4, { begun: true })]); },
    fclip: (q) => ends(q).filter((p) => !(p.fast >= 3)).map((p) => ({ ...post(q, 'fclip', p), ...(walks(q) ? { say: NOW_NAMES[p.ft === 'tee' ? 'clip' : 'staple'] } : null) })),
    fhot(q) { const L = q.run.posts.map((i) => f.posts[i]), o = L.filter((p) => !p.ins); return o.length ? o.map((p) => post(q, 'fhot', p)) : [{ ...post(q, 'fhot', L.at(-1)), id: `${q.id}:w`, say: 'Wind the hot wire tight' }]; },
    fplug: (q) => plug(q, 'fplug'), funplug: (q) => plug(q, 'funplug'),
    // the old fence, coming out
    snip: (q) => near1(q, tiesOn(f.old, q.run).map((o) => o.s), { begun: tiesOn(f.old, q.run).length < all(f.old, q.run) }),
    roll(q) { const r = q.run, M = r.mesh; if (M.state === 'rolling') return [on1(q, M.from === 0, r.len - M.rolled, 0, { begun: true })]; return [on1(q, false, 0), on1(q, true, 0)]; },
    unrail: (q) => near1(q, q.run.rail.sticks.filter((s) => s.home).map((s) => (s.s0 + s.s1) / 2)),
    pull: (q) => q.side.posts.map((i) => f.old.posts[i]).filter((p) => p.state === 'set' || p.state === 'stub' || p.state === 'loose').map((p) => ({ ...post(q, 'pull', p), cp: 3000 + p.id, say: p.state === 'stub' ? 'Dig this stub out' : HERE.pull })),
    scrap(q) { let b = null, bd = 1e9; for (const p of f.old.scrap) if (p.st === 'lie') { const d = Math.hypot(p.x - st.x, p.z - st.z); if (d < bd) { bd = d; b = p; } } return b ? [{ id: `${q.id}:s`, x: b.x, z: b.z, r: 3.3, say: 'Pick up the scrap', rev: false }] : []; },
    // a stretch of the new fence, coming down again
    down(q) {
      const r = q.run, M = r.mesh; if (M && M.state === 'rolling') return [on1(q, M.from === 0, r.len - M.rolled, 0, { begun: true })]; if (M && M.state !== 'none') return [on1(q, false, 0), on1(q, true, 0)];
      return near1(q, r.rail ? r.rail.sticks.filter((s) => s.home).map((s) => (r.rail.rev ? r.len - (s.s0 + s.s1) / 2 : (s.s0 + s.s1) / 2)) : r.bays.map((i, j) => (f.bays[i].pan > 0 || f.bays[i].ws?.length || f.bays[i].wb?.length ? (r.at[j] + r.at[j + 1]) / 2 : null)).filter((v) => v !== null), { begun: r.dn === 1 });
    },
    // a bad one, done again if he likes. Not on a stretch somebody is at work on, or one that comes down again
    fix: (q) => badOnes(f, q.side).filter((o) => !o.run || quiet(o.run)).map((o) => ({ id: `${q.id}:${o.id}`, x: o.x, z: o.z, say: o.say, cp: o.n, bad: o, rev: false })),
    plate: (q) => posts(q.side).filter((p) => p.plate && p.state === 'pad').map((p) => post(q, 'plate', p)),
  };
  return { kinds: KIND, of(q, kind) { if (!KIND[kind]) return null; const L = KIND[kind](q); if (!L.length && q.run) FIX[kind]?.(q.run); return L; } };
}

// duo/tempwork.js: temp fence panels for whoever is on the Project. The list of work for one side, when a piece is done or may start, and
// makeTempWork: what is in your hands decides the job (fence/temphands.js). Nothing is started with E and nothing has to go through the
// orange box: carry it to the fence and the spot is there. duo/work.js hands over to this when the fence is temp. No three.js.
//
//   B.hold (play/load.js, or a check): { k, n, use(k, side), back(st), next() -> { k, x, y, z, from } } what is in his arms, and where more of it is
//   Pointing (?point=1): W.points is every spot he can point at (play/grabs.js), the one under his circle is the one Space starts (EP.job), and nothing else
//   does anything. With empty hands the spots say what goes there. Nobody walks him: standing a panel up takes him two feet at most.
//   B.lent: his arms are busy with the piece he is putting up, so play/load.js leaves the rest of the armful alone
import { tempPass } from '../fence/passes/temp.js';
import { tempDone, tempReady, TEMP_WORDS, TEMP_THE, TEMP_DOING } from '../fence/temp.js';
import { openFor, openBare, needed, nearest, far, PUT, WAITS, FIRST, DO, NEEDS, BUSY } from '../fence/temphands.js';
import { E as EP } from '../shared/press.js';

const { hypot, max } = Math, HANDS = 3.2, CALL = 28, STAY = 0.9, PACE = { solo: 1.25, two: 2.05 };
export const TEMP_KIND = new Set(['base', 'tpanel', 'clamp', 'bag', 'tgate']);
export { TEMP_WORDS, TEMP_THE, TEMP_DOING };

/** The temp work of one side, in the order a crew does it: bases, then each run's panels, clamps, bags and braces, the gate. */
export function tempTasks(f, sd, add) { const rs = sd.runs.map((i) => f.runs[i]); add('base'); for (const r of rs) if (!r.gate) add('tpanel', r); add('clamp'); add('bag'); for (const r of rs) if (r.gate) add('tgate', r); }
export const tDone = (f, q) => tempDone(f, q);
export const tReady = (f, q, done) => !done(q) && tempReady(f, q);
/** Has anything moved on this piece: so a friend who is busy at it keeps it. */
export function tempMoved(f, q) { const ps = q.side.posts.map((i) => f.posts[i]); return ps.map((p) => `${p.state[0]}${p.cl || 0}${p.clT || 0}${p.bag || 0}${p.br || 0}`).join() + (q.run ? q.run.bays.map((i) => f.bays[i].pan).join('') + (q.run.leaf?.tg || 0) : ''); }

const BIG = (k) => k === 'panel' || k === 'gate';
/** What a friend is doing that a second pair of hands is for: carrying or standing up a panel, clamping, hanging the gate. */
export const wants = (pal) => pal.on && pal.w && /^(tpanel|clamp|tgate)/.test(pal.c || '') && /carry|lift|sit|turn|hinge|wheel/.test(pal.ph || '');
/** The line that says so. close: you are already at it. */
export function tempTell(pal, st, N) {
  if (!wants(pal)) return null; const d = hypot(pal.x - st.x, pal.z - st.z); if (d > CALL) return null; const c = pal.c || '', at = [pal.x, 6.5, pal.z];
  if (d < HANDS) return { close: true, text: c.startsWith('clamp') ? `You are holding the panel up for ${N}. Stay close` : c.startsWith('tgate') ? `You are holding the gate for ${N}. Stay close` : `You have the other end. Walk with ${N}` };
  return { text: c.startsWith('clamp') ? `Hold the panel for ${N} while they clamp it` : c.startsWith('tgate') ? `Hold the gate up for ${N}` : `Grab the other end of ${N}'s panel. Two carry it quick`, mark: [...at, 'Help here'] };
}

export function makeTempWork({ fence: f, hand, pal, others = () => [], B, ctx, tasks, shout }) {
  const st = hand.st, tally = new Map(); let aim = null, slowed = false, tip = null, open = [], blank = null;
  const hold = () => (B.hold?.k ? B.hold : null), taskOf = (S) => (S ? tasks.find((q) => q.kind === S.kind && (S.run ? q.run === S.run : q.side === S.side)) || null : null);
  /** Somebody else is at that very spot. */
  const taken = (S) => [pal, ...others()].some((m) => m.on && m.w && m.cp === S.id && !!m.c?.startsWith(S.kind) && m.ph !== 'carry') || !!B.hired?.some((m) => m.w && m.cp === S.id && m.c?.startsWith(S.kind));
  const spots = (k) => (k ? openFor(f, k) : st.carry ? [] : openBare(f)).filter((S) => !taken(S));
  /** A second pair of hands: a friend at your side with nothing of their own on. */
  const helped = () => ([pal, ...others()].some((m) => m.on && !m.w && hypot(m.x - st.x, m.z - st.z) < HANDS) && (BIG(B.hold?.k) || (B.pass && /lift|sit|turn|hinge|wheel/.test(B.pass.phase))) ? 1 : 0);
  // ── Pointing ──
  /** One spot the way play/grabs.js wants it. A panel is pointed at anywhere along its bay, all the rest at the mark. */
  const point = (S, dead = false) => ({ q: taskOf(S), id: S.key, cp: S.id, x: S.mx, z: S.mz, r: S.r, h: S.kind === 'tpanel' ? Math.atan2(S.side.ux, S.side.uz) : 0, long: S.kind === 'tpanel' ? 3.6 : 0, post: S.post || null, bay: S.bay?.b || null, dead, say: dead ? NEEDS[S.k] : DO[S.again ? 'again' : S.kind === 'tpanel' && S.bay.b.fell ? 'fell' : S.step || (S.k === 'pipe' ? 'brace' : S.kind)] });
  /** What he can point at: what goes with what he has in his hands. Empty hands: what can be done bare, and what else the fence still wants, one of them in a place. */
  function points() {
    if (B.done || !EP.point) return []; const k = hold()?.k, L = spots(k || null).map((S) => point(S)); if (k || st.carry) { for (const S of openBare(f)) if (!S.again && !taken(S) && !L.some((o) => hypot(o.x - S.mx, o.z - S.mz) < 3)) L.push({ ...point(S, true), say: BUSY[S.kind] }); return L; }
    for (const w of FIRST) for (const S of openFor(f, w)) if (!taken(S) && !L.some((o) => hypot(o.x - S.mx, o.z - S.mz) < 3)) L.push(point(S, true)); return L;
  }
  /** He stands where he is: on his own side of the line, two feet off it, in front of that panel. */
  function stand(S) { const sd = S.side, dx = st.x - S.mx, dz = st.z - S.mz, off = dx * sd.nx + dz * sd.nz, s = max(-4, Math.min(4, dx * sd.ux + dz * sd.uz)), n = (off < 0 ? -1 : 1) * max(2.2, Math.min(4.6, Math.abs(off))); S.x = S.mx + sd.ux * s + sd.nx * n; S.z = S.mz + sd.uz * s + sd.nz * n; }
  /** The spot under his circle, or null. */
  function under(list) { blank = null; if (!EP.on || !EP.job) return null; const S = list.find((o) => o.key === EP.job) || null; if (!S) blank = open.find((o) => o.id === EP.job && o.dead) || null; return S; }
  ctx.used = (k, side) => B.hold?.use?.(k, side);
  const free = () => { st.path = null; st.facing = 0; };
  /** Away from the spot, with what is left in his arms. */
  function clear() { const P = B.pass; if (!P) return; if (!P.done) P.quit(); B.pass = null; if (B.lent || P.phase !== 'at') { free(); B.lent = false; if (!P.swing || P.done) { st.pose = 'idle'; st.carry = null; } } B.hold?.back?.(st); }
  function run(P, dt, input) {
    const was = B.lent; P.update(dt, { input, player: st }); B.lent = !P.soft && !P.done; if (P.soft) free(); if (was && P.soft && !P.done) B.hold?.back?.(st);      // let go too early: it is in his arms again
    if (!P.done) return; const q = P.task, a = tally.get(q) || { secs: 0, money: 0, best: 0 }; a.secs += B.time - P.t0; a.money += B.money - P.m0; a.best += B.best - P.b0; tally.set(q, a); clear();
    if (q && tempDone(f, q)) { const g = Math.min(1, max(0, a.money / max(1, a.best))); B.log.push({ kind: q.kind, side: q.side.i, secs: a.secs, money: a.money, q: g }); tally.delete(q); shout('passDone', { x: st.x, y: 3, z: st.z, kind: q.kind, q: g }); }
  }
  return {
    get aim() { return aim; }, helped, taskOf,
    step(dt, input) {
      const H = hold(), k = H?.k || null, P = B.pass;
      if (P && !P.soft) { if (input.use?.pressed) { input.use.pressed = false; clear(); } else run(P, dt, input); return; }      // both hands on it. E lets go
      const can = st.mode === 'walk' && !st.busy && !hand.hopping && !st.fly;
      if (BIG(k)) { st.slow = helped() ? PACE.two : PACE.solo; slowed = true; } else if (slowed) { st.slow = 1; slowed = false; }
      const list = can ? spots(k) : [], same = P && list.find((S) => S.key === P.spot.key || (P.phase === 'chain' && S.kind === 'tgate' && S.run === P.run)), pt = EP.point; aim = pt ? under(list) : same && far(same, st) < same.r + STAY ? same : nearest(list, st); tip = pt ? nearest(list, st) : aim;
      if (!aim || (!pt && far(aim, st) > aim.r + (aim === same ? STAY : 0))) { if (P) clear(); } else if (aim !== same) { if (P) clear(); B.pass = tempPass(ctx, aim); Object.assign(B.pass, { t0: B.time, m0: B.money, b0: B.best, task: taskOf(aim), cp: aim.id }); }
      if (pt && B.pass && aim?.kind === 'tpanel' && input.act?.pressed) stand(B.pass.spot);
      B.plan = taskOf(tip); if (B.pass) run(B.pass, dt, input);
    },
    /** On the ground: whatever he was at is as it was. */
    fall() { if (B.pass) { B.pass.quit(); B.pass = null; } if (B.lent) { B.lent = false; st.carry = null; } st.path = null; st.facing = 0; aim = tip = blank = null; },
    /** Pointing: the spots, and the label of the one he points at. */
    get points() { return (open = points()); }, label() { if (B.pass && !B.pass.soft) return []; const o = aim ? point(aim) : blank; return o ? [{ key: o.id, id: o.id, x: o.x, z: o.z, say: o.say, dead: o.dead }] : []; },
    /** For the friend: which piece, which spot, and is he busy with it. */
    get wire() { const P = B.pass, q = P?.task || B.plan, k = hold()?.k; return { c: q ? q.id : BIG(k) ? tasks.find((o) => o.kind === (k === 'gate' ? 'tgate' : 'tpanel'))?.id || '' : '', w: (P && (!P.soft || k)) || k ? 1 : 0, cp: P && (!P.soft || P.swing) ? P.spot.id : -1, ph: P && !P.soft ? P.phase : BIG(k) ? 'carry' : P?.phase || '', h: 0, T: 0, hp: 0, tk: '', ta: 0, ...(EP.point ? { pk: aim ? `${q?.id || ''}|${aim.id}` : blank?.q ? `${blank.q.id}|${blank.cp}` : '' } : null) }; },
    /** The one line of help, and where the arrow goes. The way there is his own business. */
    tell(K, n) {
      const th = tempTell(pal, st, n), H = hold(), k = H?.k; if (th?.close && !k) return th;
      if (k) return tip ? { text: `${H.say} ${PUT[k][1]}`, mark: [tip.mx, k === 'panel' || k === 'gate' ? f.spec.height + 1 : 2, tip.mz, tip.say] } : { text: openFor(f, k).length ? `${n} has the last spot for ${H.word}` : WAITS[k] && needed(f, k) ? WAITS[k] : `No more ${H.word} needed`, spare: true };
      if (tip) return { text: tip.again ? 'That clamp is loose. Tighten it again if you like' : tip.kind === 'tpanel' ? 'A panel blew over. Stand it up again' : tip.step === 'hinge' ? 'Bolt the hinges on the gate' : tip.step === 'wheel' ? 'Run round to the free end of the gate and set its wheel' : 'Chain the gate and lock it', mark: [tip.mx, tip.kind === 'tpanel' ? 2 : 5, tip.mz, tip.say], loud: tip.kind === 'tpanel' };
      const N = B.hold?.next?.(); if (N) return { text: N.text, mark: [N.x, N.y, N.z, N.say] }; return th || { text: '' };
    },
  };
}
